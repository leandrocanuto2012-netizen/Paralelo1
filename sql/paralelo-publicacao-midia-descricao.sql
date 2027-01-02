-- ParaLelo SQL ordem 24: post oficial (ordem 23) + publicação comum
-- foto/vídeo/momento e moderação Admin sem depender de relê com a
-- mídia inteira. Rodar INTEIRO depois da ordem 22; substitui a 23
-- (quem já rodou a 23 roda a 24 por cima, idempotente).
-- ParaLelo — post oficial por RPC só-Admin + limpeza de policies
-- (31/12/2026, ordem 24). Rodar INTEIRO no Supabase do ParaLelo
-- (projeto gkovthtnhnpizmhydwce), depois das ordens 21 e 22.
-- Idempotente, sem nome forçado. Não apaga conta, perfil, post,
-- foto, convite, aceite nem histórico. Não gera convite.
--
-- Defeito que corrige: mesmo com SQL 21/22 rodados (convite oficial
-- gerando/listando no F5), o post oficial com foto nascia retido,
-- aprovar mostrava que não foi possível concluir, o log local
-- registrava a aprovação e no F5 a fila estava vazia, Posts 0,
-- total 0; em Posts da rede só aparecia post comum e o contador
-- voltava a 0. O caminho direto dependia de INSERT/SELECT/UPDATE
-- da tabela enxergarem a linha oficial author_id null — qualquer
-- policy duplicada/restritiva fora dos nomes conhecidos, função
-- de leitura regredida ou check antigo derrubava o fluxo inteiro
-- sem a tela saber o código.
--
-- Correção em duas frentes:
--  1) RPCs security definer exigindo is_admin() no banco para
--     criar post oficial, moderar post, listar retidos e listar
--     posts da rede. O app usa a RPC primeiro e só cai para o
--     caminho direto se a RPC não existir (SQL 24 não rodado),
--     com diagnóstico só-Admin nomeando o SQL que falta.
--  2) Limpeza das policies de public.posts: TODAS as policies
--     atuais da tabela são removidas (inclusive duplicadas,
--     restritivas ou com nome fora do índice) e só o conjunto
--     conhecido SELECT/INSERT/UPDATE/DELETE é recriado. Checks
--     de posts são normalizados e recriados; trigger de limite
--     de escrita é recriado contando oficial separado.
-- Se rerodar 13, 15, 18, 20, 21 ou 22 depois deste, rerode este
-- 23 em seguida.

-- ---------- 1) Colunas e normalização segura ----------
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
-- Sem autor só pode ser oficial; oficial não tem autor pessoa
-- (ADM sem perfil). Histórico e conteúdo ficam.
update public.posts set autor_oficial = true
 where author_id is null and not autor_oficial;
update public.posts set author_id = null
 where autor_oficial and author_id is not null;
update public.posts set visibility = 'publico'
 where visibility is null
    or visibility not in ('publico','amigos','comunidade','so-eu');
-- Estado desconhecido vira retido (seguro: só Admin vê), nunca
-- liberado no escuro.
update public.posts set moderation_status = 'retido'
 where moderation_status is null
    or moderation_status not in ('liberado','retido','rejeitado');
alter table public.posts alter column autor_oficial set default false;
alter table public.posts alter column autor_oficial set not null;
alter table public.posts alter column visibility set default 'publico';
alter table public.posts alter column visibility set not null;
alter table public.posts alter column moderation_status set default 'liberado';
alter table public.posts alter column moderation_status set not null;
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

-- ---------- 2) Checks de posts: só o conjunto conhecido ----------
-- Remove check constraints atuais de posts (inclusive antigas ou
-- criadas fora do índice) e recria as conhecidas. FK, PK e unique
-- não são tocadas. Foto antiga sem descrição não ganha descrição
-- inventada: esse check volta NOT VALID e a validação é tentada
-- sem derrubar o arquivo; a conferência final mostra o estado.
do $$
declare
  c record;
