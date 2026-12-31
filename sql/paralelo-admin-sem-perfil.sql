-- ParaLelo — ADM não tem perfil (regra do Leandro, 2026-12-30)
-- Rodar no Supabase do ParaLelo (projeto gkovthtnhnpizmhydwce),
-- depois da ordem 1 a 17 de sql/README.md. Idempotente, sem nome
-- forçado: vale para qualquer linha de public.admins.
-- O que faz:
--  1) Post oficial do Admin sem perfil comum: posts.autor_oficial,
--     author_id pode ser null SOMENTE em post oficial; post comum
--     continua exigindo autor com perfil.
--  2) Login Admin não cria perfil social (trigger barra INSERT em
--     profiles com id de admin) e não aparece em busca/perfil
--     público/lista de usuários do Admin.
--  3) Perfil antigo ligado ao login Admin: fica invisível e só é
--     desvinculado (apagado) se NÃO tiver nenhuma dependência
--     (post/comentário/reação/momento/amizade/comunidade/Direct/
--     fórum/mural/saúde). Com dependência, nada é apagado: continua
--     invisível, fora de busca, e a conferência no fim mostra.
--     Perfil órfão sem login (seed antigo) não é tocado.
-- Nunca apaga conta Auth, post, aceite de convite nem dado de comum.
-- Correção 2026-12-30 (erro 42883 seg_bloqueio_entre): este arquivo
-- agora cria antes, de forma idempotente, as funções/tabelas de apoio
-- que usa (bloqueio/amizade/feed/Admin), sem abrir RLS e sem depender
-- de a ordem 15 ter concluído. Também corrige saude_vinculos para a
-- coluna real medico_id (não existe profissional_id nessa tabela).
-- Se a tentativa anterior parou no meio, rerode ESTE arquivo inteiro.

-- ---------- 0) Pré-requisitos reais, sem abrir RLS ----------
alter table public.profiles
  add column if not exists visivel_na_rede boolean not null default false;
alter table public.profiles
  add column if not exists account_type text not null default 'pessoal';
alter table public.profiles
  add column if not exists business_status text not null default 'pendente';
alter table public.posts
  add column if not exists visibility text not null default 'publico';
alter table public.posts add column if not exists community_name text;
alter table public.posts
  add column if not exists moderation_status text not null default 'liberado';
alter table public.communities
  add column if not exists publica boolean not null default true;
