# Assistente de IA: desenho e estado da implantação

**Situação em 09/12/2026: implantado e aguardando a chave.** A migração `0005` e a função `assistente` estão no Supabase do projeto, mas
**não há chave da IA gravada** (a função responde 503 "Assistente ainda não ativado") e o site está com `assistente: false` em `js/config.js`.
A versão 1 foi implantada por ordem do usuário; a decisão de LGPD da seção 8 **continua pendente do Jurídico/DPO**.

**Como ligar (só o responsável, nunca no chat nem no repositório):**
1. Criar no Console da Anthropic um workspace próprio, com teto mensal, e uma chave dele.
2. Gravar a chave em Supabase › Edge Functions › Secrets como `ANTHROPIC_API_KEY`.
3. Testar uma chamada real no cartão. A chamada ao modelo, o parâmetro `fallbacks` e o beta `server-side-fallback-2026-07-01` **ainda não foram exercitados com a API de verdade**; se falharem, ajuste `supabase/functions/assistente/index.ts` e publique de novo (`supabase functions deploy assistente --no-verify-jwt`).
4. Trocar `assistente: false` por `true` em `js/config.js` e publicar o site.

**Código:** `supabase/functions/assistente/` (`pedido.js` monta o pedido e remove CPF, e-mail e telefone; `nucleo.js` tem a lógica testável; `index.ts` liga ao Deno, ao SDK e ao Supabase) e `supabase/migrations/0005_assistente_ia.sql`. Testes: `npm run teste:assistente`, SQL 11 e o caso do assistente na interface.

## 1. O que faz na versão 1 (implantada)

Dois botões dentro da tarefa, **sem campo de texto livre e sem conversa aberta** ("Conferir antes de enviar" ficou para depois):

| Botão | Entra | Sai |
|---|---|---|
| Explicar o que entregar | texto da tarefa | passos em linguagem simples |
| Rascunhar o documento | texto da tarefa | esqueleto com campos em branco para preencher |

**O que nunca faz:** aprovar, concluir, atribuir nota, marcar requisito, estimar chance de deferimento, gravar qualquer
registro ou ler anexo. A resposta aparece na tela marcada como "rascunho gerado por IA: confira antes de usar".

## 2. Caminho de um pedido

```
Navegador ──(token do usuário + { acao, cartaoId, texto? })──▶ Edge Function "assistente"
                                                                │ 1. confere o token e a designação ativa
                                                                │ 2. lê a tarefa COM o token do usuário (RLS vale)
                                                                │ 3. monta o pedido só com campos permitidos
                                                                │ 4. recusa texto com CPF, e-mail ou telefone
                                                                │ 5. confere o limite diário
                                                                ▼
                                                          API da Anthropic
```

- O navegador nunca envia o conteúdo da tarefa, só o identificador. Quem monta o pedido é o servidor.
- A função **não usa a chave `service_role`** para ler dados: a chave de serviço ignora a RLS.
- Papel `leitor` não usa o assistente.
- Resposta exibida como texto escapado, nunca como HTML.
- O texto da tarefa e o digitado são tratados como dado, não como instrução ao modelo.

**Campos que podem sair:** código, título, descrição, entrega pedida, critério de aceite, subtarefas, códigos de indicador
e requisito. **Sem a síntese do catálogo** (só os códigos). CPF, e-mail e telefone no texto são trocados por "[removido]" antes do envio.

**Campos que nunca saem:** nomes e designações, e-mails, comentários, decisões, evidências (título, link ou arquivo),
histórico, respostas de pessoas e qualquer coisa do Storage.

## 3. A chave

- Criada pela instituição no Console da Anthropic, em um *workspace* só para este sistema, com limite de gasto mensal.
- Gravada **pela própria pessoa responsável** em Supabase › Edge Functions › Secrets, como `ANTHROPIC_API_KEY`.
  Não vai para o repositório (que é público), para `js/config.js`, para o navegador nem para conversa ou e-mail.
- Troca: gerar nova, substituir o segredo e revogar a antiga.
- CORS da função restrito a `https://sidiao-collab.github.io`. CORS não é autenticação; a barreira é o token.

## 4. Chamada

```ts
const client = new Anthropic(); // lê ANTHROPIC_API_KEY do segredo
const r = await client.beta.messages.create({
  model: 'claude-opus-5-5',
  max_tokens: 4000,
  output_config: { effort: 'low' },
  betas: ['server-side-fallback-2026-07-01'],
  fallbacks: 'default',          // se o modelo recusar, outro atende o mesmo pedido
  system: REGRAS,                // pt-BR, não inventar dado/data/citação, não estimar deferimento
  messages: [{ role: 'user', content: pedido }],
});
// conferir r.stop_reason ('refusal', 'max_tokens') antes de mostrar o texto
```

Sem arquivos (Files API), sem lote, sem ferramentas e sem busca na web: esses recursos guardam dados por mais tempo ou
abrem caminho que este uso não precisa.

## 5. Custo (estimativa, não medição)

