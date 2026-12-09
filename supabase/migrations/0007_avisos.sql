-- 0007 — Avisos por e-mail a cada movimentação (cartões e evidências).
-- Um gatilho em `registros` enfileira o aviso; a função `lembretes` (tipo "avisos") envia e marca como enviado.
-- O texto livre (comentário, justificativa, parecer) fica na fila só até o envio e é apagado depois.
-- Idempotente. Nenhum privilégio para anon e authenticated; só o papel de serviço lê a fila.

create table if not exists public.avisos_fila (
  id          bigint generated always as identity primary key,
  projeto     text not null references public.projetos(id) on delete cascade,
  criado_em   timestamptz not null default now(),
  tipo        text not null,
  col         text not null,
  alvo        text not null,                    -- código do cartão ou da evidência
  ator        text,                             -- cargo (perfil) de quem fez a movimentação
  destinos    jsonb not null default '[]',      -- [{ "perfil": "...", "papel": "executor|aprovador|..." }]
  dados       jsonb not null default '{}',      -- { titulo, de, para, texto }; "texto" é apagado após o envio
  enviado_em  timestamptz,
  tentativas  integer not null default 0,
  ok          boolean,
  erro        text                              -- só nome e status do erro
);
create index if not exists avisos_fila_pendentes on public.avisos_fila (id) where enviado_em is null;
alter table public.avisos_fila enable row level security;
revoke all on public.avisos_fila from anon, authenticated;

create or replace function app.add_dest(d jsonb, p text, papel text, ator text) returns jsonb
language sql immutable as $$
  select case when coalesce(p, '') = '' or p is not distinct from ator or d @> jsonb_build_array(jsonb_build_object('perfil', p)) then d
              else d || jsonb_build_array(jsonb_build_object('perfil', p, 'papel', papel)) end
$$;

