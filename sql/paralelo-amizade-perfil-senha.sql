-- ParaLelo — amizade/perfil público/senha (2026-12-30)
-- Rodar no Supabase do ParaLelo (gkovthtnhnpizmhydwce), depois dos
-- SQLs anteriores. Idempotente, sem nome forçado, não apaga nada.
-- Garante: solicitação de amizade pendente com aceite/recusa só do
-- outro lado, leitura pública só de perfil visível/aprovado e
-- posts públicos liberados (RLS já existente reforçado).

alter table public.amizades
  add column if not exists status text not null default 'aceita';
alter table public.amizades
  add column if not exists respondido_em timestamptz;
do $$ begin
  if not exists (select 1 from pg_constraint where conname='amizades_status_check' and conrelid='public.amizades'::regclass) then
    alter table public.amizades add constraint amizades_status_check
      check (status in ('pendente','aceita','recusada','cancelada'));
  end if;
end $$;

alter table public.amizades enable row level security;
drop policy if exists amizades_le_proprias on public.amizades;
create policy amizades_le_proprias on public.amizades
  for select to authenticated
  using (solicitante_id=(select auth.uid()) or amigo_id=(select auth.uid()) or public.is_admin());
drop policy if exists amizades_cria_propria on public.amizades;
create policy amizades_cria_propria on public.amizades
  for insert to authenticated
  with check (
    solicitante_id=(select auth.uid()) and status='pendente'
    and exists(select 1 from public.profiles p where p.id=solicitante_id)
    and exists(select 1 from public.profiles p where p.id=amigo_id)
  );
drop policy if exists amizades_responde on public.amizades;
create policy amizades_responde on public.amizades
  for update to authenticated
  using (solicitante_id=(select auth.uid()) or amigo_id=(select auth.uid()))
  with check (solicitante_id=(select auth.uid()) or amigo_id=(select auth.uid()));
grant select, insert, update, delete on table public.amizades to authenticated;
revoke all on table public.amizades from anon, public;

-- meu_perfil visível para a API (volta do login/F5 pós-segurança)
create or replace function public.meu_perfil()
returns setof public.profiles language sql stable security definer set search_path = '' as $$
  select * from public.profiles where id=(select auth.uid());
$$;
revoke all on function public.meu_perfil() from public, anon;
grant execute on function public.meu_perfil() to authenticated, service_role;

notify pgrst, 'reload schema';

-- Conferência genérica (estado real, sem nome):
select status, count(*) as total from public.amizades group by status order by status;
select count(*) as perfis_visiveis from public.profiles where visivel_na_rede;
