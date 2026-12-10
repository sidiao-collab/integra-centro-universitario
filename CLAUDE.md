# Faculdade Integra · Preparação para a visita de recredenciamento

Sistema web estático (HTML/CSS/ES modules, sem build) publicado no GitHub Pages, com modo de equipe no Supabase.
Público: Coordenação Acadêmica, Direção, PI, coordenações de curso e setores. Idioma: **pt-BR sempre**. Uso principal: **celular**.

- Site: https://sidiao-collab.github.io/integra-centro-universitario/ (branch `main`, raiz)
- Supabase: projeto `integra-centro-universitario` (ref `wtogysiswstcvvnfkqzx`, organização DEV_SID, região São Paulo). `js/config.js` traz só URL e chave publicável.

## Comandos

```bash
npm install                    # pglite, playwright, esbuild (só para testes e arquivo único)
npm run teste                  # lógica e modelos de documento (node --test)
npm run teste:sql              # regras do banco em PGlite (auth e pgcrypto são dublês)
npm run teste:assistente       # núcleo da função do assistente de IA, com cliente e modelo falsos
npm run teste:interface        # Playwright + Chrome; roda sempre no modo local (config.example.js)
npm run arquivo-unico          # gera integra-arquivo-unico.html (demonstração sem servidor)
```

Rode as quatro suítes antes de publicar. Publicar = commit + push em `main` (o Pages atualiza sozinho).

## Mapa

- `index.html`, `css/` (`marca.css` = identidade Integra, azul `#011753`), `assets/`
- `data/seed.js` (base inicial: perfis/cargos, requisitos, cursos, tarefas), `data/iaie-2017.js` (50 indicadores)
- `js/logic/` regras puras: `fluxo.js` (permissões e etapas), `recomendacoes.js` (tela Hoje e automações), `checklist.js`, `elegibilidade.js`, `simulacao.js`, `exemplos.js`
- `js/views/` telas; `js/main.js` roteamento, login, cadastro; `js/backend-supabase.js` e `js/backend-local.js`
- `supabase/migrations/` 0001 esquema · 0002 regras/RLS · 0003 tempo real e anexos · 0004 cadastro, convites, senha provisória · 0005 assistente de IA (`ia_usos`, limite diário) · 0006 lembretes (`lembretes_pref`, `lembretes_log`) · 0007 avisos por movimentação (`avisos_fila`, gatilho em `registros`) · 0008 extingue o cargo coord_acad (dados) · 0009 cargo Direção de Operações (`dir_op`) · 0010 aprovação única na Direção Acadêmica (dados) · 0011 aprovador dos cartões executados pela Direção Acadêmica = dir_op · 0012 renomeia o cargo ead para "Equipe multidisciplinar" · 0013 etapas e acompanhantes (dados: "A planejar" vira "A fazer"; consultados vão para informados) · 0014 contador de uso das telas (`uso_telas`, só contagem por tela e papel) · 0015 IA do avaliador · 0017 toda aprovação na Direção Acadêmica (dados) · 0018 cópia das evidências aceitas para o Drive (`drive_fila`, `drive_arquivos`, ordem por indicador) · 0019 selo de integridade (`selos`, SHA-256 dos PDFs aceitos, conferência pública por hash; ver `docs/SELO.md`) · 0020 painel público de contagens por indicador (`painel_avaliadores`, alimenta `avaliadores.html`) · 0021 renomeia o cargo nad para "Núcleo de Apoio Psicopedagógico (NAP)" (dados) · 0016 auditoria de segurança (evidência alheia, segregação, anexos, senha provisória no servidor, privilégios; ver `docs/AUDITORIA-SEGURANCA.md`)
- `supabase/functions/assistente/` função Edge do assistente (publicar com `--no-verify-jwt`; a verificação é feita dentro, com `getUser`)
- `supabase/functions/previas/` função Edge do botão "Atualizar do Drive" (Evidências; só admin/gestor): relê o .docx de cada evidência com `driveId` e atualiza `previaTexto`; usa os mesmos segredos do Drive; `tests/previas.test.mjs`. As minutas ficam nas pastas dos indicadores da pasta oficial (nunca em pasta paralela).
- `supabase/functions/drive/` função Edge que copia anexos de evidências aceitas (nunca sigilosas) para a pasta do Drive, com nome padronizado; `supabase/drive_agendar.sql`, `tools/drive-autorizar.mjs`, `docs/DRIVE.md`. Mudou nome ou regra? `npm run teste` (tests/drive.test.mjs) e `teste:sql`.
- `avaliadores.html` + `js/avaliadores.js` + `css/avaliadores.css`: checklist interativo da comissão avaliadora (50 indicadores, sem login); a cada abertura e a cada 5 min lê só contagens (aceitas, em validação, selos) pela RPC pública `painel_avaliadores` — evidência aceita no sistema muda o indicador para "disponível" sem edição manual.
- `verificar.html` + `js/verificar.js`: conferência pública de PDF selado (o hash é calculado no navegador); `js/logic/selo.js` (SHA-256 e quais anexos selar).
- `manifest.webmanifest`, `sw.js`, `offline.html`: aplicativo instalável (PWA). O service worker só trata GET do próprio site, rede primeiro; Supabase e esm.sh nunca entram no cache. Mudou a lista `BASICO` ou o comportamento? Aumente `VERSAO` em `sw.js`.
- `js/logic/identidade.js` (cores, fonte, textos do papel institucional), `js/logic/docx.js` (gera .docx sem dependências; **padrão ABNT único para todo documento**: A4, margens 3/3/2/2 cm, Arial 12, entrelinha dupla (`ABNT.entrelinha`=480; a NBR 14724 pede 1,5, a instituição escolheu dupla), recuo de 1,25 cm, justificado, número da página no canto superior direito; campos a preencher — `[preencher]`, `[CONFERIR]`, `[DECIDIR]`, `[CONFIRMAR]`, `[PROPOSTA]`, `____` e células vazias — saem em amarelo; documento novo ou refeito usa só `montarDocx`, nunca formatação própria), `js/logic/modelos.js` (relatório de evidência, ata e parecer, todos com logotipo, cabeçalho, rodapé com código e página). Mudou a marca? Ajuste `css/marca.css` **e** `identidade.js`.
- `tests/`, `docs/TESTES.md` (o que foi e o que NÃO foi exercitado), `docs/PENDENCIAS.md`, `docs/Manual-do-Usuario.pdf`

