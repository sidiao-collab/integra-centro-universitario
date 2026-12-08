-- 0004 — Cadastro individual com e-mail e senha: por CONVITE (código gerado pelo administrador) ou por APROVAÇÃO.
-- Não depende de envio de e-mail. Quem se cadastra sem convite fica sem acesso a nenhum dado até o administrador aprovar.
-- Idempotente: pode ser executado mais de uma vez.

create table if not exists public.convites (
  codigo     text primary key check (codigo ~ '^[A-Z0-9]{8,16}$'),
  projeto    text not null references public.projetos(id) on delete cascade,
  perfil_id  text not null,
  papel      text not null check (papel in ('admin','gestor','validador','executor','leitor')),   -- pela tela, convite nunca cria administrador (ver criar_convite); 'admin' só por SQL, para o primeiro acesso
  cursos     text[] not null default '{}',
  nota       text not null default '',                 -- para quem é (texto livre, visível só ao administrador)
  criado_por uuid,
  criado_em  timestamptz not null default now(),
  expira_em  timestamptz not null default now() + interval '14 days',
  usado_por  uuid references auth.users(id) on delete set null,
  usado_em   timestamptz
);
create table if not exists public.solicitacoes (
  projeto   text not null references public.projetos(id) on delete cascade,
  user_id   uuid not null references auth.users(id) on delete cascade,
  email     text not null,
  nome      text not null default '',
  cargo     text not null default '',                  -- cargo/setor informado por quem pede (texto livre)
  criado_em timestamptz not null default now(),
  primary key (projeto, user_id)
);
alter table public.convites enable row level security;
alter table public.solicitacoes enable row level security;
-- Sem políticas e sem privilégios diretos: o acesso é só pelas funções abaixo.
revoke all on public.convites, public.solicitacoes from anon, authenticated;

create or replace function app.exigir_admin(p_projeto text) returns public.membros
language plpgsql stable security definer set search_path = public, app as $$
declare m public.membros;
begin
  m := app.eu(p_projeto);
  if m.user_id is null or m.papel <> 'admin' then raise exception 'NEGADO:Somente o administrador gerencia convites e aprovações.'; end if;
  return m;
end $$;

-- Registra o nome como designação do cargo quando o cargo ainda não tem ninguém designado.
create or replace function app.registrar_nome(p_projeto text, p_perfil text, p_nome text) returns void
language plpgsql security definer set search_path = public, app as $$
begin
  if coalesce(trim(p_nome), '') = '' then return; end if;
  if exists (select 1 from public.designacoes where projeto = p_projeto and perfil_id = p_perfil and ate is null) then return; end if;
  insert into public.designacoes (projeto, perfil_id, nome, portaria, desde) values (p_projeto, p_perfil, left(trim(p_nome), 160), '', current_date);
end $$;

-- Chamado por quem acabou de criar a conta. Com código válido → acesso imediato no cargo do convite.
-- Sem código → fica pendente até o administrador aprovar. Retorna 'membro' | 'aprovado' | 'pendente'.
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
    if c.usado_por is not null then raise exception 'NEGADO:Este convite já foi usado. Peça um novo ao administrador.'; end if;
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

create or replace function public.listar_solicitacoes(p_projeto text) returns table (user_id uuid, email text, nome text, cargo text, criado_em timestamptz)
language plpgsql stable security definer set search_path = public, app as $$
begin
  perform app.exigir_admin(p_projeto);
  return query select s.user_id, s.email, s.nome, s.cargo, s.criado_em from public.solicitacoes s where s.projeto = p_projeto order by s.criado_em;
end $$;

create or replace function public.aprovar_solicitacao(p_projeto text, p_user uuid, p_perfil text, p_papel text, p_cursos text[]) returns void
language plpgsql security definer set search_path = public, app as $$
declare m public.membros; s public.solicitacoes;
begin
  m := app.exigir_admin(p_projeto);
  if p_papel not in ('admin','gestor','validador','executor','leitor') then raise exception 'NEGADO:Papel inválido.'; end if;
  select * into s from public.solicitacoes where projeto = p_projeto and user_id = p_user;
  if s.user_id is null then raise exception 'NEGADO:Solicitação não encontrada (já foi tratada?).'; end if;
  insert into public.membros (projeto, user_id, perfil_id, papel, cursos) values (p_projeto, p_user, p_perfil, p_papel, coalesce(p_cursos, '{}'))
  on conflict (projeto, user_id) do update set perfil_id = excluded.perfil_id, papel = excluded.papel, cursos = excluded.cursos, ativo = true;
  delete from public.solicitacoes where projeto = p_projeto and user_id = p_user;
  perform app.registrar_nome(p_projeto, p_perfil, s.nome);
  insert into public.historico (projeto, quem, perfil_id, col, alvo, acao, detalhe) values (p_projeto, auth.uid(), m.perfil_id, 'membros', p_perfil, 'cadastro aprovado', p_papel);
