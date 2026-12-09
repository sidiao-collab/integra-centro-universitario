-- 0008 — A função "Coordenação Acadêmica" (coord_acad) deixa de existir; fica só a Direção Acadêmica (dir_acad).
-- Migração de DADOS (decisão da instituição, 09/12/2026). Idempotente: sem coord_acad, não faz nada.
-- Cartões: coord_acad vira dir_acad em executor, aprovador, consultados e informados. Se executor e aprovador ficarem iguais,
-- o aprovador passa a ser dir_geral (ou dir_acad, se o executor for dir_geral). Consultados e informados não repetem quem já tem papel no cartão.
-- Outras coleções: o identificador é trocado onde aparece como valor. O texto de decisões e comentários já gravados NÃO é reescrito.
-- O perfil coord_acad é removido. Nenhum aviso por e-mail é gerado por esta migração (o gatilho fica desligado enquanto ela roda).

do $$
declare
  r record; d jsonb; ex text; ap text; n integer := 0;
begin
  alter table public.registros disable trigger registros_avisos;

  for r in select projeto, id, dados from public.registros
           where col = 'cartoes' and (dados->>'executor' = 'coord_acad' or dados->>'aprovador' = 'coord_acad'
                 or coalesce(dados->'consultados', '[]'::jsonb) ? 'coord_acad' or coalesce(dados->'informados', '[]'::jsonb) ? 'coord_acad') loop
    d := r.dados;
    ex := case when d->>'executor' = 'coord_acad' then 'dir_acad' else d->>'executor' end;
    ap := case when d->>'aprovador' = 'coord_acad' then 'dir_acad' else d->>'aprovador' end;
    if ap is not distinct from ex then ap := case when ex = 'dir_geral' then 'dir_acad' else 'dir_geral' end; end if;
    d := d || jsonb_build_object('executor', ex, 'aprovador', ap,
      'consultados', (select coalesce(jsonb_agg(distinct c.x), '[]'::jsonb) from jsonb_array_elements_text(coalesce(d->'consultados', '[]'::jsonb)) t(x0), lateral (select case when t.x0 = 'coord_acad' then 'dir_acad' else t.x0 end as x) c where c.x is distinct from ex and c.x is distinct from ap),
      'informados',  (select coalesce(jsonb_agg(distinct c.x), '[]'::jsonb) from jsonb_array_elements_text(coalesce(d->'informados', '[]'::jsonb)) t(x0), lateral (select case when t.x0 = 'coord_acad' then 'dir_acad' else t.x0 end as x) c where c.x is distinct from ex and c.x is distinct from ap));
    update public.registros set dados = d, versao = versao + 1, atualizado_em = now() where projeto = r.projeto and col = 'cartoes' and id = r.id;
    insert into public.historico (projeto, col, alvo, acao, detalhe, versao)
      select r.projeto, 'cartoes', r.id, 'cargo extinto', 'Coordenação Acadêmica (coord_acad) passou para a Direção Acadêmica (dir_acad)', versao from public.registros where projeto = r.projeto and col = 'cartoes' and id = r.id;
    n := n + 1;
  end loop;

  update public.registros set dados = replace(dados::text, '"coord_acad"', '"dir_acad"')::jsonb, versao = versao + 1, atualizado_em = now()
  where col in ('indicadores', 'metas', 'requisitos', 'cursos', 'fontes', 'config', 'evidencias') and dados::text like '%"coord_acad"%';

  delete from public.registros where col = 'perfis' and id = 'coord_acad';

  alter table public.registros enable trigger registros_avisos;
  raise notice '0008: % cartões ajustados', n;
end $$;
