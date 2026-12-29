-- =====================================================================
-- ParaLelo — banco v2 (RLS por dono)
-- Base: src/paralelo-banco.sql (HEAD 2d1e06c)
--
-- O que esta v2 muda em relação à v1:
--   1. Acaba a "leitura_publica" (select using(true) p/ qualquer um,
--      inclusive anon) e a "escrita_autenticada" (for all p/ qualquer
--      usuário logado mexer na linha de outro).
--   2. profiles.id passa a ser o id do auth.users (FK), sem
--      gen_random_uuid(): perfil nasce ligado ao login, nunca solto.
--   3. Leitura de conteúdo (posts, momentos, comunidades, fórum,
--      comentários, reações, membros, perfis) só para authenticated.
--   4. service_links (Banco & Gov) e whatsapp_connections: só o dono
--      lê e escreve. Ninguém mais, nem logado.
--   5. Escrita (insert/update/delete) só do dono:
--      auth.uid() = author_id / user_id / id, conforme a tabela.
--   6. anon perde todos os grants nas tabelas: sem leitura anônima
--      de dado pessoal (nem de conteúdo).
--
-- Garantias deste script:
--   * Idempotente: pode rodar de novo sem erro e sem duplicar nada
--     (create if not exists, drop policy if exists / recria, grants
--     repetidos não fazem mal).
--   * NÃO apaga dados: nenhum delete/truncate/drop table. Só caem
--     POLÍTICAS antigas (drop policy), que são recriadas na forma
--     nova logo abaixo. Linhas existentes ficam intactas.
--   * Se já existir perfil órfão (ex.: o seed 'Leandro' da v1, com id
--     aleatório que não existe no auth.users), a FK entra como
--     NOT VALID: vale para inserts/updates novos, preserva o que já
--     existe e avisa no log. Ver "RISCOS" no fim do arquivo.
--
-- Onde rodar: SQL Editor do Supabase do ParaLelo (schema auth precisa
-- existir — é o do Supabase Auth). NÃO rodar no projeto do ERP/EDRAS.
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- 1. Tabelas (mesma estrutura da v1; create if not exists = se a
--    tabela já existe, nada é recriado nem alterado aqui)
-- ---------------------------------------------------------------------

-- Perfis: id = id do usuário no auth.users (FK adicionada na seção 2,
-- de forma protegida, para não falhar se já houver perfil órfão).
-- Sem default: quem cria o perfil informa id = auth.uid().
create table if not exists public.profiles (
  id uuid primary key,
  name text not null,
  handle text unique,
  bio text,
  avatar_url text,
  cover_url text,
  whatsapp_number text,
  whatsapp_connected boolean not null default false,
  font_size text not null default 'normal' check (font_size in ('small','normal','large')),
  high_contrast boolean not null default false,
  libras_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Posts (descrição obrigatória quando há foto — acessibilidade visual)
create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  content text not null,
  image_url text,
  image_description text,
  audio_description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (image_url is null or (image_description is not null and length(trim(image_description)) > 0))
);

-- Reações: só Amei / Curti / Boa ideia (uma por pessoa por post)
create table if not exists public.post_reactions (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  reaction text not null check (reaction in ('Amei','Curti','Boa ideia')),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

-- Comentários
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  content text not null,
  created_at timestamptz not null default now()
);

-- Momentos (stories de 24h)
create table if not exists public.momentos (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  media_url text,
  description text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours')
);

