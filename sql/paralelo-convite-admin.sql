-- ============================================================
-- ParaLelo — ordem 22: convite oficial do Admin no banco
-- Projeto: Supabase do ParaLelo (gkovthtnhnpizmhydwce). NUNCA no
-- ERP/EDRAS. Idempotente: pode rodar de novo inteiro. Não apaga
-- convite, aceite, recusa, revogação nem usuário.
--
-- O que faz (Leandro, 31/12/2026: "arruma convite do ADM, tá
-- faltando e deve deixar eu convidar quem eu quiser"):
--  - Admin convida sem limite de pendentes; validade continua 12h;
--    convidado cria usuário comum, nunca Admin.
--  - Lista oficial gravada no banco com estado real (pendente,
--    aceito, recusado, expirado, revogado): sobrevive a F5 e
--    aparece em outro aparelho, com copiar/compartilhar de novo.
--  - Para recuperar o link em outro aparelho, o token oficial fica
--    em convites_admin_links, tabela FECHADA (sem grant para anon,
--    authenticated ou public), lida só por RPC que exige
--    is_admin(). Convite de usuário comum continua só com hash.
--  - Revogar pelo Admin grava no banco; aceito não revoga.
-- Rodar depois das ordens 20 e 21. Se rerodar 13/15/18/20 depois,
-- rerode 21 e este 22 em seguida.
-- ============================================================

-- ---------- 1) Pré-requisitos idempotentes ----------
create table if not exists public.admins (
  user_id uuid primary key,
  email text,
  criado_em timestamptz not null default now()
);
create table if not exists public.convites (
  token_hash text primary key,
  convidador_nome text not null,
  convidador_usuario text not null,
  apresentacao text not null default '',
  expira_em timestamptz not null,
  criado_em timestamptz not null default now()
);
alter table public.convites add column if not exists convidador_id uuid;
alter table public.convites add column if not exists oficial boolean not null default false;
alter table public.convites add column if not exists codigo text;
create table if not exists public.aceites_convite (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null,
  convidado_nome text not null,
  convidado_usuario text not null,
  criado_em timestamptz not null default now()
);
create table if not exists public.recusas_convite (
  token_hash text primary key,
  recusado_em timestamptz not null default now()
);
create table if not exists public.convites_revogados (
  token_hash text primary key,
  revogado_em timestamptz not null default now(),
  motivo text
);
alter table public.convites_revogados add column if not exists motivo text;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.admins a where a.user_id = (select auth.uid())
  );
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated, service_role;

-- ---------- 2) Token oficial guardado fechado, só Admin lê ----------
create table if not exists public.convites_admin_links (
  token_hash text primary key references public.convites(token_hash) on delete cascade,
  token text not null,
  criado_por uuid,
  criado_em timestamptz not null default now()
);
alter table public.convites_admin_links enable row level security;
revoke all on table public.convites_admin_links from anon, authenticated, public;
grant all on table public.convites_admin_links to service_role;

-- ---------- 3) Registrar convite oficial (só Admin) ----------
create or replace function public.convite_oficial_registrar(
  p_hash text, p_token text, p_nome text, p_usuario text,
  p_apresentacao text, p_expira timestamptz, p_codigo text
)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then return false; end if;
  if p_hash !~ '^[0-9a-f]{64}$' or p_token not like 'cv2.%' then return false; end if;
  -- O hash tem que ser do token: ninguém registra link de outro.
  if encode(sha256(convert_to(p_token, 'UTF8')), 'hex') <> p_hash then return false; end if;
  -- Validade de 12h (folga de relógio de 5 minutos), nunca eterno.
  if p_expira <= now() or p_expira > now() + interval '12 hours 5 minutes' then return false; end if;
  insert into public.convites(
    token_hash, convidador_nome, convidador_usuario, convidador_id,
    apresentacao, expira_em, oficial, codigo
  ) values (
    p_hash, 'ParaLelo · Admin', left(lower(coalesce(p_usuario, '')), 160),
    (select auth.uid()), left(coalesce(p_apresentacao, ''), 200), p_expira,
    true, left(coalesce(p_codigo, ''), 64)
  )
  on conflict (token_hash) do update
    set oficial = true,
        codigo = coalesce(excluded.codigo, public.convites.codigo),
        apresentacao = excluded.apresentacao,
        convidador_id = coalesce(public.convites.convidador_id, excluded.convidador_id);
  insert into public.convites_admin_links(token_hash, token, criado_por)
  values (p_hash, p_token, (select auth.uid()))
  on conflict (token_hash) do update set token = excluded.token;
  return exists (
    select 1 from public.convites c
    join public.convites_admin_links l on l.token_hash = c.token_hash
    where c.token_hash = p_hash and c.oficial
  );
