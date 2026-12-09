# Testes de aceite

Execução registrada em **02/12/2026**, Node 22.23, Google Chrome for Testing 158, PostgreSQL embarcado (PGlite 0.2.17).
Todas as massas de teste são fictícias e existem apenas dentro dos arquivos de teste.

| Suíte | Arquivo | Resultado |
|---|---|---|
| Lógica, fluxo, recomendações e automações | `tests/logica.test.mjs` | 29 de 29 |
| Migrações, RLS e gravação atômica | `tests/sql.test.mjs` | 9 de 9 |
| Interface no navegador | `tests/interface.e2e.mjs` | 19 de 19 |
| Verificador de acessibilidade axe-core, 12 telas e 2 diálogos, em celular e computador | execução avulsa | 0 violações |

## Executados

| Teste pedido | Onde foi verificado | O que se observou |
|---|---|---|
| 1. Cada código do IAIE uma única vez; relatório de cobertura | lógica 1 e 1b; tela **Fontes e administração › Cobertura do catálogo** | 50 códigos distintos (5, 7, 12, 8, 18); nenhum faltante, duplicado, sem ação, sem fonte ou sem aprovador; nenhum NSA nasce justificado; aplicabilidades a confirmar listadas. Um catálogo adulterado acusa `3.7` faltante, `1.1` duplicado e `5.12` sem ação. |
| 2. Autorizado, técnico, oferta de outra IES e segundo registro não contam | lógica 2, 2b, 2c | 7 válidos + 8 casos de exclusão → total 7, cada um com motivo próprio. O oitavo curso válido muda apenas a contagem dos oito; frações docentes e demais requisitos ficam idênticos. Na base real o contador é 0 e os 8 candidatos aparecem à parte. |
| 3. Base fictícia de 100 docentes | lógica 3, 3b, 3c | 33 titulados não atendem 1/3 (falta 1); 34 atendem; 20 em tempo integral atendem 1/5 (19 não); 70 atendem a meta do PDI (69 não); 80 atingem a faixa 5 do 4.1 (79 = faixa 4). 33/99 é exatamente um terço. Denominador zero, vazio ou não validado tratados. A base real não contém esses números. |
| 4. Médias 4, 5, 4, 4 e 5 → CI 4,60; ausência de dados; condicionais; bloqueio com CI alto | lógica 4 a 4e | CI contínuo 4,60 com pesos 10/30/10/20/30. Sem notas: CI indefinido e intervalo 1,00–5,00. NSA sem validação continua pendente; NSA validado sai do cálculo; indicador sem condição nunca é NSA. Com todas as notas 5 e um requisito não atendido, o CI é 5,00 e a situação regulatória é "impedido". Cenário hipotético não altera o registro. |
| 5. Duas contas: envio, devolução com justificativa, complementação, aprovação; histórico após recarga; sem autorização não altera nota nem acessa anexo | lógica 5, 5b, 5c · SQL 3 e 4 · interface (duas abas) | Fluxo completo nas três camadas. Devolução sem justificativa e conclusão sem conferir o aceite são recusadas. Histórico visível às duas contas após recarga. Outra coordenação, leitor e administrador de acessos não alteram a nota; a evidência restrita não é entregue a eles (no SQL a linha nem é retornada). |
| 6. Edição concorrente | lógica 6 · SQL 5 · interface | A segunda gravação sobre a mesma versão é recusada, o lote inteiro é desfeito (inclusive histórico) e a pessoa recebe aviso com a versão atual. |
| 6. Filtros no celular | interface (390 × 844, toque) | Filtros de curso e risco reduzem a lista; menu "Mover" visível; nenhuma das nove abas rola na horizontal; alvos de toque ≥ 36 px. |
| 6. Movimentação por teclado | interface | Shift+→ e Shift+← movem uma etapa e mantêm o foco no cartão; Enter abre; Esc fecha. Arrastar e soltar também verificado. |
| 6. Contraste | interface | Mais de 300 elementos de texto medidos em quatro telas, todos com razão ≥ 4,5:1 (com composição de transparências). Todo chip de estado tem ícone e texto. |
| 6. Impressão A4 | interface | Quatro relatórios gerados em PDF com página de 595 × 842 pt, sem cabeçalho, navegação ou filtros. |
| 6. Exportação/restauração sem duplicar | lógica 7 · interface | Restaurar sobre a mesma base: 0 alterações. Em navegador limpo: mesma quantidade de registros, histórico sem duplicatas. Versão mais nova não é sobrescrita. Exportação de perfil sem gestão omite a evidência restrita. |
| 6. Navegação no subdiretório do GitHub Pages | interface | Site servido em `/REPOSITORIO/`: nove abas carregam, nenhum recurso pedido fora do subdiretório, nenhum erro de script. |
| Modo de equipe sem configuração | interface | Cabeçalho e tela de regras exibem o estado explicitamente; o trabalho segue local. |
| Falha de armazenamento | lógica 6b | Conteúdo local ilegível é preservado em cópia e a base inicial é recarregada com aviso. |
| Segurança no servidor | SQL 2, 6 e 7 | Sem designação não se lê nada; `UPDATE/INSERT/DELETE` diretos são negados; histórico não é alterável; entrega crítica não é concluída pelo próprio executor, nem por gestor; só o administrador designa membros; leitor não recebe nomes. |

