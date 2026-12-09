# Recomendações: entrega dos e-mails (DNS) e LGPD do Brevo

Documento para **aprovação** da Diretoria Acadêmica (09/12/2026). Nada abaixo foi executado: depende de TI, Jurídico ou do encarregado de dados (DPO).
Itens marcados **(confirmar)** são pontos que eu não consegui verificar nas fontes públicas e que o Jurídico ou o Brevo precisam responder.

> **Aprovado em 09/12/2026 (todas as recomendações).** Implantado por mim: 3.1, 3.2, 3.3 e 4.2 opção (a) (a Direção de Operações aprova os 13 cartões que a Direção Acadêmica executa; a migração 0011 está no banco real). Convite da Direção de Operações criado (código entregue à Direção Acadêmica, vale 14 dias, para o e-mail diretoria.operacoes@faculdadeintegra.edu.br). Seguem com TI, Jurídico e DPO: 1.1 a 1.6, 2.1 a 2.5, 4.3 e 4.4.
> **Chave de emergência (3.2):** gravar o segredo `AVISOS_SEM_TEXTO` com o valor `sim` em Supabase › Edge Functions › Secrets faz os avisos saírem sem o texto digitado, na hora, sem publicar nada. Apagar o segredo volta ao normal.

## 1. Evitar spam: autenticar o domínio `faculdadeintegra.edu.br` (TI)

Hoje o Brevo aceita os e-mails, mas sem autenticação do domínio Gmail e Outlook tendem a mandá-los para spam ou recusá-los.

| # | Recomendação | Quem | Prazo sugerido |
|---|---|---|---|
| 1.1 | No Brevo, abrir **Domínios** (ou Remetentes) e adicionar `faculdadeintegra.edu.br`. O Brevo mostra os registros a cadastrar: **código do Brevo, DKIM e DMARC**. Copiar exatamente os valores que ele mostrar. | TI | 1 dia |
| 1.2 | Cadastrar os registros no DNS do domínio. Se o domínio **já tem DMARC**, não criar um segundo (só pode existir um); combinar a alteração com quem administra o e-mail institucional. Se já existe SPF, não duplicar. | TI | 1 dia (propagação até 48 h) |
| 1.3 | Começar o DMARC em modo de observação (`p=none`) com um endereço para receber os relatórios; depois de 2 a 4 semanas sem falhas legítimas, subir para `quarantine`. | TI | 4 semanas |
| 1.4 | No Brevo, conferir os vistos verdes de DKIM e DMARC na página de Remetentes. | TI | no ato |
| 1.5 | Enviar o teste para uma caixa Gmail e uma Outlook e abrir "Mostrar original": SPF, DKIM e DMARC devem aparecer como aprovados, e o e-mail deve ir para a caixa de entrada. (Eu envio o teste; a conferência é de quem tem a caixa.) | Direção Acadêmica | após 1.2 |
| 1.6 | Combinar o que fazer com as **respostas**: o remetente é a caixa da Diretoria Acadêmica, então as respostas aos avisos chegam lá. Alternativa: um endereço `nao-responda@` no mesmo domínio. | Direção Acadêmica | decisão |