end $$;

create or replace function public.recusar_solicitacao(p_projeto text, p_user uuid) returns void
language plpgsql security definer set search_path = public, app as $$
declare m public.membros;
begin
  m := app.exigir_admin(p_projeto);
  delete from public.solicitacoes where projeto = p_projeto and user_id = p_user;
  insert into public.historico (projeto, quem, perfil_id, col, alvo, acao, detalhe) values (p_projeto, auth.uid(), m.perfil_id, 'membros', 'solicitação', 'cadastro recusado', '');
end $$;

create or replace function public.criar_convite(p_projeto text, p_perfil text, p_papel text, p_cursos text[], p_nota text default '', p_dias integer default 14) returns text
language plpgsql security definer set search_path = public, app as $$
declare m public.membros; cod text;
begin
  m := app.exigir_admin(p_projeto);
  if p_papel not in ('gestor','validador','executor','leitor') then raise exception 'NEGADO:Convite não cria administrador. Aprove a pessoa e ajuste o papel em Perfis.'; end if;
  cod := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
  insert into public.convites (codigo, projeto, perfil_id, papel, cursos, nota, criado_por, expira_em)
  values (cod, p_projeto, p_perfil, p_papel, coalesce(p_cursos, '{}'), left(coalesce(p_nota, ''), 160), auth.uid(), now() + make_interval(days => least(greatest(coalesce(p_dias, 14), 1), 60)));
  insert into public.historico (projeto, quem, perfil_id, col, alvo, acao, detalhe) values (p_projeto, auth.uid(), m.perfil_id, 'membros', p_perfil, 'convite criado', p_papel);
  return cod;
end $$;

create or replace function public.listar_convites(p_projeto text) returns table (codigo text, perfil_id text, papel text, nota text, criado_em timestamptz, expira_em timestamptz, usado_em timestamptz, usado_por_email text)
language plpgsql stable security definer set search_path = public, app as $$
begin
  perform app.exigir_admin(p_projeto);
  return query select c.codigo, c.perfil_id, c.papel, c.nota, c.criado_em, c.expira_em, c.usado_em, u.email::text
    from public.convites c left join auth.users u on u.id = c.usado_por where c.projeto = p_projeto order by c.criado_em desc;
end $$;

create or replace function public.revogar_convite(p_projeto text, p_codigo text) returns void
language plpgsql security definer set search_path = public, app as $$
begin
  perform app.exigir_admin(p_projeto);
  delete from public.convites where projeto = p_projeto and codigo = upper(p_codigo) and usado_por is null;
end $$;

-- Senha esquecida: o administrador define uma senha provisória; no próximo acesso a pessoa é obrigada a trocá-la.
-- Só alcança contas deste projeto (membros ou cadastros pendentes) e nunca outro administrador.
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
  insert into public.historico (projeto, quem, perfil_id, col, alvo, acao, detalhe) values (p_projeto, auth.uid(), m.perfil_id, 'membros', 'conta', 'senha provisória definida', '');
end $$;
revoke all on function public.redefinir_senha(text, text, text) from public, anon;
grant execute on function public.redefinir_senha(text, text, text) to authenticated;

revoke all on function public.solicitar_acesso(text, text, text, text), public.listar_solicitacoes(text), public.aprovar_solicitacao(text, uuid, text, text, text[]),
  public.recusar_solicitacao(text, uuid), public.criar_convite(text, text, text, text[], text, integer), public.listar_convites(text), public.revogar_convite(text, text) from public, anon;
grant execute on function public.solicitar_acesso(text, text, text, text), public.listar_solicitacoes(text), public.aprovar_solicitacao(text, uuid, text, text, text[]),
  public.recusar_solicitacao(text, uuid), public.criar_convite(text, text, text, text[], text, integer), public.listar_convites(text), public.revogar_convite(text, text) to authenticated;
