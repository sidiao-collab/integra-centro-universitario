# Cópia automática das evidências para o Google Drive

Quando a Direção Acadêmica ou a gestão **aceita** uma evidência, o sistema copia os anexos dela, sozinho, para a pasta do Drive
"RECREDENCIAMENTO - CENTRO UNIVERSITÁRIO", na subpasta de cada indicador vinculado (Eixo 1 a 5 → `código - título`).

## Regras
- **Só depois de aceita.** Enviada ou devolvida não vai para o Drive.
- **Sigilosa nunca é copiada.** Interna e restrita são copiadas (a pasta é da comissão). O sistema registra o motivo na fila.
- Evidência sem indicador, ou só com link (sem arquivo), não gera cópia (motivo fica registrado).
- Um anexo ligado a dois indicadores é copiado nas duas pastas.
- O sistema **nunca apaga nem sobrescreve** nada no Drive. Reenvio de evidência devolvida e aceita de novo gera novo arquivo, com a ordem seguinte.
- Falhou? Tenta de novo a cada 5 minutos, até 3 vezes por pedido; depois fica registrado em `drive_fila.erro` (só nome e status do erro).

## Nome do arquivo
`IND-<eixo>.<indicador 2 dígitos>_<ordem 2 dígitos>_<título sem acento>_<AAAA-MM-DD>.<extensão>`
Exemplo: `IND-1.01_03_Relatorio-Institucional_2026-12-09.pdf`. A ordem é um contador por indicador (1, 2, 3…), nunca repete,
então a pasta já aparece na sequência certa. A data é a da decisão de aceite.

## Ativação (uma vez; nada disso foi feito no Supabase real)
1. **SQL:** executar `supabase/migrations/0018_drive.sql` no SQL Editor (idempotente).
2. **Google Cloud:** criar um projeto, ativar a *Google Drive API*, criar credencial *ID do cliente OAuth* tipo "App para computador".
   Na tela de consentimento, usuário de teste = a conta que enxerga a pasta.
3. `node tools/drive-autorizar.mjs <CLIENT_ID> <CLIENT_SECRET>` → autorizar no navegador → copiar o refresh token mostrado.
4. **Secrets** (Supabase › Edge Functions › Secrets): `DRIVE_CLIENT_ID`, `DRIVE_CLIENT_SECRET`, `DRIVE_REFRESH_TOKEN`,
   `DRIVE_PASTA_RAIZ` (= `1zKV3C8-ihZm68neFFXqK_F9xkFx21S5X`) e `CRON_SEGREDO` (o mesmo dos lembretes).
5. Publicar a função: `npx.cmd supabase functions deploy drive --no-verify-jwt --project-ref wtogysiswstcvvnfkqzx`.
6. **SQL:** executar `supabase/drive_agendar.sql` (agenda a cada 5 min; reaproveita os segredos do Vault dos lembretes).
7. Teste: aceitar uma evidência de teste com anexo e indicador; em até 5 minutos o arquivo aparece na pasta do indicador.

Sem os secrets a função responde 503 e a fila apenas acumula; ao ativar, ela se esvazia. Contas de serviço não servem: pastas
do Drive pessoal não têm cota para elas.

## Limites conhecidos
- Anexos acima de 25 MB não são copiados (erro `AnexoGrandeDemais`).
- A coluna "Arquivos recebidos" do checklist dos avaliadores é preenchida à mão; `drive_contagem()` já devolve a contagem por indicador para automatizar depois.
- Não exercitado contra o Drive real: testes cobrem nomes, regras do banco e o núcleo com Drive falso.
