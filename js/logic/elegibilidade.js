// Regras de elegibilidade calculáveis: frações do corpo docente e contagem dos oito cursos.
// Funções puras, sem acesso a DOM ou armazenamento (testadas em tests/).

const inteiro = n => Number.isInteger(n) && n >= 0;

/** Mínimo de pessoas para atingir num/den de `total` (arredonda para cima só o mínimo). */
export function minimoPessoas(total, num, den) {
  if (!inteiro(total) || total === 0) return null;
  return Math.floor((total * num + den - 1) / den); // teto por aritmética inteira
}

/** qtd/total >= num/den, por comparação inteira exata. null quando o denominador é inválido. */
export function atendeFracao(qtd, total, num, den) {
  if (!inteiro(total) || total === 0 || !inteiro(qtd) || qtd > total) return null;
  return qtd * den >= total * num;
}

/** Faixa do indicador 4.1 (IAIE 2017): <25% → 1; ≥25% → 2; ≥40% → 3; ≥60% → 4; ≥80% → 5. */
export function faixa41(titulados, total, cortes = [25, 40, 60, 80]) {
  if (atendeFracao(titulados, total, 0, 1) === null) return null;
  let f = 1;
  cortes.forEach((c, i) => { if (titulados * 100 >= total * c) f = i + 2; });
  return f;
}

function regua(qtd, total, num, den) {
  const atende = atendeFracao(qtd, total, num, den);
  if (atende === null) return { atende: null, minimo: null, falta: null };
  const minimo = minimoPessoas(total, num, den);
  return { atende, minimo, falta: Math.max(0, minimo - qtd) };
}

/** Analisa o censo docente. Só produz números quando o denominador está validado. */
export function analisarDocentes(d) {
  const motivos = [];
  if (!d || !inteiro(d.total)) motivos.push('Número de docentes únicos não informado.');
  else if (d.total === 0) motivos.push('Denominador zero: não há docentes únicos lançados.');
  if (d && inteiro(d.total) && d.total > 0) {
    if (!inteiro(d.tempoIntegral)) motivos.push('Docentes em tempo integral não informados.');
    else if (d.tempoIntegral > d.total) motivos.push('Tempo integral maior que o total de docentes.');
    if (!inteiro(d.titulados)) motivos.push('Mestres e doutores não informados.');
    else if (d.titulados > d.total) motivos.push('Titulados em número maior que o total de docentes.');
  }
  const calculavel = motivos.length === 0;
  const validado = calculavel && d.validado === true;
  if (calculavel && !validado) motivos.push('Denominador ainda não validado por Gestão de Pessoas e PI: resultado provisório, déficit em pessoas oculto.');
  const vazio = { atende: null, minimo: null, falta: null };
  const r = (q, n, dd) => (calculavel ? regua(q, d.total, n, dd) : vazio);
  return {
    calculavel, validado, motivos,
    tempoIntegral: r(d?.tempoIntegral, 1, 5),      // mínimo legal: 1/5
    titulados: r(d?.titulados, 1, 3),              // mínimo legal: 1/3
    metaPdi70: r(d?.titulados, 70, 100),           // meta interna do PDI
    nivel5_41: r(d?.titulados, 80, 100),           // descritor avaliativo (IAIE 2017, 4.1)
    faixa41: calculavel ? faixa41(d.titulados, d.total) : null,
    percentualTitulados: calculavel ? Math.round((d.titulados * 10000) / d.total) / 100 : null,
    percentualTI: calculavel ? Math.round((d.tempoIntegral * 10000) / d.total) / 100 : null,
  };
}

export const ROTULO_OFERTANTE = {
  propria: 'Oferta própria', polo_outra_ies: 'Polo de outra IES', parceria: 'Parceria', em_verificacao: 'Vínculo em verificação',
};

/**
 * Conta as graduações próprias reconhecidas com avaliação in loco satisfatória.
 * Cada curso excluído recebe o motivo individual. "Divulgado" não influi: só campos verificados contam.
 */
export function contarOito(cursos, { conceitoSatisfatorio = 3, minimo = 8 } = {}) {
  const validos = [], excluidos = [], vistos = new Map();
  for (const c of cursos) {
    const m = [];
    if (c.nivel !== 'graduacao') m.push('Não é graduação (curso técnico, de idiomas ou de pós-graduação).');
    if (c.ofertante === 'polo_outra_ies') m.push('Oferta de outra IES (a Integra atua como polo).');
    else if (c.ofertante === 'parceria') m.push('Oferta em parceria: titularidade não é da Integra.');
    else if (c.ofertante !== 'propria') m.push('Ofertante não confirmada.');
    const ato = c.ato || {};
    if (ato.tipo === 'autorizacao') m.push('Curso apenas autorizado (sem reconhecimento).');
    else if (!['reconhecimento', 'renovacao'].includes(ato.tipo)) m.push('Ato de reconhecimento não identificado.');
    else if (!ato.verificado) m.push('Ato de reconhecimento não verificado no e-MEC.');
    const av = c.avaliacao || {};
    if (av.tipo === 'dispensa' || av.tipo === 'ambiguo') {
      const ax = c.analiseExpressa;
      if (!(ax && ax.fundamento && ax.validadaPor)) m.push('Dispensa de visita ou registro ambíguo: exige análise expressa com fundamento antes de contar.');
    } else if (av.tipo === 'in_loco') {
      if (!(Number.isInteger(av.conceito) && av.conceito >= conceitoSatisfatorio)) m.push('Conceito da avaliação in loco não satisfatório ou não informado.');
      if (!av.verificada) m.push('Relatório da avaliação in loco não verificado.');
    } else m.push('Avaliação externa in loco não identificada.');
    if (c.mesmoCursoQue) m.push(`Segundo registro do mesmo curso (${c.mesmoCursoQue}): oferta/polo, reedição de portaria ou mudança de denominação.`);
    else if (c.codigoEmec && vistos.has(c.codigoEmec)) m.push(`Código e-MEC repetido (já contado em ${vistos.get(c.codigoEmec)}).`);
    if (!c.homologado) m.push('Aguardando homologação do PI.');
    if (m.length) excluidos.push({ id: c.id, nome: c.nome, motivos: m });
    else { validos.push({ id: c.id, nome: c.nome }); if (c.codigoEmec) vistos.set(c.codigoEmec, c.nome); }
  }
  return { validos, excluidos, total: validos.length, minimo, atende: validos.length >= minimo };
}

export const STATUS_REQ = {
  a_verificar: { rotulo: 'A verificar', icone: '?' },
  atende: { rotulo: 'Atende', icone: '✓' },
  nao_atende: { rotulo: 'Não atende', icone: '✕' },
  requer_interpretacao: { rotulo: 'Requer interpretação', icone: '§' },
};

/** Resumo regulatório: separado do conceito simulado. */
export function resumoElegibilidade(requisitos) {
  const cont = { a_verificar: 0, atende: 0, nao_atende: 0, requer_interpretacao: 0 };
  requisitos.forEach(r => { cont[r.status] = (cont[r.status] || 0) + 1; });
  const imp = requisitos.filter(r => r.impeditivo);
  const impedimentos = imp.filter(r => r.status === 'nao_atende');
  const pendentes = imp.filter(r => r.status === 'a_verificar' || r.status === 'requer_interpretacao');
  let situacao = 'apto';
  if (impedimentos.length) situacao = 'impedido'; else if (pendentes.length) situacao = 'nao_confirmado';
  return { cont, impedimentos, pendentes, situacao, total: requisitos.length };
}
