# Faculdade Integra | Preparação para a visita de recredenciamento

Painel colaborativo da Coordenação Acadêmica, da Direção e do Procurador Institucional (PI) para preparar a
transformação da Faculdade Integra (Caldas Novas/GO, e-MEC 22592) em centro universitário, com meta de gestão de
Conceito Institucional (CI) 5.

Na reunião semanal, a tela inicial responde, com um clique até a evidência, o responsável ou o cartão:

1. Podemos instruir o pedido?
2. Qual requisito carece de prova?
3. Qual indicador ainda está distante do nível 5?
4. Que curso pode demonstrar a prática?
5. Quem assumiu a próxima entrega, para quando e quem vai validá-la?

> Instrumento interno de planejamento. Não substitui o e-MEC nem os documentos autenticados e **não estima
> probabilidade de deferimento**. A Faculdade é credenciada como faculdade; a nova organização só existe após ato do MEC.

- Data de corte da consulta às fontes e data-base inicial: **02/12/2026**.
- Referência de avaliação: IAIE Recredenciamento/Transformação de Organização Acadêmica (Inep, out/2017), 50 indicadores,
  pesos 10/30/10/20/30. A versão aplicável ao processo deve ser confirmada pelo PI (Fontes e administração).

## Como a equipe usa

Cada pessoa abre o sistema na tela **Hoje**: poucos itens, em ordem de urgência (vencido, devolvido, aguardando sua
validação, prazo próximo, próxima a fazer), cada um com **uma ação recomendada** e o motivo.

| Quem | O que vê |
|---|---|
| Coordenações e setores | Hoje · Meu curso (ou Minhas entregas) · Evidências · Ajuda |
| Direção, CPA, Jurídico | Hoje · Painel · Validar · Ajuda |
| Coordenação Acadêmica e PI | Tudo (12 telas), com próximos passos do projeto e propostas para confirmar |

Qualquer pessoa pode ligar a visão completa em **Conta**. No celular a navegação fica em uma barra inferior.

**O que o sistema faz sozinho:** inicia a tarefa quando a primeira evidência é enviada; envia para aprovação quando a
última subtarefa é marcada (havendo evidência); preenche os vínculos da evidência a partir da tarefa; sobe a versão ao
complementar; avisa prazos a 7 dias, vencidos, devoluções e documentos a 60 dias do vencimento; propõe ao PI confirmar
requisito com evidência aceita e homologar curso já conferido; monta a pauta semanal e o relatório executivo.

**O que nunca faz sozinho:** atribuir nota, aprovar ou concluir entrega, marcar requisito como atendido, homologar curso.
As regras estão em `js/logic/recomendacoes.js` e cada automação fica registrada no histórico como "automação".

**Checklist geral.** Uma tela reúne tudo o que precisa estar pronto, em 11 blocos (enquadramento, requisitos, cursos,
os cinco eixos, entregas, dependências e visita), com porcentagem por bloco e geral. Os itens não são marcados em
duplicidade: cada um lê a situação da tela de origem e se atualiza sozinho (requisito confirmado, curso conferido,
evidência aceita, nota registrada, tarefa aprovada, item da visita marcado). Itens em andamento contam parcialmente
e 100% só aparece com tudo feito. Painel, Hoje, relatório executivo e o topo de cada tela de acompanhamento mostram
o mesmo número e levam ao bloco correspondente. A gestão pode acrescentar itens próprios, de marcação manual.
A porcentagem mede preparação: não é o CI simulado nem a elegibilidade. Regras em `js/logic/checklist.js`.

**Planilha geral da visita.** As 18 abas da planilha de recredenciamento (modelo de 02/12/2026) entram como
atividades `PLN-01` a `PLN-18`, mais a consolidação `PLN-00`: cada uma tem quem preenche, quem aprova, os blocos da aba
como subtarefas e os vínculos com requisitos e indicadores. A planilha em si **não está no repositório** e a versão
preenchida (com nomes e CPF) deve ficar no repositório institucional privado; no sistema entra a referência.
Bases já em uso recebem essas atividades automaticamente ao abrir.

Todas as telas abrem com uma faixa **Recomendação** (o que fazer agora, por quê e o botão). Há busca global
(botão Buscar ou tecla `/`) e glossário de um toque nos termos do Inep.

## 1. O que vem pronto

