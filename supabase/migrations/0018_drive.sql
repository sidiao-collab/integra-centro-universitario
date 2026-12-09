-- 0018 — Cópia automática das evidências ACEITAS para a pasta do Drive, com nome padronizado e ordem por indicador.
-- Quando uma evidência passa a "aceita", um gatilho enfileira o pedido; a função Edge "drive" copia cada anexo para a
-- pasta de cada indicador vinculado. Aqui só ficam a fila, o contador de ordem e o registro do que foi copiado
-- (caminho do anexo, indicador, ordem, nome e id no Drive). Nunca o conteúdo do arquivo.
-- Política: evidência "sigilosa" NUNCA é copiada; "interno" e "restrito" sim (a pasta do Drive é só da comissão).
-- Idempotente. Nenhum privilégio para anon e authenticated; só o papel de serviço usa as funções.

create table if not exists public.drive_fila (
  id           bigint generated always as identity primary key,
  projeto      text not null references public.projetos(id) on delete cascade,
  criado_em    timestamptz not null default now(),
  evidencia_id text not null,
  processado_em timestamptz,
  tentativas   integer not null default 0,
  ok           boolean,
  erro         text                              -- só nome e status do erro, ou o motivo de não copiar
);
create index if not exists drive_fila_pendentes on public.drive_fila (id) where processado_em is null;
alter table public.drive_fila enable row level security;
revoke all on public.drive_fila from anon, authenticated;

create table if not exists public.drive_arquivos (
  id            bigint generated always as identity primary key,
  projeto       text not null references public.projetos(id) on delete cascade,
  evidencia_id  text not null,
  anexo_caminho text not null,
  indicador     text not null,
  ordem         integer not null,                 -- 1, 2, 3… dentro do indicador: nunca repete, mesmo com envios simultâneos
  nome_original text,
  nome          text,                             -- nome padronizado gravado no Drive
  drive_id      text,
  criado_em     timestamptz not null default now(),
  copiado_em    timestamptz,
  tentativas    integer not null default 0,
  erro          text,
  unique (projeto, evidencia_id, anexo_caminho, indicador),
  unique (projeto, indicador, ordem)
);
alter table public.drive_arquivos enable row level security;
revoke all on public.drive_arquivos from anon, authenticated;

create or replace function app.enfileirar_drive() returns trigger
language plpgsql security definer set search_path = public, app as $$
begin
  begin
    if new.dados->>'situacao' = 'aceita' and (tg_op = 'INSERT' or old.dados->>'situacao' is distinct from 'aceita') then
      insert into public.drive_fila (projeto, evidencia_id) values (new.projeto, new.id);
    end if;
  exception when others then
    raise warning 'drive: %', sqlerrm;          -- a cópia nunca impede a gravação
  end;
  return null;
end $$;

drop trigger if exists registros_drive on public.registros;
create trigger registros_drive after insert or update on public.registros
  for each row when (new.col = 'evidencias') execute function app.enfileirar_drive();

-- Pedidos pendentes (no máximo 3 tentativas cada).
create or replace function public.drive_pendentes(p_limite integer default 10) returns table (id bigint, projeto text, evidencia_id text)
language sql security definer set search_path = public as $$
  select f.id, f.projeto, f.evidencia_id from public.drive_fila f
  where f.processado_em is null and f.tentativas < 3
  order by f.id limit greatest(least(coalesce(p_limite, 10), 50), 1)
$$;

-- Decide o que copiar. Devolve { motivo, itens }: motivo != null quer dizer "nada a copiar" (e por quê).
-- Reserva a ordem de cada (indicador, anexo) sob trava, então dois envios ao mesmo tempo nunca recebem o mesmo número.
create or replace function public.drive_planejar(p_fila bigint) returns jsonb
language plpgsql security definer set search_path = public, app as $$
declare
  f public.drive_fila; ev jsonb; cls text; anexos jsonb; a jsonb; ind text; cam text; n_ind int := 0; n_anx int := 0;
  inds text[] := '{}'; itens jsonb;
