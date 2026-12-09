-- 0013 — Simplificação (09/12/2026): (1) a etapa "A planejar" é fundida em "A fazer"; (2) "consultados" é unido a "informados" (agora "Quem acompanha").
-- Migração de DADOS, idempotente: sem cartões na etapa antiga nem consultados, não faz nada.
-- Quem acompanha = informados + consultados, sem repetir o executor nem o aprovador. Nenhum aviso por e-mail é gerado (o gatilho fica desligado enquanto roda).

do $$
declare
  r record; d jsonb; n integer := 0;
begin
  alter table public.registros disable trigger registros_avisos;

  for r in select projeto, id, dados from public.registros
           where col = 'cartoes' and (dados->>'fase' = 'planejar' or jsonb_array_length(coalesce(dados->'consultados', '[]'::jsonb)) > 0) loop
    d := r.dados;
    d := d || jsonb_build_object(
      'fase', case when d->>'fase' = 'planejar' then 'fazer' else d->>'fase' end,
      'consultados', '[]'::jsonb,
      'informados', (select coalesce(jsonb_agg(x order by x), '[]'::jsonb)
                       from (select distinct x from jsonb_array_elements_text(coalesce(d->'informados', '[]'::jsonb) || coalesce(d->'consultados', '[]'::jsonb)) t(x)
                              where x is distinct from d->>'executor' and x is distinct from d->>'aprovador') s));
    update public.registros set dados = d, versao = versao + 1, atualizado_em = now() where projeto = r.projeto and col = 'cartoes' and id = r.id;
    insert into public.historico (projeto, col, alvo, acao, detalhe, versao)
      select r.projeto, 'cartoes', r.id, 'simplificação', 'Etapas "A planejar" e "A fazer" unidas; consultados e informados unidos em "Quem acompanha"', versao
        from public.registros where projeto = r.projeto and col = 'cartoes' and id = r.id;
    n := n + 1;
  end loop;

  alter table public.registros enable trigger registros_avisos;
  raise notice '0013: % cartões ajustados', n;
end $$;
