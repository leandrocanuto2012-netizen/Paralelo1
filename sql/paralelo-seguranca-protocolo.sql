-- ParaLelo — protocolo de segurança no banco (2026-12-30)
-- Rodar no Supabase do ParaLelo (projeto gkovthtnhnpizmhydwce),
-- depois de sql/README.md ordem 1 a 13. Idempotente. Não apaga conta,
-- perfil, post, Direct, denúncia nem aceite.
--
-- Entrega:
-- 1. rate limit no banco para post/comentário/momento/Direct, porque
--    escrita direta via REST não passa pelo middleware do app;
-- 2. auditoria mínima sem conteúdo sensível, só Admin lê;
-- 3. solicitação de exclusão de conta/dados registrada no banco,
--    sem fingir que a exclusão já foi executada.
-- Não declara certificação/conformidade. Testar permissão negativa
-- com anon, outro usuário, invisível, bloqueado e Admin depois de rodar.

create index if not exists posts_autor_created_idx
  on public.posts (author_id, created_at desc);
create index if not exists comments_autor_created_idx
  on public.comments (author_id, created_at desc);
create index if not exists momentos_autor_created_idx
  on public.momentos (author_id, created_at desc);
create index if not exists direct_mensagens_autor_created_idx
  on public.direct_mensagens (autor_id, created_at desc);

create or replace function public.paralelo_limite_escrita()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_autor uuid;
  v_limite integer;
  v_total integer;
begin
  if tg_table_name = 'direct_mensagens' then
    v_autor := new.autor_id;
    v_limite := 60;
    select count(*) into v_total
      from public.direct_mensagens
     where autor_id = v_autor
       and created_at >= now() - interval '1 minute';
  elsif tg_table_name = 'posts' then
    v_autor := new.author_id;
    v_limite := 10;
    select count(*) into v_total
      from public.posts
     where author_id = v_autor
       and created_at >= now() - interval '1 minute';
  elsif tg_table_name = 'comments' then
    v_autor := new.author_id;
    v_limite := 30;
    select count(*) into v_total
      from public.comments
     where author_id = v_autor
       and created_at >= now() - interval '1 minute';
  elsif tg_table_name = 'momentos' then
    v_autor := new.author_id;
    v_limite := 20;
    select count(*) into v_total
      from public.momentos
     where author_id = v_autor
       and created_at >= now() - interval '1 minute';
  else
    return new;
  end if;

  if v_total >= v_limite then
    raise exception 'muitas publicacoes em pouco tempo; aguarde um minuto'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists posts_limite_escrita on public.posts;
create trigger posts_limite_escrita
before insert on public.posts
for each row execute function public.paralelo_limite_escrita();

drop trigger if exists comments_limite_escrita on public.comments;
create trigger comments_limite_escrita
before insert on public.comments
for each row execute function public.paralelo_limite_escrita();

drop trigger if exists momentos_limite_escrita on public.momentos;
create trigger momentos_limite_escrita
before insert on public.momentos
for each row execute function public.paralelo_limite_escrita();

drop trigger if exists direct_mensagens_limite_escrita on public.direct_mensagens;
create trigger direct_mensagens_limite_escrita
before insert on public.direct_mensagens
for each row execute function public.paralelo_limite_escrita();

-- Auditoria mínima: ação e ids, sem senha/token/conteúdo/contato.
create table if not exists public.auditoria_seguranca (
  id uuid primary key default gen_random_uuid(),
  ator_id uuid references auth.users(id) on delete set null,
  acao text not null check (char_length(acao) between 3 and 80),
  alvo_tipo text check (alvo_tipo is null or char_length(alvo_tipo) <= 40),
  alvo_id text check (alvo_id is null or char_length(alvo_id) <= 120),
  criado_em timestamptz not null default now()
);
alter table public.auditoria_seguranca enable row level security;
drop policy if exists auditoria_admin_le on public.auditoria_seguranca;
create policy auditoria_admin_le
  on public.auditoria_seguranca
  for select
  using (public.is_admin());
revoke all on table public.auditoria_seguranca from anon, authenticated;
grant select on table public.auditoria_seguranca to authenticated;
grant all on table public.auditoria_seguranca to service_role;

-- Solicitação LGPD de exclusão: registrar não é excluir. Admin conclui
-- pelo processo documentado e só então marca concluida.
create table if not exists public.solicitacoes_exclusao_dados (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pendente'
    check (status in ('pendente', 'em-analise', 'concluida', 'recusada-com-motivo')),
  motivo_recusa text check (motivo_recusa is null or char_length(motivo_recusa) <= 500),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (user_id, status)
);
alter table public.solicitacoes_exclusao_dados enable row level security;
drop policy if exists exclusao_dono_cria on public.solicitacoes_exclusao_dados;
create policy exclusao_dono_cria
  on public.solicitacoes_exclusao_dados
  for insert
  with check ((select auth.uid()) = user_id and status = 'pendente');
drop policy if exists exclusao_dono_ou_admin_le on public.solicitacoes_exclusao_dados;
create policy exclusao_dono_ou_admin_le
  on public.solicitacoes_exclusao_dados
  for select
  using ((select auth.uid()) = user_id or public.is_admin());
drop policy if exists exclusao_admin_atualiza on public.solicitacoes_exclusao_dados;
create policy exclusao_admin_atualiza
  on public.solicitacoes_exclusao_dados
  for update
  using (public.is_admin())
  with check (public.is_admin());
revoke all on table public.solicitacoes_exclusao_dados from anon;
grant select, insert, update on table public.solicitacoes_exclusao_dados to authenticated;
grant all on table public.solicitacoes_exclusao_dados to service_role;

-- Conferência de leitura: deve listar as duas tabelas novas.
select table_name
from information_schema.tables
where table_schema = 'public'
  and table_name in ('auditoria_seguranca', 'solicitacoes_exclusao_dados')
order by table_name;