## Simplificação e automação (rodada de 02/12/2026)

| O que se verificou | Onde | Resultado |
|---|---|---|
| Tela Hoje: ordem vencido → devolvido → validar → prazo → a começar; cada tarefa uma vez; todo item com ação e motivo | lógica 9 | aprovado |
| Automações só iniciam e enviam; nunca concluem nem atribuem nota; passam pelas mesmas regras de autorização | lógica 9b | aprovado |
| Propostas ao PI (requisito com evidência aceita, curso conferido) não alteram nada sem confirmação | lógica 9c | aprovado |
| Toda tela tem recomendação com motivo; impedimento regulatório vem primeiro; "para subir do nível X ao Y falta…" | lógica 9d | aprovado |
| Busca por código ou palavra, sem acento, sem expor título de evidência restrita | lógica 9e | aprovado |
| No celular, a coordenação vê 4 destinos; envia evidência em 3 perguntas; a tarefa inicia sozinha; a última subtarefa envia à aprovação; o aprovador recebe o item no topo, com selo | interface | aprovado |
| Faixa de recomendação nas 9 telas de trabalho; busca pela tecla `/`; glossário; listas compactas | interface | aprovado |
| Diálogo com nome e foco no título; foco volta ao cartão ao fechar; um título principal por tela | interface | aprovado |
| Altura do Kanban no celular: de 26.700 px para 3.700 px; Elegibilidade: de 20.500 para 9.000; cabeçalho: de 172 px para menos de 100 | medição | registrado |

## Checklist geral (02/12/2026)

| O que se verificou | Onde | Resultado |
|---|---|---|
| Começa em 0%; 11 blocos; totais iguais aos das telas de origem (17 requisitos, 50 indicadores, 15 itens de cursos) | lógica 10 | aprovado |
| Evidência aceita vale metade e confirmação do PI vale inteiro; "não atende" vira alerta; NSA validado conta como feito | lógica 10 | aprovado |
| Marcar item da visita no checklist aparece na Agenda, e o inverso; requisito confirmado na origem sobe o bloco sozinho | interface | aprovado |
| Faixa de progresso do bloco em Elegibilidade, Cursos, Indicadores, Kanban e Agenda, levando ao bloco aberto | interface | aprovado |
| Painel, Hoje e relatório executivo exibem o mesmo percentual; item próprio com marcação manual; leitor não marca; PDF gerado | interface | aprovado |

## Planilha geral da visita (02/12/2026)

| O que se verificou | Onde | Resultado |
|---|---|---|
| 19 atividades na ordem das abas do arquivo; executor e aprovador distintos; blocos, produto, aceite e vínculos; nenhum CPF no sistema | lógica 11 | aprovado |
| Blocos preenchidos contam como andamento no checklist; aprovação completa o item | lógica 11 | aprovado |
| Base antiga recebe as 19 atividades uma única vez, sem duplicar nem perder cartões | interface | aprovado |
| Quem preenche vê a atividade em Hoje, envia a referência, marca os blocos e a aba vai sozinha para aprovação; Agenda e Checklist refletem | interface | aprovado |

## Acesso por e-mail e senha, convite e aprovação (08/12/2026)

