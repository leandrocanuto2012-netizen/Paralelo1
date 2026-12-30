-- ParaLelo: Admin enxergar logins reais + fila de moderação de mídia.
-- Rodar no Supabase do ParaLelo. Idempotente. Só Admin confirmado lê.
create or replace function public.listar_logins_admin()
returns table (id uuid, email text, nome text, criado_em timestamptz, ultimo_login_em timestamptz)
language sql
security definer
set search_path = public, auth
as $$
  select u.id, u.email,
         coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name') as nome,
         u.created_at, u.last_sign_in_at
  from auth.users u
  where public.is_admin()
  order by u.created_at asc
  limit 500;
$$;
revoke all on function public.listar_logins_admin() from public, anon;
grant execute on function public.listar_logins_admin() to authenticated;

create table if not exists public.moderacao_midia (
  id uuid primary key default gen_random_uuid(),
  autor_id uuid references auth.users(id) on delete set null,
  contexto text not null,
  tipo text not null check (tipo in ('foto','video')),
  descricao text,
  motivo text not null,
  status text not null default 'retido' check (status in ('retido','liberado','rejeitado')),
  criado_em timestamptz not null default now(),
  decidido_em timestamptz,
  decidido_por uuid references auth.users(id) on delete set null
);
alter table public.moderacao_midia enable row level security;
drop policy if exists moderacao_midia_admin on public.moderacao_midia;
create policy moderacao_midia_admin on public.moderacao_midia
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists moderacao_midia_autor_insere on public.moderacao_midia;
create policy moderacao_midia_autor_insere on public.moderacao_midia
  for insert to authenticated with check (autor_id = auth.uid());
grant select, insert, update on public.moderacao_midia to authenticated;