-- Comunidades: created_by (novo na v2) é quem criou e só ele edita/
-- exclui. As comunidades do seed ficam com created_by null = só o
-- service_role (painel/SQL) mexe nelas, nenhum usuário comum.
create table if not exists public.communities (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

-- Se communities já existia da v1 (sem created_by), adiciona a coluna.
-- Linhas existentes ficam com null — nenhum dado é apagado/alterado.
alter table public.communities
  add column if not exists created_by uuid
  references public.profiles(id) on delete set null default auth.uid();

-- Conta empresarial/clínica (cadastro exigente): tipo da conta e dados
-- públicos da empresa (nome fantasia, razão social, CNPJ, segmento,
-- responsável/cargo, registro profissional, contato comercial, endereço
-- completo, descrição, especialidades, convênios, acessibilidade do
-- local, horários e site). É dado comercial público da conta, legível
-- por usuário logado igual ao resto do perfil; a declaração de
-- responsabilidade NÃO vai para o banco. Idempotente.
alter table public.profiles
  add column if not exists account_type text not null default 'pessoal'
  check (account_type in ('pessoal','empresarial'));
alter table public.profiles
  add column if not exists business_data jsonb;

-- Validação da conta empresarial pelo administrador (Leandro): a
-- conta abre aguardando ('pendente'); só 'aprovada' usa a rede.
-- Quem decide é o administrador — a empresa não se aprova sozinha
-- (trigger + política abaixo). Idempotente.
alter table public.profiles
  add column if not exists business_status text not null default 'pendente'
  check (business_status in ('pendente','aprovada','rejeitada'));
alter table public.profiles
  add column if not exists business_validation jsonb;

-- Administradores da rede no banco (só o Leandro). Depois de rodar
-- este SQL e criar/entrar na conta do banco no app, inclua o seu
-- usuário aqui pelo SQL Editor (troque o e-mail pelo seu):
--   insert into public.admins (user_id)
--   select id from auth.users where email = 'SEU-EMAIL-AQUI'
--   on conflict (user_id) do nothing;
create table if not exists public.admins (
  user_id uuid primary key,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
-- Sem política para authenticated/anon: ninguém lê nem escreve a
-- lista de administradores pelo app; só service_role/SQL Editor.

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admins a where a.user_id = (select auth.uid())
  );
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;

-- A empresa não se aprova: insert empresarial nasce 'pendente' e
-- mudar business_status/business_validation só o administrador
-- (ou service_role, que não tem auth.uid()).
create or replace function public.guard_business_validation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or public.is_admin() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.account_type = 'empresarial' and new.business_status <> 'pendente' then
      raise exception 'validacao: conta empresarial nasce aguardando o administrador';
    end if;
  elsif new.business_status is distinct from old.business_status
     or new.business_validation is distinct from old.business_validation then
    raise exception 'validacao: só o administrador muda o status da conta empresarial';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_business_validation() from public, anon;
drop trigger if exists trg_profiles_guard_business on public.profiles;
create trigger trg_profiles_guard_business
  before insert or update on public.profiles
  for each row execute function public.guard_business_validation();

create table if not exists public.memberships (
  community_id uuid not null references public.communities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (community_id, user_id)
);

-- Fóruns
create table if not exists public.forum_topics (
  id uuid primary key default gen_random_uuid(),
  community_id uuid references public.communities(id) on delete set null,
  author_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  content text not null,
  audio_description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.forum_replies (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references public.forum_topics(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  content text not null,
  audio_description text,
  created_at timestamptz not null default now()
);

-- Banco & Gov (só nome e link, nunca senha) — privado do dono
create table if not exists public.service_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('banco','gov')),
  name text not null,
  url text not null,
  created_at timestamptz not null default now()
);

-- Conexão WhatsApp — privada do dono
create table if not exists public.whatsapp_connections (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  phone_masked text,
  connected_at timestamptz not null default now(),
  disconnected_at timestamptz
);

-- ---------------------------------------------------------------------
-- 2. profiles.id ligado ao auth.users
--    - Tira o default gen_random_uuid() se a tabela veio da v1
--      (id aleatório não pode mais nascer).
--    - Adiciona a FK como NOT VALID se ainda não existir: ela já
--      barra insert/update novo com id fora do auth.users, mas não
--      falha nem apaga perfil antigo órfão (seed da v1).
--    - Se não houver órfão nenhum, valida a FK na hora (estado final
--      ideal). Se houver, avisa quantos são e segue — a checagem no
--      fim do arquivo lista quem são para corrigir na mão.
--    - on delete cascade: apagar o usuário no Auth apaga o perfil e,
--      em cascata, posts/comentários/etc. dele (apagar conta apaga
--      os dados da conta). Se não quiser isso, trocar para restrict
--      ANTES de rodar — decisão do Leandro, ver RISCOS.
-- ---------------------------------------------------------------------
alter table public.profiles alter column id drop default;

do $$
declare
  orfaos integer;
  ja_validada boolean;
begin
  if to_regclass('auth.users') is null then
    raise warning 'auth.users não existe neste banco: FK de profiles NÃO criada. Rode no Supabase do ParaLelo.';
    return;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_id_auth_users_fk'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_id_auth_users_fk
      foreign key (id) references auth.users(id) on delete cascade
      not valid;
  end if;

  select count(*) into orfaos
  from public.profiles p
  where not exists (select 1 from auth.users u where u.id = p.id);

  select convalidated into ja_validada
  from pg_constraint
  where conname = 'profiles_id_auth_users_fk'
    and conrelid = 'public.profiles'::regclass;

  if orfaos = 0 and not ja_validada then
    alter table public.profiles validate constraint profiles_id_auth_users_fk;
    raise notice 'FK profiles -> auth.users validada: todos os perfis têm login.';
  elsif orfaos > 0 then
    raise warning 'ATENÇÃO: % perfil(is) sem usuário no auth.users (ex.: seed da v1). FK ficou NOT VALID: insert novo já exige login, mas os órfãos foram PRESERVADOS. Corrija ligando cada um a um auth.users e rode este script de novo para validar.', orfaos;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 3. Índices (os da v1 + os que faltavam p/ dono/comunidade)
-- ---------------------------------------------------------------------
create index if not exists idx_posts_author on public.posts(author_id, created_at desc);
create index if not exists idx_posts_created on public.posts(created_at desc);
create index if not exists idx_comments_post on public.comments(post_id, created_at);
create index if not exists idx_comments_author on public.comments(author_id, created_at desc);
create index if not exists idx_reactions_post on public.post_reactions(post_id, reaction);
create index if not exists idx_reactions_user on public.post_reactions(user_id);
create index if not exists idx_topics_community on public.forum_topics(community_id, created_at desc);
create index if not exists idx_topics_author on public.forum_topics(author_id, created_at desc);
create index if not exists idx_replies_topic on public.forum_replies(topic_id, created_at);
create index if not exists idx_replies_author on public.forum_replies(author_id, created_at desc);
create index if not exists idx_momentos_author on public.momentos(author_id, created_at desc);
create index if not exists idx_momentos_expires on public.momentos(expires_at desc);
create index if not exists idx_memberships_user on public.memberships(user_id);
create index if not exists idx_communities_created_by on public.communities(created_by);
create index if not exists idx_service_links_user on public.service_links(user_id);

-- ---------------------------------------------------------------------
-- 4. updated_at automático (search_path fixo = sem brecha de função)
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated on public.profiles;
create trigger trg_profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();
drop trigger if exists trg_posts_updated on public.posts;
create trigger trg_posts_updated before update on public.posts
  for each row execute function public.set_updated_at();
drop trigger if exists trg_topics_updated on public.forum_topics;
create trigger trg_topics_updated before update on public.forum_topics
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 5. RLS ligado nas 11 tabelas
--    (sem "force": o dono das tabelas/service_role continua podendo
--    administrar pelo painel; quem usa anon/authenticated obedece
--    às políticas abaixo)
-- ---------------------------------------------------------------------
alter table public.profiles             enable row level security;
alter table public.posts                enable row level security;
alter table public.post_reactions       enable row level security;
alter table public.comments             enable row level security;
alter table public.momentos             enable row level security;
alter table public.communities          enable row level security;
alter table public.memberships          enable row level security;
alter table public.forum_topics         enable row level security;
alter table public.forum_replies        enable row level security;
alter table public.service_links        enable row level security;
alter table public.whatsapp_connections enable row level security;

-- ---------------------------------------------------------------------
-- 6. Limpa TODAS as políticas atuais das 11 tabelas e recria só as
--    da v2. Motivo: política permissiva antiga esquecida (ex.:
--    "leitura_publica" da v1 ou um "allow all" criado no painel)
--    continua valendo em paralelo (OR) e furaria a v2.
--    Isso apaga só regra de acesso, nenhum dado.
-- ---------------------------------------------------------------------
do $$
declare
  pol record;
begin
  for pol in
    select tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in (
        'profiles','posts','post_reactions','comments','momentos',
        'communities','memberships','forum_topics','forum_replies',
        'service_links','whatsapp_connections'
      )
  loop
    execute format('drop policy if exists %I on public.%I', pol.policyname, pol.tablename);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 7. Políticas v2
--    Regras:
--    - Toda política é "to authenticated": anon não tem política
--      nenhuma (e também perde os grants na seção 8).
--    - (select auth.uid()) em vez de auth.uid() solto: o Postgres
--      avalia uma vez por consulta, não linha a linha (performance).
--    - Update tem using + with check do dono: ninguém edita linha
--      alheia nem transfere a autoria para outro.
-- ---------------------------------------------------------------------

-- profiles: logado lê perfil de todo mundo (nome, foto, bio...);
-- só o dono cria/edita/apaga o próprio perfil (id = auth.uid()).
-- ATENÇÃO: whatsapp_number está nesta tabela, então logado lê o
-- número dos outros — ver RISCOS (migrar p/ whatsapp_connections).
create policy profiles_leitura_autenticados on public.profiles
  for select to authenticated using (true);
create policy profiles_criar_proprio on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);
create policy profiles_editar_proprio on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);
create policy profiles_excluir_proprio on public.profiles
  for delete to authenticated using ((select auth.uid()) = id);