begin
  for c in
    select conname from pg_constraint
     where conrelid = 'public.posts'::regclass and contype = 'c'
  loop
    execute format('alter table public.posts drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.posts add constraint posts_autor_ou_oficial_check
  check ((autor_oficial and author_id is null)
         or (not autor_oficial and author_id is not null));
alter table public.posts add constraint posts_moderation_status_check
  check (moderation_status in ('liberado','retido','rejeitado'));
alter table public.posts add constraint posts_visibility_check
  check (visibility in ('publico','amigos','comunidade','so-eu'));
alter table public.posts add constraint posts_image_description_check
  check (image_url is null
         or (image_description is not null and length(trim(image_description)) > 0))
  not valid;
alter table public.posts add constraint posts_ad_cues_check
  check (ad_cues is null
         or (jsonb_typeof(ad_cues) = 'array'
             and jsonb_array_length(ad_cues) between 1 and 200));
alter table public.posts add constraint posts_ad_audio_url_check
  check (ad_audio_url is null
         or (ad_audio_url like 'data:audio/%;base64,%'
             and length(ad_audio_url) <= 4000000));
alter table public.posts add constraint posts_ad_exige_video_check
  check ((ad_cues is null and ad_audio_url is null)
         or (video_url is not null and length(trim(video_url)) > 0));
do $$
begin
  begin
    alter table public.posts validate constraint posts_image_description_check;
  exception when others then
    raise notice 'posts_image_description_check ficou NOT VALID: existe foto antiga sem descricao; nada foi apagado nem inventado.';
  end;
end $$;

-- ---------- 3) Funções de permissão e leitura ----------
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

-- Limite de escrita: oficial conta separado (author_id null não
-- pode contar zero para sempre nem bloquear o Admin por posts de
-- outra pessoa). Demais tabelas mantêm o limite conhecido.
create or replace function public.paralelo_limite_escrita()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total integer;
begin
  if tg_table_name = 'posts' then
    if new.autor_oficial then
      select count(*) into v_total from public.posts
       where autor_oficial and created_at >= now() - interval '1 minute';
      if v_total >= 10 then
        raise exception 'muitas publicacoes em pouco tempo; aguarde um minuto'
          using errcode = 'P0001';
      end if;
    elsif new.author_id is not null then
      select count(*) into v_total from public.posts
       where author_id = new.author_id
         and created_at >= now() - interval '1 minute';
      if v_total >= 10 then
        raise exception 'muitas publicacoes em pouco tempo; aguarde um minuto'
          using errcode = 'P0001';
      end if;
    end if;
  elsif tg_table_name = 'comments' then
    select count(*) into v_total from public.comments
     where author_id = new.author_id
       and created_at >= now() - interval '1 minute';
    if v_total >= 30 then
      raise exception 'muitas publicacoes em pouco tempo; aguarde um minuto'
        using errcode = 'P0001';
    end if;
  elsif tg_table_name = 'momentos' then
    select count(*) into v_total from public.momentos
     where author_id = new.author_id
       and created_at >= now() - interval '1 minute';
    if v_total >= 20 then
      raise exception 'muitas publicacoes em pouco tempo; aguarde um minuto'
        using errcode = 'P0001';
    end if;
  elsif tg_table_name = 'direct_mensagens' then
    select count(*) into v_total from public.direct_mensagens
     where autor_id = new.autor_id
       and created_at >= now() - interval '1 minute';
    if v_total >= 60 then
      raise exception 'muitas publicacoes em pouco tempo; aguarde um minuto'
        using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists posts_limite_escrita on public.posts;
create trigger posts_limite_escrita
before insert on public.posts
for each row execute function public.paralelo_limite_escrita();

-- ---------- 4) Policies de posts: limpa todas, recria o conhecido ----------
alter table public.posts enable row level security;
do $$
declare
  p record;
begin
  for p in
    select policyname from pg_policies
     where schemaname = 'public' and tablename = 'posts'
  loop
    execute format('drop policy %I on public.posts', p.policyname);
  end loop;
end $$;
grant select, insert, update, delete on table public.posts to authenticated;
revoke all on table public.posts from anon, public;

create policy posts_leitura_feed_publico on public.posts
  for select to authenticated
  using (public.feed_pode_ver_post(id));

create policy posts_criar_proprio on public.posts
  for insert to authenticated
  with check (
    (not autor_oficial and (select auth.uid()) = author_id and not public.is_admin())
    or (autor_oficial and author_id is null and public.is_admin() and visibility = 'publico')
  );

