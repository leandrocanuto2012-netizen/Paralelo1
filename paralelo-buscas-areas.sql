-- ParaLelo — Procurar nas áreas + mural dos Fóruns (2026-12-29)
-- Rodar no Supabase do ParaLelo DEPOIS do SQL v2, do Direct e da
-- busca de amigos. Idempotente: pode rodar de novo sem duplicar.
-- Não apaga dados.
--
-- Farmácias/Clínicas/Médicos/Fóruns procuram no que já existe
-- (profiles empresariais aprovadas, communities, forum_topics) e
-- não precisam de tabela nova. Este SQL só cria:
--   1. declaração de mentor no perfil (só quem se declarar aparece
--      na busca de mentores);
--   2. mural de avisos dos Fóruns (forum_mural), com RLS: logado lê,
--      só o dono publica como ele mesmo, apagar só dono ou admin.

-- 1. Mentor declarado
alter table public.profiles
  add column if not exists mentor boolean not null default false;
alter table public.profiles
  add column if not exists mentor_area text;

-- 2. Mural de avisos dos Fóruns
create table if not exists public.forum_mural (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  titulo text,
  texto text not null check (length(trim(texto)) > 0),
  foto_url text,
  foto_descricao text,
  created_at timestamptz not null default now(),
  check (foto_url is null or (foto_descricao is not null and length(trim(foto_descricao)) > 0))
);
alter table public.forum_mural enable row level security;

drop policy if exists mural_leitura_autenticados on public.forum_mural;
create policy mural_leitura_autenticados on public.forum_mural
  for select to authenticated using (true);
drop policy if exists mural_criar_proprio on public.forum_mural;
create policy mural_criar_proprio on public.forum_mural
  for insert to authenticated
  with check ((select auth.uid()) = author_id);
drop policy if exists mural_excluir_dono_admin on public.forum_mural;
create policy mural_excluir_dono_admin on public.forum_mural
  for delete to authenticated
  using ((select auth.uid()) = author_id or public.is_admin());

revoke all on table public.forum_mural from public, anon;
grant select, insert, delete on table public.forum_mural to authenticated;
grant all on table public.forum_mural to service_role;

create index if not exists idx_forum_mural_created
  on public.forum_mural(created_at desc);
create index if not exists idx_profiles_mentor
  on public.profiles(mentor) where mentor;
