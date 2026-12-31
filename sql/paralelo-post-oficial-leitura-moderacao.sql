-- ParaLelo — post oficial: leitura, retorno e moderação (31/12/2026,
-- ordem 21). Rodar INTEIRO no Supabase do ParaLelo
-- (projeto gkovthtnhnpizmhydwce), depois da ordem 20.
-- Idempotente, sem nome forçado. Não apaga conta, perfil, post,
-- foto, aceite nem histórico.
--
-- Defeito que corrige: Admin só Área Admin confirmado, post oficial
-- com foto nasce retido sem provedor, aprovar falha e F5 mostra fila
-- vazia/total 0. A ordem 20 garantia INSERT/UPDATE do oficial, mas
-- NÃO restaurava a função/policy de SELECT. Se a ordem 13
-- (feed público) rodou depois da 18, feed_pode_ver_post voltou à
-- versão com JOIN em profiles: post oficial tem author_id null e
-- some da leitura até para o Admin. Com isso o INSERT com
-- return=representation e a relê não enxergam a linha, a fila de
-- retidos não lista e o PATCH de aprovação não confirma.
--
-- Este arquivo é autossuficiente para o fluxo do post: colunas,
-- checks, is_admin, bloqueio/amizade do feed, feed_pode_ver_post com
-- LEFT JOIN, policies SELECT/INSERT/UPDATE/DELETE e grants. Oficial
-- retido/rejeitado só Admin lê; oficial público liberado qualquer
-- logado lê; comum continua visível/aprovado/amigos/comunidade,
-- invisível/bloqueado/pendente fora. Anon sem acesso.
-- Se rerodar 13, 15, 18 ou 20 depois deste, rerode este 21 em seguida.

-- ---------- 1) Colunas e pré-requisitos ----------
alter table public.profiles
  add column if not exists visivel_na_rede boolean not null default false;
alter table public.profiles
  add column if not exists account_type text not null default 'pessoal';
alter table public.profiles
  add column if not exists business_status text not null default 'pendente';
alter table public.communities
  add column if not exists publica boolean not null default true;
alter table public.memberships
  add column if not exists status text not null default 'ativo';

alter table public.posts add column if not exists autor_oficial boolean;
alter table public.posts add column if not exists visibility text;
alter table public.posts add column if not exists community_name text;
alter table public.posts add column if not exists moderation_status text;
alter table public.posts add column if not exists video_url text;
alter table public.posts add column if not exists ad_cues jsonb;
alter table public.posts add column if not exists ad_audio_url text;
update public.posts set autor_oficial = false where autor_oficial is null;
update public.posts set visibility = 'publico' where visibility is null or trim(visibility) = '';
update public.posts set moderation_status = 'liberado'
 where moderation_status is null or trim(moderation_status) = '';
alter table public.posts alter column autor_oficial set default false;
alter table public.posts alter column autor_oficial set not null;
alter table public.posts alter column visibility set default 'publico';
alter table public.posts alter column visibility set not null;
alter table public.posts alter column moderation_status set default 'liberado';
alter table public.posts alter column moderation_status set not null;
-- author_id null SOMENTE no oficial (check abaixo); comum exige autor.
alter table public.posts alter column author_id drop not null;

