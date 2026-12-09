# Textos prontos: pedido à TI e comunicado à equipe

Rascunhos de 09/12/2026 para revisão. Ajuste nomes e prazos antes de enviar.

---

## 1. Pedido à TI: autenticar o domínio para os e-mails do sistema

**Assunto:** Pedido de configuração de DNS (DKIM, DMARC e código do Brevo) para `faculdadeintegra.edu.br`

Prezados,

O sistema de preparação para Centro Universitário envia lembretes e avisos de fluxo de trabalho por e-mail à equipe, usando o serviço Brevo, com o remetente `diretoria.academica@faculdadeintegra.edu.br`. Os envios já funcionam, mas o domínio ainda não está autenticado. Sem isso, os e-mails podem ir para a pasta de spam ou ser recusados por Gmail e Outlook.

Peço que cadastrem no DNS de `faculdadeintegra.edu.br` os três registros que o Brevo gera para o domínio:

1. **Código do Brevo** (registro TXT de verificação);
2. **DKIM** (assinatura dos e-mails);
3. **DMARC** (política do domínio).

Os valores exatos aparecem no painel do Brevo, em *Domínios* (ou *Remetentes*), depois de adicionar o domínio. A Diretoria Acadêmica, dona da conta no Brevo, vai enviar a vocês os valores, ou pode convidar alguém da TI como usuário do Brevo para copiá-los. Guia oficial do Brevo: https://help.brevo.com/hc/en-us/articles/12163873383186

Pontos de atenção:

- **Se o domínio já tem registro DMARC**, não criem um segundo: só pode haver um por domínio. Nesse caso, ajustem o existente ou me avisem para combinarmos.
- **Se já existe SPF**, não duplicar; o Brevo informa se precisa de alteração.
- **DMARC em duas etapas:** começar em modo de observação (`p=none`), com um endereço da TI para receber os relatórios, e subir para `quarantine` depois de 2 a 4 semanas sem falhas legítimas.
- A propagação do DNS pode levar até 48 horas.

Quando terminarem, avisem. Vamos conferir no Brevo os vistos verdes de DKIM e DMARC e enviar um teste a uma caixa Gmail e uma Outlook para checar a entrega.

Também precisamos saber qual endereço deve receber as respostas aos avisos. Hoje elas chegam na caixa `diretoria.academica@`. Se preferirem, criem um endereço `nao-responda@faculdadeintegra.edu.br` e trocamos o remetente.

Obrigado,
Diretoria Acadêmica

---

## 2. Comunicado à equipe: lembretes e avisos por e-mail

**Assunto:** A partir de agora o sistema avisa por e-mail: o que você vai receber e como desligar

Olá, equipe,

O sistema de preparação para Centro Universitário passa a enviar e-mails para ajudar cada pessoa a saber o que precisa fazer, sem ter de abrir o sistema o tempo todo. O remetente é a Diretoria Acadêmica (`diretoria.academica@faculdadeintegra.edu.br`), e o assunto sempre começa com "Integra CU".

**O que você recebe**

- **Lembrete do dia (dias úteis, por volta das 8h):** só se houver algo que peça a sua atenção, como tarefa vencida, devolvida a você ou esperando a sua aprovação. Vem com o código e o título das suas tarefas.
- **Resumo da semana (segunda-feira):** só para a Direção, a Procuradoria Institucional e quem aprova, com as entregas paradas e os prazos próximos.
- **Aviso a cada movimentação que envolva você:** quando alguém envia uma tarefa para aprovação, aprova, devolve, bloqueia, desbloqueia, comenta ou designa você. O e-mail diz **o que aconteceu** e **o que você precisa fazer agora**. Chega em poucos minutos. Você nunca recebe aviso de algo que você mesmo fez.

**Importante sobre o texto**

Comentários, justificativas e motivos de bloqueio que você escreve no sistema **também vão por e-mail** para quem acompanha a tarefa. Por isso, **não digite nome, CPF, prontuário ou qualquer dado de estudante** nesses campos. O sistema mostra esse lembrete ao lado de cada campo. Para evidências restritas, o e-mail diz apenas que o texto está no sistema.

**Como desligar**

Entre no sistema, abra **Conta** e desmarque **"Receber lembretes e avisos por e-mail"**. Você pode ligar de novo quando quiser. Se um e-mail cair no spam, marque como "não é spam" para os próximos chegarem normalmente.

**Dúvidas ou e-mail estranho**

Fale com a Diretoria Acadêmica. Se algum e-mail parecer suspeito, não clique nos links e avise: os e-mails legítimos têm sempre o botão "Abrir o sistema" que leva ao endereço `sidiao-collab.github.io/integra-centro-universitario`.

Obrigado,
Diretoria Acadêmica
