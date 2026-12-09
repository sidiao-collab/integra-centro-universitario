-- 0006 — Lembretes por e-mail: quem desligou, e o registro de cada envio (sem o texto).
-- Idempotente: pode ser executado mais de uma vez. Nenhum privilégio direto para anon e authenticated.

create table if not exists public.lembretes_pref (
  projeto       text not null references public.projetos(id) on delete cascade,
  user_id       uuid not null,
  ativo         boolean not null default true,
  atualizado_em timestamptz not null default now(),
  primary key (projeto, user_id)
);
create table if not exists public.lembretes_log (
  id      bigint generated always as identity primary key,
  projeto text not null references public.projetos(id) on delete cascade,
  user_id uuid not null,
  tipo    text not null check (tipo in ('dia', 'semana')),
  dia     date not null,                       -- dia de Brasília; garante no máximo um envio por pessoa, por tipo, por dia
  itens   integer not null default 0,
  quando  timestamptz not null default now(),
  ok      boolean,                             -- null = reservado, ainda sem resultado
  erro    text                                 -- só nome e status do erro; nunca o conteúdo do e-mail
);
create unique index if not exists lembretes_log_unico on public.lembretes_log (projeto, user_id, tipo, dia);
alter table public.lembretes_pref enable row level security;
alter table public.lembretes_log enable row level security;
revoke all on public.lembretes_pref, public.lembretes_log from anon, authenticated;

-- A própria pessoa vê e muda a sua preferência (padrão: ligado).
create or replace function public.lembretes_minha_pref(p_projeto text) returns boolean
language plpgsql security definer set search_path = public, app as $$
declare m public.membros;
begin
  m := app.eu(p_projeto);
  if m.user_id is null then raise exception 'NEGADO:Usuário sem designação ativa neste projeto.'; end if;
  return coalesce((select ativo from public.lembretes_pref where projeto = p_projeto and user_id = auth.uid()), true);
end $$;

create or replace function public.lembretes_definir(p_projeto text, p_ativo boolean) returns void
language plpgsql security definer set search_path = public, app as $$
declare m public.membros;
begin
  m := app.eu(p_projeto);
  if m.user_id is null then raise exception 'NEGADO:Usuário sem designação ativa neste projeto.'; end if;
  insert into public.lembretes_pref (projeto, user_id, ativo) values (p_projeto, auth.uid(), coalesce(p_ativo, true))
  on conflict (projeto, user_id) do update set ativo = excluded.ativo, atualizado_em = now();
end $$;

-- Só a função de lembretes (papel de serviço) usa as três abaixo: expõem e-mails e escrevem no registro.
create or replace function public.lembretes_destinatarios(p_projeto text) returns table (user_id uuid, email text, perfil_id text, papel text, cursos text[])
language sql security definer set search_path = public as $$
  select m.user_id, u.email::text, m.perfil_id, m.papel, m.cursos
  from public.membros m join auth.users u on u.id = m.user_id
  where m.projeto = p_projeto and m.ativo and coalesce(u.email, '') <> ''
    and coalesce((select p.ativo from public.lembretes_pref p where p.projeto = m.projeto and p.user_id = m.user_id), true)
$$;

-- Leitura estreita para a função de lembretes: só as cinco coleções de que ela precisa, sem dar ao papel de serviço acesso às tabelas.
create or replace function public.lembretes_dados(p_projeto text, p_col text) returns setof jsonb
language plpgsql security definer set search_path = public as $$
begin
  if p_col not in ('cartoes', 'evidencias', 'requisitos', 'cursos', 'perfis') then raise exception 'NEGADO:Coleção não permitida.'; end if;
  return query select r.dados from public.registros r where r.projeto = p_projeto and r.col = p_col;
end $$;

-- Reserva o envio do dia; devolve null se essa pessoa já recebeu esse tipo hoje.
create or replace function public.lembretes_reservar(p_projeto text, p_user uuid, p_tipo text) returns bigint
language plpgsql security definer set search_path = public as $$
declare novo bigint;
begin
  insert into public.lembretes_log (projeto, user_id, tipo, dia) values (p_projeto, p_user, p_tipo, (now() at time zone 'America/Sao_Paulo')::date)
  on conflict (projeto, user_id, tipo, dia) do nothing returning id into novo;
  return novo;
end $$;

create or replace function public.lembretes_concluir(p_id bigint, p_itens integer, p_ok boolean, p_erro text) returns void
language sql security definer set search_path = public as $$
  update public.lembretes_log set itens = greatest(coalesce(p_itens, 0), 0), ok = p_ok, erro = left(p_erro, 200) where id = p_id
$$;

revoke all on function public.lembretes_minha_pref(text), public.lembretes_definir(text, boolean),
  public.lembretes_destinatarios(text), public.lembretes_dados(text, text), public.lembretes_reservar(text, uuid, text), public.lembretes_concluir(bigint, integer, boolean, text) from public, anon, authenticated;
grant execute on function public.lembretes_minha_pref(text), public.lembretes_definir(text, boolean) to authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.lembretes_destinatarios(text), public.lembretes_dados(text, text), public.lembretes_reservar(text, uuid, text), public.lembretes_concluir(bigint, integer, boolean, text) to service_role;
  end if;
end $$;
