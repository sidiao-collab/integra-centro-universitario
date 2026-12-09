# Lembretes e resumo semanal por e-mail (Brevo)

**Situação em 09/12/2026: LIBERADO pelo responsável (`LEMBRETES_ATIVOS=sim`, `lembretes: true`).** Para pausar tudo, apague esse segredo: a função volta a responder 503. A migração `0006`, a função `lembretes` e o agendamento
(dias úteis e segunda-feira, 8h de Brasília) estão no Supabase, mas **nenhum e-mail sai**: falta a chave do Brevo e um
remetente verificado (a função responde 503 "Lembretes ainda não ativados"), e o site está com `lembretes: false` em
`js/config.js`. O provedor escolhido pela instituição é o **Brevo**. A decisão de LGPD da seção 4 continua pendente do Jurídico/DPO.

**Como ligar (só o responsável, nunca no chat nem no repositório):**
1. Criar a conta no Brevo e **verificar o remetente** (um e-mail ou, melhor, o domínio da Faculdade, com SPF, DKIM e DMARC).
2. Gerar uma chave de API (Brevo › SMTP e API › Chaves de API).
3. Gravar em Supabase › Edge Functions › Secrets: `BREVO_API_KEY`, `LEMBRETES_REMETENTE` (o e-mail verificado) e, se quiser, `LEMBRETES_REMETENTE_NOME`. O `CRON_SEGREDO` já foi gravado.
4. Se o Brevo recusar o envio por "IP não autorizado", desligar a restrição de IPs em Brevo › Segurança (as funções do Supabase não têm IP fixo).
5. Testar: a simulação (`"simular": true`) mostra quem receberia, sem enviar. O primeiro envio real vai a quem tem pendência (hoje, 2 cargos).
6. **Liberar:** gravar o segredo `LEMBRETES_ATIVOS` com o valor `sim` (Edge Functions › Secrets). Sem ele o lembrete do dia, o resumo da semana e os avisos respondem 503 e nada sai; o envio de teste e a simulação continuam funcionando.
7. Trocar `lembretes: false` por `true` em `js/config.js` e publicar: aparece a caixa **Conta › Receber lembretes e avisos por e-mail**.

## Avisos a cada movimentação (migração 0007)

Pedido da instituição: toda movimentação e resposta gera e-mail para quem precisa agir ou saber, nos dois sentidos do fluxo.
Um gatilho em `registros` enfileira o evento (`avisos_fila`) na mesma transação da gravação; a função, chamada a cada 5 minutos
(`lembretes-avisos`), envia **um e-mail por evento e por pessoa**, com *o que aconteceu* e *o que fazer agora*, conforme o papel dela.

| Evento | Quem recebe | Próximo passo dito no e-mail |
|---|---|---|
| Tarefa enviada à validação | aprovador designado | aprovar ou devolver, com justificativa |
| Aprovada | executor e informados | nada a fazer / ciência |
| Devolvida (com justificativa) | executor | corrigir e reenviar |
| Reaberta | executor e aprovador | retomar a execução / aguardar |
| Mudou de etapa | executor e aprovador | seguir na nova etapa / ciência |
| Bloqueio ou desbloqueio (com motivo) | executor e aprovador | resolver a dependência / retomar |
| Comentário | executor, aprovador, consultados e informados | ler e responder no cartão |
| Nova atribuição de executor | o novo executor | abrir a tarefa e começar |
| Evidência avulsa enviada | validadores (se o cartão ainda não está em validação) | aceitar ou devolver |
| Evidência aceita, devolvida ou reaberta | quem enviou a evidência | nada / complementar e reenviar |

Regras: quem agiu nunca recebe o próprio aviso; criar cartões (cargas em massa) não avisa; mudança que não é movimentação (prazo, título) não avisa;
mais de 5 avisos para a mesma pessoa numa rodada viram **um e-mail só**, sem o texto digitado; falha do provedor tenta de novo até 3 vezes; aviso com mais de 24 horas não é enviado;
o mesmo limite de 250 envios por rodada e a mesma opção de desligar em Conta valem.

