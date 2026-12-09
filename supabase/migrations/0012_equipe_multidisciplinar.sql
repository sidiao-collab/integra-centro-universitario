-- 0012 — O cargo "Equipe de educação digital" (ead) passa a se chamar "Equipe multidisciplinar" (09/12/2026). Só o nome muda; o identificador, o papel e o escopo seguem iguais. Idempotente.
update public.registros set dados = dados || '{"cargo":"Equipe multidisciplinar"}'::jsonb, versao = versao + 1, atualizado_em = now()
where col = 'perfis' and id = 'ead' and dados->>'cargo' = 'Equipe de educação digital';
