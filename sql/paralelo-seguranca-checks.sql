-- ParaLelo — checks de segurança: RLS/colunas/RPC convite (2026-12-30)
-- Rodar no Supabase do ParaLelo (gkovthtnhnpizmhydwce), depois da ordem
-- 1 a 14 de sql/README.md. Idempotente. Não apaga conta/perfil/post.
-- Fecha leitura ampla de profiles e enumeração anon de convites.
-- Antes: anon lia convites/aceites/revogados; logado lia profiles
-- inteiros (inclusive invisível/contato/business_data).

alter table public.profiles add column if not exists visivel_na_rede boolean not null default false;
alter table public.profiles add column if not exists account_type text not null default 'pessoal';
alter table public.profiles add column if not exists business_status text not null default 'pendente';
alter table public.convites add column if not exists convidador_id uuid;
alter table public.convites_revogados add column if not exists motivo text not null default 'revogado';
alter table public.communities add column if not exists publica boolean not null default true;
alter table public.memberships add column if not exists status text not null default 'ativo';

-- Correção 2026-12-30: saude_vinculos usa medico_id (não
-- profissional_id) e as tabelas de apoio abaixo precisam existir
-- antes das funções, senão o arquivo inteiro volta atrás e some até
-- seg_bloqueio_entre. Criação idempotente, RLS ligada, anon sem acesso.
create table if not exists public.direct_bloqueios (
  bloqueador_id uuid not null references public.profiles(id) on delete cascade,
  bloqueado_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (bloqueador_id <> bloqueado_id),
  primary key (bloqueador_id, bloqueado_id)
);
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
create table if not exists public.amizades (
  solicitante_id uuid not null references public.profiles(id) on delete cascade,
  amigo_id uuid not null references public.profiles(id) on delete cascade,
  criado_em timestamptz not null default now(),
  status text not null default 'aceita',
  primary key (solicitante_id, amigo_id),
  check (solicitante_id <> amigo_id)
);
alter table public.amizades add column if not exists status text not null default 'aceita';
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
alter table public.direct_bloqueios enable row level security;
alter table public.direct_conversas enable row level security;
alter table public.amizades enable row level security;
alter table public.saude_vinculos enable row level security;
revoke all on table public.direct_bloqueios, public.direct_conversas,
  public.amizades, public.saude_vinculos from anon, public;

create or replace function public.seg_bloqueio_entre(p_a uuid, p_b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.direct_bloqueios b
    where (b.bloqueador_id=p_a and b.bloqueado_id=p_b)
       or (b.bloqueador_id=p_b and b.bloqueado_id=p_a));
$$;
create or replace function public.seg_amizade_aceita(p_a uuid, p_b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.amizades a where a.status='aceita'
    and ((a.solicitante_id=p_a and a.amigo_id=p_b) or (a.solicitante_id=p_b and a.amigo_id=p_a)));
$$;
create or replace function public.seg_pode_ver_perfil(p_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles p where p.id=p_id and not exists(select 1 from public.admins a where a.user_id=p.id) and (
    p.id=(select auth.uid()) or public.is_admin() or (
      not public.seg_bloqueio_entre((select auth.uid()),p.id) and (
        (p.visivel_na_rede and (coalesce(p.account_type,'pessoal')<>'empresarial' or p.business_status='aprovada'))
        or public.seg_amizade_aceita((select auth.uid()),p.id)
        or exists(select 1 from public.direct_conversas d where (d.participante_a=(select auth.uid()) and d.participante_b=p.id) or (d.participante_b=(select auth.uid()) and d.participante_a=p.id))
        or exists(select 1 from public.saude_vinculos v where v.status='ativo' and ((v.paciente_id=(select auth.uid()) and v.medico_id=p.id) or (v.medico_id=(select auth.uid()) and v.paciente_id=p.id)))
        or exists(select 1 from public.memberships m1 join public.memberships m2 on m2.community_id=m1.community_id
                  where m1.user_id=(select auth.uid()) and m1.status='ativo' and m2.user_id=p.id and m2.status='ativo')
      )
    )
  ));
$$;
revoke all on function public.seg_bloqueio_entre(uuid,uuid), public.seg_amizade_aceita(uuid,uuid), public.seg_pode_ver_perfil(uuid) from public, anon;
grant execute on function public.seg_bloqueio_entre(uuid,uuid), public.seg_amizade_aceita(uuid,uuid), public.seg_pode_ver_perfil(uuid) to authenticated, service_role;

-- Colunas seguras para leitura autenticada; sensível só RPC dono/Admin.
revoke select on table public.profiles from anon, authenticated, public;
grant select (id,name,handle,bio,avatar_url,created_at,account_type,business_status,visivel_na_rede,mentor,mentor_area)
  on table public.profiles to authenticated;
