-- ParaLelo — recuperação login/perfil/convite expirado (2026-12-30)
-- Rodar no Supabase do ParaLelo (projeto gkovthtnhnpizmhydwce).
-- Idempotente. Não apaga login, perfil, aceite nem postagem.
-- Convite expirado só impede novo cadastro ainda não aceito;
-- aceite já registrado e perfil existente continuam válidos.

alter table public.profiles
  add column if not exists visivel_na_rede boolean not null default false;

grant select, insert, update, delete on table public.profiles to authenticated;
grant select, insert on table public.aceites_convite to authenticated;
grant select on table public.convites, public.convites_revogados to authenticated;

drop policy if exists profiles_leitura_autenticados on public.profiles;
create policy profiles_leitura_autenticados on public.profiles
  for select to authenticated using (true);

drop policy if exists profiles_criar_proprio on public.profiles;
create policy profiles_criar_proprio on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);

drop policy if exists profiles_editar_proprio on public.profiles;
create policy profiles_editar_proprio on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

drop policy if exists profiles_excluir_proprio on public.profiles;
create policy profiles_excluir_proprio on public.profiles
  for delete to authenticated using ((select auth.uid()) = id);

drop policy if exists profiles_editar_admin on public.profiles;
create policy profiles_editar_admin on public.profiles
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Conferência sem contato privado: login sem perfil, perfil órfão,
-- handle duplicado (maiúsculas/minúsculas) e aceites Tanko.
select u.id as login_sem_perfil_id, u.created_at
from auth.users u
left join public.profiles p on p.id = u.id
where p.id is null
order by u.created_at desc
limit 50;

select p.id as perfil_orfao_id, p.name, p.handle, p.created_at
from public.profiles p
left join auth.users u on u.id = p.id
where u.id is null
order by p.created_at desc
limit 50;

select lower(handle) as handle_duplicado, count(*) as total
from public.profiles
where handle is not null
group by lower(handle)
having count(*) > 1;

select convidado_nome, convidado_usuario, criado_em
from public.aceites_convite
where lower(convidado_nome) like '%tanko%'
   or lower(convidado_usuario) like '%tanko%'
order by criado_em desc;
