-- 0003 — Atualização entre usuários (Realtime) e anexos restritos (Storage).
-- Depende de recursos próprios do Supabase (publicação supabase_realtime e esquema storage).

-- Realtime: o navegador recebe aviso de mudança e recarrega o projeto; o RLS continua valendo.
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'registros') then
    alter publication supabase_realtime add table public.registros;
  end if;
end $$;

-- Bucket privado. Caminho do objeto: <projeto>/<id da evidência>/<arquivo>.
insert into storage.buckets (id, name, public) values ('evidencias', 'evidencias', false) on conflict (id) do nothing;

drop policy if exists anexos_leitura on storage.objects;
create policy anexos_leitura on storage.objects for select to authenticated
  using (bucket_id = 'evidencias' and app.pode_ler_anexo(name));   -- conferido a cada URL assinada

drop policy if exists anexos_envio on storage.objects;
create policy anexos_envio on storage.objects for insert to authenticated
  with check (bucket_id = 'evidencias' and app.pode_enviar_anexo(name));
-- Sem política de UPDATE/DELETE: anexos não são sobrescritos nem apagados pelo navegador.