| Item | Quantidade | Onde |
|---|---|---|
| Indicadores do IAIE 2017 (código, título, página, aplicabilidade, síntese dos níveis 1–5, ação, produto, aceite) | 50 | `data/iaie-2017.js` |
| Requisitos de elegibilidade (todos em "A verificar") | 17 | `data/seed.js` |
| Cursos e ofertas (12 de graduação + 2 tecnológicos divulgados + 4 ofertas em verificação) | 18 | `data/seed.js` |
| Cartões do Kanban (1 por indicador, 2 por curso, 1 por requisito, 19 da planilha da visita, frentes, prioritários, dependências) | 136 | `data/seed.js` |
| Fontes cadastradas, com situação de leitura e divergências | 25 | `data/seed.js` |
| Metas do PDI (Quadro 61) com campos de linha de base, resultado, período e método | 11 | `data/seed.js` |
| Perfis por cargo (sem nomes de pessoas) | 38 | `data/seed.js` |

Nada disso contém dado pessoal, documento restrito ou trecho do PDI. O contador dos oito cursos começa em **zero**;
o corpo docente começa **sem número lançado**; protocolo e visita começam **sem data**.

## 2. Estrutura

```
index.html                  página única (abas por #/hash; funciona em subdiretório do GitHub Pages)
css/marca.css               cores e fontes da marca — ponto único de substituição (cores atuais são provisórias)
css/app.css, impressao.css  interface responsiva e impressão A4
js/config.js                modo de operação (local | equipe) — só chaves públicas
js/main.js, ui.js, store.js navegação, formulários, estado e gravação com versão
js/backend-local.js         modo demonstrativo (localStorage deste navegador)
js/backend-supabase.js      modo de equipe (Supabase)
js/logic/                   regras puras: elegibilidade, simulação do CI, fluxo, autorização, recomendações e automações
js/views/                   telas: hoje, painel, elegibilidade, indicadores, cursos, kanban, evidências, agenda, relatórios, admin, ajuda
data/                       catálogo versionado do instrumento e base inicial
supabase/migrations/        0001 esquema · 0002 regras (RLS, gravação atômica, histórico) · 0003 Realtime e anexos
supabase/primeiro_administrador.sql
tests/                      lógica (Node), SQL (PostgreSQL embarcado) e interface (Chrome)
docs/TESTES.md              o que foi testado, o que não foi e como repetir
docs/PENDENCIAS.md          o que depende da instituição, com responsável e local de preenchimento
```

## 3. Rodar localmente

Módulos JavaScript exigem servidor HTTP (abrir o arquivo direto do disco não funciona).

```bash
python3 -m http.server 8080      # ou: npx serve .
# abra http://localhost:8080/
```

Não há etapa de build nem dependência em produção.

**Sem servidor (celular ou duplo clique):** abra `integra-arquivo-unico.html`. É o mesmo sistema, em modo
demonstrativo, empacotado em um só arquivo. Se `index.html` ficar parado em "Carregando o projeto…", é porque foi aberto
direto do disco. Depois de alterar o código, regenere com `npm install && npm run arquivo-unico`.

## 4. Modos de operação

| | Modo demonstrativo (`modo: 'local'`) | Modo de equipe (`modo: 'equipe'`) |
|---|---|---|
| Onde ficam os dados | **Somente neste navegador** (localStorage) | PostgreSQL do projeto Supabase |
| Usuários | Seletor "Atuar como" (ensaio do fluxo; **não é controle de acesso**) | Contas convidadas, login por link no e-mail |
| Autorização | Regras aplicadas na interface | Regras aplicadas **no servidor** (RLS + função `gravar_lote`) |
| Atualização entre pessoas | Entre abas do mesmo navegador | Entre todos (Realtime) |
| Anexos | Apenas referência a repositório privado | Referência **ou** arquivo em bucket privado |

Se `modo: 'equipe'` estiver definido sem URL/chave, o cabeçalho mostra **"Modo de equipe não configurado —
trabalhando localmente, sem sincronização"**. O sistema nunca simula sincronização.

> **Situação em 02/12/2026:** o modo de equipe está ativo neste repositório (`js/config.js` aponta para o projeto Supabase
> `integra-centro-universitario`, região São Paulo). Migrações 0001–0003 aplicadas, cadastro aberto desligado e endereço de
> retorno configurado. Manual do usuário: `docs/Manual-do-Usuario.pdf`.

## Acesso da equipe: e-mail e senha, por convite ou aprovação

Não há envio de e-mail no acesso. Cada pessoa cria a própria conta (nome, e-mail, cargo e senha) em **Criar conta**:

- **com convite**: o administrador gera o convite em *Fontes e administração › Perfis › Convidar uma pessoa*, escolhe o cargo e envia
  o link (botões "Copiar mensagem" e "WhatsApp"). Quem abre o link cria a senha e entra já com o cargo. Vale para uma pessoa, por 14 dias;
