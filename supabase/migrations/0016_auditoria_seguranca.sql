-- 0016 — Auditoria de segurança de 09/12/2026. Idempotente. Não altera dados de projeto.
--  1. Evidência: quem não pode ler não sobrescreve; só o gestor troca o responsável; ninguém vincula a um cartão a evidência restrita de outra pessoa.
--  2. Cartão: critico, executor e aprovador congelados em "Em validação" e para quem não é gestor (a segregação não se contorna em dois passos).
--  3. Anexo: só se envia para pasta de evidência inexistente, sua, ou de gestor/admin; bucket com limite de 20 MB e lista de tipos.
--  4. Senha provisória exigida pelo servidor (tabela própria; sem acesso até trocar); sessões da conta caem ao redefinir.
--  5. Convite usado não revive se a conta for apagada; contador de uso só aceita nomes de tela conhecidos.
--  6. Funções do esquema app deixam de ser executáveis por anon; cron e pg_net deixam de ser legíveis por anon e authenticated (quando o papel permite).

create table if not exists public.senha_provisoria (
  user_id   uuid primary key references auth.users(id) on delete cascade,
  hash      text not null,
  criado_em timestamptz not null default now()
);
alter table public.senha_provisoria enable row level security;
revoke all on public.senha_provisoria from public, anon, authenticated;
-- Quem ainda tem o metadado de senha provisória passa a ser barrado pelo servidor também.
insert into public.senha_provisoria (user_id, hash)
  select id, encrypted_password from auth.users where raw_user_meta_data->>'senha_provisoria' = 'true' and encrypted_password is not null
  on conflict (user_id) do nothing;

create or replace function app.eu(p_projeto text) returns public.membros
language sql stable security definer set search_path = public as $$
  select m from public.membros m where m.projeto = p_projeto and m.user_id = auth.uid() and m.ativo
    and not exists (select 1 from public.senha_provisoria s where s.user_id = m.user_id)   -- (0016) senha provisória: sem acesso até trocar
$$;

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
    -- (0016) quem não pode ler a evidência não a sobrescreve; só o gestor troca o responsável
    if antigo is not null and not app.pode_ler_evidencia(m, novo->>'id', antigo) then return 'Você não tem acesso a esta evidência.'; end if;
    if antigo is not null and novo->>'responsavel' is distinct from antigo->>'responsavel' and not gestor then return 'Só o gestor acadêmico/PI ou o administrador muda o responsável pela evidência.'; end if;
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

    -- (0016) critico, executor e aprovador não mudam em "Em validação" (nem por quem não é gestor): fecha o desvio da segregação em dois passos
    if antigo is not null and (not gestor or fa = 'validacao') then
      foreach k in array array['critico', 'executor', 'aprovador'] loop
        if antigo->k is distinct from novo->k then return format('O campo "%s" não é alterado por você ou nesta etapa.', k); end if;
      end loop;
    end if;
    if gestor then return null; end if;
    comenta := antigo is not null and (coalesce(antigo->'consultados', '[]'::jsonb) ? eu or coalesce(antigo->'informados', '[]'::jsonb) ? eu);
    so_comentario := antigo is not null
      and app.sem(antigo, 'comentarios', 'atualizadoEm', 'v') = app.sem(novo, 'comentarios', 'atualizadoEm', 'v');
    if papel = 'leitor' then
      return case when comenta and so_comentario then null else 'Perfil de leitura não altera registros.' end;
    end if;
    if antigo is null then return 'Criação de cartões cabe ao gestor acadêmico/PI.'; end if;
    -- (0016) vincular evidência de outra pessoa a um cartão daria leitura dela: só evidência sua, de acesso interno ou ainda inexistente
    if exists (
      select 1 from jsonb_array_elements_text(coalesce(novo->'evidencias', '[]'::jsonb)) x(id)
      where not (coalesce(antigo->'evidencias', '[]'::jsonb) ? x.id)
        and exists (select 1 from public.registros r where r.projeto = m.projeto and r.col = 'evidencias' and r.id = x.id
                    and r.dados->>'responsavel' is distinct from eu and coalesce(r.dados->>'classificacao', 'restrito') <> 'interno')
    ) then return 'Só se vincula ao cartão evidência sua ou de acesso interno.'; end if;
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

