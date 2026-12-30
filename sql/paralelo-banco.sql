create extension if not exists "pgcrypto";

-- ---------------- Perfis ----------------
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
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

-- ---------------- Posts ----------------
create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  content text not null,
  image_url text,
  -- descrição obrigatória quando há foto (acessibilidade visual)
  image_description text,
  audio_description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (image_url is null or (image_description is not null and length(trim(image_description)) > 0))
);

-- ---------------- Reações: só Amei / Curti / Boa ideia ----------------
create table if not exists public.post_reactions (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  reaction text not null check (reaction in ('Amei','Curti','Boa ideia')),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

-- ---------------- Comentários ----------------
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  content text not null,
  created_at timestamptz not null default now()
);

-- ---------------- Momentos (stories) ----------------
create table if not exists public.momentos (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  media_url text,
  description text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours')
);

-- ---------------- Comunidades ----------------
create table if not exists public.communities (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  created_at timestamptz not null default now()
);

create table if not exists public.memberships (
  community_id uuid not null references public.communities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (community_id, user_id)
);

-- ---------------- Fóruns ----------------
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

-- ---------------- Banco & Gov (só nome e link, nunca senha) ----------------
create table if not exists public.service_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('banco','gov')),
  name text not null,
  url text not null,
  created_at timestamptz not null default now()
);

-- ---------------- Conexão WhatsApp ----------------
create table if not exists public.whatsapp_connections (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  phone_masked text,
  connected_at timestamptz not null default now(),
  disconnected_at timestamptz
);

-- ---------------- Índices ----------------
create index if not exists idx_posts_author on public.posts(author_id, created_at desc);
create index if not exists idx_posts_created on public.posts(created_at desc);
create index if not exists idx_comments_post on public.comments(post_id, created_at);
create index if not exists idx_reactions_post on public.post_reactions(post_id, reaction);
create index if not exists idx_topics_community on public.forum_topics(community_id, created_at desc);
create index if not exists idx_replies_topic on public.forum_replies(topic_id, created_at);
create index if not exists idx_momentos_author on public.momentos(author_id, created_at desc);

-- ---------------- updated_at automático ----------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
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

-- ---------------- RLS (teste: leitura pública, escrita autenticada) ----------------
-- Para teste rápido. Em produção, troque por políticas por usuário.
alter table public.profiles enable row level security;
alter table public.posts enable row level security;
alter table public.post_reactions enable row level security;
alter table public.comments enable row level security;
alter table public.momentos enable row level security;
alter table public.communities enable row level security;
alter table public.memberships enable row level security;
alter table public.forum_topics enable row level security;
alter table public.forum_replies enable row level security;
alter table public.service_links enable row level security;
alter table public.whatsapp_connections enable row level security;

do $$
declare t text;
begin
  for t in select unnest(array[
    'profiles','posts','post_reactions','comments','momentos',
    'communities','memberships','forum_topics','forum_replies',
    'service_links','whatsapp_connections'
  ]) loop
    execute format('drop policy if exists %I on public.%I', 'leitura_publica', t);
    execute format('create policy leitura_publica on public.%I for select using (true)', t);
    execute format('drop policy if exists %I on public.%I', 'escrita_autenticada', t);
    execute format('create policy escrita_autenticada on public.%I for all using (auth.role() = ''authenticated'') with check (auth.role() = ''authenticated'')', t);
  end loop;
end $$;

-- ---------------- Dados iniciais (teste) ----------------
insert into public.profiles (name, handle, bio)
values ('Leandro', '@leandro', 'Primeiro post do ParaLelo')
on conflict (handle) do nothing;

insert into public.communities (name, description) values
  ('Acessibilidade', 'Acesso para todos, sempre'),
  ('ParaFala', 'Comunicação para todos'),
  ('ParaMarket', 'Loja e produtos'),
  ('ParaBank', 'Banco e finanças'),
  ('ParaSafe', 'Segurança e SOS'),
  ('Metaverso', 'Mundos e encontros')
on conflict (name) do nothing;

-- Checagem rápida
select 'profiles' as tabela, count(*) from public.profiles
union all select 'communities', count(*) from public.communities
union all select 'posts', count(*) from public.posts;
