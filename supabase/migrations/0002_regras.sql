-- 0002 — Autorização no servidor (RLS), gravação atômica com versão e histórico.
-- As regras espelham js/logic/fluxo.js. O que vale é o que está AQUI: a interface apenas antecipa a resposta.

-- ---------------------------------------------------------------- utilitários
create or replace function app.eu(p_projeto text) returns public.membros
language sql stable security definer set search_path = public as $$
  select m from public.membros m where m.projeto = p_projeto and m.user_id = auth.uid() and m.ativo
$$;

create or replace function app.sem(j jsonb, variadic chaves text[]) returns jsonb
language sql immutable as $$ select coalesce(j, '{}'::jsonb) - chaves $$;

create or replace function app.no_escopo(m public.membros, cartao jsonb) returns boolean
language sql immutable as $$
  select exists (select 1 from jsonb_array_elements_text(coalesce(cartao->'cursos','[]'::jsonb)) c where c = any (m.cursos))
$$;

-- Leitura de evidência conforme a classificação de acesso.
create or replace function app.pode_ler_evidencia(m public.membros, p_id text, ev jsonb) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare eu text := m.perfil_id; cls text := coalesce(ev->>'classificacao', 'restrito');
begin
  if m.user_id is null then return false; end if;
  if cls = 'interno' then return true; end if;
  if m.papel in ('gestor', 'admin') or m.perfil_id = 'dir_acad' then return true; end if;   -- gestor/PI, superadministrador e Direção Acadêmica leem todas
  if ev->>'responsavel' = eu then return true; end if;
  if cls = 'sigiloso' then return coalesce(ev->'autorizados', '[]'::jsonb) ? eu; end if;
  if m.papel = 'validador' then return true; end if;
  if m.papel = 'leitor' then return false; end if;
  return exists (
    select 1 from public.registros c
    where c.projeto = m.projeto and c.col = 'cartoes'
      and coalesce(c.dados->'evidencias', '[]'::jsonb) ? p_id
      and (c.dados->>'executor' = eu or c.dados->>'aprovador' = eu));
end $$;

