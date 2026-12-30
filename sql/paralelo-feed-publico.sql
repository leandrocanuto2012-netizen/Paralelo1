-- ParaLelo — Feed público com amigos primeiro (2026-12-30)
-- Rodar no Supabase do ParaLelo (projeto gkovthtnhnpizmhydwce),
-- depois do SQL v2, Direct, busca de amigos e visibilidade.
-- Idempotente. Não apaga posts nem perfis.
-- Regra: feed público traz posts reais de todos os usuários
-- visíveis/aprovados; amigos aceitos primeiro na tela. Post
-- só-amigos/comunidade/só-eu, autor invisível/bloqueado, empresa não
-- aprovada e mídia retida não vazam pela leitura do banco.

alter table public.profiles
  add column if not exists visivel_na_rede boolean not null default false;
alter table public.profiles
  add column if not exists account_type text not null default 'pessoal';
alter table public.profiles
  add column if not exists business_status text not null default 'pendente';

alter table public.posts
  add column if not exists visibility text not null default 'publico';
alter table public.posts
  add column if not exists community_name text;
alter table public.posts
  add column if not exists moderation_status text not null default 'liberado';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'posts_visibility_check'
      and conrelid = 'public.posts'::regclass
  ) then
    alter table public.posts
      add constraint posts_visibility_check
      check (visibility in ('publico','amigos','comunidade','so-eu'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'posts_moderation_status_check'
      and conrelid = 'public.posts'::regclass
  ) then
    alter table public.posts
      add constraint posts_moderation_status_check
      check (moderation_status in ('liberado','retido','rejeitado'));
  end if;
end $$;

create index if not exists posts_feed_created_idx
  on public.posts (created_at desc);
create index if not exists posts_feed_author_created_idx
  on public.posts (author_id, created_at desc);

alter table public.amizades
  add column if not exists status text not null default 'aceita';
alter table public.memberships
  add column if not exists status text not null default 'ativo';
alter table public.communities
  add column if not exists publica boolean not null default true;

create or replace function public.feed_amizade_aceita_entre(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.amizades a
    where a.status = 'aceita'
      and (
        (a.solicitante_id = p_a and a.amigo_id = p_b)
        or (a.solicitante_id = p_b and a.amigo_id = p_a)
      )
  );
$$;

create or replace function public.feed_bloqueio_entre(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.direct_bloqueios b
    where (b.bloqueador_id = p_a and b.bloqueado_id = p_b)
       or (b.bloqueador_id = p_b and b.bloqueado_id = p_a)
  );
$$;

create or replace function public.feed_pode_ver_post(p_post_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.posts post
    join public.profiles autor on autor.id = post.author_id
    where post.id = p_post_id
      and (
        post.author_id = (select auth.uid())
        or public.is_admin()
        or (
          post.moderation_status = 'liberado'
          and autor.visivel_na_rede
          and (
            coalesce(autor.account_type, 'pessoal') <> 'empresarial'
            or autor.business_status = 'aprovada'
          )
          and not public.feed_bloqueio_entre((select auth.uid()), post.author_id)
          and (
            post.visibility = 'publico'
            or (
              post.visibility = 'amigos'
              and public.feed_amizade_aceita_entre((select auth.uid()), post.author_id)
            )
            or (
              post.visibility = 'comunidade'
              and post.community_name is not null
              and exists (
                select 1
                from public.communities comunidade
                join public.memberships membro
                  on membro.community_id = comunidade.id
                where comunidade.name = post.community_name
                  and membro.user_id = (select auth.uid())
                  and membro.status = 'ativo'
              )
            )
          )
        )
      )
  );
$$;

revoke all on function public.feed_amizade_aceita_entre(uuid, uuid) from public, anon;
revoke all on function public.feed_bloqueio_entre(uuid, uuid) from public, anon;
revoke all on function public.feed_pode_ver_post(uuid) from public, anon;
grant execute on function public.feed_amizade_aceita_entre(uuid, uuid) to authenticated, service_role;
grant execute on function public.feed_bloqueio_entre(uuid, uuid) to authenticated, service_role;
grant execute on function public.feed_pode_ver_post(uuid) to authenticated, service_role;

alter table public.posts enable row level security;
alter table public.post_reactions enable row level security;
alter table public.comments enable row level security;

drop policy if exists posts_leitura_autenticados on public.posts;
drop policy if exists posts_leitura_feed_publico on public.posts;
create policy posts_leitura_feed_publico on public.posts
  for select to authenticated
  using (public.feed_pode_ver_post(id));

drop policy if exists posts_criar_proprio on public.posts;
create policy posts_criar_proprio on public.posts
  for insert to authenticated
  with check ((select auth.uid()) = author_id);

drop policy if exists posts_editar_proprio on public.posts;
create policy posts_editar_proprio on public.posts
  for update to authenticated
  using ((select auth.uid()) = author_id)
  with check ((select auth.uid()) = author_id);

drop policy if exists posts_excluir_proprio on public.posts;
create policy posts_excluir_proprio on public.posts
  for delete to authenticated
  using ((select auth.uid()) = author_id or public.is_admin());

drop policy if exists reactions_leitura_autenticados on public.post_reactions;
drop policy if exists reactions_leitura_feed on public.post_reactions;
create policy reactions_leitura_feed on public.post_reactions
  for select to authenticated
  using (user_id = (select auth.uid()) or public.feed_pode_ver_post(post_id));

drop policy if exists comments_leitura_autenticados on public.comments;
drop policy if exists comments_leitura_feed on public.comments;
create policy comments_leitura_feed on public.comments
  for select to authenticated
  using (author_id = (select auth.uid()) or public.feed_pode_ver_post(post_id));

grant select, insert, update, delete on table public.posts to authenticated;
grant select, insert, update, delete on table public.post_reactions to authenticated;
grant select, insert, update, delete on table public.comments to authenticated;
revoke all on table public.posts, public.post_reactions, public.comments from anon, public;

-- Conferência sem conteúdo: quantos posts por visibilidade/moderação.
select visibility, moderation_status, count(*) as posts
from public.posts
group by visibility, moderation_status
order by visibility, moderation_status;