| O que se verificou | Onde | Resultado |
|---|---|---|
| Sem convite e sem aprovação a conta não lê nada; só o administrador lista, aprova, recusa, cria e cancela convites; convite vale uma vez e vence; convite pela tela não cria administrador; senha provisória só pelo administrador e só para contas do projeto | SQL 8 (PGlite, com dublês de `auth` e `pgcrypto`) | aprovado |
| Telas Entrar / Criar conta / Cadastro aguardando aprovação; link de convite preenche o código; validação de senha; e-mail repetido | interface (serviço simulado) | aprovado |
| Painel do administrador (aprovar, gerar convite, WhatsApp, senha provisória) | — | **não exercitado em navegador** |
| Tudo acima contra o Supabase real (signUp sem confirmação de e-mail, `crypt` em `auth.users`) | — | **não exercitado** |

## Entrega em um passo e anexos no formulário (08/12/2026)

| O que se verificou | Onde | Resultado |
|---|---|---|
| Formulário mostra só: o que é, anexar arquivo, link e caixa de conclusão; exige arquivo OU link; recusa arquivo acima de 20 MB | interface | aprovado |
| Um envio grava a evidência com vários anexos, marca as subtarefas e manda a tarefa para aprovação | interface | aprovado |
| Aprovar a tarefa aceita as evidências dela na mesma decisão | interface | aprovado |
| Envio real do arquivo ao Storage do Supabase e abertura por URL assinada | — | **não exercitado** (os testes rodam no modo local, que registra só o nome do arquivo) |

## Rodada de 08/12/2026 (Windows): correções, cartão enxuto e aprovação na tela Hoje

Node 24 e Google Chrome instalado (`CHROME=C:/Program Files/Google/Chrome/Application/chrome.exe`).
Lógica 29/29, SQL 10/10, interface 21/21.

