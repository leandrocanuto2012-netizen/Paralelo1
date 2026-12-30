-- ParaLelo — Caso Tanko + só 2012 de ADM (2026-12-30)
-- Rodar no Supabase do ParaLelo (projeto gkovthtnhnpizmhydwce) DEPOIS
-- dos SQLs anteriores (v2, convites, Direct, busca amigos, buscas
-- áreas, visibilidade, saúde). Idempotente. Não apaga conta/perfil.
--
-- Decisão do Leandro: somente leandrocanuto2012@gmail.com é
-- administrador. Este SQL garante o 2012 em public.admins ANTES de
-- remover os demais — nunca tranca o Leandro fora. Se o 2012 ainda
-- não existir em auth.users, NADA é removido e o aviso aparece.
-- Conta/perfil do 2025 (Google) continua existindo, só sem poder
-- Admin. Tanko não vira Admin.

-- 1. Visibilidade legada explícita (se o SQL de visibilidade ainda
-- não rodou, esta coluna nasce aqui; legado = false até a pessoa
-- marcar "Ficar visível na rede" no Perfil).
alter table public.profiles
  add column if not exists visivel_na_rede boolean not null default false;

-- 2. Dono do convite por id da conta do banco (além do e-mail):
-- contagem/passaporte reconhecem a identidade sem depender só do
-- e-mail da sessão que criou.
alter table public.convites
  add column if not exists convidador_id uuid;

-- 3. Aceite único por convite+convidado (idempotente no banco).
-- Se já houver duplicados antigos, não falha: avisa e segue — o
-- servidor já deduplica na leitura/contagem.
do $$
begin
  if exists (
    select 1 from public.aceites_convite
    group by token_hash, lower(trim(convidado_usuario))
    having count(*) > 1
  ) then
    raise notice 'aceites_convite tem duplicados antigos: indice unico nao criado, servidor deduplica na contagem';
  else
    create unique index if not exists uq_aceites_convite_token_convidado
      on public.aceites_convite (token_hash, lower(trim(convidado_usuario)));
  end if;
end $$;

-- 4. Só 2012 de ADM: garante primeiro, remove depois.
do $$
declare
  v_2012 uuid;
begin
  select id into v_2012
  from auth.users
  where lower(email) = 'leandrocanuto2012@gmail.com'
  order by created_at asc
  limit 1;

  if v_2012 is null then
    raise notice 'ATENCAO: leandrocanuto2012@gmail.com ainda nao existe em auth.users. Nenhum admin foi removido. Entre uma vez com Facebook/e-mail 2012 e rode de novo.';
    return;
  end if;

  insert into public.admins (user_id) values (v_2012)
  on conflict (user_id) do nothing;

  delete from public.admins where user_id <> v_2012;
  raise notice 'Admin unico garantido: somente leandrocanuto2012@gmail.com em public.admins.';
end $$;

-- Conferência: admins restantes (tem que ser só o 2012), usuários
-- Tanko no banco (nome/@/visibilidade, sem contato) e aceites dele.
select u.email as admin_email
from public.admins a join auth.users u on u.id = a.user_id;

select p.name, p.handle, p.account_type, p.business_status, p.visivel_na_rede, p.created_at
from public.profiles p
where lower(p.name) like '%tanko%' or lower(coalesce(p.handle, '')) like '%tanko%';

select convidado_nome, convidado_usuario, criado_em
from public.aceites_convite
where lower(convidado_nome) like '%tanko%' or lower(convidado_usuario) like '%tanko%';
