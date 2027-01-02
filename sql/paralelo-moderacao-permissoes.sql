-- ParaLelo — ordem 29: moderação e permissões não furáveis
-- Projeto: Supabase do ParaLelo (gkovthtnhnpizmhydwce). Idempotente;
-- rodar INTEIRO depois da ordem 28. Auditoria 01/01/2027 provou no
-- SQL: dono podia se autoaprovar por UPDATE, mídia podia nascer
-- liberada por INSERT direto, retido de momento/tópico/mural era
-- legível por terceiros, solicitante podia autoaceitar amizade e
-- Direct permitia trocar participante/editar mensagem recebida.

begin;

-- Posts: pessoal do @leandro/Admin e oficial separados; mídia nasce retida.
drop policy if exists posts_criar_proprio on public.posts;
create policy posts_criar_proprio on public.posts
  for insert to authenticated
  with check (
    (not autor_oficial and (select auth.uid()) = author_id
      and ((image_url is null and video_url is null and coalesce(images, '[]'::jsonb) = '[]'::jsonb)
        or moderation_status = 'retido'))
    or (autor_oficial and author_id is null and public.is_admin()
      and visibility = 'publico'
      and ((image_url is null and video_url is null and coalesce(images, '[]'::jsonb) = '[]'::jsonb)
        or moderation_status = 'retido'))
  );

create or replace function public.guardar_moderacao_post()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if (new.image_url is not null or new.video_url is not null
        or coalesce(new.images, '[]'::jsonb) <> '[]'::jsonb)
       and coalesce(new.moderation_status, 'liberado') <> 'retido'
       and current_user <> 'service_role' then
      new.moderation_status := 'retido';
    end if;
    return new;
  end if;
  if current_user = 'service_role' or public.is_admin() then
    return new;
  end if;
  if new.moderation_status is distinct from old.moderation_status
     or new.author_id is distinct from old.author_id
     or new.autor_oficial is distinct from old.autor_oficial then
    raise exception 'moderacao so muda pelo administrador ou provedor no servidor'
      using errcode = '42501';
  end if;
  -- Editar mídia de post liberado volta para verificação.
  if (new.image_url is distinct from old.image_url
      or new.video_url is distinct from old.video_url
      or new.images is distinct from old.images)
     and (new.image_url is not null or new.video_url is not null
       or coalesce(new.images, '[]'::jsonb) <> '[]'::jsonb) then
    new.moderation_status := 'retido';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_guardar_moderacao_post on public.posts;
create trigger trg_guardar_moderacao_post
before insert or update on public.posts
for each row execute function public.guardar_moderacao_post();

-- Momentos/tópicos/mural: mesma guarda quando a tabela/colunas existem.
create or replace function public.guardar_moderacao_generica()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_novo jsonb := to_jsonb(new);
  v_antigo jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else '{}'::jsonb end;
  v_tem_midia boolean;
begin
  v_tem_midia := coalesce(v_novo->>'media_url', v_novo->>'image_url', v_novo->>'video_url') is not null
    or coalesce(v_novo->'images', '[]'::jsonb) <> '[]'::jsonb;
  if tg_op = 'INSERT' then
    if v_tem_midia and coalesce(v_novo->>'moderation_status', 'liberado') <> 'retido'
       and current_user <> 'service_role' then
      new := jsonb_populate_record(new, jsonb_build_object('moderation_status', 'retido'));
    end if;
    return new;
  end if;
  if current_user = 'service_role' or public.is_admin() then
    return new;
  end if;
  if v_novo->>'moderation_status' is distinct from v_antigo->>'moderation_status'
     or v_novo->>'author_id' is distinct from v_antigo->>'author_id' then
    raise exception 'moderacao so muda pelo administrador ou provedor no servidor'
      using errcode = '42501';
  end if;
  if v_tem_midia and (
       v_novo->>'media_url' is distinct from v_antigo->>'media_url'
       or v_novo->>'image_url' is distinct from v_antigo->>'image_url'
       or v_novo->>'video_url' is distinct from v_antigo->>'video_url'
       or v_novo->'images' is distinct from v_antigo->'images') then
    new := jsonb_populate_record(new, jsonb_build_object('moderation_status', 'retido'));
  end if;
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['momentos', 'forum_topics', 'forum_mural']
  loop
    if to_regclass('public.' || t) is not null
       and exists (select 1 from information_schema.columns
                   where table_schema = 'public' and table_name = t
                     and column_name = 'moderation_status') then
      execute format('drop trigger if exists trg_guardar_moderacao_%I on public.%I', t, t);
      execute format(
        'create trigger trg_guardar_moderacao_%I before insert or update on public.%I '
        'for each row execute function public.guardar_moderacao_generica()', t, t);
    end if;
  end loop;
end $$;

