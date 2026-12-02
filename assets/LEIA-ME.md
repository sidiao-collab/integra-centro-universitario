# Ativos de marca

| Arquivo | Origem | Uso |
|---|---|---|
| `logo-integra.png` | Imagem do cabeçalho do PDI Integra 2026–2030, v1.0, reduzida para 120 px de altura, sem alteração de proporção ou cor | Cabeçalho do sistema e dos relatórios |
| `icone-integra.png` | Recorte do brasão (escudo com oliveira e louros) do mesmo logotipo, sobre fundo branco | Ícone da aba do navegador |

Cor: o azul `#011753` foi **medido no logotipo**. O PDI fala em "azul institucional" sem código, e o manual de marca
não foi fornecido. Confirme o código oficial e ajuste `css/marca.css` se for diferente (cartão `PEN-MARCA`).

Cuidados aplicados: proporção original; respiro em volta do logotipo; logotipo sempre sobre branco, na cor original;
nenhuma cor secundária inventada; nenhum redesenho do brasão. O cabeçalho mantém o texto
"Preparação para Centro Universitário" ao lado da marca e o sistema não apresenta a instituição como centro universitário.

Para trocar por arquivo vetorial (SVG) do setor de Comunicação: salve-o aqui, atualize o `src` em `index.html` e em
`js/views/relatorios.js`, e rode `npm run arquivo-unico`.
