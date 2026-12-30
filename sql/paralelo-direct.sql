-- =====================================================================
-- ParaLelo — Direct (mensagens diretas entre usuários)
--
-- Onde rodar: SQL Editor do Supabase do ParaLelo, DEPOIS do
-- paralelo-banco-v2-rls.sql (usa public.profiles e public.is_admin()).
-- NÃO rodar no projeto do ERP/EDRAS.
--
-- Garantias:
--   * Idempotente: pode rodar de novo sem erro e sem duplicar.
--   * NÃO apaga dados: nenhum delete/truncate/drop table.
--   * Conversa é sempre entre DOIS usuários do banco (profiles.id =
--     auth.users.id), par normalizado e único: não duplica conversa
--     entre as mesmas duas pessoas.
--   * RLS: só os dois participantes leem a conversa e as mensagens;
--     só participante escreve, como ele mesmo (autor = auth.uid()).
--   * Bloqueio respeitado no banco: se um bloqueou o outro
--     (direct_bloqueios, qualquer direção), não cria conversa nem
--     manda mensagem.
--   * Admin (is_admin) pode apagar mensagem denunciada; ninguém mais
--     apaga mensagem do outro.
-- =====================================================================

create extension if not exists "pgcrypto";

-- Conversas diretas: par normalizado (participante_a < participante_b).
create table if not exists public.direct_conversas (
  id uuid primary key default gen_random_uuid(),
  participante_a uuid not null references public.profiles(id) on delete cascade,
  participante_b uuid not null references public.profiles(id) on delete cascade,
  criada_por uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (participante_a < participante_b),
  unique (participante_a, participante_b)
);

-- Mensagens de texto (anexo/foto fica para lote seguinte, declarado).
create table if not exists public.direct_mensagens (
  id uuid primary key default gen_random_uuid(),
  conversa_id uuid not null references public.direct_conversas(id) on delete cascade,
  autor_id uuid not null references public.profiles(id) on delete cascade,
  texto text not null check (char_length(btrim(texto)) between 1 and 2000),
  lida_em timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists direct_mensagens_conversa_idx
  on public.direct_mensagens (conversa_id, created_at);

-- Bloqueio entre usuários (um bloqueia o outro; vale nos dois sentidos
-- para criar conversa e mandar mensagem).
create table if not exists public.direct_bloqueios (
  bloqueador_id uuid not null references public.profiles(id) on delete cascade,
  bloqueado_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (bloqueador_id <> bloqueado_id),
  primary key (bloqueador_id, bloqueado_id)
);

alter table public.direct_conversas enable row level security;
alter table public.direct_mensagens enable row level security;
alter table public.direct_bloqueios enable row level security;

-- Helpers (security definer para a política não recursar no RLS).
create or replace function public.direct_eh_participante(p_conversa uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.direct_conversas c
    where c.id = p_conversa
      and (select auth.uid()) in (c.participante_a, c.participante_b)
  );
$$;

create or replace function public.direct_bloqueio_entre(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.direct_bloqueios b
    where (b.bloqueador_id = p_a and b.bloqueado_id = p_b)
       or (b.bloqueador_id = p_b and b.bloqueado_id = p_a)
  );
$$;

revoke all on function public.direct_eh_participante(uuid) from public, anon;
revoke all on function public.direct_bloqueio_entre(uuid, uuid) from public, anon;
grant execute on function public.direct_eh_participante(uuid) to authenticated, service_role;
grant execute on function public.direct_bloqueio_entre(uuid, uuid) to authenticated, service_role;

-- Conversas: só participante lê; cria quem participa, sem bloqueio.
drop policy if exists direct_conversas_leitura on public.direct_conversas;
create policy direct_conversas_leitura on public.direct_conversas
  for select to authenticated
  using ((select auth.uid()) in (participante_a, participante_b));

drop policy if exists direct_conversas_criar on public.direct_conversas;
create policy direct_conversas_criar on public.direct_conversas
  for insert to authenticated
  with check (
    (select auth.uid()) in (participante_a, participante_b)
    and criada_por = (select auth.uid())
    and not public.direct_bloqueio_entre(participante_a, participante_b)
  );

drop policy if exists direct_conversas_atualizar on public.direct_conversas;
create policy direct_conversas_atualizar on public.direct_conversas
  for update to authenticated
  using ((select auth.uid()) in (participante_a, participante_b))
  with check ((select auth.uid()) in (participante_a, participante_b));

-- Mensagens: só participante lê; manda só participante como ele mesmo
-- e sem bloqueio com o outro; marcar lida só quem recebeu; apagar só
-- o autor ou o administrador (denúncia resolvida).
drop policy if exists direct_mensagens_leitura on public.direct_mensagens;
create policy direct_mensagens_leitura on public.direct_mensagens
  for select to authenticated
  using (public.direct_eh_participante(conversa_id));

drop policy if exists direct_mensagens_enviar on public.direct_mensagens;
create policy direct_mensagens_enviar on public.direct_mensagens
  for insert to authenticated
  with check (
    autor_id = (select auth.uid())
    and public.direct_eh_participante(conversa_id)
    and not exists (
      select 1 from public.direct_conversas c
      where c.id = conversa_id
        and public.direct_bloqueio_entre(c.participante_a, c.participante_b)
    )
  );

drop policy if exists direct_mensagens_lida on public.direct_mensagens;
create policy direct_mensagens_lida on public.direct_mensagens
  for update to authenticated
  using (
    public.direct_eh_participante(conversa_id)
    and autor_id <> (select auth.uid())
  )
  with check (
    public.direct_eh_participante(conversa_id)
    and autor_id <> (select auth.uid())
  );

drop policy if exists direct_mensagens_apagar on public.direct_mensagens;
create policy direct_mensagens_apagar on public.direct_mensagens
  for delete to authenticated
  using (autor_id = (select auth.uid()) or public.is_admin());

-- Bloqueios: cada um vê/cria/remove só os próprios bloqueios.
drop policy if exists direct_bloqueios_proprios on public.direct_bloqueios;
create policy direct_bloqueios_proprios on public.direct_bloqueios
  for all to authenticated
  using (bloqueador_id = (select auth.uid()))
  with check (bloqueador_id = (select auth.uid()));

-- updated_at da conversa acompanha a última mensagem (lista ordenada).
create or replace function public.direct_tocar_conversa()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.direct_conversas
     set updated_at = new.created_at
   where id = new.conversa_id;
  return new;
end;
$$;

drop trigger if exists direct_mensagens_toca_conversa on public.direct_mensagens;
create trigger direct_mensagens_toca_conversa
  after insert on public.direct_mensagens
  for each row execute function public.direct_tocar_conversa();

-- Grants: anon/public sem nada; authenticated passa pelo RLS acima.
revoke all on table
  public.direct_conversas, public.direct_mensagens, public.direct_bloqueios
from anon, public;
revoke all on table
  public.direct_conversas, public.direct_mensagens, public.direct_bloqueios
from authenticated;
grant select, insert, update, delete on table
  public.direct_conversas, public.direct_mensagens, public.direct_bloqueios
to authenticated;
grant all on table
  public.direct_conversas, public.direct_mensagens, public.direct_bloqueios
to service_role;
