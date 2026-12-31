-- ParaLelo — Persistência de foto/vídeo após moderação (30/12/2026)
-- Rodar no Supabase do ParaLelo (projeto gkovthtnhnpizmhydwce),
-- depois do feed público e dos checks de segurança. Idempotente.
-- Não apaga posts, perfis nem mídia. Sem nome forçado: só estrutura
-- e políticas; conferência final é contagem por estado.
--
-- Defeito corrigido: post foto retido ficava só no aparelho, Admin
-- aprovava local e no F5 sumia (banco sem o post). Agora retido
-- grava no banco já na criação e a aprovação muda o status aqui.

-- Mídia do post (foto já existia em image_url; vídeo ganha coluna).
alter table public.posts
  add column if not exists video_url text;
alter table public.posts
  add column if not exists moderation_status text not null default 'liberado';

-- Momento, tópico e mural ganham estado de moderação; tópico ganha
-- foto+descrição (descrição obrigatória com foto, acessibilidade).
alter table public.momentos
  add column if not exists moderation_status text not null default 'liberado';
alter table public.forum_topics
  add column if not exists image_url text;
alter table public.forum_topics
  add column if not exists image_description text;
alter table public.forum_topics
  add column if not exists moderation_status text not null default 'liberado';

do $$
begin
  if to_regclass('public.forum_mural') is not null then
    execute 'alter table public.forum_mural add column if not exists moderation_status text not null default ''liberado''';
  end if;
end $$;

do $$
declare
  t text;
begin
  foreach t in array array['posts','momentos','forum_topics','forum_mural'] loop
    if to_regclass('public.' || t) is not null
       and not exists (
         select 1 from pg_constraint
         where conname = t || '_moderation_status_check'
           and conrelid = ('public.' || t)::regclass
       ) then
      execute format(
        'alter table public.%I add constraint %I check (moderation_status in (''liberado'',''retido'',''rejeitado''))',
        t, t || '_moderation_status_check'
      );
    end if;
  end loop;
  if not exists (
    select 1 from pg_constraint
    where conname = 'forum_topics_image_description_check'
      and conrelid = 'public.forum_topics'::regclass
  ) then
    alter table public.forum_topics
      add constraint forum_topics_image_description_check
      check (image_url is null or (image_description is not null and length(trim(image_description)) > 0));
  end if;
end $$;

-- Decisão de moderação: dono ou Admin atualiza (aprovar/rejeitar);
-- leitura continua pelas políticas seguras já existentes (retido
-- só dono/Admin; feed público só liberado de autor visível).
alter table public.posts enable row level security;
drop policy if exists posts_editar_proprio on public.posts;
drop policy if exists posts_editar_dono_admin on public.posts;
create policy posts_editar_dono_admin on public.posts
  for update to authenticated
  using ((select auth.uid()) = author_id or public.is_admin())
  with check ((select auth.uid()) = author_id or public.is_admin());

alter table public.momentos enable row level security;
drop policy if exists momentos_editar_proprio on public.momentos;
drop policy if exists momentos_editar_dono_admin on public.momentos;
create policy momentos_editar_dono_admin on public.momentos
  for update to authenticated
  using ((select auth.uid()) = author_id or public.is_admin())
  with check ((select auth.uid()) = author_id or public.is_admin());
drop policy if exists momentos_excluir_proprio on public.momentos;
drop policy if exists momentos_excluir_dono_admin on public.momentos;
create policy momentos_excluir_dono_admin on public.momentos
  for delete to authenticated
  using ((select auth.uid()) = author_id or public.is_admin());

alter table public.forum_topics enable row level security;
drop policy if exists topics_editar_proprio on public.forum_topics;
drop policy if exists topics_editar_dono_admin on public.forum_topics;
create policy topics_editar_dono_admin on public.forum_topics
  for update to authenticated
  using ((select auth.uid()) = author_id or public.is_admin())
  with check ((select auth.uid()) = author_id or public.is_admin());
drop policy if exists topics_excluir_proprio on public.forum_topics;
drop policy if exists topics_excluir_dono_admin on public.forum_topics;
create policy topics_excluir_dono_admin on public.forum_topics
  for delete to authenticated
  using ((select auth.uid()) = author_id or public.is_admin());

do $$
begin
  if to_regclass('public.forum_mural') is not null then
    execute 'alter table public.forum_mural enable row level security';
    execute 'drop policy if exists mural_editar_dono_admin on public.forum_mural';
    execute 'create policy mural_editar_dono_admin on public.forum_mural for update to authenticated using ((select auth.uid()) = author_id or public.is_admin()) with check ((select auth.uid()) = author_id or public.is_admin())';
    execute 'revoke all on table public.forum_mural from public, anon';
    execute 'grant select, insert, update, delete on table public.forum_mural to authenticated';
  end if;
end $$;

grant select, insert, update, delete
  on table public.posts, public.momentos, public.forum_topics
  to authenticated;
revoke all on table public.posts, public.momentos, public.forum_topics
  from anon, public;

-- API enxerga as colunas novas sem esperar o cache virar.
notify pgrst, 'reload schema';

-- Conferência sem conteúdo: mídia gravada e estado por tabela.
select 'posts' as tabela, moderation_status,
       count(*) as total,
       count(image_url) as com_foto,
       count(video_url) as com_video
from public.posts group by moderation_status
union all
select 'momentos', moderation_status, count(*), count(media_url), 0
from public.momentos group by moderation_status
union all
select 'forum_topics', moderation_status, count(*), count(image_url), 0
from public.forum_topics group by moderation_status
order by tabela, moderation_status;