**Decisão da instituição (09/12/2026): o texto digitado (comentário, justificativa, parecer, motivo de bloqueio) PODE ir no e-mail.** Ele fica na fila só até o envio e é apagado em seguida;
o registro guarda quem, quando, tipo e resultado. Evidência é identificada só pelo código (o título pode ser de documento restrito), mas o parecer vai a quem a enviou.
Isso torna a decisão de LGPD sobre o Brevo mais importante: textos livres podem conter dados pessoais.

**Código:** `supabase/functions/lembretes/` (`pedido.js` monta os e-mails, `nucleo.js` tem a lógica testável, `index.ts` liga ao Deno, ao Brevo e ao Supabase, `regras/` é cópia da regra do "urgente" da tela Hoje: rode `npm run regras:lembretes` ao mudar `js/logic`),
`supabase/migrations/0006_lembretes.sql` e `supabase/lembretes_agendar.sql` (agendamento; o segredo vai para o Vault, **não** para o arquivo).
Testes: `tests/lembretes.test.mjs`, SQL 12 e um caso de interface.

**Diferenças em relação ao desenho original:** o link de desligar leva ao sistema (Conta), sem desligar com um clique no e-mail;
a função lê os dados por uma função estreita (`lembretes_dados`, só cinco coleções), porque o papel de serviço não tem leitura
direta das tabelas; o limite é de 250 envios por execução (o plano gratuito do Brevo envia 300 por dia).

---

*Desenho original (09/12/2026):* Origem: auditoria de simplicidade, que apontou a falta de lembretes como a maior lacuna de
automação (hoje os avisos só aparecem quando a pessoa abre o sistema, e quase ninguém abre).

## 1. O que faz na primeira versão

| Aviso | Quem recebe | Quando | O que diz |
|---|---|---|---|
| **Lembrete do dia** | cada pessoa que tem algo urgente | dias úteis, 8h (Brasília), **no máximo um por dia** | quantos itens pedem atenção e os dois ou três primeiros, com um link para a tela Hoje |
| **Resumo da semana** | Direção, Coordenação Acadêmica e PI | segunda-feira, 8h | o que está parado em validação, o que vence em 14 dias, bloqueios e o avanço do checklist |
| **Aviso de aprovação pendente** (opcional) | quem aprova | quando uma tarefa é enviada à validação | "há uma entrega aguardando você", com link. É o único aviso que destrava outra pessoa |

**Regras para não virar ruído** (aviso demais é ignorado, e aí o sistema perde o que ganhou):
- nada é enviado se não há nada urgente;
- um único e-mail por pessoa por dia, reunindo tudo (nunca um por tarefa);
- sem envio em fim de semana;
- cada pessoa liga ou desliga em **Conta › Receber lembretes**, e todo e-mail traz o link para desligar;
- "urgente" é exatamente o que a tela Hoje já chama de urgente (mesma regra, sem criar outra).

**O que nunca faz:** aprovar, concluir ou mudar qualquer tarefa; enviar anexo, comentário, decisão ou nome de terceiros; mandar
mensagem a quem não é membro ativo.

## 2. Caminho de um envio

```
agendador do banco (pg_cron + pg_net) ─► função "lembretes" (Edge Function)
   1. confere o segredo do agendador (cabeçalho), sem ele: 401
   2. lê tarefas, perfis e membros ativos
   3. para cada pessoa, monta a lista com a MESMA regra da tela Hoje, só do que é dela
   4. se houver algo e a pessoa não desligou: envia 1 e-mail pelo provedor
   5. grava em lembretes_log: quem, quando, tipo, quantos itens (sem o texto)
```

