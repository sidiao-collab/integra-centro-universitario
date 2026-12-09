-- 0014 — Contador de uso das telas (09/12/2026), para decidir o que cortar do sistema por medida, não por palpite.
-- Só conta: dia, tela, papel (perfil de acesso) e nº de aberturas. NÃO guarda quem abriu, nem conteúdo, nem horário exato.
-- A tabela não é legível por ninguém pela API; a gravação é por uma função que só aceita nome de tela curto, e a leitura
-- (resumo) é só do administrador e do gestor. Idempotente.

create table if not exists public.uso_telas (
  projeto text not null,
  dia date not null,
  tela text not null,
  papel text not null,
  aberturas integer not null default 0,
  primary key (projeto, dia, tela, papel)
);
alter table public.uso_telas enable row level security;
revoke all on public.uso_telas from public, anon, authenticated;

create or replace function public.uso_registrar(p_projeto text, p_tela text) returns void
language plpgsql security definer set search_path = public, app as $$
declare m public.membros;
begin
  m := app.eu(p_projeto);
  if m.user_id is null or p_tela is null or p_tela !~ '^[a-z]{2,20}$' then return; end if;
  insert into public.uso_telas (projeto, dia, tela, papel, aberturas)
  values (p_projeto, (now() at time zone 'America/Sao_Paulo')::date, p_tela, m.papel, 1)
  on conflict (projeto, dia, tela, papel) do update set aberturas = public.uso_telas.aberturas + 1;
end $$;

create or replace function public.uso_resumo(p_projeto text, p_dias integer default 14)
returns table (r_tela text, r_aberturas bigint, r_dias bigint, r_papeis text)
language plpgsql stable security definer set search_path = public, app as $$
declare m public.membros;
begin
  m := app.eu(p_projeto);
  if m.user_id is null or m.papel not in ('admin', 'gestor') then raise exception 'NEGADO:O resumo de uso é só do administrador e do gestor.'; end if;
  return query
    select u.tela, sum(u.aberturas)::bigint, count(distinct u.dia)::bigint, string_agg(distinct u.papel, ', ' order by u.papel)
      from public.uso_telas u
     where u.projeto = p_projeto and u.dia > (now() at time zone 'America/Sao_Paulo')::date - greatest(least(coalesce(p_dias, 14), 90), 1)
     group by u.tela order by 2 desc, 1;
end $$;

revoke all on function public.uso_registrar(text, text), public.uso_resumo(text, integer) from public, anon;
grant execute on function public.uso_registrar(text, text), public.uso_resumo(text, integer) to authenticated;
