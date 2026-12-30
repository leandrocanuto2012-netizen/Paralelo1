-- ParaLelo — Saúde completa: Médico / Farmácia / Clínica de Terapias
-- (2026-12-30)
-- Rodar no Supabase do ParaLelo (projeto gkovthtnhnpizmhydwce) DEPOIS
-- do SQL v2, do Direct, da busca de amigos, das buscas das áreas e do
-- SQL de visibilidade na rede. Idempotente: pode rodar de novo sem
-- duplicar. Não apaga dados.
--
-- Regra do Leandro: Médico, Farmácia e Clínica de Terapias entram SEM
-- convite como acesso profissional/empresarial, cadastro rígido,
-- nascem PENDENTES até o administrador validar a veracidade
-- (profiles.business_status, SQL v2). Sem aprovação e sem
-- "Ficar visível na rede" (profiles.visivel_na_rede): fora de busca,
-- sem agenda, sem receber paciente/receita — garantido aqui no banco,
-- não só na tela.
--
-- Cria:
--   1. amizades.status — amizade só ativa com aceite dos dois lados
--      (estado separado do vínculo medicinal);
--   2. saude_vinculos — vínculo médico-paciente, só ativo com aceite
--      do outro lado, sem duplicar;
--   3. saude_agendamentos — consulta/sessão/atendimento/orientação/
--      produto-entrega, com anti-conflito de horário no banco;
--   4. saude_receitas — solicitação/renovação; "pronta" só com
--      avaliação registrada + documento real + assinatura válida;
--      farmácia só vê se o paciente autorizar expressamente.
-- RLS: só participantes; Admin lê vínculos/agendamentos para moderar,
-- mas NÃO lê conteúdo de receita (dado clínico mínimo).

create extension if not exists btree_gist;

-- ------------------------------------------------------------------
-- Ajudantes (security definer, sem recursão de RLS)
-- ------------------------------------------------------------------
create or replace function public.saude_segmento(p_id uuid)
returns text
language sql stable security definer set search_path = ''
as $$
  select case when p.account_type = 'empresarial'
              then p.business_data->>'segmento' end
  from public.profiles p where p.id = p_id;
$$;

create or replace function public.saude_aprovado(p_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = p_id
      and p.account_type = 'empresarial'
      and p.business_status = 'aprovada'
      and (p.business_data->>'segmento') in
          ('Médico','Farmácia','Clínica de Terapias','Terapias',
           'Clínica','Consultório','Saúde')
  );
$$;

