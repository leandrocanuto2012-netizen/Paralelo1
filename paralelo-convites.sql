-- ============================================================
-- Convites do ParaLelo — registro, aceites e revogações
-- ============================================================
-- COMO RODAR: no Supabase, projeto "Paralelo", menu SQL Editor →
-- New query → cole este arquivo inteiro → Run. É o mesmo projeto onde
-- já rodou o paralelo-banco.sql (as 11 tabelas).
--
-- PARA QUE SERVE (2026-12-07):
--  - convites: registro dos links emitidos (só o HASH do token, nunca
--    o token inteiro). Serve para sincronizar os aceites.
--  - aceites_convite: quem entrou com cada link. É isto que faz o
--    carimbo chegar ao passaporte de quem convidou.
--  - convites_revogados: links revogados. A validação no servidor
--    recusa o link em qualquer aparelho — revogar passa a valer de
--    verdade, não só na lista local de quem criou.
--
-- PERMISSÕES (leia antes de rodar): as rotas /api/convite-* usam a
-- chave publicável (anon) — não existe chave de serviço neste projeto.
-- Por isso as políticas abaixo liberam SELECT + INSERT para anon
-- nestas 3 tabelas. O que vai nelas é SÓ metadado do convite (hash do
-- token, nome e @ de quem convida, nome de quem entrou). NENHUMA senha,
-- NENHUM segredo, NENHUM token inteiro. Não há UPDATE nem DELETE para
-- anon: revogar e aceitar são sempre linhas novas (só somam).
-- As outras 11 tabelas não mudam: continuam com leitura pública e
-- escrita só autenticada.
-- ============================================================

-- ---------------- Registro dos links emitidos ----------------
create table if not exists public.convites (
  token_hash text primary key, -- SHA-256 do token (o token em si nunca é guardado)
  convidador_nome text not null,
  convidador_usuario text not null,
  apresentacao text not null default '',
  expira_em timestamptz not null,
  criado_em timestamptz not null default now()
);

-- ---------------- Aceites (quem entrou com o link) ----------------
-- Sem chave estrangeira de propósito: links antigos (cv1) foram
-- emitidos antes desta tabela existir e não têm linha em convites.
-- O aceite só é registrado depois que o servidor valida o token
-- (assinatura HMAC no cv2, validade real de 12h nos novos e revogação).
create table if not exists public.aceites_convite (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null,
  convidado_nome text not null,
  convidado_usuario text not null,
  criado_em timestamptz not null default now()
);
create index if not exists aceites_convite_token_hash_idx
  on public.aceites_convite (token_hash);

-- ---------------- Revogações ----------------
create table if not exists public.convites_revogados (
  token_hash text primary key, -- SHA-256 do token revogado
  revogado_em timestamptz not null default now()
);

-- ---------------- RLS + políticas ----------------
alter table public.convites enable row level security;
alter table public.aceites_convite enable row level security;
alter table public.convites_revogados enable row level security;

drop policy if exists leitura_publica on public.convites;
create policy leitura_publica on public.convites for select using (true);

drop policy if exists insercao_publica on public.convites;
create policy insercao_publica on public.convites for insert with check (true);

drop policy if exists leitura_publica on public.aceites_convite;
create policy leitura_publica on public.aceites_convite for select using (true);

drop policy if exists insercao_publica on public.aceites_convite;
create policy insercao_publica on public.aceites_convite for insert with check (true);

drop policy if exists leitura_publica on public.convites_revogados;
create policy leitura_publica on public.convites_revogados for select using (true);

drop policy if exists insercao_publica on public.convites_revogados;
create policy insercao_publica on public.convites_revogados for insert with check (true);

-- Grants explícitos só destas 3 tabelas de metadado do convite (sem
-- isto, projeto Supabase novo pode não expor as tabelas na API e o
-- registro do convite falha). Nenhuma outra tabela é liberada aqui.
-- UPDATE não é concedido nem necessário: o app registra com
-- ignore-duplicates (ON CONFLICT DO NOTHING), nunca upsert com
-- DO UPDATE. Convite anterior expirado/revogado não trava convite
-- novo: cada token tem hash próprio e não há unicidade por pessoa.
grant select, insert on table
  public.convites, public.aceites_convite, public.convites_revogados
to anon, authenticated;
grant all on table
  public.convites, public.aceites_convite, public.convites_revogados
to service_role;

-- ---------------- Conferência (rode depois, no mesmo editor) ----------------
-- Tem que voltar 3 linhas (uma por tabela):
-- select table_name from information_schema.tables
-- where table_schema = 'public'
-- and table_name in ('convites', 'aceites_convite', 'convites_revogados');

-- ---------------- Confirmação de WhatsApp (2026-12-29) ----------------
-- Só grava depois que o servidor conferiu o código enviado pela API
-- Business (o código nunca vai ao cliente). Cada pessoa só lê/grava
-- a própria linha. Sem rodar este trecho, a tela NÃO marca o número
-- como confirmado (erro honesto, sem sucesso falso).
create table if not exists public.whatsapp_confirmacoes (
  user_id uuid primary key references auth.users (id) on delete cascade,
  numero_mascarado text not null,
  metodo text not null default 'business',
  confirmado_em timestamptz not null default now()
);
alter table public.whatsapp_confirmacoes enable row level security;
drop policy if exists dono_le on public.whatsapp_confirmacoes;
create policy dono_le on public.whatsapp_confirmacoes
  for select using (auth.uid() = user_id);
drop policy if exists dono_grava on public.whatsapp_confirmacoes;
create policy dono_grava on public.whatsapp_confirmacoes
  for insert with check (auth.uid() = user_id);
drop policy if exists dono_atualiza on public.whatsapp_confirmacoes;
create policy dono_atualiza on public.whatsapp_confirmacoes
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ParaLelo — ciclo do convite (2026-12-30)
-- Rodar no Supabase do ParaLelo. Idempotente; não apaga login,
-- perfil, cadastro parcial, aceite nem postagem.
-- Regras: novo convite vale 12h; expirou sem cadastro cancela/exclui
-- da vaga; recusado aparece para quem convidou e libera vaga;
-- aceitou/cadastrou permanece; revogar só antes do cadastro.

alter table public.convites_revogados
  add column if not exists motivo text not null default 'revogado';

create table if not exists public.recusas_convite (
  token_hash text primary key,
  recusado_em timestamptz not null default now()
);

alter table public.recusas_convite enable row level security;
drop policy if exists leitura_publica on public.recusas_convite;
create policy leitura_publica on public.recusas_convite for select using (true);
drop policy if exists insercao_publica on public.recusas_convite;
create policy insercao_publica on public.recusas_convite for insert with check (true);
grant select, insert on table public.recusas_convite to anon, authenticated;
grant all on table public.recusas_convite to service_role;

-- Trava no banco: depois do aceite, revogação/recusa não entra e
-- nunca inibe o usuário cadastrado.
create or replace function public.convite_bloquear_encerramento_apos_aceite()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.aceites_convite where token_hash = new.token_hash) then
    raise exception 'convite ja aceito: nao e possivel revogar ou recusar depois do cadastro';
  end if;
  return new;
end;
$$;

drop trigger if exists convites_revogados_apos_aceite on public.convites_revogados;
create trigger convites_revogados_apos_aceite
before insert on public.convites_revogados
for each row execute function public.convite_bloquear_encerramento_apos_aceite();

drop trigger if exists recusas_convite_apos_aceite on public.recusas_convite;
create trigger recusas_convite_apos_aceite
before insert on public.recusas_convite
for each row execute function public.convite_bloquear_encerramento_apos_aceite();
