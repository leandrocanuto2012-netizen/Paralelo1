-- ParaLelo — ordem 26: post com várias fotos (até 10)
-- Projeto: Supabase do ParaLelo (gkovthtnhnpizmhydwce). NUNCA rodar
-- no ERP ou no EDRAS. Idempotente; rodar INTEIRO depois da ordem 25
-- (que vem depois da 24). Pedido do Leandro (01/01/2027): post só
-- deixava uma imagem; precisa no mínimo umas 5 — aqui até 10, cada
-- uma com descrição obrigatória, conjunto retido/aprovado junto.
-- Coluna antiga (image_url/foto_url/media_url) guarda a 1ª foto
-- para compatibilidade; `images` jsonb guarda o conjunto ordenado
-- [{url,descricao}]. Nunca apaga post/foto/histórico.

begin;

alter table public.posts add column if not exists images jsonb;
alter table public.momentos add column if not exists images jsonb;
alter table public.forum_topics add column if not exists images jsonb;
alter table public.forum_mural add column if not exists images jsonb;

-- Valida o conjunto no banco: lista 1..10, cada url data:image até
-- 2 MB, descrição com 3+ caracteres, total até 8 MB.
create or replace function public.validar_images_paralelo(p_images jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_item jsonb;
  v_total bigint := 0;
begin
  if p_images is null then return true; end if;
  if jsonb_typeof(p_images) <> 'array' then return false; end if;
  if jsonb_array_length(p_images) < 1 or jsonb_array_length(p_images) > 10 then
    return false;
  end if;
  for v_item in select value from jsonb_array_elements(p_images) loop
    if jsonb_typeof(v_item) <> 'object' then return false; end if;
    if coalesce(v_item->>'url', '') not like 'data:image/%' then return false; end if;
    if length(v_item->>'url') > 2000000 then return false; end if;
    if length(trim(coalesce(v_item->>'descricao', ''))) < 3 then return false; end if;
    v_total := v_total + length(v_item->>'url');
  end loop;
  return v_total <= 8000000;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['posts','momentos','forum_topics','forum_mural'] loop
    if not exists (
      select 1 from pg_constraint
       where conrelid = ('public.' || t)::regclass
         and conname = t || '_images_validas'
    ) then
      execute format(
        'alter table public.%I add constraint %I check (public.validar_images_paralelo(images)) not valid',
        t, t || '_images_validas'
      );
    end if;
  end loop;
end $$;

-- Assinaturas antigas saem para o PostgREST não ficar ambíguo com
-- p_images novo (chamada antiga sem SQL 26 cai no caminho direto).
drop function if exists public.admin_post_oficial_criar(text, text, text, text, jsonb, text, text);
drop function if exists public.post_criar_midia(text, text, text, text, jsonb, text, text, text);
drop function if exists public.momento_criar_midia(text, text);

create or replace function public.admin_post_oficial_criar(
  p_content text,
  p_image_url text default null,
  p_images jsonb default null,
  p_image_description text default null,
  p_video_url text default null,
  p_ad_cues jsonb default null,
  p_ad_audio_url text default null,
  p_moderation_status text default 'retido'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not public.is_admin() then
    raise exception 'so o administrador publica post oficial' using errcode = '42501';
  end if;
  if p_content is null or length(trim(p_content)) = 0 then
    raise exception 'post oficial sem texto' using errcode = '23514';
  end if;
  if p_moderation_status not in ('liberado','retido') then
    raise exception 'estado de moderacao invalido para criar' using errcode = '23514';
  end if;
  if not public.validar_images_paralelo(p_images) then
    raise exception 'conjunto de fotos invalido (1 a 10, descricao por foto, tetos)' using errcode = '23514';
  end if;
  if p_image_url is not null
     and (p_image_description is null or length(trim(p_image_description)) = 0) then
    raise exception 'foto oficial exige descricao' using errcode = '23514';
  end if;
  if p_video_url is not null and length(p_video_url) > 4000000 then
    raise exception 'video oficial maior que 4 MB' using errcode = '23514';
  end if;
  insert into public.posts (
    author_id, autor_oficial, content, image_url, images, image_description,
    video_url, ad_cues, ad_audio_url, visibility, community_name,
    moderation_status
  ) values (
    null, true, p_content,
    coalesce(p_image_url, p_images->0->>'url'), p_images,
    coalesce(p_image_description, p_images->0->>'descricao'),
    p_video_url, p_ad_cues, p_ad_audio_url, 'publico', null,
    p_moderation_status
  )
  returning id into v_id;
  return (
    select jsonb_build_object(
      'id', post.id,
      'author_id', post.author_id,
      'autor_oficial', post.autor_oficial,
      'moderation_status', post.moderation_status,
      'visibility', post.visibility,
      'image_url_tamanho', coalesce(length(post.image_url), 0),
      'images_qtd', coalesce(jsonb_array_length(post.images), 0),
      'images_total', coalesce((select sum(length(i->>'url')) from jsonb_array_elements(post.images) i), 0),
      'video_url_tamanho', coalesce(length(post.video_url), 0),
      'created_at', post.created_at
    )
    from public.posts post where post.id = v_id
  );
end;
$$;

create or replace function public.post_criar_midia(
  p_content text,
  p_image_url text default null,
  p_images jsonb default null,
  p_image_description text default null,
  p_video_url text default null,
  p_ad_cues jsonb default null,
  p_ad_audio_url text default null,
  p_visibility text default 'publico',
  p_community_name text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_autor uuid := (select auth.uid());
  v_id uuid;
  v_status text;
begin
  if v_autor is null then
    raise exception 'entre na conta para publicar' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles p where p.id = v_autor) then
    raise exception 'perfil nao vinculado ao login' using errcode = '23503';
  end if;
  if p_content is null or length(trim(p_content)) < 3 then
    raise exception 'post sem texto/descricao suficiente' using errcode = '23514';
  end if;
  if p_visibility not in ('publico','amigos','comunidade','so-eu') then
    raise exception 'visibilidade invalida' using errcode = '23514';
  end if;
  if not public.validar_images_paralelo(p_images) then
    raise exception 'conjunto de fotos invalido (1 a 10, descricao por foto, tetos)' using errcode = '23514';
  end if;
  if p_image_url is not null
     and (p_image_description is null or length(trim(p_image_description)) < 3) then
    raise exception 'foto exige descricao de acessibilidade' using errcode = '23514';
  end if;
  if p_video_url is not null and length(p_video_url) > 4000000 then
    raise exception 'video maior que o teto do ParaLelo' using errcode = '23514';
  end if;
  v_status := case when p_image_url is not null or p_images is not null or p_video_url is not null
    then 'retido' else 'liberado' end;
  insert into public.posts (
    author_id, autor_oficial, content, image_url, images, image_description,
    video_url, ad_cues, ad_audio_url, visibility, community_name,
    moderation_status
  ) values (
    v_autor, false, p_content,
    coalesce(p_image_url, p_images->0->>'url'), p_images,
    coalesce(p_image_description, p_images->0->>'descricao'),
    p_video_url, p_ad_cues, p_ad_audio_url, p_visibility,
    p_community_name, v_status
  )
  returning id into v_id;
  return (
    select jsonb_build_object(
      'id', post.id,
      'author_id', post.author_id,
      'autor_oficial', post.autor_oficial,
      'moderation_status', post.moderation_status,
      'visibility', post.visibility,
      'image_url_tamanho', coalesce(length(post.image_url), 0),
      'images_qtd', coalesce(jsonb_array_length(post.images), 0),
      'images_total', coalesce((select sum(length(i->>'url')) from jsonb_array_elements(post.images) i), 0),
      'video_url_tamanho', coalesce(length(post.video_url), 0),
      'created_at', post.created_at
    )
    from public.posts post where post.id = v_id
  );
end;
$$;

create or replace function public.momento_criar_midia(
  p_media_url text default null,
  p_images jsonb default null,
  p_description text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_autor uuid := (select auth.uid());
  v_id uuid;
  v_status text;
begin
  if v_autor is null then
    raise exception 'entre na conta para publicar' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles p where p.id = v_autor) then
    raise exception 'perfil nao vinculado ao login' using errcode = '23503';
  end if;
  if not public.validar_images_paralelo(p_images) then
    raise exception 'conjunto de fotos invalido (1 a 10, descricao por foto, tetos)' using errcode = '23514';
  end if;
  if p_media_url is not null and length(p_media_url) > 4000000 then
    raise exception 'midia do momento maior que o teto do ParaLelo' using errcode = '23514';
  end if;
  if p_media_url is not null and p_media_url like 'data:image/%'
     and (p_description is null or length(trim(p_description)) < 3) then
    raise exception 'foto do momento exige descricao' using errcode = '23514';
  end if;
  v_status := case when p_media_url is not null or p_images is not null then 'retido' else 'liberado' end;
  insert into public.momentos (author_id, media_url, images, description, moderation_status)
  values (v_autor, coalesce(p_media_url, p_images->0->>'url'), p_images,
          coalesce(p_description, p_images->0->>'descricao'), v_status)
  returning id into v_id;
  return (
    select jsonb_build_object(
      'id', m.id,
      'author_id', m.author_id,
      'moderation_status', m.moderation_status,
      'media_url_tamanho', coalesce(length(m.media_url), 0),
      'images_qtd', coalesce(jsonb_array_length(m.images), 0),
      'created_at', m.created_at,
      'expires_at', m.expires_at
    )
    from public.momentos m where m.id = v_id
  );
end;
$$;

-- Fila de retidos traz o conjunto de fotos para o Admin aprovar junto.
create or replace function public.admin_posts_retidos()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'so o administrador ve a fila de moderacao' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(linha order by linha.created_at desc)
    from (
      select
        post.id, post.author_id, post.autor_oficial, post.content,
        post.image_url, post.images, post.video_url, post.ad_cues, post.ad_audio_url,
        post.image_description, post.visibility, post.community_name,
        post.moderation_status, post.created_at,
        autor.name as autor_nome, autor.handle as autor_handle
      from public.posts post
      left join public.profiles autor on autor.id = post.author_id
      where post.moderation_status = 'retido'
      order by post.created_at desc
      limit 100
    ) linha
  ), '[]'::jsonb);
