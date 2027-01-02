-- =====================================================================
-- ParaLelo — SQL 27: presença real, recibo de leitura, perfil privado
-- ORDEM: rodar DEPOIS do SQL 26 (várias fotos), inteiro, no SQL Editor
-- do Supabase do ParaLelo (projeto gkovthtnhnpizmhydwce).
-- NÃO rodar no ERP/EDRAS. Idempotente, não apaga dados.
--
-- * Presença: profiles.ultimo_acesso_em gravado por heartbeat do app
--   (45s). Online = visto há menos de 2 min. Só amigos aceitos veem.
-- * Direct: direct_marcar_lidas grava lida_em (recibo ✓✓ Lida).
-- * Perfil: perfil_cartao devolve só foto/nome/@ + privado=true quando
--   privado — bio/posts/dados nunca vazam. perfil_por_handle resolve
--   @menção clicável para o id.
-- =====================================================================

alter table public.profiles add column if not exists ultimo_acesso_em timestamptz;

create or replace function public.presenca_tocar()
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then return false; end if;
  update public.profiles set ultimo_acesso_em = now() where id = (select auth.uid());
  return found;
end $$;

create or replace function public.presencas_amigos()
returns table (id uuid, ultimo_acesso_em timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.ultimo_acesso_em
    from public.profiles p
   where p.id = (select auth.uid())
      or exists (
        select 1 from public.amizades a
         where a.status = 'aceita'
           and ((a.solicitante_id = (select auth.uid()) and a.amigo_id = p.id)
             or (a.amigo_id = (select auth.uid()) and a.solicitante_id = p.id))
      )
$$;

create or replace function public.direct_marcar_lidas(p_conversa uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_qtd integer;
begin
  if not public.direct_eh_participante(p_conversa) then
    raise exception 'permissao: conversa de outra pessoa';
  end if;
  update public.direct_mensagens
     set lida_em = now()
   where conversa_id = p_conversa
     and autor_id <> (select auth.uid())
     and lida_em is null;
  get diagnostics v_qtd = row_count;
  return v_qtd;
end $$;

create or replace function public.perfil_cartao(p_id uuid)
returns table (id uuid, name text, handle text, avatar_url text, privado boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, p.name, p.handle, p.avatar_url,
         not (p.id = (select auth.uid())
              or public.is_admin()
              or (coalesce(p.visivel_na_rede, false)
                  and (coalesce(p.account_type, 'pessoal') <> 'empresarial'
                       or p.business_status = 'aprovada')))
    from public.profiles p
   where p.id = p_id
     and not public.seg_bloqueio_entre((select auth.uid()), p.id)
$$;

create or replace function public.perfil_por_handle(p_handle text)
returns table (id uuid)
language sql stable security definer set search_path = '' as $$
  select p.id from public.profiles p
   where lower(p.handle) = lower(regexp_replace(coalesce(p_handle, ''), '^@', ''))
     and not public.seg_bloqueio_entre((select auth.uid()), p.id)
   limit 1
$$;

revoke all on function public.presenca_tocar() from public, anon;
revoke all on function public.presencas_amigos() from public, anon;
revoke all on function public.direct_marcar_lidas(uuid) from public, anon;
revoke all on function public.perfil_cartao(uuid) from public, anon;
revoke all on function public.perfil_por_handle(text) from public, anon;
grant execute on function public.presenca_tocar() to authenticated, service_role;
grant execute on function public.presencas_amigos() to authenticated, service_role;
grant execute on function public.direct_marcar_lidas(uuid) to authenticated, service_role;
grant execute on function public.perfil_cartao(uuid) to authenticated, service_role;
grant execute on function public.perfil_por_handle(text) to authenticated, service_role;

select 'presenca-leitura-perfil' as sql_27,
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles'
      and column_name = 'ultimo_acesso_em') as coluna_presenca,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('presenca_tocar','presencas_amigos','direct_marcar_lidas','perfil_cartao','perfil_por_handle')) as funcoes_criadas;
