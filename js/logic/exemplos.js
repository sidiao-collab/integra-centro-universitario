// Exemplos do que costuma servir como evidência em cada tarefa e modelo de documento para preencher.
// São SUGESTÕES de apoio redigidas para este projeto; o que decide a aprovação é o critério de aceite da tarefa.

const POR_TIPO = {
  planilha: ['Link ou pasta da planilha geral, com a aba preenchida', 'Relatório do sistema de origem usado na conferência (acadêmico, pessoal, financeiro)', 'Captura de tela do quadro-resumo da aba, sem nomes'],
  curso_regulatorio: ['Extrato do e-MEC do curso, com a data da consulta', 'Portaria de autorização, reconhecimento ou renovação (publicação no D.O.U.)', 'Relatório da última avaliação in loco do curso'],
  curso_academico: ['PPC vigente e ata de aprovação', 'Atas do NDE e do colegiado do período', 'Escalas, convênios e relatórios de estágio ou prática, em dados agregados', 'Relatório de ações tomadas a partir da autoavaliação do curso'],
  requisito: ['Ato normativo, portaria ou resolução que comprova o requisito', 'Extrato do e-MEC, com a data da consulta', 'Quadro-resumo com totais (sem nomes) e a fonte dos dados'],
  pendencia: ['Extrato ou protocolo do sistema oficial, com data', 'Ofício ou e-mail institucional com a resposta', 'Parecer do setor responsável'],
  indicador: ['Documento institucional que descreve a política ou a prática (regulamento, plano, resolução)', 'Registros de que ela acontece (relatórios, atas, séries com totais)', 'Resultado ou melhoria gerada (comparativo, devolutiva, ação decorrente)'],
  geral: ['Relatório ou plano aprovado, com data e cargo do responsável', 'Ata de reunião que registra a decisão', 'Quadro comparativo ou série histórica em planilha', 'Fotos ou capturas de tela que mostrem o funcionamento'],
};
const frase = t => { const x = t.trim().replace(/\.$/, ''); return x ? x[0].toUpperCase() + x.slice(1) : ''; };

/** { itens, doCatalogo } — primeiro o que o catálogo do indicador pede; depois sugestões pelo tipo da tarefa. */
export function exemplosDe(cartao, catalogo = []) {
  const doCat = [];
  for (const cod of cartao.indicadores || []) { const i = catalogo.find(k => k.codigo === cod); if (i?.provaEsperada) i.provaEsperada.split(/[;,]/).map(frase).filter(Boolean).forEach(x => doCat.push(x)); }
  const tipo = POR_TIPO[cartao.tipo] || POR_TIPO.geral;
  const itens = [...new Set([...doCat.slice(0, 6), ...tipo])].slice(0, 8);
  return { itens, doCatalogo: doCat.length > 0 };
}
export const NAO_SERVE = 'Não envie listas com nome e CPF, prontuários, processos do NPJ, dados individuais de estudantes ou folha de pagamento: informe só o local onde estão e os totais.';

const e = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** Modelo de documento (abre no Word, no Google Docs e no LibreOffice) já com os dados da tarefa. */
export function modeloDocumento(cartao, { cargoExecutor = '', cargoAprovador = '', catalogo = [] } = {}) {
  const ex = exemplosDe(cartao, catalogo), linha = (r, v = '') => `<tr><th style="text-align:left;width:32%;background:#e9edf7;padding:6px;border:1px solid #b9c3df">${e(r)}</th><td style="padding:6px;border:1px solid #b9c3df">${e(v) || '&nbsp;'}</td></tr>`;
  const sec = (t, dica) => `<h2 style="color:#011753;font-size:13pt;margin:16pt 0 4pt">${e(t)}</h2><p style="color:#5a6478;font-size:9pt;margin:0 0 6pt">${e(dica)}</p><p>&nbsp;</p><p>&nbsp;</p>`;
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Relatório de evidência ${e(cartao.id)}</title></head><body style="font-family:Calibri,Arial,sans-serif;font-size:11pt;color:#1b2233">
<p style="color:#011753;font-size:9pt;letter-spacing:1px;margin:0">FACULDADE INTEGRA · PREPARAÇÃO PARA CENTRO UNIVERSITÁRIO</p>
<h1 style="color:#011753;font-size:18pt;margin:4pt 0 10pt">Relatório de evidência</h1>
<table style="border-collapse:collapse;width:100%">${linha('Tarefa', `${cartao.id} · ${cartao.titulo}`)}${linha('Entrega pedida', cartao.produto)}${linha('Critério de aceite', cartao.aceite)}${linha('Indicadores / requisitos', [...(cartao.indicadores || []), ...(cartao.requisitos || [])].join(', '))}${linha('Setor responsável (cargo)', cargoExecutor)}${linha('Quem aprova (cargo)', cargoAprovador)}${linha('Período a que se refere')}${linha('Data de elaboração')}</table>
${sec('1. O que este documento comprova', 'Em duas ou três frases: qual prática, política ou resultado fica demonstrado.')}
${sec('2. Como funciona na prática', 'Descreva o processo: quem faz, com que frequência, com base em qual norma interna.')}
${sec('3. Dados e resultados', 'Use totais, percentuais e séries por semestre. Não inclua nomes, CPF nem dados individuais.')}
${sec('4. Documentos de apoio', 'Liste os documentos anexados ou onde estão guardados (pasta ou link).')}
${sec('5. Melhorias realizadas ou previstas', 'O que mudou a partir da avaliação ou do acompanhamento; próximos passos, com responsável e prazo.')}
<h2 style="color:#011753;font-size:13pt;margin:16pt 0 4pt">Exemplos do que pode acompanhar este relatório</h2><ul>${ex.itens.map(x => `<li>${e(x)}</li>`).join('')}</ul>
<p style="color:#7a4f00;font-size:9pt">${e(NAO_SERVE)}</p></body></html>`;
}