create policy posts_editar_dono_admin on public.posts
  for update to authenticated
  using ((select auth.uid()) = author_id or public.is_admin())
  with check (
    (not autor_oficial and author_id is not null
      and ((select auth.uid()) = author_id or public.is_admin()))
    or (autor_oficial and author_id is null and public.is_admin())
  );

create policy posts_excluir_proprio on public.posts
  for delete to authenticated
  using ((select auth.uid()) = author_id or public.is_admin());

-- ---------- 5) RPCs só-Admin do post oficial ----------
-- Criar: valida no banco, grava retido/liberado e devolve a linha
-- conferida sem ecoar a foto (só o tamanho dela).
create or replace function public.admin_post_oficial_criar(
  p_content text,
  p_image_url text default null,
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
    raise exception 'so o administrador publica post oficial'
      using errcode = '42501';
  end if;
  if p_content is null or length(trim(p_content)) = 0 then
    raise exception 'post oficial sem texto' using errcode = '23514';
  end if;
  if p_moderation_status not in ('liberado','retido') then
    raise exception 'estado de moderacao invalido para criar'
      using errcode = '23514';
  end if;
  if p_image_url is not null
     and (p_image_description is null or length(trim(p_image_description)) = 0) then
    raise exception 'foto oficial exige descricao' using errcode = '23514';
  end if;
  if p_image_url is not null and length(p_image_url) > 2000000 then
    raise exception 'foto oficial maior que 2 MB' using errcode = '23514';
  end if;
  if p_video_url is not null and length(p_video_url) > 4000000 then
    raise exception 'video oficial maior que 4 MB' using errcode = '23514';
  end if;
  insert into public.posts (
    author_id, autor_oficial, content, image_url, image_description,
    video_url, ad_cues, ad_audio_url, visibility, community_name,
    moderation_status
  ) values (
    null, true, p_content, p_image_url, p_image_description,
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
      'video_url_tamanho', coalesce(length(post.video_url), 0),
      'created_at', post.created_at
    )
    from public.posts post where post.id = v_id
  );
end;
$$;

-- Moderar: aprovar/rejeitar qualquer post (oficial ou comum) e
-- devolver id/status gravados. Id inexistente é erro honesto.
create or replace function public.admin_post_moderar(
  p_post_id uuid,
  p_moderation_status text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_linha jsonb;
begin
  if not public.is_admin() then
    raise exception 'so o administrador modera posts'
      using errcode = '42501';
  end if;
  if p_moderation_status not in ('liberado','rejeitado') then
    raise exception 'decisao de moderacao invalida' using errcode = '23514';
  end if;
  update public.posts
     set moderation_status = p_moderation_status
   where id = p_post_id
  returning jsonb_build_object(
    'id', id,
    'author_id', author_id,
    'autor_oficial', autor_oficial,
    'moderation_status', moderation_status
  ) into v_linha;
  if v_linha is null then
    raise exception 'post nao encontrado para moderar'
      using errcode = 'P0002';
  end if;
  return v_linha;
end;
$$;

-- Fila de retidos com mídia, inclusive oficial author_id null.
create or replace function public.admin_posts_retidos()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'so o administrador ve a fila de moderacao'
      using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(linha order by linha.created_at desc)
    from (
      select
        post.id, post.author_id, post.autor_oficial, post.content,
        post.image_url, post.video_url, post.ad_cues, post.ad_audio_url,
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

-- Posts da rede para o Total do Admin, oficial incluído, sem mídia.
create or replace function public.admin_posts_lista()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'so o administrador lista posts da rede'
      using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(linha order by linha.created_at desc)
    from (
      select
        post.id, post.author_id, post.autor_oficial, post.content,
        post.created_at, post.visibility, post.moderation_status,
        autor.name as autor_nome, autor.handle as autor_handle
      from public.posts post
      left join public.profiles autor on autor.id = post.author_id
      order by post.created_at desc
      limit 200
    ) linha
  ), '[]'::jsonb);
end;
$$;