-- Anexos: caminho = <projeto>/<id da evidência>/<arquivo>
create or replace function app.pode_ler_anexo(p_nome text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare proj text := split_part(p_nome, '/', 1); evid text := split_part(p_nome, '/', 2); m public.membros; ev jsonb;
begin
  m := app.eu(proj);
  if m.user_id is null then return false; end if;
  select dados into ev from public.registros where projeto = proj and col = 'evidencias' and id = evid;
  if ev is null then return false; end if;
  return app.pode_ler_evidencia(m, evid, ev);
end $$;

create or replace function app.pode_enviar_anexo(p_nome text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare m public.membros;
begin
  m := app.eu(split_part(p_nome, '/', 1));
  return m.user_id is not null and m.papel <> 'leitor';
end $$;

-- ---------------------------------------------------------------- regra de gravação
-- Retorna NULL quando autorizado; caso contrário, o motivo da negativa.
create or replace function app.negativa(m public.membros, p_col text, antigo jsonb, novo jsonb, regras jsonb) returns text
language plpgsql stable as $$
declare
  papel text := m.papel; eu text := m.perfil_id; k text;
  fa text := antigo->>'fase'; fn text := novo->>'fase';
  gestor boolean := m.papel in ('gestor', 'admin');
  -- aprova a entrega: o aprovador designado, o administrador (superadministrador) e a Direção Acadêmica (aprovam todas)
  aprov boolean := antigo is not null and (antigo->>'aprovador' = eu or m.papel = 'admin' or m.perfil_id = 'dir_acad');
  edita boolean; comenta boolean; so_comentario boolean;
begin
  if papel = 'leitor' and p_col <> 'cartoes' then return 'Perfil de leitura não altera registros.'; end if;

  if p_col = 'perfis' then
    return case when papel = 'admin' then null else 'Somente o administrador institucional altera perfis e escopos.' end;
  end if;

  if p_col = 'indicadores' then
    if papel in ('gestor', 'validador', 'admin') then return null; end if;   -- admin = superadministrador
    return 'Somente validadores e o gestor acadêmico/PI registram nota ou aplicabilidade.';
  end if;

  if p_col in ('requisitos', 'cursos', 'fontes', 'metas', 'config') then
    return case when gestor then null else 'Registro regulatório: alteração restrita ao gestor acadêmico/PI.' end;
  end if;

  if p_col = 'evidencias' then
    if novo->>'situacao' = 'aceita' and antigo->>'situacao' is distinct from 'aceita' and coalesce(antigo->>'responsavel', novo->>'responsavel') = eu then
      return 'Quem enviou a evidência não a aceita.';
    end if;
    if gestor or papel = 'validador' then return null; end if;
    if coalesce(novo->>'situacao', 'enviada') <> coalesce(antigo->>'situacao', 'enviada') and coalesce(novo->>'situacao', 'enviada') <> 'enviada' then
      return 'Somente o validador aceita ou devolve uma evidência.';
    end if;
    if antigo is not null and antigo->>'responsavel' is distinct from eu then return 'Você só altera evidências sob sua responsabilidade.'; end if;
    if antigo is null and novo->>'responsavel' is distinct from eu then return 'A evidência deve ficar sob responsabilidade de quem a envia.'; end if;
    return null;
  end if;

  if p_col = 'cartoes' then
    -- Regras de etapa: valem para todos os papéis, inclusive gestor e administrador.
    if antigo is null and fn = 'concluido' then return 'Um cartão não nasce concluído.'; end if;
    if antigo is not null and fa is distinct from fn then
      if fn = 'concluido' then
        if fa <> 'validacao' then return 'Só se conclui a partir de "Em validação".'; end if;
        if not aprov then return 'Somente o aprovador designado ou a Direção Acadêmica conclui a entrega.'; end if;
        if novo->>'aprovador' is distinct from antigo->>'aprovador' then return 'O aprovador não pode ser trocado no ato da conclusão.'; end if;
        if jsonb_typeof(antigo->'bloqueio') = 'object' then return 'Cartão bloqueado: registre o desbloqueio antes de concluir.'; end if;
        if coalesce((antigo->>'critico')::boolean, false) and coalesce((regras->>'segregacaoCriticos')::boolean, true) and antigo->>'executor' = eu then
          return 'Entrega crítica: executor e validador devem ser pessoas distintas.';
        end if;
      elsif fa in ('concluido', 'validacao') then
        if not (aprov or papel in ('gestor', 'admin')) then return 'Devolução e reabertura cabem ao aprovador ou ao gestor acadêmico/PI.'; end if;
      end if;
    end if;

    if gestor then return null; end if;
    comenta := antigo is not null and (coalesce(antigo->'consultados', '[]'::jsonb) ? eu or coalesce(antigo->'informados', '[]'::jsonb) ? eu);
    so_comentario := antigo is not null
      and app.sem(antigo, 'comentarios', 'atualizadoEm', 'v') = app.sem(novo, 'comentarios', 'atualizadoEm', 'v');
    if papel = 'leitor' then
      return case when comenta and so_comentario then null else 'Perfil de leitura não altera registros.' end;
    end if;
    if antigo is null then return 'Criação de cartões cabe ao gestor acadêmico/PI.'; end if;
    if aprov then return null; end if;
    edita := antigo->>'executor' = eu
      or (papel = 'executor' and cardinality(m.cursos) > 0 and not ('*' = any (m.cursos)) and app.no_escopo(m, antigo));
    if edita then
      foreach k in array array['aprovador', 'critico', 'arquivado', 'executor', 'requisitos', 'indicadores', 'cursos', 'decisoes'] loop
        if antigo->k is distinct from novo->k then return format('O executor não altera o campo "%s".', k); end if;
      end loop;
      return null;
    end if;
    if comenta then
      return case when so_comentario then null else 'Consultados e informados apenas comentam.' end;
    end if;
    return 'Cartão fora do seu escopo.';
  end if;

  return 'Coleção desconhecida.';
end $$;

-- ---------------------------------------------------------------- gravação atômica
-- p_ops: [{ col, id, dados, v_esperada, acao, detalhe }]
-- Tudo ou nada: se uma versão divergir (CONFLITO) ou uma regra negar (NEGADO), nada é gravado,
-- inclusive o histórico. Movimentação de cartão e seu histórico saem na mesma transação.
create or replace function public.gravar_lote(p_projeto text, p_ops jsonb) returns integer
language plpgsql security definer set search_path = public, app as $$
declare
  m public.membros; op jsonb; atual public.registros; existe boolean; v_esp integer; neg text; regras jsonb; n integer := 0;
  v_col text; v_id text; v_dados jsonb;
begin
  m := app.eu(p_projeto);
  if m.user_id is null then raise exception 'NEGADO:Usuário sem designação ativa neste projeto.'; end if;
  if jsonb_typeof(p_ops) <> 'array' or jsonb_array_length(p_ops) = 0 or jsonb_array_length(p_ops) > 500 then
    raise exception 'NEGADO:Lote inválido (1 a 500 operações).';
  end if;
  select dados->'regras' into regras from public.registros where projeto = p_projeto and col = 'config' and id = 'meta';

  for op in select * from jsonb_array_elements(p_ops) loop
    v_col := op->>'col'; v_id := op->>'id'; v_dados := op->'dados';
    if v_col is null or v_col not in ('perfis','fontes','requisitos','cursos','metas','cartoes','indicadores','evidencias','config') then
      raise exception 'NEGADO:Coleção inválida.'; end if;
    if v_id is null or v_id !~ '^[A-Za-z0-9_.:\-]{1,80}$' then raise exception 'NEGADO:Identificador inválido.'; end if;
    if v_dados is null or jsonb_typeof(v_dados) <> 'object' then raise exception 'NEGADO:Conteúdo inválido.'; end if;
    if octet_length(v_dados::text) > 300000 then raise exception 'NEGADO:Registro grande demais (use referência a repositório privado).'; end if;
    v_dados := (v_dados - 'v') || jsonb_build_object('id', v_id);

    select * into atual from public.registros where projeto = p_projeto and col = v_col and id = v_id for update;
    existe := found;
    v_esp := coalesce((op->>'v_esperada')::integer, 0);
    if (case when existe then atual.versao else 0 end) <> v_esp then
      raise exception 'CONFLITO:%:%', v_col, v_id;
    end if;

    neg := app.negativa(m, v_col, case when existe then atual.dados else null end, v_dados, regras);
    if neg is not null then raise exception 'NEGADO:%', neg; end if;

    if existe then
      update public.registros set dados = v_dados, versao = versao + 1, atualizado_em = now(), atualizado_por = auth.uid()
      where projeto = p_projeto and col = v_col and id = v_id;
    else
      insert into public.registros (projeto, col, id, dados, versao, atualizado_por) values (p_projeto, v_col, v_id, v_dados, 1, auth.uid());
    end if;
    insert into public.historico (projeto, quem, perfil_id, col, alvo, acao, detalhe, versao)
    values (p_projeto, auth.uid(), m.perfil_id, v_col, v_id, left(coalesce(op->>'acao', 'edição'), 60), left(coalesce(op->>'detalhe', ''), 2000), v_esp + 1);
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------- gestão de membros (somente administrador)
-- A pessoa precisa ter sido convidada antes (Authentication › Users › Invite user).
create or replace function public.definir_membro(p_projeto text, p_email text, p_perfil text, p_papel text, p_cursos text[], p_ativo boolean default true) returns void
language plpgsql security definer set search_path = public, app as $$
declare m public.membros; alvo uuid;
begin
  m := app.eu(p_projeto);
  if m.user_id is null or m.papel <> 'admin' then raise exception 'NEGADO:Somente o administrador institucional gerencia membros.'; end if;
  if p_papel not in ('admin','gestor','validador','executor','leitor') then raise exception 'NEGADO:Papel inválido.'; end if;
  select id into alvo from auth.users where lower(email) = lower(trim(p_email));
  if alvo is null then raise exception 'NEGADO:E-mail ainda não convidado no serviço de autenticação.'; end if;
  if alvo = auth.uid() and (p_papel <> 'admin' or not p_ativo) then raise exception 'NEGADO:O administrador não rebaixa nem desativa a si mesmo.'; end if;
  insert into public.membros (projeto, user_id, perfil_id, papel, cursos, ativo) values (p_projeto, alvo, p_perfil, p_papel, coalesce(p_cursos, '{}'), p_ativo)
  on conflict (projeto, user_id) do update set perfil_id = excluded.perfil_id, papel = excluded.papel, cursos = excluded.cursos, ativo = excluded.ativo;
  insert into public.historico (projeto, quem, perfil_id, col, alvo, acao, detalhe) values (p_projeto, auth.uid(), m.perfil_id, 'membros', p_perfil, 'designação de acesso', p_papel);
end $$;

create or replace function public.definir_designacao(p_projeto text, p_perfil text, p_nome text, p_portaria text, p_desde date default null) returns void
language plpgsql security definer set search_path = public, app as $$
declare m public.membros;
begin
  m := app.eu(p_projeto);
  if m.user_id is null or m.papel not in ('admin', 'gestor') then raise exception 'NEGADO:Designações cabem ao administrador ou ao gestor acadêmico/PI.'; end if;
  update public.designacoes set ate = coalesce(p_desde, current_date) where projeto = p_projeto and perfil_id = p_perfil and ate is null;
  insert into public.designacoes (projeto, perfil_id, nome, portaria, desde) values (p_projeto, p_perfil, left(p_nome, 160), left(p_portaria, 160), coalesce(p_desde, current_date));
end $$;

-- ---------------------------------------------------------------- políticas de leitura (RLS)
drop policy if exists projetos_leitura on public.projetos;
create policy projetos_leitura on public.projetos for select to authenticated using ((app.eu(id)).user_id is not null);

drop policy if exists membros_leitura on public.membros;
create policy membros_leitura on public.membros for select to authenticated
  using (user_id = auth.uid() or (app.eu(projeto)).papel in ('admin', 'gestor'));

drop policy if exists designacoes_leitura on public.designacoes;
create policy designacoes_leitura on public.designacoes for select to authenticated
  using ((app.eu(projeto)).papel in ('admin', 'gestor', 'validador', 'executor'));

drop policy if exists registros_leitura on public.registros;
create policy registros_leitura on public.registros for select to authenticated
  using ((app.eu(projeto)).user_id is not null and (col <> 'evidencias' or app.pode_ler_evidencia(app.eu(projeto), id, dados)));

drop policy if exists historico_leitura on public.historico;
create policy historico_leitura on public.historico for select to authenticated using ((app.eu(projeto)).user_id is not null);

-- Nenhuma política de INSERT/UPDATE/DELETE: escrita só pelas funções acima.
revoke all on function public.gravar_lote(text, jsonb), public.definir_membro(text, text, text, text, text[], boolean), public.definir_designacao(text, text, text, text, date) from public, anon;
grant execute on function public.gravar_lote(text, jsonb), public.definir_membro(text, text, text, text, text[], boolean), public.definir_designacao(text, text, text, text, date) to authenticated;
grant usage on schema app to authenticated;
grant execute on all functions in schema app to authenticated;
