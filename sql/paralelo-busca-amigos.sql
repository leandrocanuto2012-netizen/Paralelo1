-- ParaLelo — Procurar amigo / localizar pessoa (2026-12-29)
-- Rodar no Supabase do ParaLelo DEPOIS do SQL v2 e do Direct.
-- Nome/@: busca parcial em profiles (leitura só autenticada, RLS v2).
-- E-mail/telefone: só correspondência EXATA, só se a pessoa autorizou
-- ser localizada assim, e o retorno é só o perfil público da rede
-- (nome, @, bio, foto) — e-mail e telefone nunca são devolvidos.
alter table public.profiles
  add column if not exists localizar_email boolean not null default false;
alter table public.profiles
  add column if not exists localizar_telefone boolean not null default false;
alter table public.profiles
  add column if not exists telefone_busca text;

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

-- Amizade só com pessoa existente localizada no banco: nada de
-- cadastrar amigo digitando nome. Linha só nasce de quem entrou,
-- para perfil real, sem bloqueio em nenhuma direção.
create table if not exists public.amizades (
  solicitante_id uuid not null references public.profiles(id) on delete cascade,
  amigo_id uuid not null references public.profiles(id) on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (solicitante_id, amigo_id),
  check (solicitante_id <> amigo_id)
);
alter table public.amizades enable row level security;
drop policy if exists amizades_le_proprias on public.amizades;
create policy amizades_le_proprias on public.amizades
  for select to authenticated
  using (solicitante_id = (select auth.uid()) or amigo_id = (select auth.uid()));
drop policy if exists amizades_cria_propria on public.amizades;
create policy amizades_cria_propria on public.amizades
  for insert to authenticated
  with check (
    solicitante_id = (select auth.uid())
    and not public.direct_bloqueio_entre(solicitante_id, amigo_id)
  );
drop policy if exists amizades_apaga_propria on public.amizades;
create policy amizades_apaga_propria on public.amizades
  for delete to authenticated
  using (solicitante_id = (select auth.uid()));
grant select, insert, delete on table public.amizades to authenticated;
grant all on table public.amizades to service_role;