## Regras que não podem ser quebradas

1. **Toda regra de permissão existe duas vezes**: em `js/logic/fluxo.js` e em `supabase/migrations/0002_regras.sql`. Mudou uma, mude a outra e os dois testes.
2. **Mudança em `.sql` não chega ao banco sozinha**: precisa ser executada no SQL Editor do Supabase (as migrações são idempotentes). Avise o usuário sempre que isso for necessário.
3. CSP em `index.html`: sem `style=""` inline, sem `onclick` inline, **sem scripts externos** (o SDK do Supabase está em `js/vendor/`, versão fixa; para atualizar, baixe o bundle do esm.sh e troque o nome) e `connect-src` só do projeto Supabase (mudou de projeto? ajuste a CSP e o `config.js`). Todo texto vindo do banco passa por `esc()`, inclusive `data-id`.
4. Nunca fabricar dados, datas, notas ou citações. Datas de protocolo e visita ficam vazias até confirmação do PI. Não estimar chance de deferimento.
5. Dados pessoais: nomes com CPF, prontuários, processos do NPJ, dados individuais de estudantes e folha **não entram** no sistema nem no repositório (que é público). Nada de PDI integral nem documentos de comissão no repositório.
6. Segredos (chave `service_role`/`sb_secret_`, senhas, chaves de IA) nunca vão para o repositório nem para o navegador.
7. Tarefa concluída não dá nota a indicador. Quem executa entrega crítica não aprova a própria.
8. Acessibilidade: cor nunca é o único sinal; foco visível; testar em 390 px de largura.
9. Simplicidade é requisito: a equipe achou o sistema complexo. Antes de acrescentar tela ou campo, tente tirar um.

## Papéis

admin (superadministrador: tudo, inclusive todas as evidências) · gestor (PI; **a Coordenação Acadêmica foi extinta em 09/12/2026, só existe a Direção Acadêmica**) · validador · executor · leitor.
Administrador e Direção Acadêmica (`dir_acad`) aprovam qualquer entrega; **desde 09/12/2026 toda aprovação é designada à Direção Acadêmica, sem exceção** (0017; a Direção de Operações deixou de aprovar; os 13 cartões que a própria Direção Acadêmica executa também vão para ela, e a tarefa crítica entre eles não conclui até se retirar a marca "crítico", pois a regra de entrega crítica segue valendo).
**Recesso de 20/12/2026 a 10/01/2027** (`js/logic/recesso.js`, também copiado para a função de lembretes): nada vence nem é cobrado no período, os lembretes diário e semanal não saem, prazo que cai nele vale 11/01 e o atraso não conta esses 22 dias. Avisos de movimentação continuam.

## Estado em 09/12/2026