end;
$$;

revoke all on function
  public.admin_post_oficial_criar(text, text, jsonb, text, text, jsonb, text, text),
  public.post_criar_midia(text, text, jsonb, text, text, jsonb, text, text, text),
  public.momento_criar_midia(text, jsonb, text),
  public.admin_posts_retidos()
from public, anon;
grant execute on function
  public.admin_post_oficial_criar(text, text, jsonb, text, text, jsonb, text, text),
  public.post_criar_midia(text, text, jsonb, text, text, jsonb, text, text, text),
  public.momento_criar_midia(text, jsonb, text),
  public.admin_posts_retidos()
to authenticated, service_role;

commit;

notify pgrst, 'reload schema';

select
  exists (select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'posts' and column_name = 'images') as posts_images,
  exists (select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'momentos' and column_name = 'images') as momentos_images,
  to_regprocedure('public.post_criar_midia(text,text,jsonb,text,text,jsonb,text,text,text)') is not null as rpc_post_varias_fotos,
  to_regprocedure('public.admin_post_oficial_criar(text,text,jsonb,text,text,jsonb,text,text)') is not null as rpc_oficial_varias_fotos,
  to_regprocedure('public.momento_criar_midia(text,jsonb,text)') is not null as rpc_momento_varias_fotos,
  (select count(*) from public.posts where images is not null) as posts_com_conjunto;