- O agendador é nativo do Supabase ([documentação](https://supabase.com/docs/guides/functions/schedule-functions)); a URL e o
  segredo ficam no Vault do projeto, nunca no repositório.
- A função **precisa** ler dados de todos para montar os avisos, então ela usa a chave de serviço, que o próprio Supabase
  entrega às funções. Isso ignora a RLS de propósito, e por isso: a função só **lê**, só escreve no `lembretes_log`, monta a
  lista de cada pessoa pelo escopo dela (mesma função da tela Hoje) e tem teste provando que ninguém recebe tarefa de outro.
- A regra do "urgente" vive em `js/logic/recomendacoes.js`. A função precisa da mesma regra: o desenho prevê **copiar o
  módulo para dentro da função na publicação** e um teste que falha se as duas cópias divergirem.
- O e-mail de cada pessoa já existe (é o do login, em `auth.users`); não se pede nem se guarda outro dado.

**Exigiria SQL no Supabase** (futura `0006`): tabelas `lembretes_pref` (quem desligou) e `lembretes_log`, fechadas para `anon`,
mais o agendamento. Os testes seguem o padrão do assistente: núcleo com cliente e provedor falsos (ninguém recebe tarefa
alheia, nada sai sem pendência, um por dia, opt-out respeitado), SQL no PGlite e interface.

## 3. Canais, do mais simples ao mais caro

| Canal | Custo estimado | Esforço | Alcance | Recomendação |
|---|---|---|---|---|
| **A. E-mail (Brevo)** | grátis no volume previsto | baixo | toda pessoa com conta | **implantado**, aguardando a chave |
| **B. Aviso no celular (PWA)** | grátis | médio | quem instalou o aplicativo e aceitou | **segunda etapa**, junto com a instalação do PWA |
| **C. WhatsApp** | por mensagem entregue, ver abaixo | alto | quem aceitar dar o número | só se A e B não bastarem |

### A. E-mail
Volume previsto: 38 cargos × até 1 por dia útil ≈ 840 por mês, no pior caso, mais cerca de 6 resumos por semana. Cabe nos
planos gratuitos (conferir o limite vigente antes de contratar):

| Provedor | Plano gratuito | Observação |
|---|---|---|
| [Resend](https://resend.com/pricing) | 3.000 por mês e 100 por dia | simples de integrar; os 100 por dia bastam, com folga pequena; fica nos EUA |
| [Brevo](https://help.brevo.com/hc/en-us/articles/208580669) | 300 por dia | mais folga diária; empresa europeia |
| Amazon SES | pago por volume (centavos) | tem região em São Paulo; configuração mais trabalhosa |

**Condição indispensável:** um domínio que a Faculdade controle, com acesso ao DNS para configurar SPF, DKIM e DMARC. Sem isso
os avisos caem em spam e o canal não funciona. É decisão da instituição qual será o remetente (por exemplo, um endereço
"avisos@" do domínio institucional).

### B. Aviso no celular (Web Push)
O PWA já está publicado. Com ele instalado e a pessoa aceitando, o aviso aparece na tela do celular, sem e-mail e sem pedir
telefone. Funciona no Android (Chrome) e no iPhone (iOS 16.4 ou mais, **só com o aplicativo instalado na tela inicial**).
Custa zero, mas é menos confiável que o e-mail (o sistema do celular pode silenciar) e exige uma tabela de inscrições e um par
de chaves VAPID. Bom complemento, ruim como único canal.

### C. WhatsApp
Pela API oficial da Meta, cada mensagem entregue é cobrada, e as mensagens de aviso ("utilidade") fora de conversa aberta
exigem modelo aprovado ([preços oficiais](https://developers.facebook.com/docs/whatsapp/pricing)). Para o Brasil as fontes
consultadas divergem: entre **US$ 0,0065 e US$ 0,0078 por mensagem** de utilidade, e a Meta passa a faturar em reais pela
unidade local. Confirmar na tabela de preços vigente antes de decidir. Conta de referência: 38 pessoas × 22 dias úteis ≈ 840
mensagens por mês ≈ **US$ 5,5 a US$ 6,5**, valor pequeno. O que pesa é o resto:
- verificação da empresa na Meta e um número de telefone dedicado;
- modelos de mensagem aprovados pela Meta;
- **consentimento individual** de cada pessoa para receber no número pessoal (LGPD), com registro e forma de sair;
- risco de a mensagem de trabalho invadir o aparelho pessoal, o que gera rejeição.

Se vier, vale limitar o WhatsApp ao que realmente trava alguém (aprovação parada há mais de 3 dias, prazo vencido), e não ao
lembrete diário. O botão de WhatsApp que o administrador já usa para enviar convites continua existindo, de forma manual.

## 4. LGPD

| Ponto | Situação |
|---|---|
| Dados tratados | e-mail institucional (já existente), cargo, **título das tarefas do próprio cargo** (texto de planejamento) e contagens. Sem dado de estudante, comentário, decisão, evidência ou nome de terceiro |
| Base legal | e-mail de serviço sobre o trabalho da própria pessoa: execução das atribuições do cargo / legítimo interesse, com opt-out. WhatsApp pessoal: **consentimento** (art. 7º, I) |
| Provedor de e-mail | é operador do tratamento. Resend fica nos EUA, Brevo na Europa, SES pode ficar em São Paulo. Se o Jurídico quiser tudo no Brasil, a opção é SES em São Paulo. **Transferência internacional (art. 33; Res. CD/ANPD nº 19/2024) a avaliar pelo Jurídico e pelo encarregado (DPO)** |
| Necessidade (art. 6º, III) | texto mínimo e link para o sistema; o detalhe fica atrás do login |
| Retenção | `lembretes_log` guarda quem, quando, tipo e contagem, **sem o texto**; prazo de guarda a definir |
| Direitos do titular | opt-out em um clique, em todo e-mail e em Conta |

## 5. Como saber se funcionou

Medir antes e depois, com os dados que o sistema já grava no histórico: **tempo médio que uma entrega fica aguardando
aprovação** e **quantas tarefas vencem sem evidência**. Se o tempo em validação não cair em um mês, o lembrete está
errado (horário, texto ou destinatário) e é ajustado antes de abrir outro canal.

## 6. O que a implantação vai exigir

1. **SQL no Supabase** (`0006`): `lembretes_pref`, `lembretes_log` e o agendamento. Eu aplico pela CLI, como fiz com a `0005`.
2. Publicar a função `lembretes` e gravar os segredos (chave do provedor e segredo do agendador), **só pelo responsável**.
3. Domínio verificado no provedor (DNS): tarefa da TI da Faculdade.
4. Tela **Conta › Receber lembretes** (liga e desliga), escondida enquanto a função não estiver ativa.
5. Testes: núcleo da função, SQL e interface.
6. Confirmar o plano do Supabase: em projeto gratuito, a pausa por inatividade derruba o agendador. Hoje o projeto não
   está pausado, mas convém confirmar o plano antes de depender de um aviso diário.

## 7. Riscos

| Risco | Mitigação |
|---|---|
| Aviso demais e a equipe silencia tudo | um por dia, só com pendência, desligar em um clique, medir o efeito |
| A função, que lê tudo, entregar tarefa alheia | monta cada lista pelo escopo da pessoa, com teste que prova isso; só leitura |
| E-mails em spam | domínio próprio com SPF, DKIM e DMARC; começar com poucas pessoas |
| Segredo vazar | só no Vault e nos segredos da função; nunca no repositório nem no navegador |
| Projeto pausado, agendador parado | confirmar o plano; a função registra cada execução |

## 8. Decisões antes de começar

- [ ] Qual canal começa? (recomendado: e-mail, depois aviso no celular)
- [ ] Qual domínio e qual remetente de e-mail? Quem da TI configura o DNS?
- [ ] Quem recebe o resumo semanal? (sugestão: Direção Geral, Direção Acadêmica, Coordenação Acadêmica e PI)
- [ ] O aviso de "aprovação pendente" imediato entra já na primeira versão?
- [ ] Quem contrata e paga o provedor e guarda a chave?
- [ ] O Jurídico/DPO aceita o provedor escolhido (local do tratamento)?
- [ ] WhatsApp fica fora da primeira versão? (recomendado)