-- Administrador (tabela admins) edita perfil alheio só para validar
-- a conta empresarial (aprovar/rejeitar na fila do Admin).
create policy profiles_editar_admin on public.profiles
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- posts: logado lê; só o autor escreve/edita/apaga.
create policy posts_leitura_autenticados on public.posts
  for select to authenticated using (true);
create policy posts_criar_proprio on public.posts
  for insert to authenticated with check ((select auth.uid()) = author_id);
create policy posts_editar_proprio on public.posts
  for update to authenticated
  using ((select auth.uid()) = author_id)
  with check ((select auth.uid()) = author_id);
create policy posts_excluir_proprio on public.posts
  for delete to authenticated using ((select auth.uid()) = author_id);

-- post_reactions: logado lê (contagem de Amei/Curti/Boa ideia);
-- cada um só cria/troca/remove a própria reação.
create policy reactions_leitura_autenticados on public.post_reactions
  for select to authenticated using (true);
create policy reactions_criar_propria on public.post_reactions
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy reactions_editar_propria on public.post_reactions
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy reactions_excluir_propria on public.post_reactions
  for delete to authenticated using ((select auth.uid()) = user_id);

-- comments: logado lê; só o autor escreve/edita/apaga.
create policy comments_leitura_autenticados on public.comments
  for select to authenticated using (true);
