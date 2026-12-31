-- ParaLelo — ADM só Admin + @ reivindicável + post oficial persiste
-- (30/12/2026, ordem 20). Rodar no Supabase do ParaLelo
-- (projeto gkovthtnhnpizmhydwce), depois das ordens 17, 18 e 19.
-- Idempotente. Não apaga conta, perfil, post nem histórico.
--
-- Regras do Leandro:
--  1) ADM só tem funções de Admin (tela); post oficial nasce dentro
--     da Área Admin como ParaLelo · Admin, sem perfil de pessoa.
--  2) @leandro será de uma conta comum convidada, separada do ADM.
--     @ preso em perfil órfão sem login pode ser reservado pelo
--     Admin para o e-mail dessa conta e reivindicado por ela; o
--     perfil órfão NÃO é apagado (o @ dele vira @<handle>-arquivo-<id>
--     e todas as dependências/histórico ficam). @ de pessoa real
--     com login nunca é tomado. Admin não reivindica @.
--  3) Defeito provado 30/12: post oficial foto retido não guardava,
--     aprovar não gravava, F5 fila vazia/total 0. Este arquivo garante
--     colunas/políticas/grants do post oficial e da moderação, e o
--     app degrada sem colunas opcionais vazias (audiodescrição).

-- ---------- 1) Post oficial: colunas, check, grants, políticas ----------
alter table public.posts add column if not exists autor_oficial boolean not null default false;
alter table public.posts add column if not exists visibility text not null default 'publico';
alter table public.posts add column if not exists community_name text;
alter table public.posts add column if not exists moderation_status text not null default 'liberado';
alter table public.posts add column if not exists video_url text;
alter table public.posts add column if not exists ad_cues jsonb;
alter table public.posts add column if not exists ad_audio_url text;
alter table public.posts alter column author_id drop not null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'posts_autor_ou_oficial_check' and conrelid = 'public.posts'::regclass) then
    alter table public.posts add constraint posts_autor_ou_oficial_check
      check ((autor_oficial and author_id is null) or (not autor_oficial and author_id is not null));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'posts_moderation_status_check' and conrelid = 'public.posts'::regclass) then
    alter table public.posts add constraint posts_moderation_status_check
      check (moderation_status in ('liberado','retido','rejeitado'));
  end if;
end $$;

grant select, insert, update, delete on table public.posts to authenticated;
revoke all on table public.posts from anon;

-- Escrita: comum só post próprio (nunca Admin como pessoa);
-- oficial só Admin, público, sem author_id. Moderação (update do
-- status) é do dono ou do Admin, inclusive no post oficial.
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
    (not autor_oficial and author_id is not null and ((select auth.uid()) = author_id or public.is_admin()))
    or (autor_oficial and author_id is null and public.is_admin())
  );
drop policy if exists posts_excluir_proprio on public.posts;
create policy posts_excluir_proprio on public.posts
  for delete to authenticated
  using ((select auth.uid()) = author_id or public.is_admin());

-- ---------- 2) Reserva e histórico de @ ----------
create table if not exists public.handle_reservas (
  handle text primary key,
  email_reservado text not null,
  criado_por uuid,
  criado_em timestamptz not null default now(),
  usado_em timestamptz,
  usado_por uuid
);
create table if not exists public.handle_historico (
  id uuid primary key default gen_random_uuid(),
  handle_antigo text not null,
  handle_novo text,
  perfil_id uuid,
  liberado_para uuid,
  motivo text not null,
  criado_em timestamptz not null default now()
);
alter table public.handle_reservas enable row level security;
alter table public.handle_historico enable row level security;
revoke all on table public.handle_reservas, public.handle_historico from public, anon, authenticated;
grant all on table public.handle_reservas, public.handle_historico to service_role;

-- @ normalizado único (@leandro = leandro = LEANDRO). Se já houver
-- duplicado antigo, avisa e não derruba o arquivo: as RPCs abaixo
-- conferem todas as formas antes de liberar/reivindicar.
do $$
begin
  begin
    create unique index if not exists profiles_handle_normalizado_uidx
      on public.profiles (lower(ltrim(trim(handle), '@')))
      where handle is not null and trim(handle) <> '';
  exception when unique_violation then
    raise notice 'handle duplicado antigo existe; indice normalizado nao criado, RPC confere todas as formas';
  end;
end $$;

create or replace function public.paralelo_handle_normalizado(p_handle text)
returns text language sql immutable set search_path = '' as $$
  select lower(ltrim(trim(coalesce(p_handle, '')), '@'));