- **sem convite**: o cadastro fica em *Cadastros aguardando aprovação* até o administrador escolher o cargo e aprovar. Enquanto isso a conta não lê nenhum dado.

Requer a migração `0004_cadastro_convites.sql` e, no Supabase, *Authentication › Sign In / Providers*: **Allow new users to sign up** ligado
e **Confirm email** desligado (a proteção é a aprovação do administrador e a RLS, não a confirmação por e-mail).
Senha esquecida: o administrador define uma senha provisória em *Perfis › Senha esquecida*; no acesso seguinte a pessoa é obrigada a trocá-la.

## 5. Criar a base do modo de equipe (Supabase)

Quem executa: TI institucional, com a Direção Administrativo-Financeira ciente do plano contratado.
Este repositório **não cria serviços em nome da Faculdade**: os passos abaixo são feitos pela instituição.

1. Crie um projeto em <https://supabase.com> (região São Paulo, se disponível). Guarde a senha do banco fora do repositório.
2. **SQL Editor** → execute, nesta ordem, o conteúdo de:
   `supabase/migrations/0001_esquema.sql`, `0002_regras.sql`, `0003_tempo_real_e_anexos.sql`.
3. **Authentication › Sign In / Providers**: mantenha *Email* ativo e **desative "Allow new users to sign up"**.
   Assim só entra quem for convidado.
4. **Authentication › URL Configuration**:
   - *Site URL*: `https://USUARIO.github.io/REPOSITORIO/`
   - *Redirect URLs*: adicione `https://USUARIO.github.io/REPOSITORIO/` e, para testes, `http://localhost:8080/`.
   O link de login volta para esse endereço. Se quiser fixá-lo, preencha `urlRetorno` em `js/config.js`.
5. **Project Settings › API**: copie a *Project URL* e a chave pública (*anon* / *publishable*).

### 5.1 Designar o primeiro administrador com segurança

1. **Authentication › Users › Invite user**: convide o e-mail institucional de quem administrará os acessos.
2. No **SQL Editor**, abra `supabase/primeiro_administrador.sql`, troque o e-mail e execute **uma vez**.
   O editor roda com privilégio de proprietário; nenhuma chave secreta passa pelo front-end.
3. Confira o resultado da consulta final do arquivo (uma linha, papel `admin`).

Depois disso, novas designações são feitas pela interface, e a função `definir_membro` só aceita chamadas do administrador.
A chave `service_role` **nunca** deve ir para o repositório, para `js/config.js` ou para qualquer navegador.

### 5.2 Configurar o front-end

Edite `js/config.js` (há um modelo em `js/config.example.js`):

```js
export const CONFIG = {
  modo: 'equipe',
  supabaseUrl: 'https://xxxxxxxx.supabase.co',
  supabaseAnonKey: 'chave-publica',
  projeto: 'integra-cu',
  urlRetorno: '',
};
```

A chave pública pode ficar no repositório: sem login e sem designação ela não lê nem grava nada (RLS).
A biblioteca do Supabase é carregada de `https://esm.sh` apenas no modo de equipe; a política de segurança de conteúdo
do `index.html` já libera esse endereço e `*.supabase.co`. Se a instituição preferir, hospede a biblioteca no próprio
repositório e informe o caminho em `sdkUrl`.

### 5.3 Primeira carga e convite da equipe

1. O administrador entra (link por e-mail). Com a base vazia, aparece **"Carregar a base inicial"**: clique uma vez.
2. Para cada pessoa: **Authentication › Users › Invite user** (painel do Supabase) e, no sistema,
   **Fontes e administração › Perfis › Designar acesso a uma conta convidada**, escolhendo o cargo.
   Papel e escopo de cursos vêm do cargo; ajuste-os em "Editar".
3. Em "Editar" registre a pessoa designada e a portaria. No modo de equipe os nomes ficam em tabela separada
   (`designacoes`), invisível ao perfil leitor, e a designação anterior é preservada com data de término.

Papéis: **administrador** (superadministrador: gerencia acessos e tem acesso integral, inclusive a todas as evidências e ao registro de notas; as regras de etapa — quem aprova, segregação nas entregas críticas — valem também para ele), **gestor acadêmico/PI**,
**validador**, **executor** (com escopo por curso) e **leitor**.

## 6. Publicar no GitHub Pages

1. Crie o repositório e envie estes arquivos (o `.nojekyll` já está incluído).
2. **Settings › Pages** → *Deploy from a branch* → `main` / `/ (root)`.
3. Acesse `https://USUARIO.github.io/REPOSITORIO/`. Todos os caminhos são relativos; a navegação usa `#/aba`.