-- ---------- 6) Publicação comum foto/vídeo + momento (ordem 24) ----------
-- Leandro 31/12: foto/vídeo comum também não publicava. O caminho
-- direto dependia de INSERT+relê baixando a mídia inteira de volta
-- (data URL) com timeout curto e de policies de SELECT enxergarem
-- a linha retida. Estas RPCs gravam como o dono logado, forçam
-- retenção quando há mídia (sem provedor de filtro, nada libera no
-- escuro), validam descrição/tamanho e devolvem só id/status/
-- tamanhos — conferência forte sem ecoar a mídia.
alter table public.momentos
  add column if not exists moderation_status text not null default 'liberado';
alter table public.forum_topics
  add column if not exists moderation_status text not null default 'liberado';

create or replace function public.post_criar_midia(
  p_content text,
  p_image_url text default null,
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
  if public.is_admin() then
    raise exception 'administrador publica pelo post oficial, sem perfil'
      using errcode = '42501';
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
  if p_image_url is not null
     and (p_image_description is null or length(trim(p_image_description)) < 3) then
    raise exception 'foto exige descricao de acessibilidade' using errcode = '23514';
  end if;
  if p_image_url is not null and length(p_image_url) > 2000000 then
    raise exception 'foto maior que o teto do ParaLelo' using errcode = '23514';
  end if;
  if p_video_url is not null and length(p_video_url) > 4000000 then
    raise exception 'video maior que o teto do ParaLelo' using errcode = '23514';
  end if;
  -- Com mídia, nasce retido para moderação (sem provedor conectado
  -- ninguém finge análise). Sem mídia, liberado.
  v_status := case when p_image_url is not null or p_video_url is not null
    then 'retido' else 'liberado' end;
  insert into public.posts (
    author_id, autor_oficial, content, image_url, image_description,
    video_url, ad_cues, ad_audio_url, visibility, community_name,
    moderation_status
  ) values (
    v_autor, false, p_content, p_image_url, p_image_description,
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
      'video_url_tamanho', coalesce(length(post.video_url), 0),
      'created_at', post.created_at
    )
    from public.posts post where post.id = v_id
  );
end;
$$;

create or replace function public.momento_criar_midia(
  p_media_url text default null,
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
  if public.is_admin() then
    raise exception 'administrador nao tem momento de usuario comum'
      using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles p where p.id = v_autor) then
    raise exception 'perfil nao vinculado ao login' using errcode = '23503';
  end if;
  if p_media_url is not null and length(p_media_url) > 4000000 then
    raise exception 'midia do momento maior que o teto do ParaLelo'
      using errcode = '23514';
  end if;
  if p_media_url is not null and p_media_url like 'data:image/%'
     and (p_description is null or length(trim(p_description)) < 3) then
    raise exception 'foto do momento exige descricao' using errcode = '23514';
  end if;
  v_status := case when p_media_url is not null then 'retido' else 'liberado' end;
  insert into public.momentos (author_id, media_url, description, moderation_status)
  values (v_autor, p_media_url, p_description, v_status)
  returning id into v_id;
  return (
    select jsonb_build_object(
      'id', m.id,
      'author_id', m.author_id,
      'moderation_status', m.moderation_status,
      'media_url_tamanho', coalesce(length(m.media_url), 0),
      'created_at', m.created_at,
      'expires_at', m.expires_at
    )
    from public.momentos m where m.id = v_id
  );
end;
$$;