create policy comments_criar_proprio on public.comments
  for insert to authenticated with check ((select auth.uid()) = author_id);
create policy comments_editar_proprio on public.comments
  for update to authenticated
  using ((select auth.uid()) = author_id)
  with check ((select auth.uid()) = author_id);
create policy comments_excluir_proprio on public.comments
  for delete to authenticated using ((select auth.uid()) = author_id);

-- momentos: logado lê os vigentes (24h); o autor continua vendo os
-- próprios vencidos. Só o autor escreve/edita/apaga.
create policy momentos_leitura_autenticados on public.momentos
  for select to authenticated
  using (expires_at > now() or (select auth.uid()) = author_id);
create policy momentos_criar_proprio on public.momentos
  for insert to authenticated with check ((select auth.uid()) = author_id);
create policy momentos_editar_proprio on public.momentos
  for update to authenticated
  using ((select auth.uid()) = author_id)
  with check ((select auth.uid()) = author_id);
create policy momentos_excluir_proprio on public.momentos
  for delete to authenticated using ((select auth.uid()) = author_id);

-- communities: logado lê; quem cria vira dono (created_by) e só ele
-- edita/apaga. Seed (created_by null) só muda via service_role.
create policy communities_leitura_autenticados on public.communities
  for select to authenticated using (true);
create policy communities_criar_propria on public.communities
  for insert to authenticated with check ((select auth.uid()) = created_by);
create policy communities_editar_propria on public.communities
  for update to authenticated
  using ((select auth.uid()) = created_by)
  with check ((select auth.uid()) = created_by);
create policy communities_excluir_propria on public.communities
  for delete to authenticated using ((select auth.uid()) = created_by);

-- memberships: logado lê quem participa (contagem/lista de membros);
-- cada um só entra/sai por si (user_id = auth.uid()).
create policy memberships_leitura_autenticados on public.memberships
  for select to authenticated using (true);
create policy memberships_entrar_proprio on public.memberships
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy memberships_editar_proprio on public.memberships
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy memberships_sair_proprio on public.memberships
  for delete to authenticated using ((select auth.uid()) = user_id);

