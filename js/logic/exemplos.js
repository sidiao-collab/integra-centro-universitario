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