-- Quem valida uma evidência avulsa (sem cartão em validação): os validadores ativos. Resolvido na hora do envio.
create or replace function app.dest_evidencia(p_projeto text, p_alvo text, p_ator text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d jsonb := '[]'; x text;
begin
  if exists (select 1 from public.registros c where c.projeto = p_projeto and c.col = 'cartoes'
             and coalesce(c.dados->'evidencias', '[]'::jsonb) ? p_alvo and c.dados->>'fase' = 'validacao') then return d; end if;
  for x in select distinct m.perfil_id from public.membros m where m.projeto = p_projeto and m.ativo and m.papel = 'validador' loop
    d := app.add_dest(d, x, 'validador', p_ator);
  end loop;
  return d;
end $$;

create or replace function app.avisar_movimento() returns trigger
language plpgsql security definer set search_path = public, app as $$
declare
  o jsonb := case when tg_op = 'UPDATE' then old.dados end; n jsonb := new.dados;
  ator text; d jsonb; x text; ult jsonb; texto text; titulo text; dt jsonb;
begin
  begin
    ator := (app.eu(new.projeto)).perfil_id;
    if new.col = 'cartoes' and tg_op = 'UPDATE' then
      titulo := left(coalesce(n->>'titulo', ''), 200);
      ult := n->'decisoes'->-1;

      if o->>'fase' is distinct from n->>'fase' then
        d := '[]';
        if n->>'fase' = 'validacao' then
          d := app.add_dest(d, n->>'aprovador', 'aprovador', ator);
          insert into public.avisos_fila (projeto, tipo, col, alvo, ator, destinos, dados) select new.projeto, 'envio', 'cartoes', new.id, ator, d, jsonb_build_object('titulo', titulo, 'de', o->>'fase', 'para', n->>'fase') where d <> '[]';
        elsif n->>'fase' = 'concluido' then
          d := app.add_dest(d, n->>'executor', 'executor', ator);
          for x in select jsonb_array_elements_text(coalesce(n->'informados', '[]'::jsonb)) loop d := app.add_dest(d, x, 'informado', ator); end loop;
          texto := case when ult->>'tipo' = 'aprovação' then ult->>'texto' end;
          insert into public.avisos_fila (projeto, tipo, col, alvo, ator, destinos, dados) select new.projeto, 'aprovacao', 'cartoes', new.id, ator, d, jsonb_build_object('titulo', titulo, 'de', o->>'fase', 'para', n->>'fase', 'texto', left(coalesce(texto, ''), 600)) where d <> '[]';
        elsif o->>'fase' = 'validacao' then
          d := app.add_dest(d, n->>'executor', 'executor', ator);
          insert into public.avisos_fila (projeto, tipo, col, alvo, ator, destinos, dados) select new.projeto, 'devolucao', 'cartoes', new.id, ator, d, jsonb_build_object('titulo', titulo, 'de', o->>'fase', 'para', n->>'fase', 'texto', left(coalesce(ult->>'texto', ''), 600)) where d <> '[]';
        elsif o->>'fase' = 'concluido' then
          d := app.add_dest(d, n->>'executor', 'executor', ator); d := app.add_dest(d, n->>'aprovador', 'aprovador', ator);
          insert into public.avisos_fila (projeto, tipo, col, alvo, ator, destinos, dados) select new.projeto, 'reabertura', 'cartoes', new.id, ator, d, jsonb_build_object('titulo', titulo, 'de', o->>'fase', 'para', n->>'fase', 'texto', left(coalesce(ult->>'texto', ''), 600)) where d <> '[]';
        else
          d := app.add_dest(d, n->>'executor', 'executor', ator); d := app.add_dest(d, n->>'aprovador', 'aprovador', ator);
          insert into public.avisos_fila (projeto, tipo, col, alvo, ator, destinos, dados) select new.projeto, 'movimento', 'cartoes', new.id, ator, d, jsonb_build_object('titulo', titulo, 'de', o->>'fase', 'para', n->>'fase') where d <> '[]';
        end if;
      end if;

      if jsonb_typeof(n->'bloqueio') = 'object' and (o->'bloqueio') is distinct from (n->'bloqueio') then
        d := app.add_dest(app.add_dest('[]', n->>'executor', 'executor', ator), n->>'aprovador', 'aprovador', ator);
        insert into public.avisos_fila (projeto, tipo, col, alvo, ator, destinos, dados) select new.projeto, 'bloqueio', 'cartoes', new.id, ator, d, jsonb_build_object('titulo', titulo, 'texto', left(coalesce(n->'bloqueio'->>'motivo', ''), 600)) where d <> '[]';
      elsif jsonb_typeof(o->'bloqueio') = 'object' and jsonb_typeof(n->'bloqueio') is distinct from 'object' then
        d := app.add_dest(app.add_dest('[]', n->>'executor', 'executor', ator), n->>'aprovador', 'aprovador', ator);
        insert into public.avisos_fila (projeto, tipo, col, alvo, ator, destinos, dados) select new.projeto, 'desbloqueio', 'cartoes', new.id, ator, d, jsonb_build_object('titulo', titulo, 'texto', left(coalesce(case when ult->>'tipo' = 'desbloqueio' then ult->>'texto' end, ''), 600)) where d <> '[]';
      end if;

      if jsonb_array_length(coalesce(n->'comentarios', '[]'::jsonb)) > jsonb_array_length(coalesce(o->'comentarios', '[]'::jsonb)) then
        d := app.add_dest(app.add_dest('[]', n->>'executor', 'executor', ator), n->>'aprovador', 'aprovador', ator);
        for x in select jsonb_array_elements_text(coalesce(n->'consultados', '[]'::jsonb)) loop d := app.add_dest(d, x, 'consultado', ator); end loop;
        for x in select jsonb_array_elements_text(coalesce(n->'informados', '[]'::jsonb)) loop d := app.add_dest(d, x, 'informado', ator); end loop;
        insert into public.avisos_fila (projeto, tipo, col, alvo, ator, destinos, dados) select new.projeto, 'comentario', 'cartoes', new.id, ator, d, jsonb_build_object('titulo', titulo, 'texto', left(coalesce(n->'comentarios'->-1->>'texto', ''), 600)) where d <> '[]';
      end if;

      if coalesce(n->>'executor', '') <> '' and o->>'executor' is distinct from n->>'executor' then
        d := app.add_dest('[]', n->>'executor', 'executor', ator);
        insert into public.avisos_fila (projeto, tipo, col, alvo, ator, destinos, dados) select new.projeto, 'atribuida', 'cartoes', new.id, ator, d, jsonb_build_object('titulo', titulo) where d <> '[]';
      end if;

    elsif new.col = 'evidencias' then
      if tg_op = 'INSERT' then
        if coalesce(n->>'situacao', 'enviada') = 'enviada' then
          insert into public.avisos_fila (projeto, tipo, col, alvo, ator, destinos, dados) values (new.projeto, 'evidencia_enviada', 'evidencias', new.id, ator, '[]', '{}');
        end if;
      elsif o->>'situacao' is distinct from n->>'situacao' then
        texto := coalesce(n->'parecer'->>'texto', '');
        -- evidência restrita ou sigilosa: o parecer NÃO vai no e-mail (só no sistema)
        dt := case when coalesce(n->>'classificacao', 'restrito') = 'interno' then jsonb_build_object('texto', left(texto, 600)) else '{"sem_texto": true}'::jsonb end;
        if n->>'situacao' in ('aceita', 'devolvida') then
          if not (n->>'situacao' = 'aceita' and texto like 'Aceita na aprovação%') then
            d := app.add_dest('[]', n->>'responsavel', 'responsavel', ator);
            insert into public.avisos_fila (projeto, tipo, col, alvo, ator, destinos, dados) select new.projeto, 'evidencia_' || (n->>'situacao'), 'evidencias', new.id, ator, d, dt where d <> '[]';
          end if;
        elsif n->>'situacao' = 'enviada' then
          if ator is not distinct from n->>'responsavel' then
            insert into public.avisos_fila (projeto, tipo, col, alvo, ator, destinos, dados) values (new.projeto, 'evidencia_enviada', 'evidencias', new.id, ator, '[]', '{}');
          else
            d := app.add_dest('[]', n->>'responsavel', 'responsavel', ator);
            insert into public.avisos_fila (projeto, tipo, col, alvo, ator, destinos, dados) select new.projeto, 'evidencia_reaberta', 'evidencias', new.id, ator, d, dt where d <> '[]';
          end if;
        end if;
      end if;
    end if;
  exception when others then
    raise warning 'avisos: %', sqlerrm;      -- o aviso nunca impede a gravação
  end;
  return null;
end $$;

drop trigger if exists registros_avisos on public.registros;
create trigger registros_avisos after insert or update on public.registros
  for each row when (new.col in ('cartoes', 'evidencias')) execute function app.avisar_movimento();

-- Só o papel de serviço (função de lembretes) usa as duas abaixo.
create or replace function public.avisos_pendentes(p_limite integer default 100) returns table (id bigint, projeto text, tipo text, col text, alvo text, ator text, destinos jsonb, dados jsonb, criado_em timestamptz)
language plpgsql security definer set search_path = public, app as $$
begin
  delete from public.avisos_fila a where a.criado_em < now() - interval '60 days';
  return query
    select b.id, b.projeto, b.tipo, b.col, b.alvo, b.ator,
           case when b.tipo = 'evidencia_enviada' then app.dest_evidencia(b.projeto, b.alvo, b.ator) else b.destinos end,
           b.dados, b.criado_em
    from public.avisos_fila b
    where b.enviado_em is null and b.tentativas < 3 and b.criado_em < now() - interval '1 minute'
      and b.criado_em > now() - interval '24 hours'   -- aviso velho demais não é enviado (evita enxurrada ao ligar)
    order by b.id limit greatest(least(coalesce(p_limite, 100), 500), 1);
end $$;

create or replace function public.avisos_concluir(p_id bigint, p_ok boolean, p_erro text) returns void
language sql security definer set search_path = public as $$
  update public.avisos_fila set tentativas = tentativas + 1, ok = p_ok, erro = left(p_erro, 200),
    enviado_em = case when p_ok or tentativas + 1 >= 3 then now() end,
    dados = case when p_ok or tentativas + 1 >= 3 then dados - 'texto' else dados end
  where id = p_id
$$;

revoke all on function public.avisos_pendentes(integer), public.avisos_concluir(bigint, boolean, text) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.avisos_pendentes(integer), public.avisos_concluir(bigint, boolean, text) to service_role;
  end if;
end $$;