create table if not exists public.admins (
  user_id uuid primary key,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on table public.admins from anon, public;

create table if not exists public.direct_bloqueios (
  bloqueador_id uuid not null references public.profiles(id) on delete cascade,
  bloqueado_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (bloqueador_id <> bloqueado_id),
  primary key (bloqueador_id, bloqueado_id)
);
create table if not exists public.amizades (
  solicitante_id uuid not null references public.profiles(id) on delete cascade,
  amigo_id uuid not null references public.profiles(id) on delete cascade,
  criado_em timestamptz not null default now(),
  status text not null default 'aceita',
  primary key (solicitante_id, amigo_id),
  check (solicitante_id <> amigo_id)
);
alter table public.amizades
  add column if not exists status text not null default 'aceita';
alter table public.direct_bloqueios enable row level security;
alter table public.amizades enable row level security;
revoke all on table public.direct_bloqueios, public.amizades from anon, public;

-- ---------- 2) Checks do post (oficial x comum, mídia, AD) ----------
do $$
begin
  if not exists (select 1 from pg_constraint
                  where conname = 'posts_autor_ou_oficial_check'
                    and conrelid = 'public.posts'::regclass) then
    alter table public.posts add constraint posts_autor_ou_oficial_check
      check ((autor_oficial and author_id is null)
             or (not autor_oficial and author_id is not null));
  end if;
  if not exists (select 1 from pg_constraint
                  where conname = 'posts_moderation_status_check'
                    and conrelid = 'public.posts'::regclass) then
    alter table public.posts add constraint posts_moderation_status_check
      check (moderation_status in ('liberado','retido','rejeitado'));
  end if;
  if not exists (select 1 from pg_constraint
                  where conname = 'posts_visibility_check'
                    and conrelid = 'public.posts'::regclass) then
    alter table public.posts add constraint posts_visibility_check
      check (visibility in ('publico','amigos','comunidade','so-eu'));
  end if;
  if not exists (select 1 from pg_constraint
                  where conname = 'posts_image_description_check'
                    and conrelid = 'public.posts'::regclass) then
    alter table public.posts add constraint posts_image_description_check
      check (image_url is null
             or (image_description is not null and length(trim(image_description)) > 0));
  end if;
  if not exists (select 1 from pg_constraint
                  where conname = 'posts_ad_cues_check'
                    and conrelid = 'public.posts'::regclass) then
    alter table public.posts add constraint posts_ad_cues_check
      check (ad_cues is null
             or (jsonb_typeof(ad_cues) = 'array'
                 and jsonb_array_length(ad_cues) between 1 and 200));
  end if;
  if not exists (select 1 from pg_constraint
                  where conname = 'posts_ad_audio_url_check'
                    and conrelid = 'public.posts'::regclass) then
    alter table public.posts add constraint posts_ad_audio_url_check
      check (ad_audio_url is null
             or (ad_audio_url like 'data:audio/%;base64,%'
                 and length(ad_audio_url) <= 4000000));
  end if;
  if not exists (select 1 from pg_constraint
                  where conname = 'posts_ad_exige_video_check'
                    and conrelid = 'public.posts'::regclass) then
    alter table public.posts add constraint posts_ad_exige_video_check
      check ((ad_cues is null and ad_audio_url is null)
             or (video_url is not null and length(trim(video_url)) > 0));
  end if;
end $$;

-- ---------- 3) Funções de permissão (Admin, bloqueio, amizade) ----------
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.admins a where a.user_id = (select auth.uid())
  );
$$;