create or replace function app.pode_enviar_anexo(p_nome text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare m public.membros; ev jsonb;
begin
  if split_part(p_nome, '/', 3) = '' then return false; end if;
  m := app.eu(split_part(p_nome, '/', 1));
  if m.user_id is null or m.papel = 'leitor' then return false; end if;
  select dados into ev from public.registros where projeto = m.projeto and col = 'evidencias' and id = split_part(p_nome, '/', 2);
  if ev is null then return true; end if;   -- o anexo vai antes do registro da evidência
  return m.papel in ('gestor', 'admin') or ev->>'responsavel' = m.perfil_id;
end $$;

create or replace function public.solicitar_acesso(p_projeto text, p_nome text default '', p_cargo text default '', p_codigo text default null) returns text
language plpgsql security definer set search_path = public, app as $$
declare eu uuid := auth.uid(); mail text; c public.convites; cod text := upper(regexp_replace(coalesce(p_codigo, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  if eu is null then raise exception 'NEGADO:Entre com a sua conta antes de pedir acesso.'; end if;
  if not exists (select 1 from public.projetos where id = p_projeto) then raise exception 'NEGADO:Projeto inexistente.'; end if;
  if exists (select 1 from public.membros where projeto = p_projeto and user_id = eu) then return 'membro'; end if;
  select email into mail from auth.users where id = eu;
  if cod <> '' then
    select * into c from public.convites where codigo = cod and projeto = p_projeto for update;
    if c.codigo is null then raise exception 'NEGADO:Código de convite não encontrado. Confira com quem enviou.'; end if;
    if c.usado_em is not null or c.usado_por is not null then raise exception 'NEGADO:Este convite já foi usado. Peça um novo ao administrador.'; end if;
    if c.expira_em < now() then raise exception 'NEGADO:Este convite venceu. Peça um novo ao administrador.'; end if;
    insert into public.membros (projeto, user_id, perfil_id, papel, cursos) values (p_projeto, eu, c.perfil_id, c.papel, c.cursos);
    update public.convites set usado_por = eu, usado_em = now() where codigo = c.codigo;
    delete from public.solicitacoes where projeto = p_projeto and user_id = eu;
    perform app.registrar_nome(p_projeto, c.perfil_id, p_nome);
    insert into public.historico (projeto, quem, perfil_id, col, alvo, acao, detalhe) values (p_projeto, eu, c.perfil_id, 'membros', c.perfil_id, 'acesso por convite', c.papel);
    return 'aprovado';
  end if;
  insert into public.solicitacoes (projeto, user_id, email, nome, cargo) values (p_projeto, eu, coalesce(mail, ''), left(trim(coalesce(p_nome, '')), 160), left(trim(coalesce(p_cargo, '')), 160))
  on conflict (projeto, user_id) do update set
    nome = case when excluded.nome <> '' then excluded.nome else public.solicitacoes.nome end,
    cargo = case when excluded.cargo <> '' then excluded.cargo else public.solicitacoes.cargo end;
  return 'pendente';
end $$;

create or replace function public.revogar_convite(p_projeto text, p_codigo text) returns void
language plpgsql security definer set search_path = public, app as $$
begin
  perform app.exigir_admin(p_projeto);
  delete from public.convites where projeto = p_projeto and codigo = upper(p_codigo) and usado_em is null and usado_por is null;
end $$;

create or replace function public.redefinir_senha(p_projeto text, p_email text, p_senha text) returns void
language plpgsql security definer set search_path = public, app, extensions as $$
declare m public.membros; alvo uuid; papel_alvo text;
begin
  m := app.exigir_admin(p_projeto);
  if length(coalesce(p_senha, '')) < 8 then raise exception 'NEGADO:A senha provisória precisa ter pelo menos 8 caracteres.'; end if;
  select id into alvo from auth.users where lower(email) = lower(trim(p_email));
  if alvo is null then raise exception 'NEGADO:Não há conta com este e-mail.'; end if;
  select papel into papel_alvo from public.membros where projeto = p_projeto and user_id = alvo;
  if papel_alvo is null and not exists (select 1 from public.solicitacoes where projeto = p_projeto and user_id = alvo) then raise exception 'NEGADO:Esta conta não pertence a este projeto.'; end if;
  if papel_alvo = 'admin' and alvo <> auth.uid() then raise exception 'NEGADO:A senha de outro administrador não é redefinida por aqui.'; end if;
  update auth.users set encrypted_password = crypt(p_senha, gen_salt('bf')),
    raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || '{"senha_provisoria": true}'::jsonb, updated_at = now() where id = alvo;
  -- (0016) a exigência de trocar é do servidor (tabela própria), não do metadado que a pessoa edita; sessões abertas caem
  insert into public.senha_provisoria (user_id, hash) select id, encrypted_password from auth.users where id = alvo
    on conflict (user_id) do update set hash = excluded.hash, criado_em = now();
  if alvo <> auth.uid() then
    if to_regclass('auth.refresh_tokens') is not null then execute 'delete from auth.refresh_tokens where user_id::text = $1' using alvo::text; end if;
    if to_regclass('auth.sessions') is not null then execute 'delete from auth.sessions where user_id = $1' using alvo; end if;
  end if;
  insert into public.historico (projeto, quem, perfil_id, col, alvo, acao, detalhe) values (p_projeto, auth.uid(), m.perfil_id, 'membros', 'conta', 'senha provisória definida', '');
end $$;

create or replace function public.uso_registrar(p_projeto text, p_tela text) returns void
language plpgsql security definer set search_path = public, app as $$
declare m public.membros;
begin
  m := app.eu(p_projeto);
  if m.user_id is null or p_tela is null or p_tela not in ('hoje','painel','evolucao','checklist','relatorios','elegibilidade','cursos','indicadores','kanban','evidencias','agenda','admin','ajuda') then return; end if;
  insert into public.uso_telas (projeto, dia, tela, papel, aberturas)
  values (p_projeto, (now() at time zone 'America/Sao_Paulo')::date, p_tela, m.papel, 1)
  on conflict (projeto, dia, tela, papel) do update set aberturas = public.uso_telas.aberturas + 1;
end $$;

create or replace function public.avisos_pendentes(p_limite integer default 100) returns table (id bigint, projeto text, tipo text, col text, alvo text, ator text, destinos jsonb, dados jsonb, criado_em timestamptz)
language plpgsql security definer set search_path = public, app as $$
begin
  delete from public.avisos_fila a where a.criado_em < now() - interval '60 days';
  -- (0016) aviso com mais de 24 h nunca sera enviado: o texto digitado nao fica guardado a toa
  update public.avisos_fila a set dados = a.dados - 'texto' where a.criado_em < now() - interval '24 hours' and a.dados ? 'texto';
  return query
    select b.id, b.projeto, b.tipo, b.col, b.alvo, b.ator,
           case when b.tipo = 'evidencia_enviada' then app.dest_evidencia(b.projeto, b.alvo, b.ator) else b.destinos end,
           b.dados, b.criado_em
    from public.avisos_fila b
    where b.enviado_em is null and b.tentativas < 3 and b.criado_em < now() - interval '1 minute'
      and b.criado_em > now() - interval '24 hours'   -- aviso velho demais não é enviado (evita enxurrada ao ligar)
    order by b.id limit greatest(least(coalesce(p_limite, 100), 500), 1);
end $$;

create or replace function public.senha_provisoria_pendente() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.senha_provisoria where user_id = auth.uid())
$$;

-- Só libera depois que a senha realmente mudou (a hash difere da provisória).
create or replace function public.senha_provisoria_concluir() returns void
language plpgsql security definer set search_path = public as $$
declare h text; atual text;
begin
  select hash into h from public.senha_provisoria where user_id = auth.uid();
  if h is null then return; end if;
  select encrypted_password into atual from auth.users where id = auth.uid();
  if atual is not distinct from h then raise exception 'NEGADO:Troque a senha provisória antes de continuar.'; end if;
  delete from public.senha_provisoria where user_id = auth.uid();
end $$;
revoke all on function public.senha_provisoria_pendente(), public.senha_provisoria_concluir() from public, anon;
grant execute on function public.senha_provisoria_pendente(), public.senha_provisoria_concluir() to authenticated;

-- Anexos: 20 MB e tipos conhecidos (sem HTML nem SVG). Só onde o esquema do Storage existe.
do $$ begin
  if to_regclass('storage.buckets') is not null then
    update storage.buckets set file_size_limit = 20971520, allowed_mime_types = array[
      'application/pdf','image/png','image/jpeg','image/gif','image/webp','image/heic','image/heif','text/plain','text/csv',
      'application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation','application/zip'
    ] where id = 'evidencias';
  end if;
end $$;

-- Funções internas (app): nada para anon; quem usa é o usuário autenticado (políticas) e o serviço.
revoke execute on all functions in schema app from public, anon;
grant execute on all functions in schema app to authenticated;
alter default privileges in schema app revoke execute on functions from public, anon;
alter default privileges in schema public revoke execute on functions from public, anon;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then grant execute on all functions in schema app to service_role; end if;
  begin revoke select on all tables in schema net from public, anon, authenticated; exception when others then null; end;
  begin revoke select on all tables in schema cron from public, anon, authenticated; exception when others then null; end;
end $$;
