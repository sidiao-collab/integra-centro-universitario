-- 0017 — Toda aprovação passa a ser da Direção Acadêmica (dir_acad), inclusive das tarefas que ela mesma executa
-- (decisão da instituição, 09/12/2026; substitui a 0011). Migração de DADOS, idempotente. Sem avisos.
-- Atenção: tarefa CRÍTICA executada pela Direção Acadêmica fica sem aprovador distinto; a regra de entrega crítica
-- (executor e validador pessoas diferentes) continua valendo e impede a conclusão até que alguém retire a marca "crítico".
do $$
declare r record; n integer := 0;
begin
  alter table public.registros disable trigger registros_avisos;
  for r in select projeto, id, dados->>'aprovador' as ap from public.registros
           where col = 'cartoes' and coalesce(dados->>'aprovador', '') <> 'dir_acad' loop
    update public.registros set dados = dados || '{"aprovador":"dir_acad"}'::jsonb, versao = versao + 1, atualizado_em = now() where projeto = r.projeto and col = 'cartoes' and id = r.id;
    insert into public.historico (projeto, col, alvo, acao, detalhe, versao)
      select r.projeto, 'cartoes', r.id, 'aprovador designado', 'Aprovador: ' || coalesce(r.ap, '—') || ' → dir_acad (toda aprovação é da Direção Acadêmica)', versao from public.registros where projeto = r.projeto and col = 'cartoes' and id = r.id;
    n := n + 1;
  end loop;
  alter table public.registros enable trigger registros_avisos;
  raise notice '0017: % cartões ajustados', n;
end $$;
