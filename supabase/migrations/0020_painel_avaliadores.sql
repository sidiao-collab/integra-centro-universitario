-- 0020 — Painel público de entregas por indicador, para o checklist da comissão avaliadora (avaliadores.html).
-- Devolve, por indicador, só CONTAGENS: evidências aceitas, em validação, PDFs selados e a data da última aceitação.
-- Nunca devolve título, anexo, nome, responsável nem conteúdo. Evidência sigilosa não entra na conta. Depende da 0019 (tabela selos).
-- Quando uma evidência é aceita no sistema, o checklist HTML passa a mostrar o indicador como "disponível" sem ninguém editar nada.
-- Idempotente.

create or replace function public.painel_avaliadores(p_projeto text)
returns table (indicador text, aceitas integer, em_validacao integer, selos integer, ultima date)
language sql stable security definer set search_path = public as $$
  with ev as (
    select r.dados->>'situacao' as sit,
           case when r.dados->'parecer'->>'em' ~ '^\d{4}-\d{2}-\d{2}$' then (r.dados->'parecer'->>'em')::date end as em,
           x as ind
    from public.registros r,
         jsonb_array_elements_text(case when jsonb_typeof(r.dados->'indicadores') = 'array' then r.dados->'indicadores' else '[]'::jsonb end) x
    where r.projeto = p_projeto and r.col = 'evidencias'
      and coalesce(r.dados->>'classificacao', 'restrito') <> 'sigiloso'
      and x ~ '^[1-5]\.[0-9]{1,2}$'
  )
  select ev.ind,
         (count(*) filter (where ev.sit = 'aceita'))::integer,
         (count(*) filter (where ev.sit = 'enviada'))::integer,
         (select count(*)::integer from public.selos s where s.projeto = p_projeto and ev.ind = any (s.indicadores)),
         max(ev.em) filter (where ev.sit = 'aceita')
  from ev group by ev.ind
$$;

revoke all on function public.painel_avaliadores(text) from public;
grant execute on function public.painel_avaliadores(text) to anon, authenticated;
