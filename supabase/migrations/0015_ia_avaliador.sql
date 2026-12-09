-- 0015 — Assistente de IA para quem avalia: rascunho de parecer de evidência e de aprovação ou ajustes de tarefa (09/12/2026).
-- Só amplia a lista de ações de ia_reservar. As ações de parecer exigem papel de quem avalia (admin, gestor ou validador).
-- O limite diário (20 por pessoa) e o registro (quem, quando, ação, alvo e tokens; nunca o texto) continuam os mesmos. Idempotente.

create or replace function public.ia_reservar(p_projeto text, p_acao text, p_cartao text) returns bigint
language plpgsql security definer set search_path = public, app as $$
declare m public.membros; n integer; novo bigint; inicio timestamptz := date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
begin
  m := app.eu(p_projeto);
  if m.user_id is null then raise exception 'NEGADO:Usuário sem designação ativa neste projeto.'; end if;
  if m.papel = 'leitor' then raise exception 'NEGADO:O perfil de leitura não usa o assistente.'; end if;
  if p_acao not in ('explicar', 'rascunhar', 'parecer_aceitar', 'parecer_devolver', 'parecer_aprovar', 'parecer_ajustes') then raise exception 'NEGADO:Ação inválida.'; end if;
  if p_acao like 'parecer\_%' and m.papel not in ('admin', 'gestor', 'validador') then raise exception 'NEGADO:Só quem avalia usa o assistente para pareceres.'; end if;
  perform pg_advisory_xact_lock(hashtext('ia:' || auth.uid()::text));
  select count(*) into n from public.ia_usos where projeto = p_projeto and user_id = auth.uid() and quando >= inicio;
  if n >= 20 then raise exception 'NEGADO:LIMITE:Você chegou ao limite de 20 pedidos por dia. Tente amanhã.'; end if;
  insert into public.ia_usos (projeto, user_id, acao, cartao_id) values (p_projeto, auth.uid(), p_acao, left(coalesce(p_cartao, ''), 80)) returning id into novo;
  return novo;
end $$;

revoke all on function public.ia_reservar(text, text, text) from public, anon;
grant execute on function public.ia_reservar(text, text, text) to authenticated;
