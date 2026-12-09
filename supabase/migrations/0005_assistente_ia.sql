-- 0005 — Assistente de IA: registro de uso e limite diário por pessoa.
-- Guarda QUEM usou, QUANDO, qual ação, qual tarefa e quantos tokens. Nunca o texto enviado nem o recebido.
-- Idempotente: pode ser executado mais de uma vez.

create table if not exists public.ia_usos (
  id             bigint generated always as identity primary key,
  projeto        text not null references public.projetos(id) on delete cascade,
  user_id        uuid not null,
  quando         timestamptz not null default now(),
  acao           text not null,
  cartao_id      text not null,
  tokens_entrada integer,
  tokens_saida   integer
);
create index if not exists ia_usos_pessoa_dia on public.ia_usos (projeto, user_id, quando);
alter table public.ia_usos enable row level security;
-- Sem políticas e sem privilégios diretos: o acesso é só pelas funções abaixo.
revoke all on public.ia_usos from anon, authenticated;

-- Reserva um uso ANTES de chamar o modelo: confere designação, papel e o limite de 20 por dia (fuso de Brasília).
create or replace function public.ia_reservar(p_projeto text, p_acao text, p_cartao text) returns bigint
language plpgsql security definer set search_path = public, app as $$
declare m public.membros; n integer; novo bigint; inicio timestamptz := date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
begin
  m := app.eu(p_projeto);
  if m.user_id is null then raise exception 'NEGADO:Usuário sem designação ativa neste projeto.'; end if;
  if m.papel = 'leitor' then raise exception 'NEGADO:O perfil de leitura não usa o assistente.'; end if;
  if p_acao not in ('explicar', 'rascunhar') then raise exception 'NEGADO:Ação inválida.'; end if;
  perform pg_advisory_xact_lock(hashtext('ia:' || auth.uid()::text));
  select count(*) into n from public.ia_usos where projeto = p_projeto and user_id = auth.uid() and quando >= inicio;
  if n >= 20 then raise exception 'NEGADO:LIMITE:Você chegou ao limite de 20 pedidos por dia. Tente amanhã.'; end if;
  insert into public.ia_usos (projeto, user_id, acao, cartao_id) values (p_projeto, auth.uid(), p_acao, left(coalesce(p_cartao, ''), 80)) returning id into novo;
  return novo;
end $$;

-- Registra os tokens gastos (só da própria pessoa).
create or replace function public.ia_concluir(p_id bigint, p_entrada integer, p_saida integer) returns void
language plpgsql security definer set search_path = public, app as $$
begin
  update public.ia_usos set tokens_entrada = greatest(p_entrada, 0), tokens_saida = greatest(p_saida, 0) where id = p_id and user_id = auth.uid();
end $$;

revoke all on function public.ia_reservar(text, text, text), public.ia_concluir(bigint, integer, integer) from public, anon;
grant execute on function public.ia_reservar(text, text, text), public.ia_concluir(bigint, integer, integer) to authenticated;