Supondo 6 mil tokens de entrada e 1,5 mil de saída por pedido, e 500 pedidos por mês:

| Modelo | Preço por milhão (entrada / saída) | Por pedido | Por mês |
|---|---|---|---|
| Claude Opus 5.5 (proposto) | US$ 4 / US$ 20 | ≈ US$ 0,054 | ≈ US$ 27 |
| Claude Haiku 5.5 (mais barato) | US$ 0,10 / US$ 0,50 | ≈ US$ 0,0014 | ≈ US$ 0,70 |

Trocar para o mais barato é decisão de quem paga, depois de comparar as respostas em tarefas reais.
Limite sugerido: 20 pedidos por pessoa por dia.

## 6. LGPD

Desenho para que **nenhum dado pessoal seja enviado**. Ainda assim há pontos para o Jurídico e o encarregado (DPO):

| Ponto | Situação |
|---|---|
| Transferência internacional (LGPD, art. 33; Resolução CD/ANPD nº 19/2024) | A API só processa em `us` ou `global` e armazena nos EUA: **não há opção Brasil**. Conferir o contrato e o aditivo de tratamento de dados da Anthropic quanto ao mecanismo de transferência (não verificado aqui). |
| Retenção na Anthropic | Entradas e saídas apagadas em até 30 dias no padrão comercial, salvo exigência legal ou violação de uso; conteúdo sinalizado pode ficar até 2 anos. Retenção zero só por contrato. |
| Treinamento | Dado retido não é usado para treinar modelos sem permissão expressa. |
| Necessidade (art. 6º, III) | Lista fechada de campos (seção 2). |
| Texto digitado | É o único caminho por onde dado pessoal pode escapar: filtro de CPF/e-mail/telefone e aviso na tela. O filtro **não reconhece nomes**. Alternativa mais segura: lançar a v1 só com os dois primeiros botões, sem campo de texto. |
| Registro das operações (art. 37) | Guardar quem, quando, ação, tarefa e quantidade de tokens. **Nunca** o texto enviado ou recebido. |
| Decisão automatizada (art. 20) | Não há: a IA não decide nem grava. |
| Relatório de impacto (art. 38) | Avaliar com o encarregado se este uso pede um. |
| Transparência | Aviso na primeira utilização e linha na política de privacidade. |

Fontes técnicas (conferidas em 08/12/2026):
[retenção e dados](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention) ·
[prazo comercial](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data) ·
[residência de dados](https://platform.claude.com/docs/en/manage-claude/data-residency).

## 7. O que a implantação vai exigir

1. **SQL no Supabase** (`0005`, **já aplicada** em 09/12/2026): tabela `ia_usos` e função que conta o limite diário, ambas fechadas para `anon`.
2. Publicar a Edge Function e gravar o segredo.
3. Os botões no cartão, escondidos enquanto a função não responder.
4. Testes: leitor e conta sem designação recusados; campos proibidos nunca no pedido; filtro de dado pessoal; limite diário.

## 8. Decisões antes de começar

- [ ] A instituição aceita processamento fora do Brasil para texto de planejamento, sem dado pessoal?
- [ ] Quem paga, quem guarda a chave e qual o teto mensal?
- [x] Começar sem campo de texto livre (decidido: v1 sem texto livre).

## 10. IA para quem avalia (09/12/2026)

Quem avalia (administrador, gestor e validador) ganha o botão **"Rascunhar com IA"** nos formulários de **aceitar** e **devolver** evidência e de **aprovar** e **pedir ajustes** em tarefa. O texto vai para o campo do parecer e a pessoa edita; **nada é enviado nem decidido pela IA**. Ações novas: `parecer_aceitar`, `parecer_devolver`, `parecer_aprovar`, `parecer_ajustes` (migração `0015`: só admin, gestor e validador; mesmo limite de 20 por dia).

- **O que entra:** título, descrição, período, versão, unidade, origem, classificação, validade, situação, quantidade e **tipo** (extensão) dos anexos, se há link, parecer anterior, vínculos, e da tarefa: título, entrega, critério de aceite, subtarefas. Tudo passa por `redigir` (CPF, e-mail, telefone).
- **O que NÃO entra:** o conteúdo do arquivo, o link, o nome do arquivo, quem enviou, quem pode ler, comentários e histórico. **Evidência sigilosa nunca vai ao modelo** (a função devolve 403).
- **A IA não viu o arquivo:** a instrução obriga a deixar entre colchetes o que a pessoa deve confirmar abrindo a evidência. Quem avalia confere pelo botão **Visualizar**.
- **Para ligar:** a mesma chave da seção 3 (`ANTHROPIC_API_KEY`) e `assistente: true` em `js/config.js`. Sem a chave, a função responde 503 e o botão não deve ser exposto (`assistente: false`).
- **LGPD:** o texto cadastral sai do Brasil para a API da IA. A decisão do Jurídico/DPO da seção 8 continua pendente; a evidência "restrita" também vai (só os dados cadastrais), a "sigilosa" nunca.