-- forum_topics / forum_replies: logado lê; só o autor escreve.
create policy topics_leitura_autenticados on public.forum_topics
  for select to authenticated using (true);
create policy topics_criar_proprio on public.forum_topics
  for insert to authenticated with check ((select auth.uid()) = author_id);
create policy topics_editar_proprio on public.forum_topics
  for update to authenticated
  using ((select auth.uid()) = author_id)
  with check ((select auth.uid()) = author_id);
create policy topics_excluir_proprio on public.forum_topics
  for delete to authenticated using ((select auth.uid()) = author_id);

create policy replies_leitura_autenticados on public.forum_replies
  for select to authenticated using (true);
create policy replies_criar_propria on public.forum_replies
  for insert to authenticated with check ((select auth.uid()) = author_id);
create policy replies_editar_propria on public.forum_replies
  for update to authenticated
  using ((select auth.uid()) = author_id)
  with check ((select auth.uid()) = author_id);
create policy replies_excluir_propria on public.forum_replies
  for delete to authenticated using ((select auth.uid()) = author_id);

-- service_links (Banco & Gov): SÓ O DONO, inclusive leitura.
create policy service_links_leitura_dono on public.service_links
  for select to authenticated using ((select auth.uid()) = user_id);
create policy service_links_criar_proprio on public.service_links
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy service_links_editar_proprio on public.service_links
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy service_links_excluir_proprio on public.service_links
  for delete to authenticated using ((select auth.uid()) = user_id);

-- whatsapp_connections: SÓ O DONO, inclusive leitura.
create policy whatsapp_leitura_dono on public.whatsapp_connections
  for select to authenticated using ((select auth.uid()) = user_id);
create policy whatsapp_criar_propria on public.whatsapp_connections
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy whatsapp_editar_propria on public.whatsapp_connections
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy whatsapp_excluir_propria on public.whatsapp_connections
  for delete to authenticated using ((select auth.uid()) = user_id);