create or replace function public.feed_bloqueio_entre(p_a uuid, p_b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_a is not null and p_b is not null and exists (
    select 1 from public.direct_bloqueios b
    where (b.bloqueador_id = p_a and b.bloqueado_id = p_b)
       or (b.bloqueador_id = p_b and b.bloqueado_id = p_a)
  );
$$;

create or replace function public.feed_amizade_aceita_entre(p_a uuid, p_b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_a is not null and p_b is not null and exists (
    select 1 from public.amizades a
    where a.status = 'aceita'
      and ((a.solicitante_id = p_a and a.amigo_id = p_b)
        or (a.solicitante_id = p_b and a.amigo_id = p_a))
  );
$$;

-- Leitura do post. LEFT JOIN é o ponto: oficial não tem perfil de
-- autor e não pode sumir por falta de linha em profiles. Admin lê
-- qualquer estado (fila de moderação); comum só oficial público
-- liberado ou post comum permitido.
create or replace function public.feed_pode_ver_post(p_post_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.posts post
    left join public.profiles autor on autor.id = post.author_id
    where post.id = p_post_id
      and (
        public.is_admin()
        or (
          post.autor_oficial
          and post.author_id is null
          and post.moderation_status = 'liberado'
          and post.visibility = 'publico'
        )
        or (
          not post.autor_oficial
          and autor.id is not null
          and (
            post.author_id = (select auth.uid())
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
        )
      )
  );
$$;

revoke all on function public.is_admin(),
  public.feed_bloqueio_entre(uuid, uuid),
  public.feed_amizade_aceita_entre(uuid, uuid),
  public.feed_pode_ver_post(uuid) from public, anon;
grant execute on function public.is_admin(),
  public.feed_bloqueio_entre(uuid, uuid),
  public.feed_amizade_aceita_entre(uuid, uuid),
  public.feed_pode_ver_post(uuid) to authenticated, service_role;

-- ---------- 4) Policies e grants de posts ----------
alter table public.posts enable row level security;
grant select, insert, update, delete on table public.posts to authenticated;
revoke all on table public.posts from anon, public;

drop policy if exists posts_leitura_autenticados on public.posts;
drop policy if exists posts_leitura_feed_publico on public.posts;
drop policy if exists posts_leitura_oficial_admin on public.posts;
create policy posts_leitura_feed_publico on public.posts
  for select to authenticated
  using (public.feed_pode_ver_post(id));

drop policy if exists posts_criar_proprio on public.posts;
create policy posts_criar_proprio on public.posts
  for insert to authenticated
  with check (
    (not autor_oficial and (select auth.uid()) = author_id and not public.is_admin())
    or (autor_oficial and author_id is null and public.is_admin() and visibility = 'publico')
  );

drop policy if exists posts_editar_proprio on public.posts;
drop policy if exists posts_editar_dono_admin on public.posts;
create policy posts_editar_dono_admin on public.posts
  for update to authenticated
  using ((select auth.uid()) = author_id or public.is_admin())
  with check (
    (not autor_oficial and author_id is not null
      and ((select auth.uid()) = author_id or public.is_admin()))
    or (autor_oficial and author_id is null and public.is_admin())
  );

drop policy if exists posts_excluir_proprio on public.posts;
create policy posts_excluir_proprio on public.posts
  for delete to authenticated
  using ((select auth.uid()) = author_id or public.is_admin());

-- Reações/comentários do oficial liberado seguem a mesma leitura;
-- retido não vaza por reação/comentário.
do $$
begin
  if to_regclass('public.post_reactions') is not null then
    execute 'alter table public.post_reactions enable row level security';
    execute 'grant select, insert, update, delete on table public.post_reactions to authenticated';
    execute 'revoke all on table public.post_reactions from anon, public';
    execute 'drop policy if exists reactions_leitura_autenticados on public.post_reactions';
    execute 'drop policy if exists reactions_leitura_feed on public.post_reactions';
    execute 'create policy reactions_leitura_feed on public.post_reactions
               for select to authenticated
               using (user_id = (select auth.uid()) or public.feed_pode_ver_post(post_id))';
  end if;
  if to_regclass('public.comments') is not null then
    execute 'alter table public.comments enable row level security';
    execute 'grant select, insert, update, delete on table public.comments to authenticated';
    execute 'revoke all on table public.comments from anon, public';
    execute 'drop policy if exists comments_leitura_autenticados on public.comments';
    execute 'drop policy if exists comments_leitura_feed on public.comments';
    execute 'create policy comments_leitura_feed on public.comments
               for select to authenticated
               using (author_id = (select auth.uid()) or public.feed_pode_ver_post(post_id))';
  end if;
end $$;

notify pgrst, 'reload schema';

-- Conferência sem nome forçado e sem conteúdo: estrutura, policies
-- e contagens por estado. Se já houver oficial retido de tentativa
-- anterior, ele aparece na fila do Admin para aprovar/rejeitar —
-- nada é apagado nem aprovado automaticamente aqui.
select
  (select count(*) from public.posts where autor_oficial) as posts_oficiais,
  (select count(*) from public.posts
    where autor_oficial and moderation_status = 'retido') as oficiais_retidos,
  (select count(*) from public.posts
    where autor_oficial and moderation_status = 'liberado') as oficiais_liberados,
  (select count(*) from public.posts
    where autor_oficial and moderation_status = 'rejeitado') as oficiais_rejeitados,
  exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'posts'
      and policyname = 'posts_leitura_feed_publico' and cmd = 'SELECT'
  ) as policy_select_existe,
  exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'posts'
      and policyname = 'posts_criar_proprio' and cmd = 'INSERT'
  ) as policy_insert_existe,
  exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'posts'
      and policyname = 'posts_editar_dono_admin' and cmd = 'UPDATE'
  ) as policy_update_existe,
  pg_get_functiondef('public.feed_pode_ver_post(uuid)'::regprocedure)
    ilike '%left join public.profiles%' as feed_left_join,
  pg_get_functiondef('public.feed_pode_ver_post(uuid)'::regprocedure)
    ilike '%autor_oficial%' as feed_conhece_oficial,
  has_table_privilege('authenticated', 'public.posts', 'SELECT') as authenticated_select,
  has_table_privilege('authenticated', 'public.posts', 'INSERT') as authenticated_insert,
  has_table_privilege('authenticated', 'public.posts', 'UPDATE') as authenticated_update,
  not has_table_privilege('anon', 'public.posts', 'SELECT') as anon_sem_select;