grant insert, update, delete on table public.profiles to authenticated;
grant all on table public.profiles to service_role;
alter table public.profiles enable row level security;
drop policy if exists profiles_leitura_autenticados on public.profiles;
drop policy if exists profiles_leitura_segura on public.profiles;
create policy profiles_leitura_segura on public.profiles for select to authenticated
  using (public.seg_pode_ver_perfil(id));

create or replace function public.meu_perfil()
returns setof public.profiles language sql stable security definer set search_path = '' as $$
  select * from public.profiles where id=(select auth.uid());
$$;
create or replace function public.empresas_para_validacao()
returns setof public.profiles language sql stable security definer set search_path = '' as $$
  select * from public.profiles p where public.is_admin() and p.account_type='empresarial' and not exists(select 1 from public.admins a where a.user_id=p.id) order by p.created_at asc;
$$;
create or replace function public.admin_perfis_resumo()
returns table(id uuid,name text,handle text,account_type text,business_status text,visivel_na_rede boolean,created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id,p.name,p.handle,p.account_type,p.business_status,p.visivel_na_rede,p.created_at
  from public.profiles p where public.is_admin() and not exists(select 1 from public.admins a where a.user_id=p.id) order by p.created_at asc limit 500;
$$;
create or replace function public.admin_aceites_convite()
returns table(convidado_usuario text,convidado_nome text)
language sql stable security definer set search_path = '' as $$
  select a.convidado_usuario,a.convidado_nome from public.aceites_convite a where public.is_admin() limit 1000;
$$;
create or replace function public.buscar_empresas_aprovadas()
returns table(id uuid,name text,handle text,bio text,avatar_url text,account_type text,business_data jsonb,business_status text)
language sql stable security definer set search_path = '' as $$
  select p.id,p.name,p.handle,p.bio,p.avatar_url,p.account_type,p.business_data,p.business_status
  from public.profiles p
  where (select auth.uid()) is not null and not exists(select 1 from public.admins a where a.user_id=p.id) and p.account_type='empresarial'
    and p.business_status='aprovada' and p.visivel_na_rede
    and not public.seg_bloqueio_entre((select auth.uid()),p.id)
  order by p.name asc limit 100;
$$;
revoke all on function public.meu_perfil(), public.empresas_para_validacao(), public.admin_perfis_resumo(), public.admin_aceites_convite(), public.buscar_empresas_aprovadas() from public, anon;
grant execute on function public.meu_perfil(), public.empresas_para_validacao(), public.admin_perfis_resumo(), public.admin_aceites_convite(), public.buscar_empresas_aprovadas() to authenticated, service_role;

-- Momentos/comunidades/membros/fóruns/mural: sem vazamento amplo.
alter table public.momentos enable row level security;
drop policy if exists momentos_leitura_autenticados on public.momentos;
drop policy if exists momentos_leitura_segura on public.momentos;
create policy momentos_leitura_segura on public.momentos for select to authenticated
  using (author_id=(select auth.uid()) or public.is_admin() or (expires_at>now() and public.seg_pode_ver_perfil(author_id)));
alter table public.convites add column if not exists convidador_id uuid;
alter table public.convites_revogados add column if not exists motivo text not null default 'revogado';
alter table public.communities enable row level security;
drop policy if exists communities_leitura_autenticados on public.communities;
drop policy if exists communities_leitura_segura on public.communities;
create policy communities_leitura_segura on public.communities for select to authenticated
  using (publica or created_by=(select auth.uid()) or public.is_admin() or exists(
    select 1 from public.memberships m where m.community_id=communities.id and m.user_id=(select auth.uid()) and m.status='ativo'));
alter table public.memberships enable row level security;
drop policy if exists memberships_leitura_autenticados on public.memberships;
drop policy if exists memberships_leitura_segura on public.memberships;
create policy memberships_leitura_segura on public.memberships for select to authenticated
  using (user_id=(select auth.uid()) or public.is_admin() or exists(
    select 1 from public.communities c where c.id=memberships.community_id and (c.publica or c.created_by=(select auth.uid()))));
alter table public.forum_topics enable row level security;
drop policy if exists topics_leitura_autenticados on public.forum_topics;
drop policy if exists topics_leitura_segura on public.forum_topics;
create policy topics_leitura_segura on public.forum_topics for select to authenticated
  using (author_id=(select auth.uid()) or public.is_admin() or public.seg_pode_ver_perfil(author_id));
alter table public.forum_replies enable row level security;
drop policy if exists replies_leitura_autenticados on public.forum_replies;
drop policy if exists replies_leitura_segura on public.forum_replies;
create policy replies_leitura_segura on public.forum_replies for select to authenticated
  using (author_id=(select auth.uid()) or public.is_admin() or public.seg_pode_ver_perfil(author_id));
do $$ begin
  if to_regclass('public.forum_mural') is not null then
    execute 'alter table public.forum_mural enable row level security';
    execute 'drop policy if exists mural_leitura_autenticados on public.forum_mural';
    execute 'drop policy if exists mural_leitura_segura on public.forum_mural';
    execute 'create policy mural_leitura_segura on public.forum_mural for select to authenticated using (author_id=(select auth.uid()) or public.is_admin() or public.seg_pode_ver_perfil(author_id))';
  end if;
end $$;
revoke all on table public.momentos, public.communities, public.memberships, public.forum_topics, public.forum_replies from anon, public;
grant select, insert, update, delete on table public.momentos, public.communities, public.memberships, public.forum_topics, public.forum_replies to authenticated;

-- Convites por RPC por hash: anon não enumera tabelas.
create or replace function public.convite_estado_hash(p_hash text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'convite', (select to_jsonb(c) from (select token_hash,convidador_nome,convidador_usuario,convidador_id,apresentacao,expira_em,criado_em from public.convites where token_hash=p_hash limit 1) c),
    'aceites', coalesce((select jsonb_agg(to_jsonb(a)) from (select token_hash,convidado_nome,convidado_usuario,criado_em from public.aceites_convite where token_hash=p_hash limit 100) a),'[]'::jsonb),
    'revogado', exists(select 1 from public.convites_revogados where token_hash=p_hash),
    'recusa', (select to_jsonb(r) from (select token_hash,recusado_em from public.recusas_convite where token_hash=p_hash limit 1) r)
  ) where p_hash ~ '^[0-9a-f]{64}$';
$$;
create or replace function public.convite_registrar(p_hash text,p_nome text,p_usuario text,p_apresentacao text,p_expira timestamptz)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or p_hash !~ '^[0-9a-f]{64}$' then return false; end if;
  insert into public.convites(token_hash,convidador_nome,convidador_usuario,convidador_id,apresentacao,expira_em)
  values(p_hash,left(p_nome,120),left(lower(p_usuario),160),(select auth.uid()),left(p_apresentacao,200),p_expira)
  on conflict (token_hash) do nothing;
  return exists(select 1 from public.convites where token_hash=p_hash and convidador_id=(select auth.uid()));
end $$;
create or replace function public.convite_registrar_aceite(p_hash text,p_nome text,p_usuario text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_hash !~ '^[0-9a-f]{64}$' or length(trim(p_nome))<1 or length(trim(p_usuario))<1 then return false; end if;
  if exists(select 1 from public.aceites_convite where token_hash=p_hash and lower(convidado_usuario)=lower(trim(p_usuario))) then return true; end if;
  if not exists(select 1 from public.convites where token_hash=p_hash and expira_em>now()) then return false; end if;
  if exists(select 1 from public.convites_revogados where token_hash=p_hash) then return false; end if;
  if exists(select 1 from public.recusas_convite where token_hash=p_hash) then return false; end if;
  insert into public.aceites_convite(token_hash,convidado_nome,convidado_usuario)
  values(p_hash,left(trim(p_nome),120),left(trim(p_usuario),160)) on conflict do nothing;
  return exists(select 1 from public.aceites_convite where token_hash=p_hash and lower(convidado_usuario)=lower(trim(p_usuario)));
end $$;
create or replace function public.convite_registrar_recusa(p_hash text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if exists(select 1 from public.aceites_convite where token_hash=p_hash) then return false; end if;
  if not exists(select 1 from public.convites where token_hash=p_hash and expira_em>now()) then return false; end if;
  insert into public.recusas_convite(token_hash) values(p_hash) on conflict (token_hash) do nothing;
  return exists(select 1 from public.recusas_convite where token_hash=p_hash);
end $$;
create or replace function public.convite_cancelar_hash(p_hash text,p_motivo text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if exists(select 1 from public.aceites_convite where token_hash=p_hash) then return false; end if;
  if not exists(select 1 from public.convites where token_hash=p_hash) then return false; end if;
  -- Revogação manual só dono/Admin; expirado-automatico só se vencido.
  if p_motivo='revogado' and not (public.is_admin() or exists(select 1 from public.convites where token_hash=p_hash and convidador_id=(select auth.uid()))) then return false; end if;
  if p_motivo='expirado-automatico' and not exists(select 1 from public.convites where token_hash=p_hash and expira_em<=now()) then return false; end if;
  insert into public.convites_revogados(token_hash,motivo) values(p_hash,case when p_motivo='expirado-automatico' then p_motivo else 'revogado' end)
  on conflict (token_hash) do nothing;
  return exists(select 1 from public.convites_revogados where token_hash=p_hash);
end $$;
create or replace function public.convites_do_convidador()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'convites', coalesce((select jsonb_agg(to_jsonb(c)) from (select token_hash,convidador_usuario,convidador_id,expira_em from public.convites where convidador_id=(select auth.uid()) or lower(convidador_usuario)=lower(coalesce((select email from auth.users where id=(select auth.uid())),'')) limit 1000) c),'[]'::jsonb),
    'aceites', coalesce((select jsonb_agg(to_jsonb(a)) from (select a.token_hash,a.convidado_nome,a.convidado_usuario,a.criado_em from public.aceites_convite a join public.convites c on c.token_hash=a.token_hash where c.convidador_id=(select auth.uid()) or lower(c.convidador_usuario)=lower(coalesce((select email from auth.users where id=(select auth.uid())),'')) limit 1000) a),'[]'::jsonb),
    'revogados', coalesce((select jsonb_agg(to_jsonb(r)) from (select r.token_hash,r.revogado_em,r.motivo from public.convites_revogados r join public.convites c on c.token_hash=r.token_hash where c.convidador_id=(select auth.uid()) or lower(c.convidador_usuario)=lower(coalesce((select email from auth.users where id=(select auth.uid())),'')) limit 1000) r),'[]'::jsonb),
    'recusas', coalesce((select jsonb_agg(to_jsonb(r)) from (select r.token_hash,r.recusado_em from public.recusas_convite r join public.convites c on c.token_hash=r.token_hash where c.convidador_id=(select auth.uid()) or lower(c.convidador_usuario)=lower(coalesce((select email from auth.users where id=(select auth.uid())),'')) limit 1000) r),'[]'::jsonb)
  ) where (select auth.uid()) is not null;
$$;
create or replace function public.convites_estados_hashes(p_hashes text[])
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'convites', coalesce((select jsonb_agg(to_jsonb(c)) from (select token_hash,expira_em from public.convites where token_hash=any(p_hashes) limit 1000) c),'[]'::jsonb),
    'aceites', coalesce((select jsonb_agg(to_jsonb(a)) from (select token_hash,convidado_nome,convidado_usuario,criado_em from public.aceites_convite where token_hash=any(p_hashes) limit 1000) a),'[]'::jsonb),
    'revogados', coalesce((select jsonb_agg(to_jsonb(r)) from (select token_hash,revogado_em,motivo from public.convites_revogados where token_hash=any(p_hashes) limit 1000) r),'[]'::jsonb),
    'recusas', coalesce((select jsonb_agg(to_jsonb(r)) from (select token_hash,recusado_em from public.recusas_convite where token_hash=any(p_hashes) limit 1000) r),'[]'::jsonb)
  ) where (select auth.uid()) is not null and coalesce(array_length(p_hashes,1),0)<=200;
$$;
revoke all on function public.convite_estado_hash(text), public.convite_registrar_aceite(text,text,text), public.convite_registrar_recusa(text), public.convite_cancelar_hash(text,text) from public;
grant execute on function public.convite_estado_hash(text), public.convite_registrar_aceite(text,text,text), public.convite_registrar_recusa(text), public.convite_cancelar_hash(text,text) to anon, authenticated, service_role;
revoke all on function public.convite_registrar(text,text,text,text,timestamptz), public.convites_do_convidador(), public.convites_estados_hashes(text[]) from public, anon;
grant execute on function public.convite_registrar(text,text,text,text,timestamptz), public.convites_do_convidador(), public.convites_estados_hashes(text[]) to authenticated, service_role;

revoke all on table public.convites, public.aceites_convite, public.convites_revogados, public.recusas_convite from anon, authenticated, public;
grant all on table public.convites, public.aceites_convite, public.convites_revogados, public.recusas_convite to service_role;
revoke all on table public.admins from anon, public;
do $$ begin
  if to_regclass('public.moderacao_midia') is not null then
    execute 'revoke all on table public.moderacao_midia from anon, public';
  end if;
end $$;

-- Auditoria: função de registro sem conteúdo, só ator autenticado.
create or replace function public.registrar_auditoria_seguranca(p_acao text,p_alvo_tipo text default null,p_alvo_id text default null)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or char_length(trim(p_acao))<3 then return false; end if;
  insert into public.auditoria_seguranca(ator_id,acao,alvo_tipo,alvo_id)
  values((select auth.uid()),left(trim(p_acao),80),left(p_alvo_tipo,40),left(p_alvo_id,120));
  return true;
exception when undefined_table then return false;
end $$;
revoke all on function public.registrar_auditoria_seguranca(text,text,text) from public, anon;
grant execute on function public.registrar_auditoria_seguranca(text,text,text) to authenticated, service_role;

select 'security-checks-ok' as resultado,
  (select count(*) from pg_policies where schemaname='public' and policyname like '%segura%') as politicas_seguras;