Fonte do passo a passo: [Brevo: autenticar o domínio (código, DKIM e DMARC)](https://help.brevo.com/hc/en-us/articles/12163873383186).

## 2. LGPD: o Brevo como operador (Jurídico e DPO)

O que se sabe: para guardar conteúdo e enviar e-mails em nome do cliente, o Brevo atua como **operador** e a instituição como **controladora**, e os detalhes ficam no Acordo de Tratamento de Dados (DPA), que é um anexo dos Termos de Uso ([política de privacidade do Brevo](https://www.brevo.com/legal/privacypolicy/)).

| # | Recomendação | Quem |
|---|---|---|
| 2.1 | **Aceitar e arquivar o DPA do Brevo** (anexo dos Termos de Uso) e registrar o Brevo no inventário de tratamentos (finalidade: avisos do fluxo de trabalho; categorias: e-mail e nome do cargo de servidores e colaboradores, texto de comentários e justificativas). | Jurídico / DPO |
| 2.2 | **Transferência internacional**: confirmar onde o Brevo trata e armazena os dados e quais suboperadores usa **(confirmar)**; amparar a transferência em um mecanismo da LGPD (art. 33), por exemplo as cláusulas-padrão aprovadas pela ANPD **(confirmar com o DPO qual se aplica)**. | Jurídico / DPO |
| 2.3 | **Base legal**: definir a base para os avisos (em geral execução das atividades institucionais ou legítimo interesse, a DPO decide) e registrar. | DPO |
| 2.4 | **Retenção no Brevo**: descobrir por quanto tempo o Brevo guarda o conteúdo e o registro dos e-mails transacionais **(confirmar)** e, se possível, reduzir ao mínimo na conta. | TI / DPO |
| 2.5 | **Aviso interno à equipe**: informar, na entrada no sistema ou em comunicado, que o sistema envia lembretes e avisos por e-mail, o que eles contêm e como desligar (Conta › "Receber lembretes e avisos por e-mail"). | Direção Acadêmica |

## 3. O texto digitado vai no e-mail: cuidados que eu recomendo implantar

Decisão tomada em 09/12/2026: comentários, justificativas, pareceres e motivos de bloqueio podem seguir no e-mail. Esse texto é livre e pode, por descuido, conter dado pessoal de estudante. Recomendo:

| # | Recomendação | Esforço |
|---|---|---|
| 3.1 | **Aviso visível** nos campos de comentário, justificativa, parecer e bloqueio: "Este texto também vai por e-mail. Não digite nome, CPF ou dado de estudantes." | pequeno |
| 3.2 | **Interruptor de emergência**: uma chave de configuração que faz os avisos saírem **sem o texto digitado** (só "o que aconteceu" e "o que fazer"), sem precisar mexer em código, para uso se houver incidente. | pequeno |
| 3.3 | **Evidência restrita ou sigilosa**: nunca incluir o parecer no e-mail (hoje o parecer vai a quem enviou a evidência; o título da evidência já nunca vai). | pequeno |
| 3.4 | Manter o que já existe: o texto some da fila do banco logo após o envio; o registro guarda só quem, quando, tipo e resultado; avisos com mais de 24 horas não são enviados; cada pessoa pode desligar. | já feito |

## 4. Pendências de operação (não são LGPD)

| # | Item | Quem |
|---|---|---|
| 4.1 | **Direção de Operações**: falta o e-mail da pessoa para o convite. | Direção Acadêmica |
| 4.2 | **13 cartões executados pela própria Direção Acadêmica** (12 com aprovador Direção Geral, 1 com PI): a regra de que quem executa uma entrega crítica não a aprova impede a conclusão pela mesma conta. Opções: (a) designar a Direção de Operações ou outra pessoa como aprovadora desses 13; (b) trocar o executor desses cartões; (c) desligar a regra de segregação em Administração, aceitando o risco. | Direção Acadêmica |
| 4.3 | **Plano do Supabase**: projetos do plano gratuito são pausados por inatividade, o que pararia os avisos; avaliar o plano pago antes da visita. | Direção Acadêmica |
| 4.4 | **Chave da IA** (Anthropic): ainda não gravada; o assistente segue desligado. Estimativa de custo: cerca de US$ 27 por mês no modelo maior e US$ 0,70 no menor. | Direção Acadêmica |

## Como aprovar

Responda com os números aprovados (por exemplo "aprovo 1.1 a 1.6, 2.5, 3.1 a 3.3, 4.2 opção (a)"). Os itens 3.x eu implanto; os demais ficam com quem está indicado, e eu preparo o texto do pedido a TI e ao Jurídico se quiser.
