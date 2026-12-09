-- 0019 — Selo de integridade das evidências aceitas.
-- Quando a Direção Acadêmica (ou o administrador, ou o gestor) ACEITA uma evidência com anexo em PDF, o navegador de quem
-- aceita lê o arquivo guardado, calcula o SHA-256 e o servidor grava o selo: hash, quem selou (só o cargo é público) e quando.
-- Qualquer pessoa, sem entrar no sistema, pode conferir um PDF: o navegador calcula o hash localmente e pergunta aqui se ele existe.
-- A pergunta é por hash completo (256 bits): não dá para listar nem adivinhar. A resposta traz só o id da evidência, os indicadores,
-- a data e o cargo. Nunca o título, o conteúdo ou o nome de uma pessoa.
-- Política: evidência sigilosa não recebe selo. Selo não se altera nem se apaga. O responsável pela evidência não a sela.
-- Idempotente.

create table if not exists public.selos (
  id            bigint generated always as identity primary key,
  projeto       text not null references public.projetos(id) on delete cascade,
  evidencia_id  text not null,
  anexo_caminho text not null,
  arquivo       text,                                   -- nome do arquivo, só para a equipe conferir
  sha256        text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  indicadores   text[] not null default '{}',
  perfil_id     text not null,                          -- cargo de quem selou
  selado_em     timestamptz not null default now(),
  unique (projeto, evidencia_id, anexo_caminho)
);
create index if not exists selos_por_hash on public.selos (sha256);
alter table public.selos enable row level security;
revoke all on public.selos from anon, authenticated;

-- Sela os PDFs de uma evidência já aceita. p_selos = [{ caminho, nome, sha256 }]. Devolve quantos selos novos foram gravados.
create or replace function public.selar_evidencia(p_projeto text, p_evidencia text, p_selos jsonb) returns integer
language plpgsql security definer set search_path = public, app as $$
declare m public.membros; ev jsonb; s jsonb; cam text; h text; n int := 0; inds text[]; achou int;
begin
  m := app.eu(p_projeto);
  if m.user_id is null then raise exception 'NEGADO:Você não é membro ativo deste projeto.'; end if;
  if m.papel not in ('admin', 'gestor', 'validador') then raise exception 'NEGADO:Só quem valida evidências pode selá-las.'; end if;
  select dados into ev from public.registros where projeto = p_projeto and col = 'evidencias' and id = p_evidencia;
  if ev is null then raise exception 'NEGADO:Evidência não encontrada.'; end if;
  if ev->>'situacao' is distinct from 'aceita' then raise exception 'NEGADO:Só se sela evidência já aceita.'; end if;
  if coalesce(ev->>'classificacao', 'restrito') = 'sigiloso' then raise exception 'NEGADO:Evidência sigilosa não recebe selo.'; end if;
  if ev->>'responsavel' = m.perfil_id and m.papel <> 'admin' then raise exception 'NEGADO:Quem enviou a evidência não a sela.'; end if;
  if jsonb_typeof(p_selos) is distinct from 'array' then raise exception 'NEGADO:Lista de selos inválida.'; end if;
  select coalesce(array_agg(distinct x), '{}') into inds from jsonb_array_elements_text(coalesce(ev->'indicadores', '[]'::jsonb)) x where x ~ '^[1-5]\.[0-9]{1,2}$';
  for s in select * from jsonb_array_elements(p_selos) loop
    cam := coalesce(s->>'caminho', ''); h := lower(coalesce(s->>'sha256', ''));
    -- o arquivo precisa ser anexo da PRÓPRIA evidência e o hash precisa ter o formato certo
    if cam = '' or position('..' in cam) > 0 or cam not like p_projeto || '/' || p_evidencia || '/%' then continue; end if;
    if h !~ '^[0-9a-f]{64}$' then continue; end if;
    select count(*) into achou from jsonb_array_elements(case when jsonb_typeof(ev->'anexos') = 'array' then ev->'anexos' else '[]'::jsonb end) a where a->>'caminho' = cam;
    if achou = 0 then continue; end if;
    insert into public.selos (projeto, evidencia_id, anexo_caminho, arquivo, sha256, indicadores, perfil_id)
    values (p_projeto, p_evidencia, cam, left(coalesce(s->>'nome', ''), 200), h, inds, m.perfil_id)
    on conflict (projeto, evidencia_id, anexo_caminho) do nothing;
    if found then n := n + 1; end if;
  end loop;
  return n;
end $$;

-- Selos de uma evidência, para quem pode lê-la (aparece no diálogo da evidência).
create or replace function public.selos_da_evidencia(p_projeto text, p_evidencia text) returns table (arquivo text, sha256 text, selado_em timestamptz, perfil_id text)
language plpgsql stable security definer set search_path = public, app as $$
declare m public.membros; ev jsonb;
begin
  m := app.eu(p_projeto);
  if m.user_id is null then return; end if;
  select dados into ev from public.registros where projeto = p_projeto and col = 'evidencias' and id = p_evidencia;
  if ev is null or not app.pode_ler_evidencia(m, p_evidencia, ev) then return; end if;
  return query select s.arquivo, s.sha256, s.selado_em, s.perfil_id from public.selos s where s.projeto = p_projeto and s.evidencia_id = p_evidencia order by s.id;
end $$;

-- Conferência pública: existe selo para este hash? Resposta mínima.
create or replace function public.verificar_selo(p_projeto text, p_hash text) returns table (evidencia_id text, indicadores text[], selado_em timestamptz, perfil_id text)
language sql stable security definer set search_path = public as $$
  select s.evidencia_id, s.indicadores, s.selado_em, s.perfil_id from public.selos s
  where s.projeto = p_projeto and p_hash ~ '^[0-9a-fA-F]{64}$' and s.sha256 = lower(p_hash)
$$;

revoke all on function public.selar_evidencia(text, text, jsonb), public.selos_da_evidencia(text, text), public.verificar_selo(text, text) from public;
grant execute on function public.selar_evidencia(text, text, jsonb), public.selos_da_evidencia(text, text) to authenticated;
grant execute on function public.verificar_selo(text, text) to anon, authenticated;
