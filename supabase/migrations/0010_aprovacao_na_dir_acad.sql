-- 0010 — Toda aprovação passa pela Direção Acadêmica (decisão da instituição, 09/12/2026). Migração de DADOS, idempotente.
-- O aprovador designado de cada cartão passa a ser dir_acad. EXCEÇÃO: cartão executado pela própria Direção Acadêmica mantém o
-- aprovador que tem (executor e aprovador seguem distintos); esses ficam para decisão da instituição.
-- Consultados e informados deixam de repetir a Direção Acadêmica. Nenhum aviso por e-mail é gerado (o gatilho fica desligado enquanto roda).
do $$
declare r record; d jsonb; n integer := 0;
begin
  alter table public.registros disable trigger registros_avisos;
  for r in select projeto, id, dados from public.registros
           where col = 'cartoes' and coalesce(dados->>'executor', '') <> 'dir_acad' and coalesce(dados->>'aprovador', '') <> 'dir_acad' loop
    d := r.dados || jsonb_build_object('aprovador', 'dir_acad',
      'consultados', (select coalesce(jsonb_agg(x), '[]'::jsonb) from jsonb_array_elements_text(coalesce(r.dados->'consultados', '[]'::jsonb)) t(x) where x <> 'dir_acad'),
      'informados',  (select coalesce(jsonb_agg(x), '[]'::jsonb) from jsonb_array_elements_text(coalesce(r.dados->'informados', '[]'::jsonb)) t(x) where x <> 'dir_acad'));
    update public.registros set dados = d, versao = versao + 1, atualizado_em = now() where projeto = r.projeto and col = 'cartoes' and id = r.id;
    insert into public.historico (projeto, col, alvo, acao, detalhe, versao)
      select r.projeto, 'cartoes', r.id, 'aprovador único', 'Aprovador: ' || coalesce(r.dados->>'aprovador', '—') || ' → dir_acad', versao from public.registros where projeto = r.projeto and col = 'cartoes' and id = r.id;
    n := n + 1;
  end loop;
  alter table public.registros enable trigger registros_avisos;
  raise notice '0010: % cartões ajustados', n;
end $$;
