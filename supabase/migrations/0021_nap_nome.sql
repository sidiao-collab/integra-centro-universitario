-- 0021 — O cargo "Núcleo de Apoio ao Discente (NAD)" (id nad) passa a se chamar "Núcleo de Apoio Psicopedagógico (NAP)" (09/12/2026). Só o nome muda; identificador, papel e escopo seguem iguais. Idempotente.
update public.registros set dados = dados || '{"cargo":"Núcleo de Apoio Psicopedagógico (NAP)"}'::jsonb, versao = versao + 1, atualizado_em = now()
where col = 'perfis' and id = 'nad' and dados->>'cargo' = 'Núcleo de Apoio ao Discente (NAD)';