- Acesso por e-mail e senha; cadastro por convite (código) ou aprovação do administrador. Sem envio de e-mail.
- Entrega em um passo: título + anexo (ou link) → tarefa vai para aprovação; aprovar aceita as evidências junto.
- **Simplificação de 09/12/2026.** Menu da gestão: cinco destinos (Hoje, Painel, Tarefas, Evidências, Mais). Telas irmãs viram abas dentro de um destino (`GRUPOS` em `js/main.js`): Painel = Resumo + Checklist + Relatórios; Regulatório = Requisitos e docentes + Cursos. Em "Mais": Indicadores, Regulatório, Agenda e visita, Administração (só admin/gestor). Ajuda é o "?" do topo. Quem só entrega tem 2 a 3 itens. As rotas antigas (`#/checklist`, `#/relatorios`, `#/cursos`…) continuam valendo.
- Fluxo da tarefa com **quatro etapas**: A fazer → Em execução → Em validação → Concluído. "Consultados" e "informados" são um só campo, "Quem acompanha" (`informados`; `js/store.js` lê dados antigos já nessa forma). Formulário da tarefa: 7 campos à vista; "Quem aprova" fica em "Mais detalhes" e acompanha a regra padrão (Direção Acadêmica; Direção de Operações se ela executa). Tipo, risco e ambiente saíram do formulário (os dados ficam).
- Painel > **Evolução** (`js/views/evolucao.js`, `js/logic/evolucao.js`): gráficos (SVG e barras) e tabelas por semana, etapa, checklist, eixo, curso e cargo; só usa datas gravadas pelo sistema, nada é estimado.
- Evidência para quem avalia: botões Aceitar/Devolver para admin, gestor e validador (o administrador não via os botões até 09/12/2026), bloco "O que conferir" (critério de aceite + conferências dos dados cadastrais) e "Visualizar" o anexo no próprio diálogo (imagem ou PDF).
- Uso das telas: cada abertura de tela (modo de equipe) conta 1 em `uso_telas` por dia, tela e papel, sem identificar a pessoa; o resumo dos últimos 14 dias está em Administração. Usar para decidir o que cortar.
- Tarefas (Kanban) abre "em foco": críticas, em andamento, bloqueadas ou com evidência (42 de 136 na carga inicial). Qualquer filtro, ou "Ver todas" (`?todas=1`), mostra o plano inteiro. Regra em `emFoco`, `js/views/kanban.js`.
- Aprovar e devolver direto da tela Hoje; cartão de tarefa com o essencial e o resto em "Mais detalhes".
- **Não exercitado no Supabase real**: upload e abertura de anexos (Storage) e senha provisória. Convite e aprovação: uso parcial.
- No modo de equipe a pessoa não vê as evidências restritas dos outros: nunca gerar identificador sequencial a partir da lista visível.
- Lembretes e avisos por e-mail (Brevo): `0006`, `0007`, a função `lembretes` e o agendamento (pg_cron: 8h de Brasília e avisos a cada 5 min) **estão no Supabase real**; chave e remetente gravados, envio de teste aceito, **LIBERADO em 09/12/2026** (`LEMBRETES_ATIVOS=sim` e `lembretes: true`; sem esse segredo a função volta a responder 503). Teste chegou à caixa; DKIM/DMARC (TI) e LGPD (Jurídico/DPO) em andamento. Só há contas para admin_inst, ead, nupeex e pi: quem não tem conta não recebe aviso. Cada movimentação gera aviso com o que aconteceu e o que fazer (texto digitado vai no e-mail, por decisão da instituição). Mudou `js/logic`? Rode `npm run regras:lembretes`. Ver `docs/LEMBRETES.md`. Aviso no celular e WhatsApp seguem como proposta.
- Assistente de IA (v1: dois botões na tarefa; desde 09/12/2026 também **rascunho de parecer para quem avalia**: aceitar/devolver evidência, aprovar/pedir ajustes na tarefa, migração `0015`; a IA só redige com os dados cadastrais, nunca lê o arquivo, não é usada com evidência sigilosa e quem decide é a pessoa): `0005` e a função **estão no Supabase real**, mas **sem chave** (`ANTHROPIC_API_KEY` é gravada só pelo responsável em Edge Functions › Secrets) e `assistente: false` em `js/config.js`. Falta testar uma chamada real ao modelo e a decisão de LGPD (processamento fora do Brasil) do Jurídico. Ver `docs/ASSISTENTE-IA.md`.
- Cópia para o Drive (0018, função `drive`): **implementada e testada com Drive falso; NADA aplicado no Supabase real** (falta SQL 0018, credencial OAuth do Google, secrets, deploy e agendamento; passo a passo em `docs/DRIVE.md`). Pasta criada: 5 pastas de eixo e 50 de indicador; checklist dos avaliadores (Planilha Google) na raiz.
