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