create or replace function public.saude_aprovado_visivel(p_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.saude_aprovado(p_id) and exists (
    select 1 from public.profiles p
    where p.id = p_id and p.visivel_na_rede
  );
$$;

create or replace function public.saude_eh_medico_aprovado(p_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.saude_aprovado(p_id)
     and public.saude_segmento(p_id) in ('Médico','Clínica','Consultório','Saúde')
     and coalesce((select p.business_data->>'registroProfissional'
                   from public.profiles p where p.id = p_id), '') <> '';
$$;

revoke all on function public.saude_segmento(uuid) from public, anon;
revoke all on function public.saude_aprovado(uuid) from public, anon;
revoke all on function public.saude_aprovado_visivel(uuid) from public, anon;
revoke all on function public.saude_eh_medico_aprovado(uuid) from public, anon;
grant execute on function public.saude_segmento(uuid) to authenticated, service_role;
grant execute on function public.saude_aprovado(uuid) to authenticated, service_role;
grant execute on function public.saude_aprovado_visivel(uuid) to authenticated, service_role;
grant execute on function public.saude_eh_medico_aprovado(uuid) to authenticated, service_role;

-- ------------------------------------------------------------------
-- 1. Amizade com aceite dos dois lados (separada do vínculo)
-- Linhas antigas nascem 'aceita' (já eram amizade); solicitação nova
-- nasce 'pendente' e só o outro lado aceita/recusa.
-- ------------------------------------------------------------------
alter table public.amizades
  add column if not exists status text not null default 'aceita'
  check (status in ('pendente','aceita','recusada','cancelada'));
alter table public.amizades
  add column if not exists respondido_em timestamptz;

create or replace function public.amizade_ativa_ou_pendente_entre(p_a uuid, p_b uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.amizades a
    where a.status in ('pendente','aceita')
      and ((a.solicitante_id = p_a and a.amigo_id = p_b)
        or (a.solicitante_id = p_b and a.amigo_id = p_a))
  );
$$;
revoke all on function public.amizade_ativa_ou_pendente_entre(uuid, uuid) from public, anon;
grant execute on function public.amizade_ativa_ou_pendente_entre(uuid, uuid) to authenticated, service_role;

drop policy if exists amizades_cria_propria on public.amizades;
create policy amizades_cria_propria on public.amizades
  for insert to authenticated
  with check (
    solicitante_id = (select auth.uid())
    and status = 'pendente'
    and not public.direct_bloqueio_entre(solicitante_id, amigo_id)
    and not public.amizade_ativa_ou_pendente_entre(solicitante_id, amigo_id)
  );
drop policy if exists amizades_responde on public.amizades;
create policy amizades_responde on public.amizades
  for update to authenticated
  using (solicitante_id = (select auth.uid()) or amigo_id = (select auth.uid()))
  with check (solicitante_id = (select auth.uid()) or amigo_id = (select auth.uid()));
grant select, insert, update, delete on table public.amizades to authenticated;

create or replace function public.guard_amizade()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then return new; end if;
  if new.solicitante_id is distinct from old.solicitante_id
     or new.amigo_id is distinct from old.amigo_id then
    raise exception 'amizade: participantes nao mudam';
  end if;
  if old.status <> 'pendente' then
    raise exception 'amizade: solicitacao ja resolvida';
  end if;
  if new.status in ('aceita','recusada') and (select auth.uid()) <> old.amigo_id then
    raise exception 'amizade: so o outro lado aceita ou recusa';
  end if;
  if new.status = 'cancelada' and (select auth.uid()) <> old.solicitante_id then
    raise exception 'amizade: so quem solicitou cancela';
  end if;
  if new.status not in ('aceita','recusada','cancelada') then
    raise exception 'amizade: transicao invalida';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_amizade() from public, anon;
drop trigger if exists trg_guard_amizade on public.amizades;
create trigger trg_guard_amizade
  before update on public.amizades
  for each row execute function public.guard_amizade();

-- ------------------------------------------------------------------
-- 2. Vínculo médico-paciente
-- ------------------------------------------------------------------
create table if not exists public.saude_vinculos (
  id uuid primary key default gen_random_uuid(),
  medico_id uuid not null references public.profiles(id) on delete cascade,
  paciente_id uuid not null references public.profiles(id) on delete cascade,
  solicitado_por uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pendente'
    check (status in ('pendente','ativo','recusado','cancelado','desvinculado')),
  criado_em timestamptz not null default now(),
  respondido_em timestamptz,
  check (medico_id <> paciente_id),
  check (solicitado_por in (medico_id, paciente_id))
);
alter table public.saude_vinculos enable row level security;

create unique index if not exists uq_saude_vinculo_vivo
  on public.saude_vinculos (medico_id, paciente_id)
  where status in ('pendente','ativo');
create index if not exists idx_saude_vinculos_medico
  on public.saude_vinculos (medico_id, status);
create index if not exists idx_saude_vinculos_paciente
  on public.saude_vinculos (paciente_id, status);

create or replace function public.saude_vinculo_ativo(p_medico uuid, p_paciente uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.saude_vinculos v
    where v.medico_id = p_medico and v.paciente_id = p_paciente
      and v.status = 'ativo'
  );
$$;
revoke all on function public.saude_vinculo_ativo(uuid, uuid) from public, anon;
grant execute on function public.saude_vinculo_ativo(uuid, uuid) to authenticated, service_role;

drop policy if exists saude_vinculos_le on public.saude_vinculos;
create policy saude_vinculos_le on public.saude_vinculos
  for select to authenticated
  using ((select auth.uid()) in (medico_id, paciente_id) or public.is_admin());
drop policy if exists saude_vinculos_cria on public.saude_vinculos;
create policy saude_vinculos_cria on public.saude_vinculos
  for insert to authenticated
  with check (
    solicitado_por = (select auth.uid())
    and status = 'pendente'
    and public.saude_eh_medico_aprovado(medico_id)
    and (solicitado_por = medico_id
         or public.saude_aprovado_visivel(medico_id))
    and not public.direct_bloqueio_entre(medico_id, paciente_id)
  );
drop policy if exists saude_vinculos_responde on public.saude_vinculos;
create policy saude_vinculos_responde on public.saude_vinculos
  for update to authenticated
  using ((select auth.uid()) in (medico_id, paciente_id))
  with check ((select auth.uid()) in (medico_id, paciente_id));
revoke all on table public.saude_vinculos from public, anon;
grant select, insert, update on table public.saude_vinculos to authenticated;
grant all on table public.saude_vinculos to service_role;

create or replace function public.guard_saude_vinculo()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then return new; end if;
  if new.medico_id is distinct from old.medico_id
     or new.paciente_id is distinct from old.paciente_id
     or new.solicitado_por is distinct from old.solicitado_por then
    raise exception 'vinculo: participantes nao mudam';
  end if;
  if old.status = 'pendente' then
    if new.status in ('ativo','recusado')
       and (select auth.uid()) = old.solicitado_por then
      raise exception 'vinculo: quem solicitou nao aceita o proprio vinculo';
    end if;
    if new.status = 'cancelado'
       and (select auth.uid()) <> old.solicitado_por then
      raise exception 'vinculo: so quem solicitou cancela';
    end if;
    if new.status not in ('ativo','recusado','cancelado') then
      raise exception 'vinculo: transicao invalida';
    end if;
  elsif old.status = 'ativo' then
    if new.status <> 'desvinculado' then
      raise exception 'vinculo: ativo so desvincula';
    end if;
  else
    raise exception 'vinculo: ja encerrado';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_saude_vinculo() from public, anon;
drop trigger if exists trg_guard_saude_vinculo on public.saude_vinculos;
create trigger trg_guard_saude_vinculo
  before update on public.saude_vinculos
  for each row execute function public.guard_saude_vinculo();

-- ------------------------------------------------------------------
-- 3. Agendamentos / atendimentos
-- ------------------------------------------------------------------
create table if not exists public.saude_agendamentos (
  id uuid primary key default gen_random_uuid(),
  profissional_id uuid not null references public.profiles(id) on delete cascade,
  solicitante_id uuid not null references public.profiles(id) on delete cascade,
  criado_por uuid not null references public.profiles(id) on delete cascade,
  tipo text not null
    check (tipo in ('consulta','sessao','atendimento','orientacao-farmacia','produto-entrega')),
  modalidade text not null
    check (modalidade in ('presencial','online','entrega','retirada')),
  inicio timestamptz not null,
  fim timestamptz not null,
  motivo text not null check (length(trim(motivo)) >= 3),
  status text not null default 'solicitada'
    check (status in ('solicitada','confirmada','recusada','cancelada','concluida')),
  motivo_encerramento text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (profissional_id <> solicitante_id),
  check (criado_por in (profissional_id, solicitante_id)),
  check (fim > inicio),
  check (fim - inicio <= interval '4 hours')
);
alter table public.saude_agendamentos enable row level security;

-- Anti-conflito no banco: mesmo profissional (e mesmo solicitante)
-- não ocupa dois horários sobrepostos de consulta/sessão/atendimento.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'excl_saude_agenda_profissional') then
    alter table public.saude_agendamentos
      add constraint excl_saude_agenda_profissional
      exclude using gist (
        profissional_id with =,
        tstzrange(inicio, fim) with &&
      ) where (status in ('solicitada','confirmada')
               and tipo in ('consulta','sessao','atendimento'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'excl_saude_agenda_solicitante') then
    alter table public.saude_agendamentos
      add constraint excl_saude_agenda_solicitante
      exclude using gist (
        solicitante_id with =,
        tstzrange(inicio, fim) with &&
      ) where (status in ('solicitada','confirmada')
               and tipo in ('consulta','sessao','atendimento'));
  end if;
end $$;

create index if not exists idx_saude_agenda_profissional
  on public.saude_agendamentos (profissional_id, inicio);
create index if not exists idx_saude_agenda_solicitante
  on public.saude_agendamentos (solicitante_id, inicio);

drop policy if exists saude_agenda_le on public.saude_agendamentos;
create policy saude_agenda_le on public.saude_agendamentos
  for select to authenticated
  using ((select auth.uid()) in (profissional_id, solicitante_id) or public.is_admin());
drop policy if exists saude_agenda_cria on public.saude_agendamentos;
create policy saude_agenda_cria on public.saude_agendamentos
  for insert to authenticated
  with check (
    criado_por = (select auth.uid())
    and public.saude_aprovado(profissional_id)
    and (criado_por = profissional_id
         or public.saude_aprovado_visivel(profissional_id))
    and not public.direct_bloqueio_entre(profissional_id, solicitante_id)
    and (tipo not in ('orientacao-farmacia','produto-entrega')
         or public.saude_segmento(profissional_id) = 'Farmácia')
    and (tipo <> 'consulta'
         or public.saude_segmento(profissional_id) <> 'Farmácia')
    and (criado_por <> profissional_id or tipo <> 'consulta'
         or public.saude_vinculo_ativo(profissional_id, solicitante_id))
    and ((criado_por = profissional_id and status = 'confirmada')
         or (criado_por = solicitante_id and status = 'solicitada'))
  );
drop policy if exists saude_agenda_responde on public.saude_agendamentos;
create policy saude_agenda_responde on public.saude_agendamentos
  for update to authenticated
  using ((select auth.uid()) in (profissional_id, solicitante_id))
  with check ((select auth.uid()) in (profissional_id, solicitante_id));
revoke all on table public.saude_agendamentos from public, anon;
grant select, insert, update on table public.saude_agendamentos to authenticated;
grant all on table public.saude_agendamentos to service_role;

create or replace function public.guard_saude_agendamento()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then return new; end if;
  if new.profissional_id is distinct from old.profissional_id
     or new.solicitante_id is distinct from old.solicitante_id
     or new.criado_por is distinct from old.criado_por
     or new.tipo is distinct from old.tipo then
    raise exception 'agenda: participantes e tipo nao mudam';
  end if;
  if old.status in ('recusada','cancelada','concluida') then
    raise exception 'agenda: agendamento ja encerrado';
  end if;
  if new.status = 'confirmada' and old.status = 'solicitada'
     and (select auth.uid()) <> old.profissional_id then
    raise exception 'agenda: so o profissional aceita';
  end if;
  if new.status = 'recusada' then
    if (select auth.uid()) <> old.profissional_id or old.status <> 'solicitada' then
      raise exception 'agenda: so o profissional recusa solicitacao aguardando';
    end if;
    if length(trim(coalesce(new.motivo_encerramento, ''))) < 3 then
      raise exception 'agenda: recusa exige motivo';
    end if;
  end if;
  if new.status = 'cancelada'
     and length(trim(coalesce(new.motivo_encerramento, ''))) < 3 then
    raise exception 'agenda: cancelamento exige motivo';
  end if;
  if new.status = 'concluida' then
    if (select auth.uid()) <> old.profissional_id or old.status <> 'confirmada' then
      raise exception 'agenda: so o profissional conclui atendimento confirmado';
    end if;
  end if;
  if new.status not in (old.status, 'confirmada','recusada','cancelada','concluida') then
    raise exception 'agenda: transicao invalida';
  end if;
  new.atualizado_em := now();
  return new;
end;
$$;
revoke all on function public.guard_saude_agendamento() from public, anon;
drop trigger if exists trg_guard_saude_agendamento on public.saude_agendamentos;
create trigger trg_guard_saude_agendamento
  before update on public.saude_agendamentos
  for each row execute function public.guard_saude_agendamento();

-- ------------------------------------------------------------------
-- 4. Receitas (solicitação/renovação, nada automático)
-- ------------------------------------------------------------------
create table if not exists public.saude_receitas (
  id uuid primary key default gen_random_uuid(),
  medico_id uuid not null references public.profiles(id) on delete cascade,
  paciente_id uuid not null references public.profiles(id) on delete cascade,
  medicamento text not null check (length(trim(medicamento)) >= 3),
  uso text,
  motivo text not null check (length(trim(motivo)) >= 5),
  anexo_anterior_url text,
  status text not null default 'solicitada'
    check (status in ('solicitada','em-analise','precisa-consulta','recusada','pronta')),
  motivo_recusa text,
  avaliacao_registrada boolean not null default false,
  documento_url text,
  assinatura_valida boolean not null default false,
  farmacia_autorizada_id uuid references public.profiles(id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (medico_id <> paciente_id),
  -- Receita "pronta" só com avaliação + documento real + assinatura.
  check (status <> 'pronta'
         or (avaliacao_registrada and assinatura_valida
             and documento_url is not null
             and length(trim(documento_url)) > 0)),
  check (status <> 'recusada'
         or (motivo_recusa is not null and length(trim(motivo_recusa)) >= 3)),
  check (farmacia_autorizada_id is null or status = 'pronta')
);
alter table public.saude_receitas enable row level security;

create unique index if not exists uq_saude_receita_pendente
  on public.saude_receitas (medico_id, paciente_id, lower(trim(medicamento)))
  where status in ('solicitada','em-analise','precisa-consulta');
create index if not exists idx_saude_receitas_medico
  on public.saude_receitas (medico_id, criado_em desc);
create index if not exists idx_saude_receitas_paciente
  on public.saude_receitas (paciente_id, criado_em desc);

-- Só médico, paciente e farmácia expressamente autorizada leem.
-- Admin NÃO lê conteúdo de receita (modera sem dado clínico).
drop policy if exists saude_receitas_le on public.saude_receitas;
create policy saude_receitas_le on public.saude_receitas
  for select to authenticated
  using ((select auth.uid()) in (medico_id, paciente_id)
         or (farmacia_autorizada_id is not null
             and (select auth.uid()) = farmacia_autorizada_id));
drop policy if exists saude_receitas_cria on public.saude_receitas;
create policy saude_receitas_cria on public.saude_receitas
  for insert to authenticated
  with check (
    paciente_id = (select auth.uid())
    and status = 'solicitada'
    and public.saude_eh_medico_aprovado(medico_id)
    and public.saude_vinculo_ativo(medico_id, paciente_id)
    and not public.direct_bloqueio_entre(medico_id, paciente_id)
    and documento_url is null
    and farmacia_autorizada_id is null
  );
drop policy if exists saude_receitas_responde on public.saude_receitas;
create policy saude_receitas_responde on public.saude_receitas
  for update to authenticated
  using ((select auth.uid()) in (medico_id, paciente_id))
  with check ((select auth.uid()) in (medico_id, paciente_id));
revoke all on table public.saude_receitas from public, anon;
grant select, insert, update on table public.saude_receitas to authenticated;
grant all on table public.saude_receitas to service_role;

create or replace function public.guard_saude_receita()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then return new; end if;
  if new.medico_id is distinct from old.medico_id
     or new.paciente_id is distinct from old.paciente_id
     or new.medicamento is distinct from old.medicamento then
    raise exception 'receita: participantes e medicamento nao mudam';
  end if;
  -- Paciente só mexe na autorização da farmácia, com receita pronta.
  if (select auth.uid()) = old.paciente_id then
    if new.status is distinct from old.status
       or new.documento_url is distinct from old.documento_url
       or new.avaliacao_registrada is distinct from old.avaliacao_registrada
       or new.assinatura_valida is distinct from old.assinatura_valida
       or new.motivo_recusa is distinct from old.motivo_recusa then
      raise exception 'receita: paciente so autoriza a farmacia';
    end if;
    if new.farmacia_autorizada_id is not null then
      if old.status <> 'pronta' then
        raise exception 'receita: farmacia so recebe receita pronta autorizada pelo paciente';
      end if;
      if not public.saude_aprovado(new.farmacia_autorizada_id)
         or public.saude_segmento(new.farmacia_autorizada_id) <> 'Farmácia' then
        raise exception 'receita: farmacia autorizada precisa estar aprovada';
      end if;
    end if;
    new.atualizado_em := now();
    return new;
  end if;
  -- Médico responde; não mexe na autorização da farmácia.
  if (select auth.uid()) = old.medico_id then
    if new.farmacia_autorizada_id is distinct from old.farmacia_autorizada_id then
      raise exception 'receita: so o paciente autoriza a farmacia';
    end if;
    if old.status in ('recusada','pronta') then
      raise exception 'receita: solicitacao ja encerrada';
    end if;
    if new.status = 'pronta'
       and not (new.avaliacao_registrada and new.assinatura_valida
                and length(trim(coalesce(new.documento_url, ''))) > 0) then
      raise exception 'receita: pronta so com avaliacao, documento real e assinatura valida';
    end if;
    new.atualizado_em := now();
    return new;
  end if;
  raise exception 'receita: so medico e paciente mexem';
end;
$$;
revoke all on function public.guard_saude_receita() from public, anon;
drop trigger if exists trg_guard_saude_receita on public.saude_receitas;
create trigger trg_guard_saude_receita
  before update on public.saude_receitas
  for each row execute function public.guard_saude_receita();

-- Conferência: tabelas criadas e quantos acessos de saúde aprovados
-- e visíveis existem hoje.
select
  (select count(*) from public.saude_vinculos) as vinculos,
  (select count(*) from public.saude_agendamentos) as agendamentos,
  (select count(*) from public.saude_receitas) as receitas,
  (select count(*) from public.profiles
    where account_type = 'empresarial' and business_status = 'aprovada'
      and visivel_na_rede
      and (business_data->>'segmento') in
          ('Médico','Farmácia','Clínica de Terapias','Terapias','Clínica','Consultório','Saúde')
  ) as saude_aprovada_visivel;