-- Moderação Admin de momento/tópico/mural sem depender de
-- UPDATE+SELECT RLS enxergarem a linha retida. Tabela por lista
-- fechada, nunca nome livre vindo do cliente.
create or replace function public.admin_moderar_midia(
  p_tipo text,
  p_id uuid,
  p_moderation_status text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tabela text;
  v_status text;
begin
  if not public.is_admin() then
    raise exception 'so o administrador modera' using errcode = '42501';
  end if;
  if p_moderation_status not in ('liberado','rejeitado') then
    raise exception 'estado de moderacao invalido' using errcode = '23514';
  end if;
  v_tabela := case p_tipo
    when 'momento' then 'momentos'
    when 'topico' then 'forum_topics'
    when 'mural' then 'forum_mural'
    else null
  end;
  if v_tabela is null then
    raise exception 'tipo de moderacao invalido' using errcode = '23514';
  end if;
  execute format(
    'update public.%I set moderation_status = $1 where id = $2 returning moderation_status',
    v_tabela
  ) into v_status using p_moderation_status, p_id;
  if v_status is null then
    raise exception 'item de moderacao nao encontrado' using errcode = 'P0002';
  end if;
  return jsonb_build_object('id', p_id, 'moderation_status', v_status);
end;
$$;

revoke all on function public.is_admin(),
  public.feed_bloqueio_entre(uuid, uuid),
  public.feed_amizade_aceita_entre(uuid, uuid),
  public.feed_pode_ver_post(uuid),
  public.admin_post_oficial_criar(text, text, text, text, jsonb, text, text),
  public.admin_post_moderar(uuid, text),
  public.admin_posts_retidos(),
  public.admin_posts_lista(),
  public.post_criar_midia(text, text, text, text, jsonb, text, text, text),
  public.momento_criar_midia(text, text),
  public.admin_moderar_midia(text, uuid, text)
from public, anon;
grant execute on function public.is_admin(),
  public.feed_bloqueio_entre(uuid, uuid),
  public.feed_amizade_aceita_entre(uuid, uuid),
  public.feed_pode_ver_post(uuid),
  public.admin_post_oficial_criar(text, text, text, text, jsonb, text, text),
  public.admin_post_moderar(uuid, text),
  public.admin_posts_retidos(),
  public.admin_posts_lista(),
  public.post_criar_midia(text, text, text, text, jsonb, text, text, text),
  public.momento_criar_midia(text, text),
  public.admin_moderar_midia(text, uuid, text)
to authenticated, service_role;

notify pgrst, 'reload schema';

-- Conferência sem nome forçado e sem conteúdo: RPCs, policies
-- (só o conjunto conhecido), checks, trigger e contagens.
select
  (select count(*) from public.posts) as posts_total,
  (select count(*) from public.posts where autor_oficial) as posts_oficiais,
  (select count(*) from public.posts
    where autor_oficial and moderation_status = 'retido') as oficiais_retidos,
  (select count(*) from public.posts
    where autor_oficial and moderation_status = 'liberado') as oficiais_liberados,
  (select count(*) from pg_policies
    where schemaname = 'public' and tablename = 'posts') as policies_posts_total,
  (select string_agg(policyname || ':' || cmd, ', ' order by policyname)
     from pg_policies
    where schemaname = 'public' and tablename = 'posts') as policies_posts,
  (select count(*) from pg_policies
    where schemaname = 'public' and tablename = 'posts'
      and permissive = 'RESTRICTIVE') as policies_restritivas_posts,
  (select string_agg(conname, ', ' order by conname)
     from pg_constraint
    where conrelid = 'public.posts'::regclass and contype = 'c') as checks_posts,
  exists (
    select 1 from pg_trigger
     where tgrelid = 'public.posts'::regclass
       and tgname = 'posts_limite_escrita' and not tgisinternal
  ) as trigger_limite_posts,
  to_regprocedure('public.admin_post_oficial_criar(text,text,text,text,jsonb,text,text)') is not null
    as rpc_criar_oficial,
  to_regprocedure('public.admin_post_moderar(uuid,text)') is not null
    as rpc_moderar_post,
  to_regprocedure('public.admin_posts_retidos()') is not null
    as rpc_fila_retidos,
  to_regprocedure('public.admin_posts_lista()') is not null
    as rpc_posts_lista,
  pg_get_functiondef('public.feed_pode_ver_post(uuid)'::regprocedure)
    ilike '%left join public.profiles%' as feed_left_join,
  to_regprocedure('public.post_criar_midia(text,text,text,text,jsonb,text,text,text)') is not null
    as rpc_post_comum_midia,
  to_regprocedure('public.momento_criar_midia(text,text)') is not null
    as rpc_momento_midia,
  to_regprocedure('public.admin_moderar_midia(text,uuid,text)') is not null
    as rpc_moderar_midia,
  (select count(*) from public.posts where moderation_status = 'retido') as posts_retidos_total,
  (select count(*) from public.momentos where moderation_status = 'retido') as momentos_retidos_total,
  not has_table_privilege('anon', 'public.posts', 'SELECT') as anon_sem_select;