$$;
revoke all on function public.paralelo_handle_normalizado(text) from public, anon;
grant execute on function public.paralelo_handle_normalizado(text) to authenticated, service_role;

-- Admin reserva um @ livre ou preso em órfão sem login para o e-mail
-- da conta comum. E-mail de Admin é recusado: ADM não tem @.
create or replace function public.admin_reservar_handle(p_handle text, p_email text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_handle text := public.paralelo_handle_normalizado(p_handle);
  v_email text := lower(trim(coalesce(p_email, '')));
  v_dono record;
begin
  if not public.is_admin() then
    return jsonb_build_object('ok', false, 'mensagem', 'Só o administrador reserva @.');
  end if;
  if v_handle !~ '^[a-z0-9][a-z0-9._-]{1,28}[a-z0-9]$' or v_handle like '%..%'
     or v_handle in ('admin','administrador','paralelo','universo-paralelo','suporte','oficial','sistema','root','moderador') then
    return jsonb_build_object('ok', false, 'mensagem', 'Esse @ não pode ser reservado.');
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    return jsonb_build_object('ok', false, 'mensagem', 'Escreva o e-mail da conta comum.');
  end if;
  if exists (select 1 from auth.users u join public.admins a on a.user_id = u.id where lower(u.email) = v_email) then
    return jsonb_build_object('ok', false, 'mensagem', 'Esse e-mail é do administrador. ADM não tem @; use o e-mail da conta comum separada.');
  end if;
  select p.id, exists (select 1 from auth.users u where u.id = p.id) as tem_login
    into v_dono
    from public.profiles p
   where public.paralelo_handle_normalizado(p.handle) = v_handle
   limit 1;
  if found and v_dono.tem_login then
    return jsonb_build_object('ok', false, 'mensagem', 'Esse @ já é de uma pessoa com login. Não pode ser reservado nem tomado.');
  end if;
  insert into public.handle_reservas (handle, email_reservado, criado_por)
  values (v_handle, v_email, (select auth.uid()))
  on conflict (handle) do update
    set email_reservado = excluded.email_reservado,
        criado_por = excluded.criado_por,
        criado_em = now(), usado_em = null, usado_por = null;
  return jsonb_build_object('ok', true, 'handle', '@' || v_handle,
    'mensagem', 'Reservado: @' || v_handle || ' para ' || v_email || '. A conta comum reivindica em Perfil → Reivindicar @.');
end;
$$;

-- Admin libera @ preso em perfil órfão sem login, preservando a
-- linha e todo o histórico (o @ antigo vira arquivo).
create or replace function public.admin_liberar_handle(p_handle text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_handle text := public.paralelo_handle_normalizado(p_handle);
  v_dono record;
  v_arquivo text;
begin
  if not public.is_admin() then
    return jsonb_build_object('ok', false, 'mensagem', 'Só o administrador libera @.');
  end if;
  select p.id, p.handle, exists (select 1 from auth.users u where u.id = p.id) as tem_login
    into v_dono
    from public.profiles p
   where public.paralelo_handle_normalizado(p.handle) = v_handle
   for update;
  if not found then
    return jsonb_build_object('ok', true, 'handle', '@' || v_handle, 'mensagem', 'Esse @ já está livre.');
  end if;
  if v_dono.tem_login then
    return jsonb_build_object('ok', false, 'mensagem', 'Esse @ é de uma pessoa com login. Não pode ser liberado nem tomado.');
  end if;
  v_arquivo := '@' || v_handle || '-arquivo-' || substr(v_dono.id::text, 1, 8);
  update public.profiles set handle = v_arquivo, visivel_na_rede = false where id = v_dono.id;
  insert into public.handle_historico (handle_antigo, handle_novo, perfil_id, motivo)
  values ('@' || v_handle, v_arquivo, v_dono.id, 'orfao-sem-login-liberado-admin');
  return jsonb_build_object('ok', true, 'handle', '@' || v_handle,
    'mensagem', 'Liberado: @' || v_handle || ' está livre. O perfil antigo sem login ficou como ' || v_arquivo || ', sem apagar histórico.');
end;
$$;

-- Conta comum reivindica o @. Livre: direto (respeitando reserva de
-- outro e-mail). Preso em órfão: só com reserva do Admin para o
-- e-mail dela. De pessoa real: nunca. Admin: nunca.
create or replace function public.reivindicar_handle(p_handle text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_handle text := public.paralelo_handle_normalizado(p_handle);
  v_email text;
  v_reserva record;
  v_tem_reserva boolean := false;
  v_dono record;
  v_arquivo text;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'mensagem', 'Entre na sua conta ParaLelo e tente de novo.');
  end if;
  if public.is_admin() then
    return jsonb_build_object('ok', false, 'mensagem', 'Administrador não tem perfil nem @. Entre com a conta comum convidada.');
  end if;
  if v_handle !~ '^[a-z0-9][a-z0-9._-]{1,28}[a-z0-9]$' or v_handle like '%..%'
     or v_handle in ('admin','administrador','paralelo','universo-paralelo','suporte','oficial','sistema','root','moderador') then
    return jsonb_build_object('ok', false, 'mensagem', 'Esse @ não pode ser usado.');
  end if;
  if not exists (select 1 from public.profiles where id = v_uid) then
    return jsonb_build_object('ok', false, 'mensagem', 'Complete seu cadastro primeiro e depois reivindique o @ em Perfil.');
  end if;
  select lower(email) into v_email from auth.users where id = v_uid;
  select * into v_reserva from public.handle_reservas where handle = v_handle for update;
  v_tem_reserva := found;
  if v_tem_reserva and v_reserva.usado_em is null and lower(v_reserva.email_reservado) <> coalesce(v_email, '') then
    return jsonb_build_object('ok', false, 'mensagem', 'Esse @ está reservado para outra conta pelo administrador.');
  end if;
  select p.id, p.handle, exists (select 1 from auth.users u where u.id = p.id) as tem_login
    into v_dono
    from public.profiles p
   where public.paralelo_handle_normalizado(p.handle) = v_handle
   for update;
  if found and v_dono.id = v_uid then
    return jsonb_build_object('ok', true, 'handle', '@' || v_handle, 'mensagem', 'Esse @ já é seu: @' || v_handle || '.');
  end if;
  if found and v_dono.tem_login then
    return jsonb_build_object('ok', false, 'mensagem', 'Esse @ já está em uso por outra pessoa. Escolha outro @.');
  end if;
  if found and not v_dono.tem_login then
    if not v_tem_reserva or lower(v_reserva.email_reservado) <> coalesce(v_email, '') then
      return jsonb_build_object('ok', false, 'mensagem', 'Esse @ está preso num cadastro antigo sem login. Peça ao administrador para reservar esse @ para o seu e-mail e tente de novo.');
    end if;
    v_arquivo := '@' || v_handle || '-arquivo-' || substr(v_dono.id::text, 1, 8);
    update public.profiles set handle = v_arquivo, visivel_na_rede = false where id = v_dono.id;
    insert into public.handle_historico (handle_antigo, handle_novo, perfil_id, liberado_para, motivo)
    values ('@' || v_handle, v_arquivo, v_dono.id, v_uid, 'orfao-sem-login-reivindicado-com-reserva');
  end if;
  update public.profiles set handle = '@' || v_handle where id = v_uid;
  if v_tem_reserva then
    update public.handle_reservas set usado_em = now(), usado_por = v_uid where handle = v_handle;
  end if;
  return jsonb_build_object('ok', true, 'handle', '@' || v_handle,
    'mensagem', 'Pronto: seu @ agora é @' || v_handle || ', gravado no ParaLelo.');
end;
$$;

revoke all on function public.admin_reservar_handle(text, text),
  public.admin_liberar_handle(text),
  public.reivindicar_handle(text) from public, anon;
grant execute on function public.admin_reservar_handle(text, text),
  public.admin_liberar_handle(text),
  public.reivindicar_handle(text) to authenticated, service_role;

notify pgrst, 'reload schema';

-- Conferência sem nome forçado: estrutura e contagens por estado.
select
  (select count(*) from public.posts where autor_oficial) as posts_oficiais,
  (select count(*) from public.posts where autor_oficial and moderation_status = 'retido') as oficiais_retidos,
  (select count(*) from public.posts where autor_oficial and moderation_status = 'liberado') as oficiais_liberados,
  (select count(*) from public.handle_reservas where usado_em is null) as reservas_pendentes,
  (select count(*) from public.handle_historico) as handles_arquivados,
  to_regprocedure('public.reivindicar_handle(text)') is not null as reivindicar_existe,
  to_regprocedure('public.admin_reservar_handle(text,text)') is not null as reservar_existe;