-- ---------------------------------------------------------------------
-- 7b. Filas do Admin no banco (nada local): denúncias, alertas,
--     bloqueios e acessos. Denúncia/alerta: qualquer logado cria;
--     ler/resolver/marcar/bloquear: só o administrador (is_admin).
--     Acessos: logado registra o próprio; só admin lê a lista.
-- ---------------------------------------------------------------------
create table if not exists public.denuncias (
  id text primary key,
  autor_id uuid references public.profiles(id) on delete set null,
  alvo_tipo text not null,
  alvo_id text not null,
  alvo_texto text not null default '',
  motivo text not null,
  detalhe text,
  status text not null default 'pendente'
    check (status in ('pendente','resolvida-manter','resolvida-apagar','resolvida-bloquear')),
  resolvida_em timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.alertas_admin (
  id text primary key,
  tipo text not null,
  texto text not null,
  lido boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.bloqueios (
  usuario text primary key,
  motivo text not null default '',
  created_at timestamptz not null default now()
);
create table if not exists public.acessos (
  id uuid primary key default gen_random_uuid(),
  usuario text not null,
  acao text not null,
  created_at timestamptz not null default now()
);
alter table public.denuncias enable row level security;
alter table public.alertas_admin enable row level security;
alter table public.bloqueios enable row level security;
alter table public.acessos enable row level security;

drop policy if exists denuncias_criar_logado on public.denuncias;
create policy denuncias_criar_logado on public.denuncias
  for insert to authenticated with check ((select auth.uid()) = autor_id);
drop policy if exists denuncias_admin on public.denuncias;
create policy denuncias_admin on public.denuncias
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists alertas_criar_logado on public.alertas_admin;
create policy alertas_criar_logado on public.alertas_admin
  for insert to authenticated with check (true);
drop policy if exists alertas_admin on public.alertas_admin;
create policy alertas_admin on public.alertas_admin
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists bloqueios_admin on public.bloqueios;
create policy bloqueios_admin on public.bloqueios
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists bloqueios_leitura_logado on public.bloqueios;
create policy bloqueios_leitura_logado on public.bloqueios
  for select to authenticated using (true);
drop policy if exists acessos_criar_logado on public.acessos;
create policy acessos_criar_logado on public.acessos
  for insert to authenticated with check (true);
drop policy if exists acessos_admin on public.acessos;
create policy acessos_admin on public.acessos
  for select to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------
-- 8. Grants: anon/public sem nada; authenticated com CRUD (quem
--    filtra linha a linha é o RLS acima); service_role total
--    (backend/painel, ignora RLS no Supabase).
--    Sem grant, nem a política salva: as duas camadas fechadas.
-- ---------------------------------------------------------------------
revoke all on table
  public.profiles, public.posts, public.post_reactions, public.comments,
  public.momentos, public.communities, public.memberships,
  public.forum_topics, public.forum_replies, public.service_links,
  public.whatsapp_connections, public.denuncias, public.alertas_admin,
  public.bloqueios, public.acessos
from anon, public;

revoke all on table
  public.profiles, public.posts, public.post_reactions, public.comments,
  public.momentos, public.communities, public.memberships,
  public.forum_topics, public.forum_replies, public.service_links,
  public.whatsapp_connections, public.denuncias, public.alertas_admin,
  public.bloqueios, public.acessos
from authenticated;

grant select, insert, update, delete on table
  public.profiles, public.posts, public.post_reactions, public.comments,
  public.momentos, public.communities, public.memberships,
  public.forum_topics, public.forum_replies, public.service_links,
  public.whatsapp_connections, public.denuncias, public.alertas_admin,
  public.bloqueios, public.acessos
to authenticated;

grant all on table
  public.profiles, public.posts, public.post_reactions, public.comments,
  public.momentos, public.communities, public.memberships,
  public.forum_topics, public.forum_replies, public.service_links,
  public.whatsapp_connections, public.denuncias, public.alertas_admin,
  public.bloqueios, public.acessos
to service_role;

grant usage on schema public to authenticated, service_role;

-- Função de trigger: sem execute para anon/public.
revoke all on function public.set_updated_at() from public, anon;
grant execute on function public.set_updated_at() to authenticated, service_role;

-- ---------------------------------------------------------------------
-- 9. Dados iniciais: só as comunidades (nome público, sem dado
--    pessoal). O seed de perfil da v1 ('Leandro', id aleatório) NÃO
--    é recriado: perfil agora nasce do cadastro no Auth + insert com
--    id = auth.uid(), ex. (NÃO executado, é só o modelo):
--      insert into public.profiles (id, name, handle)
--      values (auth.uid(), 'Leandro', '@leandro');
-- ---------------------------------------------------------------------
insert into public.communities (name, description) values
  ('Acessibilidade', 'Acesso para todos, sempre'),
  ('ParaFala', 'Comunicação para todos'),
  ('ParaMarket', 'Loja e produtos'),
  ('ParaBank', 'Banco e finanças'),
  ('ParaSafe', 'Segurança e SOS'),
  ('Metaverso', 'Mundos e encontros')
on conflict (name) do nothing;

-- =====================================================================
-- 10. CHECAGEM FINAL
--     No SQL Editor do Supabase aparece o resultado da ÚLTIMA consulta
--     (o resumo). As consultas de detalhe acima do resumo podem ser
--     rodadas uma a uma se algo vier diferente do esperado.
-- =====================================================================

-- Detalhe 1: perfis órfãos (sem auth.users) — esperado: 0 linhas.
-- Se aparecer o seed 'Leandro', ele precisa ser ligado a um login
-- real antes de a FK validar (ver RISCOS). Nada foi apagado.
select p.id, p.name, p.handle, p.created_at
from public.profiles p
where not exists (select 1 from auth.users u where u.id = p.id)
order by p.created_at;

-- Detalhe 2: políticas vigentes — esperado: 53 linhas, todas com
-- roles = {authenticated}, nenhuma leitura "true" em service_links/
-- whatsapp_connections, nenhuma política para anon/public.
select tablename, policyname, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'public'
order by tablename, cmd, policyname;

-- Detalhe 3: grants de anon/authenticated — esperado: NENHUMA linha
-- com grantee = 'anon' (nem 'PUBLIC'); authenticated com
-- SELECT/INSERT/UPDATE/DELETE nas tabelas.
select table_name, grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and grantee in ('anon', 'authenticated', 'PUBLIC')
order by table_name, grantee, privilege_type;

-- Resumo (última consulta = o que o SQL Editor mostra):
--   tabelas_com_rls .......... esperado 16 (11 + admins + 4 filas do Admin)
--   politicas ................ esperado 53, todas authenticated
--   grants_anon .............. esperado 0
--   perfis_orfaos ............ esperado 0 (se > 0, ver Detalhe 1)
--   fk_profiles_validada ..... esperado true
select
  (select count(*) from pg_class c
     join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relrowsecurity
      and c.relname in ('profiles','posts','post_reactions','comments',
        'momentos','communities','memberships','forum_topics',
        'forum_replies','service_links','whatsapp_connections',
        'admins','denuncias','alertas_admin','bloqueios','acessos')
  ) as tabelas_com_rls,
  (select count(*) from pg_policies where schemaname = 'public') as politicas,
  (select count(*) from pg_policies
    where schemaname = 'public' and roles <> '{authenticated}') as politicas_fora_authenticated,
  (select count(*) from information_schema.role_table_grants
    where table_schema = 'public' and grantee in ('anon', 'PUBLIC')) as grants_anon,
  (select count(*) from public.profiles p
    where not exists (select 1 from auth.users u where u.id = p.id)) as perfis_orfaos,
  (select convalidated from pg_constraint
    where conname = 'profiles_id_auth_users_fk'
      and conrelid = 'public.profiles'::regclass) as fk_profiles_validada,
  (select count(*) from public.profiles) as total_profiles,
  (select count(*) from public.communities) as total_communities,
  (select count(*) from public.posts) as total_posts;

-- =====================================================================
-- RISCOS / DECISÕES QUE FICAM PARA O LEANDRO (não resolvidos aqui)
--
-- 1. Seed órfão: se a v1 já rodou, existe profile 'Leandro' (@leandro)
--    com id aleatório, sem auth.users. Este script NÃO apaga nem
--    religa: a FK fica NOT VALID (insert novo já exige login) e a
--    checagem lista o órfão. Correção manual: criar o usuário no
--    Auth, criar o profile com id = uid dele e, se o órfão tiver
--    posts/etc., reapontar author_id/user_id para o uid novo antes
--    de remover o órfão — ou, se o órfão não tiver nada ligado,
--    removê-lo. Depois rodar este script de novo: a FK valida.
--    Atenção: handle '@leandro' é unique — o profile novo com o
--    mesmo handle só entra depois de tratar o órfão.
--
-- 2. whatsapp_number em profiles é legível por qualquer logado
--    (profiles_leitura_autenticados). O número mascarado já tem casa
--    privada (whatsapp_connections.phone_masked, só dono). Recomendado:
--    parar de gravar whatsapp_number em profiles (deixar null) e, numa
--    v3, remover a coluna ou criar view pública sem ela. Não feito
--    aqui para não quebrar o app atual nem apagar dado.
--
-- 3. App precisa mudar junto: insert em profiles tem que mandar
--    id = auth.uid() (hoje o espelho em lib/supabase.ts omite o id e
--    author_id/user_id vão null). Sem login real, escrita autenticada
--    continua recusada — agora por dono, não só por papel. Leitura
--    com chave anon também para de funcionar (era o furo da v1):
--    o app tem que ler logado.
--
-- 4. on delete cascade profiles->auth.users: apagar usuário no Auth
--    apaga perfil + conteúdo dele em cascata. Bom para "apagar minha
--    conta" (LGPD), perigoso se apagar usuário por engano no painel.
--    Alternativa: on delete restrict (trava a exclusão até limpar o
--    perfil). Trocar ANTES de rodar, se preferir.
--
-- 5. Comunidades do seed (created_by null) nenhum usuário edita/
--    exclui — só service_role/painel. Se um dia precisar de admin de
--    comunidade, isso pede tabela de papéis (moderador etc.), fora
--    do escopo desta v2. Idem moderação de posts/comentários alheios:
--    hoje nem admin pelo app apaga conteúdo de outro (só service_role).
--
-- 6. Momentos vencidos somem para os outros (só o autor vê). Se a
--    tela de "meus momentos"/arquivo esperava listar vencidos de
--    todo mundo, ela muda de comportamento — é o sentido dos 24h,
--    mas conferir no teste visual.
--
-- 7. memberships/post_reactions/comments têm leitura para logados
--    (lista de membros, contagem de reações, comentários). Se
--    participação em comunidade for considerada dado sensível, fechar
--    memberships para só o dono é trocar uma política — decisão dele.
-- =====================================================================
