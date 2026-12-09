# Auditoria de segurança — 09/12/2026

Escopo: front-end, banco (RLS, funções, Storage), funções Edge (`assistente`, `lembretes`) e repositório público. Feita por quatro leituras independentes do código e conferida no banco real (`pg_policies`, privilégios, RLS por tabela). **Não houve teste de invasão ativo** nem varredura de infraestrutura.

## Conferido no banco real (antes da correção)
- RLS ligada nas 12 tabelas; `anon` sem nenhum privilégio de tabela; `authenticated` só lê `registros`, `historico`, `membros`, `designacoes` e `projetos`; convites, solicitações, fila de avisos, logs, uso e IA sem leitura direta; sem política de escrita (a única via é `gravar_lote`).
- Bucket `evidencias` privado, só com política de envio e de leitura para `authenticated`.
- Achado real: 12 funções do esquema `app` executáveis por `anon`; bucket sem limite de tamanho nem lista de tipos.

## Corrigido (migração `0016`, funções Edge e site)
| Gravidade | Achado | Correção |
|---|---|---|
| Alta | Executor vinculava ao seu cartão a evidência restrita de outra pessoa e passava a lê-la (e ao anexo) | `negativa`: só vincula evidência sua, interna ou ainda inexistente |
| Alta | Aprovador/administrador mudava `critico`/`executor` em um passo e concluía no seguinte (segregação contornada) | Os três campos ficam congelados em "Em validação" e para quem não é gestor |
| Alta | XSS armazenado: ids e `requisitos` de campos do banco sem `esc()` em várias telas | `esc()` em todo `data-id` e em `requisitos` |
| Alta | CSP deixava `esm.sh` e `*.supabase.co`: HTML injetado carregaria código de terceiro e exfiltraria para outro projeto | SDK do Supabase servido de `js/vendor/` (versão fixa 2.120.0); `script-src 'self'`; `connect/img/frame-src` só do projeto; `object-src 'none'` |
| Média | Validador sobrescrevia evidência sigilosa que não lê; troca de `responsavel` driblava "quem enviou não aceita" | Exige poder ler; só o gestor troca o responsável |
| Média | Senha provisória só valia no navegador (metadado que a pessoa edita) | Tabela `senha_provisoria`: `app.eu` nega tudo até a senha mudar de verdade; sessões da conta caem ao redefinir |
| Média | Envio de anexo em pasta de evidência alheia; sem limite de tamanho/tipo | `pode_enviar_anexo` amarrado ao responsável; bucket com 20 MB e lista de tipos (sem HTML/SVG) |
| Média | Convite usado voltava a valer se a conta fosse apagada | Testa `usado_em` |
| Média | Funções `app.*` executáveis por `anon`; `cron`/`pg_net` legíveis | `revoke` e privilégios padrão do esquema |
| Média | Contador de uso aceitava qualquer nome de tela | Lista fixa |
| Média | Clickjacking (GitHub Pages não envia cabeçalho) | `js/antiframe.js` esvazia a página se estiver em moldura; `referrer: no-referrer` |
| Média | Avisos: link falso digitado saía do remetente oficial; assunto sem limite; texto vencido ficava 60 dias; reenvio em enxurrada se o provedor recusasse | Links removidos do texto; código cortado em 40; texto apagado após 24 h; para após 5 falhas por rodada |
| Média | Injeção de prompt entre pessoas (`</tarefa>` num título) | `<` vira `<` e a instrução trata os campos como dado |
| Baixa | `teste_para` sem a liberação; comparação do segredo revelava o tamanho; corpo `null`; detalhe de erro do banco na resposta; `ia_concluir` sem aguardar; `localhost` nas origens | Todos ajustados |
| Baixa | Botão "Tentar de novo" morto pela CSP; cache do service worker guardava `?convite=` | Ouvinte em vez de `onclick`; sw v3 não guarda URL com consulta |
| Baixa | Dependências sem versão fixa e sem lockfile; sem `SECURITY.md` | Versões exatas, `package-lock.json`, `SECURITY.md` |

## Não corrigido — decisão ou ação de terceiros
- **Limite de tentativas de convite/cadastro e cota por usuário de gravações** (spam e negação de serviço por conta já autorizada): exige proteção do Supabase (plano pago, CAPTCHA/rate limit do Auth) ou tabela de tentativas. Risco prático baixo: código de 40 bits, só quem já tem conta chama as RPCs.
- **Histórico (`historico`) legível por todo membro**, inclusive o campo `detalhe` de evidências sigilosas (texto vindo do cliente). Reduzir exige reescrever a política e a tela de histórico.
- **Cartão em "Em validação"/"Concluído" ainda aceita edição de conteúdo pelo executor** sem mudar de etapa; quem acompanha pode reescrever `comentarios`. A trilha (`historico`) registra; o aviso vai ao aprovador.
- **Reenvio de avisos se a função cair no meio de uma rodada** (marca-se o evento ao final). Mitigado pela parada após 5 falhas e pela janela de 24 h.
- **Texto livre sai para o Brevo** (e o rodapé do e-mail promete que não há dado pessoal de estudantes); **campos cadastrais saem para a Anthropic** quando a IA for ligada; `redigir` cobre só CPF, e-mail e telefone. Decisão de LGPD do Jurídico/DPO segue pendente.
- **Enumeração de e-mail no cadastro** ("Este e-mail já tem conta") e mensagens distintas de convite (não encontrado, usado, vencido): conveniência de uso aceita; o ganho de um atacante é pequeno.
- **Tokens no `localStorage`** (padrão do SDK): o impacto de XSS é mitigado pela CSP e pelo `esc()`, não eliminado.
- **E-mails de cargo da instituição** em `docs/` (repositório público) e e-mail pessoal do autor nos metadados dos commits antigos.
- **DKIM/DMARC** (TI) e **rotacionar a chave do Brevo** se algum dia for exposta.
- Plano gratuito do Supabase pode pausar o projeto por inatividade.
