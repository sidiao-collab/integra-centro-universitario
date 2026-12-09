-- Agendamento dos lembretes (NÃO é migração: guarda o segredo no Vault). Rodar uma vez, com o segredo no lugar de SEGREDO.
-- 8h de Brasília = 11h UTC. Dias úteis para o lembrete do dia; segunda-feira para o resumo da semana.
-- Requer as extensões pg_cron, pg_net e o Vault (já disponíveis no Supabase).
create extension if not exists pg_cron;
create extension if not exists pg_net;
select vault.create_secret('SEGREDO', 'lembretes_cron') where not exists (select 1 from vault.secrets where name = 'lembretes_cron');
select vault.create_secret('https://wtogysiswstcvvnfkqzx.supabase.co', 'lembretes_url') where not exists (select 1 from vault.secrets where name = 'lembretes_url');
select cron.unschedule(jobname) from cron.job where jobname in ('lembretes-dia', 'lembretes-semana', 'lembretes-avisos');
select cron.schedule('lembretes-dia', '0 11 * * 1-5', $job$
  select net.http_post(url := (select decrypted_secret from vault.decrypted_secrets where name = 'lembretes_url') || '/functions/v1/lembretes',
    headers := jsonb_build_object('content-type', 'application/json', 'x-cron-segredo', (select decrypted_secret from vault.decrypted_secrets where name = 'lembretes_cron')),
    body := '{"tipo":"dia"}'::jsonb) $job$);
select cron.schedule('lembretes-semana', '5 11 * * 1', $job$
  select net.http_post(url := (select decrypted_secret from vault.decrypted_secrets where name = 'lembretes_url') || '/functions/v1/lembretes',
    headers := jsonb_build_object('content-type', 'application/json', 'x-cron-segredo', (select decrypted_secret from vault.decrypted_secrets where name = 'lembretes_cron')),
    body := '{"tipo":"semana"}'::jsonb) $job$);
-- Avisos por movimentação: a cada 5 minutos, em qualquer dia (a função só envia o que está na fila).
select cron.schedule('lembretes-avisos', '*/5 * * * *', $job$
  select net.http_post(url := (select decrypted_secret from vault.decrypted_secrets where name = 'lembretes_url') || '/functions/v1/lembretes',
    headers := jsonb_build_object('content-type', 'application/json', 'x-cron-segredo', (select decrypted_secret from vault.decrypted_secrets where name = 'lembretes_cron')),
    body := '{"tipo":"avisos"}'::jsonb) $job$);
