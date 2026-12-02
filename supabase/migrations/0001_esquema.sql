-- Faculdade Integra | Preparação para Centro Universitário
-- 0001 — Esquema. Execute no SQL Editor do Supabase (ou via `supabase db push`), nesta ordem: 0001, 0002, 0003.
-- Nenhuma tabela aceita escrita direta do navegador: toda gravação passa por public.gravar_lote (0002).

create schema if not exists app;

create table if not exists public.projetos (
  id        text primary key check (id ~ '^[a-z0-9\-]{3,40}$'),
  nome      text not null,
  criado_em timestamptz not null default now()
);

-- Quem é quem no projeto. papel e cursos são a fonte de verdade da autorização no servidor.
create table if not exists public.membros (
  projeto   text not null references public.projetos(id) on delete cascade,
  user_id   uuid not null references auth.users(id) on delete cascade,
  perfil_id text not null,                       -- cargo (ex.: coord_odo, pi, dir_geral)
  papel     text not null check (papel in ('admin','gestor','validador','executor','leitor')),
  cursos    text[] not null default '{}',        -- escopo; '*' = todos
  ativo     boolean not null default true,
  criado_em timestamptz not null default now(),
  primary key (projeto, user_id)
);
create index if not exists membros_perfil on public.membros (projeto, perfil_id);

-- Designação nominal por cargo (com portaria). Fica fora de "registros" para que o perfil leitor
-- não receba nomes: o responsável nominal só é exibido a perfis autorizados.
create table if not exists public.designacoes (
  projeto   text not null references public.projetos(id) on delete cascade,
  perfil_id text not null,
  nome      text not null default '',
  portaria  text not null default '',
  desde     date,
  ate       date,                                 -- preserva designações anteriores quando a coordenação muda
  seq       bigint generated always as identity primary key
);
create index if not exists designacoes_perfil on public.designacoes (projeto, perfil_id);

-- Registros do projeto (cartões, evidências, requisitos, indicadores etc.) com versão para edição concorrente.
create table if not exists public.registros (
  projeto        text not null references public.projetos(id) on delete cascade,
  col            text not null check (col in ('perfis','fontes','requisitos','cursos','metas','cartoes','indicadores','evidencias','config')),
  id             text not null check (id ~ '^[A-Za-z0-9_.:\-]{1,80}$'),
  dados          jsonb not null check (jsonb_typeof(dados) = 'object'),
  versao         integer not null default 1 check (versao > 0),
  atualizado_em  timestamptz not null default now(),
  atualizado_por uuid,
  primary key (projeto, col, id)
);

-- Histórico protegido: só inserção, feita pela função de gravação, na mesma transação da mudança.
create table if not exists public.historico (
  seq       bigint generated always as identity primary key,
  projeto   text not null references public.projetos(id) on delete cascade,
  quando    timestamptz not null default now(),
  quem      uuid,
  perfil_id text,
  col       text not null,
  alvo      text not null,
  acao      text not null,
  detalhe   text not null default '',
  versao    integer
);
create index if not exists historico_alvo on public.historico (projeto, col, alvo, seq);

alter table public.projetos    enable row level security;
alter table public.membros     enable row level security;
alter table public.designacoes enable row level security;
alter table public.registros   enable row level security;
alter table public.historico   enable row level security;

-- Sem privilégios de escrita para os papéis do navegador.
revoke all on public.projetos, public.membros, public.designacoes, public.registros, public.historico from anon, authenticated;
grant select on public.projetos, public.membros, public.designacoes, public.registros, public.historico to authenticated;
