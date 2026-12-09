# Selo de integridade das evidências (migração 0019)

**O que é.** Quando a Direção Acadêmica, o administrador ou o gestor ACEITA uma evidência com anexo em PDF, o navegador de quem aceita lê o arquivo guardado, calcula o SHA-256 e o servidor grava o selo (`selos`): hash, id da evidência, indicadores, cargo de quem selou e data. O selo não se altera nem se apaga.

**O que prova.** Que o PDF que está na pasta de evidências é byte a byte o que foi aceito. **Não é assinatura digital com validade jurídica.** A assinatura qualificada (gov.br ou ICP-Brasil) é feita pelo responsável (Procurador ou Direção Geral) no PDF final, antes do envio; o PDF assinado é o que sobe como anexo e o que recebe o selo. Quem confere a assinatura usa validar.iti.gov.br.

**Como confere quem avalia.** Abrir `verificar.html` (público, sem login), escolher o PDF. O navegador calcula o hash localmente (o arquivo não sai do aparelho) e pergunta ao servidor só por ele. Resposta: "íntegro e selado" (com id da evidência, indicador, data e cargo) ou "não há selo". Por ser hash de 256 bits, a pergunta não permite listar nem adivinhar nada. A resposta nunca traz título, conteúdo nem nome de pessoa.

**Regras (também no servidor, 0019).**
- Só admin, gestor e validador selam. Quem enviou a evidência não a sela (o administrador pode).
- Só evidência aceita. Evidência **sigilosa não recebe selo.**
- Só anexos PDF da própria evidência; hash inválido ou caminho alheio são ignorados.
- Se o selo falhar no aceite, o aceite vale e aparece o aviso; o botão "Selar os PDFs" na evidência refaz.

**Fluxo recomendado para as minutas geradas a partir do PDI.**
1. O setor preenche os "[preencher]" e gera o PDF final (uma vez; não regerar depois, pois os bytes mudam).
2. O responsável assina no gov.br ou ICP-Brasil.
3. O setor anexa o PDF assinado à tarefa e envia para aprovação.
4. A Direção Acadêmica confere e aceita: a evidência fica "aceita", o selo é gravado e (com a 0018 aplicada) o PDF vai para a pasta do indicador no Drive.
5. O checklist sobe sozinho: o indicador ganha o ponto de "evidência aceita" (`js/logic/checklist.js`). A nota do indicador continua sendo decisão da avaliação.

**Antes de valer.** Executar `supabase/migrations/0019_selos.sql` no SQL Editor do Supabase (idempotente) e publicar o site. Sem isso, o aceite continua funcionando, mas o selo avisa que não foi gravado e `verificar.html` não encontra nada.

**Não exercitado no Supabase real:** leitura do anexo para o hash (Storage) e a chamada pública `verificar_selo`; testados só em PGlite (SQL 25) e na lógica (`tests/selo.test.mjs`).