begin
  select * into f from public.drive_fila where id = p_fila;
  if not found then return jsonb_build_object('motivo', 'pedido_inexistente', 'itens', '[]'::jsonb); end if;
  select r.dados into ev from public.registros r where r.projeto = f.projeto and r.col = 'evidencias' and r.id = f.evidencia_id;
  if ev is null then return jsonb_build_object('motivo', 'evidencia_removida', 'itens', '[]'::jsonb); end if;
  if ev->>'situacao' is distinct from 'aceita' then return jsonb_build_object('motivo', 'nao_esta_aceita', 'itens', '[]'::jsonb); end if;
  cls := coalesce(ev->>'classificacao', 'restrito');
  if cls = 'sigiloso' then return jsonb_build_object('motivo', 'sigilosa_nao_copia', 'itens', '[]'::jsonb); end if;

  select coalesce(array_agg(distinct x), '{}') into inds from jsonb_array_elements_text(coalesce(ev->'indicadores', '[]'::jsonb)) x where x ~ '^[1-5]\.[0-9]{1,2}$';
  if coalesce(array_length(inds, 1), 0) = 0 then return jsonb_build_object('motivo', 'sem_indicador', 'itens', '[]'::jsonb); end if;

  anexos := case when jsonb_typeof(ev->'anexos') = 'array' and jsonb_array_length(ev->'anexos') > 0 then ev->'anexos'
                 when jsonb_typeof(ev->'anexo') = 'object' then jsonb_build_array(ev->'anexo') else '[]'::jsonb end;
  for a in select * from jsonb_array_elements(anexos) loop
    cam := coalesce(a->>'caminho', '');
    -- o caminho precisa ser da PRÓPRIA evidência: quem edita o registro não aponta para o arquivo de outra pessoa
    if cam = '' or position('..' in cam) > 0 or cam not like f.projeto || '/' || f.evidencia_id || '/%' then continue; end if;
    n_anx := n_anx + 1;
    foreach ind in array inds loop
      perform pg_advisory_xact_lock(hashtext('drive:' || f.projeto || ':' || ind));
      insert into public.drive_arquivos (projeto, evidencia_id, anexo_caminho, indicador, ordem, nome_original)
      select f.projeto, f.evidencia_id, cam, ind,
             coalesce((select max(d.ordem) from public.drive_arquivos d where d.projeto = f.projeto and d.indicador = ind), 0) + 1,
             left(coalesce(a->>'nome', ''), 200)
      where not exists (select 1 from public.drive_arquivos d where d.projeto = f.projeto and d.evidencia_id = f.evidencia_id and d.anexo_caminho = cam and d.indicador = ind);
    end loop;
  end loop;
  if n_anx = 0 then return jsonb_build_object('motivo', 'sem_arquivo', 'itens', '[]'::jsonb); end if;

  select coalesce(jsonb_agg(jsonb_build_object('arq', d.id, 'indicador', d.indicador, 'ordem', d.ordem, 'caminho', d.anexo_caminho,
           'nome_original', d.nome_original, 'titulo', left(coalesce(ev->>'titulo', ''), 200),
           'data', coalesce(nullif(ev->'parecer'->>'em', ''), to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD'))) order by d.indicador, d.ordem), '[]'::jsonb)
    into itens
  from public.drive_arquivos d
  where d.projeto = f.projeto and d.evidencia_id = f.evidencia_id and d.drive_id is null and d.tentativas < 3;
  return jsonb_build_object('motivo', null, 'itens', itens);
end $$;

create or replace function public.drive_arquivo_concluir(p_id bigint, p_drive_id text, p_nome text, p_erro text) returns void
language sql security definer set search_path = public as $$
  update public.drive_arquivos set
    drive_id = coalesce(p_drive_id, drive_id), nome = coalesce(left(p_nome, 250), nome),
    copiado_em = case when p_drive_id is not null then now() else copiado_em end,
    tentativas = case when p_drive_id is null then tentativas + 1 else tentativas end,
    erro = case when p_drive_id is null then left(p_erro, 200) else null end
  where id = p_id
$$;

create or replace function public.drive_fila_concluir(p_id bigint, p_ok boolean, p_erro text) returns void
language sql security definer set search_path = public as $$
  update public.drive_fila set tentativas = tentativas + 1, ok = p_ok, erro = left(p_erro, 200),
    processado_em = case when p_ok or tentativas + 1 >= 3 then now() end
  where id = p_id
$$;

-- Quantos arquivos já foram copiados por indicador (alimenta a coluna "Arquivos recebidos" do checklist).
create or replace function public.drive_contagem(p_projeto text) returns table (indicador text, arquivos integer)
language sql security definer set search_path = public as $$
  select d.indicador, count(*)::int from public.drive_arquivos d where d.projeto = p_projeto and d.drive_id is not null group by d.indicador
$$;

revoke all on function public.drive_pendentes(integer), public.drive_planejar(bigint), public.drive_arquivo_concluir(bigint, text, text, text),
  public.drive_fila_concluir(bigint, boolean, text), public.drive_contagem(text) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.drive_pendentes(integer), public.drive_planejar(bigint), public.drive_arquivo_concluir(bigint, text, text, text),
      public.drive_fila_concluir(bigint, boolean, text), public.drive_contagem(text) to service_role;
  end if;
end $$;
