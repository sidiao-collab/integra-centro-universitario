-- Agendamento da cópia para o Drive (NÃO é migração). Rodar uma vez DEPOIS da 0018 e da publicação da função "drive".
-- Reaproveita os segredos do Vault já criados para os lembretes (lembretes_cron e lembretes_url): não precisa de segredo novo aqui.
-- A função só copia o que está na fila (evidências aceitas); a cada 5 minutos, em qualquer dia.
select cron.unschedule(jobname) from cron.job where jobname = 'drive-copia';
select cron.schedule('drive-copia', '*/5 * * * *', $job$
  select net.http_post(url := (select decrypted_secret from vault.decrypted_secrets where name = 'lembretes_url') || '/functions/v1/drive',
    headers := jsonb_build_object('content-type', 'application/json', 'x-cron-segredo', (select decrypted_secret from vault.decrypted_secrets where name = 'lembretes_cron')),
    body := '{}'::jsonb) $job$);