-- Leitura de terceiros: só liberado, vigente no momento, perfil visível.
drop policy if exists momentos_leitura_segura on public.momentos;
create policy momentos_leitura_segura on public.momentos
  for select to authenticated
  using (
    author_id = (select auth.uid()) or public.is_admin()
    or (coalesce(moderation_status, 'liberado') = 'liberado'
      and expires_at > now() and public.seg_pode_ver_perfil(author_id))
  );

do $$
begin
  if to_regclass('public.forum_topics') is not null then
    execute 'drop policy if exists topics_leitura_segura on public.forum_topics';
    if exists (select 1 from information_schema.columns
               where table_schema = 'public' and table_name = 'forum_topics'
                 and column_name = 'moderation_status') then
      execute 'create policy topics_leitura_segura on public.forum_topics for select to authenticated '
        'using (author_id=(select auth.uid()) or public.is_admin() or '
        '(coalesce(moderation_status,''liberado'')=''liberado'' and public.seg_pode_ver_perfil(author_id)))';
    else
      execute 'create policy topics_leitura_segura on public.forum_topics for select to authenticated '
        'using (author_id=(select auth.uid()) or public.is_admin() or public.seg_pode_ver_perfil(author_id))';
    end if;
  end if;
  if to_regclass('public.forum_mural') is not null then
    execute 'drop policy if exists mural_leitura_segura on public.forum_mural';
    if exists (select 1 from information_schema.columns
               where table_schema = 'public' and table_name = 'forum_mural'
                 and column_name = 'moderation_status') then
      execute 'create policy mural_leitura_segura on public.forum_mural for select to authenticated '
        'using (author_id=(select auth.uid()) or public.is_admin() or '
        '(coalesce(moderation_status,''liberado'')=''liberado'' and public.seg_pode_ver_perfil(author_id)))';
    else
      execute 'create policy mural_leitura_segura on public.forum_mural for select to authenticated '
        'using (author_id=(select auth.uid()) or public.is_admin() or public.seg_pode_ver_perfil(author_id))';
    end if;
  end if;
end $$;

-- Amizade: destinatário aceita/recusa pendente; solicitante cancela
-- pendente; ninguém troca os lados nem reabre decisão.
create or replace function public.guardar_transicao_amizade()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if current_user = 'service_role' or public.is_admin() then
    return new;
  end if;
  if new.solicitante_id is distinct from old.solicitante_id
     or new.amigo_id is distinct from old.amigo_id then
    raise exception 'amizade nao troca os lados' using errcode = '42501';
  end if;
  if old.status = 'pendente' and v_uid = old.amigo_id
     and new.status in ('aceita', 'recusada') then
    return new;
  end if;
  if old.status = 'pendente' and v_uid = old.solicitante_id
     and new.status = 'cancelada' then
    return new;
  end if;
  if new.status is distinct from old.status then
    raise exception 'transicao de amizade nao permitida para voce'
      using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_guardar_transicao_amizade on public.amizades;
create trigger trg_guardar_transicao_amizade
before update on public.amizades
for each row execute function public.guardar_transicao_amizade();

-- Direct: participantes imutáveis; mensagem recebida só muda lida_em.
create or replace function public.guardar_direct_conversa()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if current_user <> 'service_role'
     and (new.participante_a is distinct from old.participante_a
       or new.participante_b is distinct from old.participante_b
       or new.criada_por is distinct from old.criada_por) then
    raise exception 'conversa nao troca participantes' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_guardar_direct_conversa on public.direct_conversas;
create trigger trg_guardar_direct_conversa
before update on public.direct_conversas
for each row execute function public.guardar_direct_conversa();

create or replace function public.guardar_direct_mensagem()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if current_user = 'service_role' or public.is_admin() then
    return new;
  end if;
  if new.conversa_id is distinct from old.conversa_id
     or new.autor_id is distinct from old.autor_id
     or new.texto is distinct from old.texto
     or new.created_at is distinct from old.created_at then
    raise exception 'mensagem do Direct nao pode ser editada' using errcode = '42501';
  end if;
  if new.lida_em is distinct from old.lida_em and v_uid = old.autor_id then
    raise exception 'quem enviou nao marca a propria mensagem como lida'
      using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_guardar_direct_mensagem on public.direct_mensagens;
create trigger trg_guardar_direct_mensagem
before update on public.direct_mensagens
for each row execute function public.guardar_direct_mensagem();

commit;

notify pgrst, 'reload schema';

select
  exists (select 1 from pg_trigger where tgname = 'trg_guardar_moderacao_post' and not tgisinternal)
    as guarda_post_existe,
  exists (select 1 from pg_trigger where tgname = 'trg_guardar_transicao_amizade' and not tgisinternal)
    as guarda_amizade_existe,
  exists (select 1 from pg_trigger where tgname = 'trg_guardar_direct_mensagem' and not tgisinternal)
    as guarda_direct_existe,
  (select count(*) from pg_policies
   where schemaname = 'public'
     and policyname in ('momentos_leitura_segura', 'topics_leitura_segura', 'mural_leitura_segura'))
    as policies_leitura_segura;
