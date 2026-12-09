# Segurança

Este repositório é público de propósito (o site roda no GitHub Pages), mas **não contém segredos nem dados pessoais**: a chave do Supabase em `js/config.js` é a *publicável* (sem login e sem designação ela não lê nem grava nada, por RLS), e as chaves de serviço, de e-mail e de IA ficam só no servidor.

## Como avisar uma falha

Não abra *issue* pública com detalhe de vulnerabilidade. Use **Security › Report a vulnerability** neste repositório (aviso privado do GitHub) ou escreva para a Direção Acadêmica da Faculdade Integra pelos canais institucionais. Dê o passo a passo e o que foi possível ver ou alterar. Não acesse dados de outras pessoas além do necessário para demonstrar o problema.

## O que já é feito

- Todas as regras de permissão rodam no banco (RLS e funções `security definer`), nunca só na tela; ver `supabase/migrations/` e `docs/AUDITORIA-SEGURANCA.md`.
- CSP sem script ou estilo inline; o SDK do Supabase é servido do próprio site (`js/vendor/`), em versão fixa.
- Anexos em bucket privado, com URL assinada de 2 minutos, limite de tamanho e lista de tipos.
- Auditoria de 09/12/2026 e o que ficou pendente: `docs/AUDITORIA-SEGURANCA.md`.