alter table public.memberships
  add column if not exists status text not null default 'ativo';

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
create table if not exists public.direct_conversas (
  id uuid primary key default gen_random_uuid(),
  participante_a uuid not null references public.profiles(id) on delete cascade,
  participante_b uuid not null references public.profiles(id) on delete cascade,
  criada_por uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (participante_a < participante_b),
  unique (participante_a, participante_b)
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
create table if not exists public.saude_vinculos (
  id uuid primary key default gen_random_uuid(),
  medico_id uuid not null references public.profiles(id) on delete cascade,
  paciente_id uuid not null references public.profiles(id) on delete cascade,
  solicitado_por uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pendente'
    check (status in ('pendente','ativo','recusado','cancelado','desvinculado')),
  criado_em timestamptz not null default now(),
  respondido_em timestamptz,
  check (medico_id <> paciente_id),
  check (solicitado_por in (medico_id, paciente_id))
);
alter table public.direct_bloqueios enable row level security;
alter table public.direct_conversas enable row level security;
alter table public.amizades enable row level security;
alter table public.saude_vinculos enable row level security;
revoke all on table public.direct_bloqueios, public.direct_conversas,
  public.amizades, public.saude_vinculos from anon, public;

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
create or replace function public.seg_bloqueio_entre(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.direct_bloqueios b
    where (b.bloqueador_id = p_a and b.bloqueado_id = p_b)
       or (b.bloqueador_id = p_b and b.bloqueado_id = p_a)
  );
$$;
create or replace function public.feed_bloqueio_entre(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.seg_bloqueio_entre(p_a, p_b);
$$;
create or replace function public.seg_amizade_aceita(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.amizades a
    where a.status = 'aceita'
      and ((a.solicitante_id = p_a and a.amigo_id = p_b)
        or (a.solicitante_id = p_b and a.amigo_id = p_a))
  );
$$;
create or replace function public.feed_amizade_aceita_entre(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.seg_amizade_aceita(p_a, p_b);
$$;
revoke all on function public.is_admin(),
  public.seg_bloqueio_entre(uuid, uuid),
  public.feed_bloqueio_entre(uuid, uuid),
  public.seg_amizade_aceita(uuid, uuid),
  public.feed_amizade_aceita_entre(uuid, uuid) from public, anon;
grant execute on function public.is_admin(),
  public.seg_bloqueio_entre(uuid, uuid),
  public.feed_bloqueio_entre(uuid, uuid),
  public.seg_amizade_aceita(uuid, uuid),
  public.feed_amizade_aceita_entre(uuid, uuid)
  to authenticated, service_role;

-- ---------- 1) Post oficial sem autor comum ----------
alter table public.posts
  add column if not exists autor_oficial boolean not null default false;
alter table public.posts alter column author_id drop not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'posts_autor_ou_oficial_check'
      and conrelid = 'public.posts'::regclass
  ) then
    alter table public.posts
      add constraint posts_autor_ou_oficial_check
      check (
        (autor_oficial and author_id is null)
        or (not autor_oficial and author_id is not null)
      );
  end if;
end $$;

-- Leitura do feed: oficial público liberado aparece para logado;
-- comum segue visível/aprovado/amigos/comunidade como antes.
create or replace function public.feed_pode_ver_post(p_post_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.posts post
    left join public.profiles autor on autor.id = post.author_id
    where post.id = p_post_id
      and (
        public.is_admin()
        or (
          post.autor_oficial
          and post.moderation_status = 'liberado'
          and post.visibility = 'publico'
        )
        or (
          autor.id is not null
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
revoke all on function public.feed_pode_ver_post(uuid) from public, anon;
grant execute on function public.feed_pode_ver_post(uuid) to authenticated, service_role;

-- Escrita: comum só post próprio com perfil; oficial só Admin.
drop policy if exists posts_criar_proprio on public.posts;
create policy posts_criar_proprio on public.posts
  for insert to authenticated
  with check (
    (
      not autor_oficial
      and (select auth.uid()) = author_id
      and not public.is_admin()
    )
    or (
      autor_oficial
      and author_id is null
      and public.is_admin()
      and visibility = 'publico'
    )
  );
drop policy if exists posts_editar_proprio on public.posts;
drop policy if exists posts_editar_dono_admin on public.posts;
create policy posts_editar_dono_admin on public.posts
  for update to authenticated
  using ((select auth.uid()) = author_id or public.is_admin())
  with check (
    (not autor_oficial and author_id is not null
      and ((select auth.uid()) = author_id or public.is_admin()))
    or (autor_oficial and author_id is null and public.is_admin())
  );
-- Excluir: dono comum ou Admin (oficial inclusive), como antes.
drop policy if exists posts_excluir_proprio on public.posts;
create policy posts_excluir_proprio on public.posts
  for delete to authenticated
  using ((select auth.uid()) = author_id or public.is_admin());

-- ---------- 2) Admin fora de perfil/busca/lista ----------
-- Perfil de admin não é visível para ninguém (nem ele mesmo como
-- usuário comum): busca, perfil público e amigos não o encontram.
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
      and not exists (select 1 from public.admins a where a.user_id = p.id)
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

-- Lista de usuários do Admin: sem o próprio Admin como usuário.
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
    and not exists (select 1 from public.admins a where a.user_id = p.id)
  order by p.created_at asc
  limit 500;
$$;
revoke all on function public.admin_perfis_resumo() from public, anon;
grant execute on function public.admin_perfis_resumo() to authenticated, service_role;

-- Empresas para validação nunca incluem conta Admin.
create or replace function public.empresas_para_validacao()
returns setof public.profiles
language sql
stable
security definer
set search_path = ''
as $$
  select * from public.profiles p
  where public.is_admin()
    and p.account_type = 'empresarial'
    and not exists (select 1 from public.admins a where a.user_id = p.id)
  order by p.created_at asc;
$$;
revoke all on function public.empresas_para_validacao() from public, anon;
grant execute on function public.empresas_para_validacao() to authenticated, service_role;

-- Trigger: login Admin não cria perfil social novo. UPDATE de linha
-- antiga só para esconder (visivel_na_rede=false); qualquer outra
-- edição de perfil de admin é barrada.
create or replace function public.guard_admin_sem_perfil()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.admins a where a.user_id = new.id) then
    if tg_op = 'INSERT' then
      raise exception 'admin-sem-perfil: administrador nao tem perfil na rede';
    end if;
    if new.visivel_na_rede is distinct from false
       or new.name is distinct from old.name
       or new.handle is distinct from old.handle
       or new.account_type is distinct from old.account_type then
      raise exception 'admin-sem-perfil: administrador nao tem perfil na rede';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.guard_admin_sem_perfil() from public, anon, authenticated;
drop trigger if exists trg_profiles_admin_sem_perfil on public.profiles;
create trigger trg_profiles_admin_sem_perfil
  before insert or update on public.profiles
  for each row execute function public.guard_admin_sem_perfil();

-- Amizade/Direct com Admin: barrado no banco, não só na tela.
create or replace function public.guard_admin_sem_relacao()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_a uuid;
  v_b uuid;
begin
  if tg_table_name = 'amizades' then
    v_a := new.solicitante_id; v_b := new.amigo_id;
  elsif tg_table_name = 'direct_conversas' then
    v_a := new.participante_a; v_b := new.participante_b;
  else
    return new;
  end if;
  if exists (select 1 from public.admins a where a.user_id in (v_a, v_b)) then
    raise exception 'admin-sem-perfil: administrador nao e amigo nem Direct';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_admin_sem_relacao() from public, anon, authenticated;
do $$
begin
  if to_regclass('public.amizades') is not null then
    execute 'drop trigger if exists trg_amizades_admin_sem_perfil on public.amizades';
    execute 'create trigger trg_amizades_admin_sem_perfil before insert on public.amizades for each row execute function public.guard_admin_sem_relacao()';
  end if;
  if to_regclass('public.direct_conversas') is not null then
    execute 'drop trigger if exists trg_direct_admin_sem_perfil on public.direct_conversas';
    execute 'create trigger trg_direct_admin_sem_perfil before insert on public.direct_conversas for each row execute function public.guard_admin_sem_relacao()';
  end if;
end $$;

-- ---------- 3) Desvincular perfil antigo do Admin, com prova ----------
-- Esconde já; apaga a linha de perfil do Admin SOMENTE sem nenhuma
-- dependência conhecida. Com dependência, mantém invisível e a
-- conferência final mostra a contagem (nada some em silêncio).
update public.profiles p
set visivel_na_rede = false
where exists (select 1 from public.admins a where a.user_id = p.id)
  and p.visivel_na_rede is distinct from false;

do $$
declare
  v_admin uuid;
  v_deps bigint;
  v_tabela text;
  v_colunas text[];
  v_coluna text;
  v_n bigint;
begin
  for v_admin in select user_id from public.admins loop
    if not exists (select 1 from public.profiles where id = v_admin) then
      continue;
    end if;
    v_deps := 0;
    foreach v_tabela in array array[
      'posts','comments','post_reactions','momentos','amizades',
      'memberships','communities','direct_conversas','direct_mensagens',
      'direct_bloqueios','forum_topics','forum_replies','forum_mural',
      'saude_vinculos','saude_agendamentos','saude_receitas'
    ] loop
      if to_regclass('public.' || v_tabela) is null then
        continue;
      end if;
      select array_agg(column_name) into v_colunas
      from information_schema.columns
      where table_schema = 'public' and table_name = v_tabela
        and column_name in (
          'author_id','user_id','solicitante_id','amigo_id','created_by',
          'participante_a','participante_b','autor_id','bloqueador_id',
          'bloqueado_id','paciente_id','profissional_id','medico_id',
          'farmacia_autorizada_id'
        );
      if v_colunas is null then
        continue;
      end if;
      foreach v_coluna in array v_colunas loop
        execute format('select count(*) from public.%I where %I = $1', v_tabela, v_coluna)
          into v_n using v_admin;
        v_deps := v_deps + coalesce(v_n, 0);
      end loop;
    end loop;
    if v_deps = 0 then
      delete from public.profiles where id = v_admin;
      raise notice 'admin-sem-perfil: perfil sem dependencias desvinculado';
    else
      raise notice 'admin-sem-perfil: perfil antigo mantido invisivel com % dependencia(s); nada apagado', v_deps;
    end if;
  end loop;
end $$;

-- Conferência sem nome forçado e sem contato: quantos admins,
-- quantos perfis ligados a admin restam (esperado 0, ou >0 só com
-- dependência mantida invisível), posts oficiais e comuns.
select
  (select count(*) from public.admins) as admins,
  (select count(*) from public.profiles p
    where exists (select 1 from public.admins a where a.user_id = p.id)) as perfis_de_admin_restantes,
  (select count(*) from public.profiles p
    where exists (select 1 from public.admins a where a.user_id = p.id)
      and p.visivel_na_rede) as perfis_de_admin_visiveis,
  (select count(*) from public.posts where autor_oficial) as posts_oficiais,
  (select count(*) from public.posts where not autor_oficial) as posts_comuns,
  to_regprocedure('public.seg_bloqueio_entre(uuid,uuid)') is not null
    as seg_bloqueio_entre_existe,
  to_regprocedure('public.seg_amizade_aceita(uuid,uuid)') is not null
    as seg_amizade_aceita_existe,
  to_regprocedure('public.seg_pode_ver_perfil(uuid)') is not null
    as seg_pode_ver_perfil_existe;

notify pgrst, 'reload schema';
