-- 0011 — Cartões executados pela Direção Acadêmica passam a ser aprovados pela Direção de Operações (dir_op), para que
-- executor e aprovador sejam pessoas distintas (decisão da instituição, 09/12/2026). Migração de DADOS, idempotente. Sem avisos.
do $$
declare r record; n integer := 0;
begin
  alter table public.registros disable trigger registros_avisos;
  for r in select projeto, id, dados->>'aprovador' as ap from public.registros
           where col = 'cartoes' and dados->>'executor' = 'dir_acad' and coalesce(dados->>'aprovador', '') <> 'dir_op' loop
    update public.registros set dados = dados || '{"aprovador":"dir_op"}'::jsonb, versao = versao + 1, atualizado_em = now() where projeto = r.projeto and col = 'cartoes' and id = r.id;
    insert into public.historico (projeto, col, alvo, acao, detalhe, versao)
      select r.projeto, 'cartoes', r.id, 'aprovador designado', 'Aprovador: ' || coalesce(r.ap, '—') || ' → dir_op (executor é a Direção Acadêmica)', versao from public.registros where projeto = r.projeto and col = 'cartoes' and id = r.id;
    n := n + 1;
  end loop;
  alter table public.registros enable trigger registros_avisos;
  raise notice '0011: % cartões ajustados', n;
end $$;
