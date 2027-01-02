-- ParaLelo — ordem 30: acesso, cadastro empresarial, comunidade e @
-- Projeto Supabase ParaLelo gkovthtnhnpizmhydwce. Idempotente; rodar
-- INTEIRO depois da ordem 29. Auditoria 01/01/2027: empresa podia se
-- aprovar mudando account_type, comunidade privada aceitava membro
-- ativo direto, @ reservado/formato só no cliente e menção não
-- resolvia handle gravado com @.

begin;

-- Empresa: nasce pendente; trocar tipo ou editar dado crítico volta
-- pendente; só Admin muda status/validação.
create or replace function public.guard_business_validation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if current_user = 'service_role' or public.is_admin() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if coalesce(new.account_type, 'pessoal') = 'empresarial' then
      new.business_status := 'pendente';
    elsif new.business_status = 'aprovada' then
      raise exception 'validacao: perfil pessoal nao nasce empresa aprovada'
        using errcode = '42501';
    end if;
    return new;
  end if;
  if new.business_status is distinct from old.business_status
     or new.business_validation is distinct from old.business_validation then
    raise exception 'validacao: so o administrador muda o status da conta empresarial'
      using errcode = '42501';
  end if;
  if coalesce(new.account_type, 'pessoal') = 'empresarial'
     and (coalesce(old.account_type, 'pessoal') <> 'empresarial'
       or new.business_data is distinct from old.business_data) then
    new.business_status := 'pendente';
    new.business_validation := jsonb_build_object(
      'status', 'pendente',
      'solicitadoEm', floor(extract(epoch from clock_timestamp()) * 1000)
    );
  end if;
  return new;
end;
$$;
drop trigger if exists trg_profiles_guard_business on public.profiles;
create trigger trg_profiles_guard_business
before insert or update on public.profiles
for each row execute function public.guard_business_validation();

-- @: formato único e reservados no banco. @leandro só Admin confirmado.
create or replace function public.guard_handle_perfil()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_handle text := lower(regexp_replace(coalesce(new.handle, ''), '^@', ''));
begin
  if new.handle is null or trim(new.handle) = '' then
    return new;
  end if;
  if v_handle !~ '^[a-z0-9][a-z0-9_.-]{1,28}[a-z0-9]$' then
    raise exception 'usuario invalido: use letras, numeros, ponto, traco ou underline'
      using errcode = '23514';
  end if;
  new.handle := '@' || v_handle;
  if v_handle in ('admin', 'administrador', 'paralelo', 'paralelo1', 'suporte', 'oficial')
     and current_user <> 'service_role' then
    raise exception 'usuario reservado do ParaLelo' using errcode = '23505';
  end if;
  if v_handle = 'leandro'
     and current_user <> 'service_role'
     and not exists (select 1 from public.admins a where a.user_id = new.id) then
    raise exception '@leandro pertence ao administrador' using errcode = '23505';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_guard_handle_perfil on public.profiles;
create trigger trg_guard_handle_perfil
before insert or update of handle on public.profiles
for each row execute function public.guard_handle_perfil();

-- Comunidade: pública entra ativo; privada nasce pendente; aprovar
-- só dono da comunidade ou Admin; ninguém troca user/community.
do $$
begin
  if to_regclass('public.memberships') is not null
     and exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'memberships'
                   and column_name = 'status') then
    execute $fn$
      create or replace function public.guard_membership()
      returns trigger
      language plpgsql
      security definer
      set search_path = ''
      as $body$
      declare
        v_publica boolean;
        v_dono uuid;
        v_uid uuid := (select auth.uid());
      begin
        if current_user = 'service_role' or public.is_admin() then
          return new;
        end if;
        select c.publica, c.created_by into v_publica, v_dono
        from public.communities c where c.id = new.community_id;
        if tg_op = 'INSERT' then
          if new.user_id <> v_uid then
            raise exception 'membership so para voce' using errcode = '42501';
          end if;
          if not coalesce(v_publica, false) and v_dono <> v_uid then
            new.status := 'pendente';
          elsif coalesce(new.status, 'ativo') not in ('ativo', 'pendente') then
            raise exception 'status de comunidade invalido' using errcode = '23514';
          end if;
          return new;
        end if;
        if new.community_id is distinct from old.community_id
           or new.user_id is distinct from old.user_id then
          raise exception 'membership nao troca comunidade nem pessoa'
            using errcode = '42501';
        end if;
        if new.status is distinct from old.status and v_dono <> v_uid then
          raise exception 'so o dono da comunidade aprova membro'
            using errcode = '42501';
        end if;
        return new;
      end;
      $body$
    $fn$;
    execute 'drop trigger if exists trg_guard_membership on public.memberships';
    execute 'create trigger trg_guard_membership before insert or update on public.memberships '
      'for each row execute function public.guard_membership()';
  end if;
end $$;

-- Menção resolve handle com ou sem @ dos dois lados, respeitando bloqueio.
create or replace function public.perfil_por_handle(p_handle text)
returns table (id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id
  from public.profiles p
  where lower(regexp_replace(coalesce(p.handle, ''), '^@', ''))
      = lower(regexp_replace(coalesce(p_handle, ''), '^@', ''))
    and not public.seg_bloqueio_entre((select auth.uid()), p.id)
  limit 1
$$;
revoke all on function public.perfil_por_handle(text) from public, anon;
grant execute on function public.perfil_por_handle(text) to authenticated, service_role;

commit;

notify pgrst, 'reload schema';

select
  exists (select 1 from pg_trigger where tgname = 'trg_guard_handle_perfil' and not tgisinternal)
    as guarda_handle_existe,
  exists (select 1 from pg_trigger where tgname = 'trg_profiles_guard_business' and not tgisinternal)
    as guarda_empresa_existe,
  to_regprocedure('public.perfil_por_handle(text)') is not null
    as perfil_por_handle_existe;
