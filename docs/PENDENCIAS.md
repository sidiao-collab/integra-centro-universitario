# O que depende da instituição

Cada item já existe como cartão no Kanban (filtro **Tipo › Depende da instituição**) e aparece em
**Fontes e administração › Dependências**.

| # | Pendência | Responsável sugerido | Valida | Onde preencher | Cartão |
|---|---|---|---|---|---|
| 1 | Extrato atualizado do e-MEC (mantida, cursos, polos, CI do último ciclo) | PI, com Secretaria Acadêmica | Direção Geral | **Cursos › Conferência regulatória** de cada curso; **Elegibilidade › Registrar verificação** (R01, R02, R05) | `PEN-EMEC` |
| 2 | Número do processo, fase, formulário e prazos reais — ou confirmação de que é novo pedido | PI | Direção Geral | **Agenda e visita › Situação do processo e marcos** | `PEN-NUMEROS`, `PRI-ENQUADRAMENTO` |
| 3 | Documentos privados (PDI autenticado em PDF, Regimento, relatórios da CPA e de visitas, PPCs, convênios, certidões, laudos) | Secretaria, Jurídico, Mantenedora/Financeiro | PI | **Evidências › Enviar evidência**, sempre como referência a repositório privado, com validade quando houver | cartões `REQ-R..` |
| 4 | Designações por cargo e portarias; convite das contas | Coordenação Acadêmica | Direção Geral | **Fontes e administração › Perfis** | `PEN-DESIGNACOES` |
| 5 | Manual de marca: confirmar o azul `#011753` (medido no logotipo do PDI), a tipografia e fornecer o logotipo em vetor | Comunicação | Direção Geral | `assets/` e `css/marca.css` | `PEN-MARCA` |
| 6 | Serviço multiusuário (projeto Supabase, migrações, primeiro administrador, publicação) | TI | Direção Administrativo-Financeira | `js/config.js`; README, seções 5 e 6 | `PEN-SERVICO` |
| 7 | Textos oficiais não abertos na consulta de 02/12/2026 (Res. CNE/CES nº 1/2010; PN nº 20 e nº 23/2017; anexo e retificações da Portaria MEC nº 224; IAIE no endereço do Inep; Decreto nº 12.456/2025; Portarias nº 378 e nº 381/2025) | PI | Jurídico | **Fontes e administração › Fontes › Atualizar consulta** | `PEN-FONTES` |
| 8 | Censo docente conciliado (contrato, regime, titulação, Censo) na data-base | Gestão de Pessoas | PI | **Elegibilidade › Corpo docente › Lançar / validar censo docente** | `PRI-TITULACAO`, `FRT-4A` |
| 9 | Ofertas em verificação: polo UNIFASAM, Biomedicina, Fisioterapia, Gestão da Qualidade, Técnico em Saúde Bucal | PI, com Secretaria | Direção Acadêmica | **Cursos › Conferência regulatória** (campo Ofertante) | `PEN-UNIFASAM`, `PEN-TSB` |
| 10 | Mestrado em Educação em parceria: convênio, instituição tituladora, registros CAPES/Sucupira | PI | Direção Acadêmica | **Eixos e indicadores › 3.3 › Aplicabilidade / NSA** | `PEN-MESTRADO` |
| 11 | Versão do instrumento aplicável ao processo e conferência das sínteses com o PDF oficial | PI | — | **Fontes e administração › Cobertura do catálogo › Registrar versão aplicável** | `PRI-ENQUADRAMENTO` |

## Divergências já registradas para decisão

- **Corpo docente no PDI**: "130 docentes, 60% mestres e doutores" em um trecho e "101 professores, 62%" em outro.
  Nenhum foi lançado como dado.
- **Lista de cursos**: o portal divulga 12 cursos de graduação e 2 EaD; a FAQ da mesma página fala em "seis cursos"
  e cita Gestão da Qualidade; o texto do PDI lista 11 cursos presenciais, sem Medicina.
- **Penalidades e supervisão**: 2 anos no Decreto nº 9.235/2017 (art. 16, VII) e 5 anos na Res. CNE/CES nº 1/2010
  com a redação de 2017 (art. 3º, IX), além do histórico de supervisão com ênfase em 3 anos (art. 5º, § 1º).
  O sistema mantém R08 e R09 como verificações separadas, para análise do Jurídico.
- **Sede compartilhada**: o § 6º do art. 20 do Decreto (incluído em 2025) veda compartilhar a sede com outra IES;
  a atuação como polo de outra instituição no mesmo endereço pede interpretação expressa (R17).
- **Portaria MEC nº 224**: reproduções divergem quanto ao ano da assinatura (2025 × 2026); o DOU é de 02/03/2026.
  A janela de 2026 informada para o recredenciamento único (25/05 a 25/09/2026) está encerrada na data-base;
  nenhum calendário de 2027 foi localizado e nenhuma data de 2027 foi presumida.
- **Paginação do PDI**: o arquivo recebido é DOCX; as páginas citadas vêm do sumário (Quadro 61 na p. 224 pelo
  índice; o briefing indica p. 225). Conferir na versão PDF autenticada.