| O que se verificou | Onde | Resultado |
|---|---|---|
| No Windows a suíte de interface abria a configuração real de equipe (separador `\` no caminho): 2 de 19 casos passavam | interface | corrigido |
| Identificador de evidência sequencial colidia com evidências que a pessoa não enxerga; no modo de equipe passou a ser único | SQL 10 · interface (serviço simulado) | corrigido |
| Painel do administrador (aprovar, gerar, copiar, WhatsApp e cancelar convite, senha provisória), envio e abertura de anexo, troca obrigatória da senha | interface (serviço simulado) | aprovado |
| Projeto real, somente leitura: cadastro aberto e confirmação de e-mail desligada; funções da 0004 recusam quem não está logado; bucket privado com as duas políticas; função de senha com permissão sobre `auth.users` e `crypt` disponível | consultas | conferido |
| Aprovar e devolver direto da tela Hoje (390 px); cartão aberto mostra o essencial e guarda o restante em "Mais detalhes" | interface | aprovado |
| Tela Hoje não repete a evidência de uma tarefa já listada, nem a de tarefa devolvida | interface | corrigido |
| `npm run arquivo-unico` não rodava no Windows (caminho montado com `URL.pathname`) | execução | corrigido |

**Continua sem execução no Supabase real, com pessoa logada:** envio e abertura de arquivo no Storage e senha provisória
(em 08/12/2026 o bucket não tinha arquivo algum e nenhuma senha provisória havia sido definida). Convite já foi usado uma vez.

## Assistente de IA, versão 1 (09/12/2026)

Lógica 29/29, SQL 11/11, assistente 9/9 (`npm run teste:assistente`), interface 22/22.

| O que se verificou | Onde | Resultado |
|---|---|---|
| Leitor e quem não é da equipe recusados; ação inválida; limite de 20 pedidos por dia por pessoa; a tabela `ia_usos` não guarda conteúdo e é fechada a `anon` e `authenticated` | SQL 11 | aprovado |
| 401 sem token, 403, 429, 503 sem chave, 404; campos proibidos (nomes, comentários, decisões, evidências, bloqueio) nunca no pedido; CPF, e-mail e telefone removidos; recusa do modelo; tokens registrados; log só com nome e status do erro | assistente (modelo e Supabase falsos) | aprovado |
| Botões só com `assistente: true`, no modo de equipe e fora do perfil leitor; resposta como texto escapado, com aviso; erro do servidor mostrado | interface (função simulada) | aprovado |
| Projeto real, após aplicar a `0005`: `anon` sem execução das funções e sem leitura da tabela; `authenticated` só executa as funções; RLS ligada. Função publicada: sem token 401, ação inválida 400, GET 405, CORS só para o site, sem chave 503 | consultas e `curl` | conferido |

**Não exercitado:** a chamada ao modelo (modelo, `effort`, beta e `fallbacks` do SDK) com a API de verdade, e o caminho completo com uma pessoa logada, porque a chave da IA não está gravada.

## Aplicativo instalável (PWA, 09/12/2026)

Interface 23/23 (nos testes o service worker fica bloqueado, exceto neste caso).

| O que se verificou | Onde | Resultado |
|---|---|---|
| Manifesto (`standalone`, pt-BR, azul `#011753`), ícones 192 e 512 e o "maskable" existem e respondem 200 | interface | aprovado |
| Com o service worker ativo e **sem rede**, o sistema abre (Hoje) a partir do cache; nenhum endereço de outro site (Supabase, esm.sh) entra no cache | interface | aprovado |

**Não exercitado:** instalação de fato no Android (Chrome) e no iPhone (Safari), o ícone na tela inicial e o aviso de instalação; no modo de equipe, sem rede o sistema abre mas não mostra nem grava dados (de propósito). O emblema só existe em 96 px, então os ícones de 192/512 saem ampliados: peça o vetor ao setor de Comunicação.

## Modelos de documento no padrão institucional (09/12/2026)

Lógica e modelos 33/33 (`tests/modelos.test.mjs`), interface 24/24.

| O que se verificou | Onde | Resultado |
|---|---|---|
| O .docx é um ZIP íntegro (CRC de cada parte), com cabeçalho, rodapé, estilos e o logotipo original sem alteração | modelos | aprovado |
| Cores e fonte vêm de `identidade.js`; A4; texto da tarefa escapado; dados da tarefa preenchidos; os três modelos têm código próprio (REL, ATA, PAR) e a mesma moldura; as 136 tarefas geram o relatório | modelos | aprovado |
| O botão baixa `.docx` de verdade (relatório, ata e parecer) | interface | aprovado |
| XML de cada parte bem-formado e relações coerentes, nos três modelos de amostra | validação em Python | conferido |

**Não exercitado:** abrir os arquivos no Word, no Google Docs e no LibreOffice (não há Word nem LibreOffice nesta máquina). Abra as três amostras de `docs/previa-modelos/` antes de aprovar.

## Menu da gestão em cinco destinos (09/12/2026)

Interface 25/25. Caso novo: a visão completa mostra Hoje, Painel, Tarefas, Evidências e Mais (desktop e barra inferior do celular); "Mais" abre as oito telas de apoio e fica marcado quando uma delas está aberta. Conferido por captura de tela em 1280 px e 390 px.

Interface 26/26 com o caso "tarefas em foco": a tela abre com 42 de 136 tarefas (críticas, em andamento, bloqueadas ou com evidência); "Ver todas" mostra as 136; "Voltar ao foco" restaura; qualquer filtro mostra tudo que casa.

**Não exercitado:** teste de uso com pessoas reais (a auditoria recomenda 3 a 5 pessoas, 15 minutos). O Manual do Usuario em PDF ainda cita os nomes antigos das abas.

## Lembretes por e-mail (Brevo, 09/12/2026)

Lógica, modelos e lembretes 43/43 (`tests/lembretes.test.mjs`), SQL 12/12, interface 27/27.

| O que se verificou | Onde | Resultado |
|---|---|---|
| Só o agendador entra (segredo errado 401, GET 405); sem a chave do provedor 503 e nada enviado; a simulação não mostra e-mails nem envia | lembretes | aprovado |
| Cada pessoa recebe só o que é dela; quem não tem pendência não recebe; um por pessoa por dia; fim de semana ignorado | lembretes | aprovado |
| O e-mail nunca leva comentário, justificativa, parecer nem título de evidência (só o código); texto escapado; falha do provedor registra só nome e status e não derruba os outros | lembretes | aprovado |
| Resumo da semana só para Direção, Coordenação Acadêmica e PI; a regra do "urgente" copiada na função é idêntica à da tela Hoje | lembretes | aprovado |
| Preferência por pessoa (padrão ligado); funções que expõem e-mails só para o papel de serviço; um envio por dia por tipo; o registro não guarda conteúdo nem e-mail | SQL 12 | aprovado |
| Caixa em Conta só aparece com a função ligada; liga e desliga a preferência da própria pessoa | interface (serviço simulado) | aprovado |
| Projeto real: permissões das funções conferidas (`anon` e `authenticated` sem execução das de serviço); caminho agendador → função → dados reais em simulação: 200, 2 cargos com pendência, nada enviado | consultas e `net.http_post` | conferido |

**Avisos por movimentação (0007):** SQL 13/13 (o gatilho enfileira o evento certo, para as pessoas certas, nunca para quem agiu; criar cartão e mudar prazo não avisam; título de evidência não vai para a fila; o texto é apagado após o envio; três falhas desistem; fila fechada para `anon` e `authenticated`), lógica 50/50 (e-mail com "o que aconteceu / o que fazer agora", agrupamento acima de 5, fim de semana, simulação, falha do provedor, trava `LEMBRETES_ATIVOS`). No projeto real: permissões conferidas, gatilho criado, agendamento a cada 5 minutos, trava respondendo 503 e simulação 200 com fila vazia. **Não exercitado:** um evento real passando por gatilho → fila → e-mail na caixa de uma pessoa.

**Extinção da Coordenação Acadêmica (0008) e cargo Direção de Operações (0009), 09/12/2026:** SQL 14 e 15 (cartões antigos migrados sem avisos, executor e aprovador distintos, texto antigo preservado, idempotente), semente sem `coord_acad` (136 cartões, nenhum com executor igual ao aprovador), interface 27/27. No banco real: 62 cartões ajustados (35 aprovadores, 10 executores, 8 consultados, 11 informados), nenhum com executor igual ao aprovador, perfil removido, `dir_op` criado, nenhum aviso gerado. Mudança de modelo: o demonstrativo local passa a abrir como PI (gestor), pois a Direção Acadêmica é validadora.

**Aprovação única (0010):** SQL 16 (aprovador vira dir_acad, exceto onde ela é executora; sem avisos; idempotente). No real: 123 cartões com aprovador dir_acad, 12 com dir_geral e 1 com pi (executados pela Direção Acadêmica), 83 entradas de histórico, nenhum aviso gerado.

**Recomendações implantadas (09/12/2026):** avisos de privacidade nos campos de texto livre (comentário, justificativa, parecer, bloqueio, desbloqueio); parecer de evidência restrita ou sigilosa fora do e-mail; chave `AVISOS_SEM_TEXTO`; 0011 (SQL 17, lógica 51, interface 27/27). No real: 13 cartões com aprovador dir_op, convite da Direção de Operações criado.

**Teste real de ponta a ponta (09/12/2026):** cartão de teste movido para validação e comentado no banco real; o gatilho enfileirou 2 avisos, o agendador (a cada 5 min) os enviou sozinho, o Brevo aceitou na 1ª tentativa, o texto saiu da fila, e os 2 e-mails **chegaram na caixa de entrada** da Direção Acadêmica **com o logotipo** (confirmado pelo responsável). Cartão e fila de teste apagados.

**Não exercitado:** o envio real pelo Brevo à equipe (só o teste de exemplo foi aceito, 09/12/2026), a entrega na caixa de entrada (SPF, DKIM, DMARC, spam), a aparência do e-mail nos clientes de e-mail e o disparo automático das 8h (agendado; o primeiro disparo só valerá depois de a chave existir). O lembrete do PI listaria 28 itens: vale conferir se o volume é útil antes de ligar.

## Não executados

| Item | Motivo | Como executar na instituição |
|---|---|---|
| Modo de equipe contra um projeto Supabase real (login por convite, URL de retorno, atualização entre navegadores) | Não há serviço contratado; criar serviço em nome da Faculdade está fora do escopo | README, seção 7, com duas contas convidadas |
| Migração `0003` (publicação Realtime e políticas do Storage) | Depende dos esquemas `storage` e da publicação `supabase_realtime`, que só existem no Supabase | Aplicar no SQL Editor; enviar um anexo como executor e tentar abri-lo com conta de outra coordenação |
| Envio e leitura de arquivo anexo por URL assinada | Idem. As funções `app.pode_ler_anexo` e `app.pode_enviar_anexo` usadas pelas políticas **foram** testadas (SQL 4) | Idem |
| Publicação efetiva no GitHub Pages | Nada foi publicado externamente | README, seção 6; a navegação em subdiretório foi verificada localmente |
| Leitores de tela (NVDA, VoiceOver, TalkBack) e navegadores Safari/Firefox | Verificado apenas em Chrome, com teclado e medição automática de contraste | Roteiro manual de 15 minutos nas telas Painel, Kanban e cartão |
| Papel impresso | Verificado o PDF em A4, não a impressão física | Imprimir o relatório executivo |
| Carga com muitos usuários simultâneos | Fora do alcance desta entrega | Observar no primeiro mês de uso |

## Simplificação de 09/12/2026 (menu, etapas, acompanhantes, contador de uso)

- **Exercitado (automático):** lógica 50, SQL 20 (inclui 0013 idempotente e sem aviso por e-mail; 0014 com contagem, nome inválido ignorado, resumo restrito e tabela ilegível pela API), interface 27 de 27 (menu com cinco destinos, abas do Painel e do Regulatório, "?" de ajuda, quatro etapas, arrastar e teclado).
- **Aplicado no banco real:** 0013 (135 tarefas de "A planejar" para "A fazer"; 101 tarefas tiveram consultados unidos aos acompanhantes; nenhum aviso gerado) e 0014 (privilégios conferidos: anon e authenticated não leem `uso_telas`; só authenticated registra).
- **Não exercitado:** o contador com uma pessoa real navegando (só a função no banco de ensaio) e o resumo na tela de Administração com dados. Os números aparecem conforme a equipe usa.

## Avaliador, visualização de anexo e IA de parecer (09/12/2026)

- **Defeito corrigido:** o administrador (conta da Direção Acadêmica) não via "Aceitar" e "Devolver" na evidência nem a evidência na lista "validar" do Hoje: a tela só reconhecia `validador` e `gestor`, embora o servidor já permitisse. Coberto por teste de lógica e de interface.
- **Exercitado (automático):** lógica 56, SQL 21 (0015), assistente 17 (pedido de parecer sem link, nome de arquivo, responsável e autorizados; sigilosa recusada), interface 29 de 29 (botões, "O que conferir", visualização de imagem e de arquivo que não abre, rascunho da IA preenchendo o campo sem enviar).
- **Não exercitado:** chamada real ao modelo (sem chave), abertura de anexo do Storage real e visualização de PDF em iframe no Chrome com URL assinada.

## Auditoria de segurança (09/12/2026)

- **Exercitado (automático):** SQL 22 (evidência alheia, segregação em dois passos, validador x sigilosa, troca de responsável, anexo em pasta alheia, contador, senha provisória barrando e liberando, `anon` sem `app.*`); lembretes (link removido, assunto curto, segredo de outro tamanho, corpo nulo, parada após 5 falhas, teste de envio só com a liberação); assistente (`<` escapado no pedido); interface 29 de 29 com a CSP restrita ao projeto.
- **Não exercitado:** senha provisória de ponta a ponta no navegador real; SDK local `js/vendor` em login real; `antiframe.js` dentro de um site hostil; limites do bucket (20 MB e tipos) com upload real; ataque XSS real. Não houve teste de invasão ativo.

## Cópia das evidências aceitas para o Drive (09/12/2026)
**Executado (automático):** `tests/drive.test.mjs` (nomes padronizados, segredo e método, cópia por item, motivos de não copiar, falha só com nome e status, parada após 5 falhas) e SQL 24 (0018 rodada duas vezes; só "aceita" enfileira; sigilosa, sem indicador, só link, caminho alheio e `..` não copiam; ordem por indicador sem repetir; privilégios só do serviço).
**NÃO exercitado:** autorização OAuth, listagem de pastas e envio de arquivo ao Drive real, leitura do Storage real, agendamento pg_cron. Nada da 0018 foi aplicado no Supabase real.

### Selo de integridade (0019)
**Executado (automático):** `tests/selo.test.mjs` (SHA-256 conhecido, só PDF com caminho, nunca sigilosa) e SQL 25 (0019 rodada duas vezes; só admin, gestor e validador selam; não aceita, sigilosa e responsável são recusados; caminho alheio, `..`, anexo inexistente e hash inválido são ignorados; selo não se troca; conferência pública devolve só id, indicadores, data e cargo; prefixo e curinga não acham nada; tabela fechada; quem não lê a evidência não vê os selos).
**NÃO exercitado:** leitura do anexo no Storage real para o hash, a chamada pública `verificar_selo` no Supabase real, a página `verificar.html` num navegador (a suíte de interface não rodou nesta máquina: faltam os navegadores do Playwright), assinatura gov.br/ICP-Brasil. Nada da 0019 foi aplicado no Supabase real.
