-- ParaLelo — ordem 28: link por e-mail do Admin abre @leandro + Área Admin
-- Projeto: Supabase do ParaLelo (gkovthtnhnpizmhydwce). NUNCA rodar
-- no ERP ou no EDRAS. Idempotente; rodar INTEIRO depois da ordem 27.
-- Defeito 01/01/2027: SQL 24-27 rodados, link de e-mail Admin 2012
-- caiu em completar cadastro. Causas: app anulava o perfil do Admin
-- na volta e nunca chamava admin_garantir_perfil_leandro; além disso
-- Facebook e link por e-mail podem ser identidades Auth distintas do
-- mesmo e-mail verificado, e public.admins guarda UUID.
-- Esta ordem reconcilia somente o e-mail Admin exato e confirmado no
-- banco. Não concede Admin por nome/@, não apaga histórico e não toma
-- @leandro de pessoa real com outro e-mail.

begin;

create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on table public.admins from public, anon, authenticated;
grant select, insert, update, delete on table public.admins to service_role;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admins a where a.user_id = (select auth.uid())
  );
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;

-- Garante perfil @leandro para um UUID Admin já confirmado.
-- Órfão sem login ou identidade antiga do mesmo e-mail Admin verificado:
-- o @ antigo vira arquivo invisível, linha e histórico permanecem.
-- Pessoa real com outro e-mail dona do @: recusa.
create or replace function public.admin_garantir_perfil_leandro_para(p_admin uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dono uuid;
  v_dono_email text;
  v_dono_confirmado timestamptz;
  v_nome text;
begin
  if p_admin is null or not exists (
    select 1 from public.admins a where a.user_id = p_admin
  ) then
    raise exception 'perfil @leandro so para administrador confirmado'
      using errcode = '42501';
  end if;

  select p.id, lower(coalesce(u.email, '')), u.email_confirmed_at
    into v_dono, v_dono_email, v_dono_confirmado
  from public.profiles p
  left join auth.users u on u.id = p.id
  where lower(replace(coalesce(p.handle, ''), '@', '')) = 'leandro'
    and p.id <> p_admin
  limit 1;

  if v_dono is not null then
    if v_dono_email <> '' and not (
      v_dono_email = 'leandrocanuto2012@gmail.com'
      and v_dono_confirmado is not null
    ) then
      raise exception '@leandro pertence a uma conta real com login; nao foi tomado'
        using errcode = '23505';
    end if;
    update public.profiles
    set handle = '@leandro-arquivo-' || left(replace(v_dono::text, '-', ''), 8),
        visivel_na_rede = false
    where id = v_dono;
  end if;

  select coalesce(nullif(trim(p.name), ''), 'Leandro') into v_nome
  from public.profiles p where p.id = p_admin;

  insert into public.profiles (id, name, handle, account_type, visivel_na_rede)
  values (p_admin, coalesce(v_nome, 'Leandro'), '@leandro', 'pessoal', true)
  on conflict (id) do update
    set name = coalesce(nullif(trim(public.profiles.name), ''), excluded.name),
        handle = '@leandro',
        account_type = 'pessoal',
        visivel_na_rede = true;

  return jsonb_build_object(
    'ok', true,
    'id', p_admin,
    'handle', '@leandro',
    'handle_anterior_arquivado', v_dono is not null
  );
end;
$$;
revoke all on function public.admin_garantir_perfil_leandro_para(uuid)
  from public, anon, authenticated;
grant execute on function public.admin_garantir_perfil_leandro_para(uuid)
  to service_role;

-- RPC chamada na volta do login: só a sessão cujo auth.users tem o
-- e-mail Admin exato e confirmado entra em admins e ganha @leandro.
create or replace function public.admin_garantir_acesso_email_verificado()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text;
  v_confirmado timestamptz;
begin
  if v_uid is null then
    raise exception 'entre na conta para confirmar o acesso'
      using errcode = '42501';
  end if;
  select lower(coalesce(u.email, '')), u.email_confirmed_at
    into v_email, v_confirmado
  from auth.users u where u.id = v_uid;
  if v_email <> 'leandrocanuto2012@gmail.com' or v_confirmado is null then
    return jsonb_build_object('ok', false, 'admin', false);
  end if;
  insert into public.admins (user_id) values (v_uid)
  on conflict (user_id) do nothing;
  perform public.admin_garantir_perfil_leandro_para(v_uid);
  return jsonb_build_object('ok', true, 'admin', true, 'handle', '@leandro');
end;
$$;
revoke all on function public.admin_garantir_acesso_email_verificado()
  from public, anon;
grant execute on function public.admin_garantir_acesso_email_verificado()
  to authenticated, service_role;

-- RPC da ordem 25 passa a usar a reconciliação segura acima.
create or replace function public.admin_garantir_perfil_leandro()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not public.is_admin() then
    -- Identidade nova do mesmo e-mail verificado se reconcilia aqui;
    -- qualquer outro login continua recusado.
    return public.admin_garantir_acesso_email_verificado();
  end if;
  return public.admin_garantir_perfil_leandro_para(v_uid);
end;
$$;
revoke all on function public.admin_garantir_perfil_leandro()
  from public, anon;
grant execute on function public.admin_garantir_perfil_leandro()
  to authenticated, service_role;

-- Reconciliação imediata ao rodar: todas as identidades confirmadas
-- do e-mail Admin entram em admins; o perfil @leandro fica no Admin
-- já existente quando houver, senão na identidade confirmada mais antiga.
insert into public.admins (user_id)
select u.id
from auth.users u
where lower(coalesce(u.email, '')) = 'leandrocanuto2012@gmail.com'
  and u.email_confirmed_at is not null
on conflict (user_id) do nothing;

do $$
declare
  v_canonico uuid;
begin
  select u.id into v_canonico
  from auth.users u
  join public.admins a on a.user_id = u.id
  where lower(coalesce(u.email, '')) = 'leandrocanuto2012@gmail.com'
    and u.email_confirmed_at is not null
  order by
    exists (
      select 1 from public.profiles p
      where p.id = u.id
        and lower(replace(coalesce(p.handle, ''), '@', '')) = 'leandro'
    ) desc,
    u.created_at asc
  limit 1;
  if v_canonico is not null then
    perform public.admin_garantir_perfil_leandro_para(v_canonico);
  end if;
end $$;

commit;

notify pgrst, 'reload schema';

-- Conferência sem expor contato: funções existem, identidades Admin
-- confirmadas em admins e exatamente um perfil @leandro quando há login.
select
  to_regprocedure('public.admin_garantir_acesso_email_verificado()') is not null
    as rpc_email_admin_existe,
  to_regprocedure('public.admin_garantir_perfil_leandro()') is not null
    as rpc_perfil_leandro_existe,
  (select count(*)
   from auth.users u
   join public.admins a on a.user_id = u.id
   where lower(coalesce(u.email, '')) = 'leandrocanuto2012@gmail.com'
     and u.email_confirmed_at is not null)
    as identidades_admin_confirmadas,
  (select count(*) from public.profiles
   where lower(replace(coalesce(handle, ''), '@', '')) = 'leandro')
    as perfis_leandro;
