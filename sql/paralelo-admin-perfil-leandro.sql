-- ParaLelo — ordem 25: perfil social @leandro dentro do Admin
-- Projeto: Supabase do ParaLelo (gkovthtnhnpizmhydwce). NUNCA rodar
-- no ERP ou no EDRAS. Idempotente; rodar INTEIRO depois da ordem 24.
-- Regra do Leandro (01/01/2027): perfil dentro do ADM de novo, mesmo
-- com função social. O login Admin 2012 tem @leandro e usa feed,
-- perfil, amigos, Direct e comunidades, além da Área Admin. Post
-- oficial e convite oficial seguem separados dentro da Área Admin.
-- Nunca apaga histórico: @ órfão sem login vira arquivo invisível;
-- @ de pessoa real com login nunca é tomado.

begin;

-- 1) Tira os bloqueios da regra antiga (Admin sem perfil/relação).
drop trigger if exists trg_profiles_admin_sem_perfil on public.profiles;
do $$
begin
  if to_regclass('public.amizades') is not null then
    execute 'drop trigger if exists trg_amizades_admin_sem_perfil on public.amizades';
  end if;
  if to_regclass('public.direct_conversas') is not null then
    execute 'drop trigger if exists trg_direct_admin_sem_perfil on public.direct_conversas';
  end if;
end $$;

-- 2) Perfil do Admin volta a ser visível pelas regras normais
-- (visibilidade escolhida, amizade, Direct, vínculo, comunidade,
-- bloqueio e empresa aprovada continuam valendo para todo mundo).
create or replace function public.seg_pode_ver_perfil(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = p_id
      and (
        p.id = (select auth.uid())
        or public.is_admin()
        or (
          not public.seg_bloqueio_entre((select auth.uid()), p.id)
          and (
            (p.visivel_na_rede and (coalesce(p.account_type, 'pessoal') <> 'empresarial' or p.business_status = 'aprovada'))
            or public.seg_amizade_aceita((select auth.uid()), p.id)
            or exists (select 1 from public.direct_conversas d where (d.participante_a = (select auth.uid()) and d.participante_b = p.id) or (d.participante_b = (select auth.uid()) and d.participante_a = p.id))
            or exists (select 1 from public.saude_vinculos v where v.status = 'ativo' and ((v.paciente_id = (select auth.uid()) and v.medico_id = p.id) or (v.medico_id = (select auth.uid()) and v.paciente_id = p.id)))
            or exists (select 1 from public.memberships m1 join public.memberships m2 on m2.community_id = m1.community_id
                      where m1.user_id = (select auth.uid()) and m1.status = 'ativo' and m2.user_id = p.id and m2.status = 'ativo')
          )
        )
      )
  );
$$;
revoke all on function public.seg_pode_ver_perfil(uuid) from public, anon;
grant execute on function public.seg_pode_ver_perfil(uuid) to authenticated, service_role;

-- Lista de usuários do Admin inclui o @leandro do próprio Admin.
create or replace function public.admin_perfis_resumo()
returns table(id uuid, name text, handle text, account_type text, business_status text, visivel_na_rede boolean, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.name, p.handle, p.account_type, p.business_status, p.visivel_na_rede, p.created_at
  from public.profiles p
  where public.is_admin()
  order by p.created_at asc
  limit 500;
$$;
revoke all on function public.admin_perfis_resumo() from public, anon;
grant execute on function public.admin_perfis_resumo() to authenticated, service_role;

-- 3) Post pessoal do Admin (@leandro) e post oficial separados.
-- A policy antiga barrava post pessoal de Admin; agora dono posta
-- como pessoa e oficial continua author_id null + is_admin.
drop policy if exists posts_criar_proprio on public.posts;
create policy posts_criar_proprio on public.posts
  for insert to authenticated
  with check (
    (not autor_oficial and (select auth.uid()) = author_id)
    or (autor_oficial and author_id is null and public.is_admin() and visibility = 'publico')
  );

-- RPCs de mídia pessoal deixam de barrar o Admin: ele publica como
-- @leandro (retido com mídia, igual a todo mundo). O oficial segue
-- pela RPC admin_post_oficial_criar da ordem 23/24.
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

revoke all on function public.post_criar_midia(text, text, text, text, jsonb, text, text, text),
  public.momento_criar_midia(text, text) from public, anon;
grant execute on function public.post_criar_midia(text, text, text, text, jsonb, text, text, text),
  public.momento_criar_midia(text, text) to authenticated, service_role;

-- 4) Vincula @leandro ao login Admin com segurança.
-- Órfão sem login: @ vira arquivo e some da rede, histórico fica.
-- Pessoa real com login dona do @: recusa, nunca toma.
create or replace function public.admin_garantir_perfil_leandro()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := (select auth.uid());
  v_orfao uuid;
  v_dono_real uuid;
  v_nome text;
begin
  if v_admin is null or not public.is_admin() then
    raise exception 'so o administrador vincula o perfil @leandro' using errcode = '42501';
  end if;
  select p.id into v_dono_real
  from public.profiles p
  join auth.users u on u.id = p.id
  where lower(replace(coalesce(p.handle, ''), '@', '')) = 'leandro'
    and p.id <> v_admin
  limit 1;
  if v_dono_real is not null then
    raise exception '@leandro pertence a uma conta real com login; nao foi tomado'
      using errcode = '23505';
  end if;
  select p.id into v_orfao
  from public.profiles p
  where lower(replace(coalesce(p.handle, ''), '@', '')) = 'leandro'
    and p.id <> v_admin
    and not exists (select 1 from auth.users u where u.id = p.id)
  limit 1;
  if v_orfao is not null then
    update public.profiles
    set handle = '@leandro-arquivo-' || left(replace(v_orfao::text, '-', ''), 8),
        visivel_na_rede = false
    where id = v_orfao;
  end if;
  select coalesce(nullif(trim(p.name), ''), 'Leandro') into v_nome
  from public.profiles p where p.id = v_admin;
  insert into public.profiles (id, name, handle, account_type, visivel_na_rede)
  values (v_admin, coalesce(v_nome, 'Leandro'), '@leandro', 'pessoal', true)
  on conflict (id) do update
    set name = coalesce(nullif(trim(public.profiles.name), ''), excluded.name),
        handle = '@leandro',
        account_type = 'pessoal',
        visivel_na_rede = true;
  return jsonb_build_object(
    'ok', true,
    'id', v_admin,
    'handle', '@leandro',
    'orfao_arquivado', v_orfao is not null
  );
end;
$$;
revoke all on function public.admin_garantir_perfil_leandro() from public, anon;
grant execute on function public.admin_garantir_perfil_leandro() to authenticated, service_role;

commit;

notify pgrst, 'reload schema';

-- Conferência (sem nome forçado de usuário comum; @leandro é a
-- regra pedida): função existe, triggers antigos fora, quantos
-- perfis @leandro e quantos arquivos de órfão existem.
select
  to_regprocedure('public.admin_garantir_perfil_leandro()') is not null
    as admin_garantir_perfil_leandro_existe,
  not exists (
    select 1 from pg_trigger
    where tgname in ('trg_profiles_admin_sem_perfil',
                     'trg_amizades_admin_sem_perfil',
                     'trg_direct_admin_sem_perfil')
      and not tgisinternal
  ) as triggers_admin_sem_perfil_fora,
  (select count(*) from public.profiles
    where lower(replace(coalesce(handle, ''), '@', '')) = 'leandro')
    as perfis_leandro,
  (select count(*) from public.profiles
    where handle like '@leandro-arquivo-%')
    as orfaos_arquivados;