end $$;

-- ---------- 4) Lista oficial com estado real (só Admin) ----------
create or replace function public.admin_convites_oficiais()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(linha order by linha.criado_em desc), '[]'::jsonb)
  from (
    select
      c.token_hash,
      l.token,
      c.codigo,
      c.apresentacao,
      c.criado_em,
      c.expira_em,
      case
        when a.token_hash is not null then 'aceito'
        when r.token_hash is not null then 'recusado'
        when v.token_hash is not null and coalesce(v.motivo, 'revogado') <> 'expirado-automatico' then 'revogado'
        when c.expira_em <= now() then 'expirado'
        when v.token_hash is not null then 'expirado'
        else 'pendente'
      end as estado,
      a.convidado_nome,
      a.convidado_usuario,
      coalesce(a.criado_em, r.recusado_em, v.revogado_em) as estado_em
    from public.convites c
    left join public.convites_admin_links l on l.token_hash = c.token_hash
    left join lateral (
      select token_hash, convidado_nome, convidado_usuario, criado_em
      from public.aceites_convite
      where token_hash = c.token_hash
      order by criado_em asc limit 1
    ) a on true
    left join public.recusas_convite r on r.token_hash = c.token_hash
    left join public.convites_revogados v on v.token_hash = c.token_hash
    where public.is_admin()
      and (
        c.oficial
        or c.convidador_nome = 'ParaLelo · Admin'
        or c.convidador_id in (select user_id from public.admins)
      )
    order by c.criado_em desc
    limit 500
  ) linha;
$$;

-- ---------- 5) Revogar convite oficial (só Admin, aceito não) ----------
create or replace function public.admin_revogar_convite_oficial(p_hash text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then return false; end if;
  if p_hash !~ '^[0-9a-f]{64}$' then return false; end if;
  if not exists (
    select 1 from public.convites c
    where c.token_hash = p_hash
      and (c.oficial or c.convidador_nome = 'ParaLelo · Admin'
           or c.convidador_id in (select user_id from public.admins))
  ) then return false; end if;
  if exists (select 1 from public.aceites_convite where token_hash = p_hash) then
    return false;
  end if;
  if exists (select 1 from public.recusas_convite where token_hash = p_hash) then
    return true; -- já encerrado por recusa
  end if;
  insert into public.convites_revogados(token_hash, motivo)
  values (p_hash, 'revogado')
  on conflict (token_hash) do nothing;
  return exists (select 1 from public.convites_revogados where token_hash = p_hash);
end $$;

revoke all on function
  public.convite_oficial_registrar(text, text, text, text, text, timestamptz, text),
  public.admin_convites_oficiais(),
  public.admin_revogar_convite_oficial(text)
from public, anon;
grant execute on function
  public.convite_oficial_registrar(text, text, text, text, text, timestamptz, text),
  public.admin_convites_oficiais(),
  public.admin_revogar_convite_oficial(text)
to authenticated, service_role;

notify pgrst, 'reload schema';

-- ---------- 6) Conferência (sem conteúdo, sem nome forçado) ----------
select
  to_regprocedure('public.convite_oficial_registrar(text,text,text,text,text,timestamptz,text)') is not null as registrar_existe,
  to_regprocedure('public.admin_convites_oficiais()') is not null as lista_existe,
  to_regprocedure('public.admin_revogar_convite_oficial(text)') is not null as revogar_existe,
  not has_table_privilege('anon', 'public.convites_admin_links', 'select') as anon_sem_token,
  not has_table_privilege('authenticated', 'public.convites_admin_links', 'select') as comum_sem_token,
  (select count(*) from public.convites where oficial) as convites_oficiais,
  (select count(*) from public.convites_admin_links) as links_oficiais_guardados;
