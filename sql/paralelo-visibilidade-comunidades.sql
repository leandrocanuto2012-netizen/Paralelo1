-- ParaLelo — Ficar visível na rede + Buscar comunidades (2026-12-30)
-- Rodar no Supabase do ParaLelo (projeto gkovthtnhnpizmhydwce) DEPOIS
-- do SQL v2, Direct, busca de amigos e buscas das áreas. Idempotente.
-- Regra do Leandro: check "Ficar visível na rede" já no início do
-- cadastro; quem não marca NÃO aparece em busca pública da rede
-- (pessoas, mentores, áreas). Nasce desmarcado (privacidade).

alter table public.profiles
  add column if not exists visivel_na_rede boolean not null default false;

-- Comunidade pública aparece na busca; privada só entra por convite/
-- solicitação aprovada pelo dono (memberships.status = 'pendente').
alter table public.communities
  add column if not exists publica boolean not null default true;
alter table public.communities
  add column if not exists tema text;
alter table public.memberships
  add column if not exists status text not null default 'ativo'
  check (status in ('ativo','pendente'));

-- Busca por e-mail/telefone exato continua exigindo autorização de
-- contato E visibilidade na rede. Contato nunca é devolvido.
create or replace function public.buscar_pessoa_contato_exato(p_termo text)
returns table (id uuid, name text, handle text, bio text, avatar_url text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_termo text := lower(trim(coalesce(p_termo, '')));
  v_digitos text := regexp_replace(coalesce(p_termo, ''), '\D', '', 'g');
begin
  if (select auth.uid()) is null then
    return;
  end if;
  return query
  select p.id, p.name, p.handle, p.bio, p.avatar_url
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.id <> (select auth.uid())
    and p.visivel_na_rede
    and not exists (
      select 1 from public.direct_bloqueios b
      where (b.bloqueador_id = (select auth.uid()) and b.bloqueado_id = p.id)
         or (b.bloqueador_id = p.id and b.bloqueado_id = (select auth.uid()))
    )
    and (
      (position('@' in v_termo) > 1 and p.localizar_email and lower(u.email) = v_termo)
      or (length(v_digitos) >= 10 and p.localizar_telefone and p.telefone_busca = v_digitos)
    )
  limit 5;
end;
$$;
revoke all on function public.buscar_pessoa_contato_exato(text) from public, anon;
grant execute on function public.buscar_pessoa_contato_exato(text) to authenticated, service_role;

-- Conferência: quantos perfis visíveis e comunidades públicas existem.
select
  (select count(*) from public.profiles where visivel_na_rede) as perfis_visiveis,
  (select count(*) from public.communities where publica) as comunidades_publicas;