Publique **somente** código, marca autorizada e este catálogo de planejamento. Não envie o PDI, relatórios,
exportações do projeto (`integra-cu-*.json|csv` já estão no `.gitignore`), documentos da comissão ou nomes de pessoas.
Se o repositório for público, qualquer pessoa verá a base inicial de planejamento: avalie mantê-lo privado
(GitHub Pages em repositório privado depende do plano da organização).

## 7. Testar com duas contas

**Modo demonstrativo:** abra o endereço em duas abas. Na primeira, "Atuar como" → *Coordenação de Odontologia*;
na segunda → *Coordenação Acadêmica*. Na primeira, em Hoje, toque em **Enviar evidência** (a tarefa `CUR-ODO-ACA` inicia sozinha), marque as subtarefas
(na última, vai sozinha para aprovação); na outra aba, em Hoje, devolva com justificativa; complemente;
aceite a evidência e conclua. A segunda aba atualiza sozinha. Recarregue as duas e abra o histórico do cartão.

**Modo de equipe:** repita com duas contas convidadas (uma designada como Coordenação de Odontologia, outra como
Coordenação Acadêmica), em navegadores ou perfis diferentes. Confirme também, com uma terceira conta de outra
coordenação, que a nota do indicador não pode ser alterada e que a evidência restrita não aparece.

## 8. Exportar e restaurar

**Relatórios › Exportação e restauração.** O JSON traz todos os registros e o histórico; os CSV servem a planilhas
(separador `;`, UTF-8 com BOM). Perfis sem papel de gestão exportam apenas o que podem ler.
**Restaurar de JSON** mescla por identificador: registro ausente é inserido; registro existente só é substituído se a
versão do arquivo for maior. Repetir a restauração não duplica nada. No modo de equipe a restauração passa pelas mesmas
regras do servidor; para cópia integral do banco use o backup do próprio Supabase.

## 9. Como o sistema trata os pontos sensíveis

- **Quatro medidas separadas**: elegibilidade regulatória, andamento das tarefas, cobertura das evidências aceitas e
  conceito interno estimado. Tarefa concluída não gera ponto. Impedimento regulatório aparece mesmo com CI alto.
- **Corpo docente**: frações por aritmética inteira (1/5 e 1/3), arredondando para cima apenas o mínimo de pessoas;
  denominador zero ou não validado deixa o resultado indefinido/provisório e oculta o déficit em pessoas.
  Mínimo legal, meta do PDI (70%) e descritor do indicador 4.1 (≥ 80% para o nível 5) ficam em linhas distintas.
- **Oito cursos**: só conta graduação própria, reconhecida, com avaliação in loco satisfatória **verificada** e
  homologada pelo PI. Cada exclusão mostra o motivo individual. "Divulgado" não conta como prova.
- **Simulação do CI**: nota inteira por indicador, atribuída por avaliador interno com justificativa. NSA só sai do
  cálculo com fundamento da rubrica e validação. Sem cobertura completa, mostra-se apenas o intervalo conservador–otimista.
  A conversão do contínuo em faixa não é exibida: a nota técnica consultada não detalha a regra.
- **Evidências**: registro único com vários vínculos, classificação de acesso e validade. Prontuários, processos do NPJ,
  dados de estudantes, folhas e instrumentos financeiros entram apenas como totais ou referências a repositório privado.
- **Fontes**: só consta como "aberta" a fonte efetivamente lida em 02/12/2026; reproduções e lacunas estão identificadas.

## 10. Limites conhecidos

- O modo de equipe (login por convite, Realtime e Storage) **não foi exercitado contra um projeto Supabase real** —
  não há serviço contratado. As migrações 0001 e 0002 foram executadas e testadas em PostgreSQL embarcado; a 0003
  depende de recursos próprios do Supabase. Veja `docs/TESTES.md`.
- As sínteses dos níveis dos indicadores foram escritas a partir de cópia do instrumento hospedada por outra
  instituição pública, porque o endereço do Inep recusou o acesso. O PI deve conferi-las com o PDF oficial e registrar
  a revisão em **Fontes e administração › Cobertura do catálogo**.
- O logotipo vem do cabeçalho do PDI e o azul `#011753` foi medido nele; código oficial de cor e tipografia aguardam o manual de marca (`css/marca.css`, `assets/LEIA-ME.md`).
- O modo demonstrativo não oferece segurança: qualquer pessoa com acesso ao navegador vê e altera os dados locais.

## 11. Testes

```bash
npm install                 # apenas para os testes (PGlite e Playwright)
npm run teste               # lógica e fluxo no modo local
npm run teste:sql           # migrações, RLS e gravação atômica
npm run teste:interface     # navegador (defina CHROME=/caminho/do/chrome se preciso)
```
