// Simulação interna do Conceito Institucional e relatório de cobertura do catálogo.
// Nenhuma tarefa concluída concede pontos: só notas atribuídas por avaliador interno entram no cálculo.

const r2 = x => Math.round((x + Number.EPSILON) * 100) / 100;
export const fmt2 = x => (x === null || x === undefined ? '—' : x.toFixed(2).replace('.', ','));

/** NSA só é excluído do cálculo com fundamento da rubrica E validação registrada. */
export function nsaValido(estado, item) {
  const a = estado?.aplicabilidade;
  return !!(item.condicao && a && a.status === 'nsa' && a.fundamento && a.fundamento.trim() && a.validadoPor);
}

/**
 * @param catalogo  indicadores da versão
 * @param estados   estado por indicador (nota, aplicabilidade)
 * @param versao    { pesos, eixos, conversaoFaixa }
 * @param hipoteses { codigo: nota } — cenário hipotético; não altera a avaliação registrada
 */
export function simular(catalogo, estados, versao, hipoteses = null) {
  const porId = new Map(estados.map(e => [e.id, e]));
  const eixos = {}, memoria = [], efeitos = [];
  let completo = true, definido = true, soma = 0, somaMin = 0, somaMax = 0;
  for (const ex of Object.keys(versao.pesos).map(Number)) {
    const itens = catalogo.filter(i => i.eixo === ex);
    const peso = versao.pesos[ex];
    let n = 0, s = 0, sMin = 0, sMax = 0; const semNota = [], nsa = [], aConfirmar = [];
    for (const it of itens) {
      const e = porId.get(it.codigo);
      if (nsaValido(e, it)) { nsa.push(it.codigo); continue; }
      if (e?.aplicabilidade?.status === 'a_confirmar' || (e?.aplicabilidade?.status === 'nsa')) aConfirmar.push(it.codigo);
      n++;
      const nota = hipoteses && hipoteses[it.codigo] != null ? hipoteses[it.codigo] : e?.nota;
      if (Number.isInteger(nota) && nota >= 1 && nota <= 5) { s += nota; sMin += nota; sMax += nota; } else { semNota.push(it.codigo); sMin += 1; sMax += 5; }
    }
    const avaliados = n - semNota.length;
    const media = n > 0 && semNota.length === 0 ? s / n : null;
    eixos[ex] = { eixo: ex, nome: versao.eixos[ex], peso, total: itens.length, aplicaveis: n, avaliados, faltam: semNota.length, semNota, nsa, aConfirmar, media, min: n ? sMin / n : null, max: n ? sMax / n : null };
    if (n === 0) { definido = false; completo = false; memoria.push(`Eixo ${ex}: nenhum indicador aplicável — média indefinida (pendência metodológica: redistribuição de peso sem fonte).`); continue; }
    if (media === null) { completo = false; memoria.push(`Eixo ${ex}: ${avaliados}/${n} avaliados; faltam ${semNota.join(', ')}.`); }
    else { soma += peso * media; memoria.push(`Eixo ${ex}: média ${fmt2(r2(media))} × peso ${peso}% = ${fmt2(r2((peso * media) / 100))}`); }
    somaMin += peso * (sMin / n); somaMax += peso * (sMax / n);
    for (const it of itens) {
      if (nsa.includes(it.codigo)) continue;
      const e = porId.get(it.codigo); const nota = hipoteses && hipoteses[it.codigo] != null ? hipoteses[it.codigo] : e?.nota;
      const base = Number.isInteger(nota) ? nota : null;
      if (base === 5) continue;
      efeitos.push({ codigo: it.codigo, titulo: it.titulo, eixo: ex, nota: base, ganhoMax: r2(((peso / 100) * (5 - (base ?? 1))) / n), semNota: base === null });
    }
  }
  const total = catalogo.length - Object.values(eixos).reduce((a, e) => a + e.nsa.length, 0);
  const avaliados = Object.values(eixos).reduce((a, e) => a + e.avaliados, 0);
  const ciContinuo = completo ? r2(soma / 100) : null;
  if (ciContinuo !== null) memoria.push(`CI contínuo interno = soma das parcelas = ${fmt2(ciContinuo)}`);
  const intervalo = definido && !completo ? { conservador: r2(somaMin / 100), otimista: r2(somaMax / 100) } : null;
  let faixa = null, pendenciaFaixa = null;
  if (typeof versao.conversaoFaixa === 'function' && ciContinuo !== null) faixa = versao.conversaoFaixa(ciContinuo);
  else pendenciaFaixa = 'Conversão em faixa sem regra confirmada em fonte: exibido apenas o valor contínuo.';
  efeitos.sort((a, b) => b.ganhoMax - a.ganhoMax || a.codigo.localeCompare(b.codigo, 'pt', { numeric: true }));
  return { eixos, ciContinuo, intervalo, faixa, pendenciaFaixa, completo, definido, memoria, efeitos, cobertura: { avaliados, aplicaveis: total }, hipotetico: !!hipoteses };
}

/** Cobertura das evidências aceitas: indicadores aplicáveis com ao menos uma evidência validada vinculada. */
export function coberturaEvidencias(catalogo, estados, evidencias) {
  const porId = new Map(estados.map(e => [e.id, e]));
  const aceitas = evidencias.filter(e => e.situacao === 'aceita');
  let aplic = 0, cobertos = 0; const sem = [];
  for (const it of catalogo) {
    if (nsaValido(porId.get(it.codigo), it)) continue;
    aplic++;
    if (aceitas.some(e => (e.indicadores || []).includes(it.codigo))) cobertos++; else sem.push(it.codigo);
  }
  return { aplicaveis: aplic, cobertos, sem };
}

/** Relatório de cobertura do catálogo (teste de aceite 1). */
export function relatorioCobertura(catalogo, estados, cartoes, versao) {
  const cont = {}, dup = [];
  catalogo.forEach(i => { cont[i.codigo] = (cont[i.codigo] || 0) + 1; });
  Object.entries(cont).forEach(([c, n]) => { if (n > 1) dup.push(c); });
  const faltantes = [], porEixo = {};
  for (const [ex, esperado] of Object.entries(versao.esperadoPorEixo)) {
    const cods = new Set(catalogo.filter(i => i.eixo === Number(ex)).map(i => i.codigo));
    for (let k = 1; k <= esperado; k++) if (!cods.has(`${ex}.${k}`)) faltantes.push(`${ex}.${k}`);
    porEixo[ex] = { esperado, encontrado: cods.size };
  }
  const porId = new Map(estados.map(e => [e.id, e]));
  const ativos = cartoes.filter(c => !c.arquivado);
  const semAcao = catalogo.filter(i => !ativos.some(c => (c.indicadores || []).includes(i.codigo))).map(i => i.codigo);
  const semFonte = catalogo.filter(i => !i.versao || !i.pagina).map(i => i.codigo);
  const semAprovador = catalogo.filter(i => !porId.get(i.codigo)?.aprovador).map(i => i.codigo);
  const nsaJustificados = catalogo.filter(i => nsaValido(porId.get(i.codigo), i)).map(i => i.codigo);
  const nsaPendentes = catalogo.filter(i => { const a = porId.get(i.codigo)?.aplicabilidade; return a && (a.status === 'a_confirmar' || (a.status === 'nsa' && !nsaValido(porId.get(i.codigo), i))); }).map(i => i.codigo);
  const esperadoTotal = Object.values(versao.esperadoPorEixo).reduce((a, b) => a + b, 0);
  return { total: Object.keys(cont).length, esperadoTotal, porEixo, faltantes, duplicados: dup, semAcao, semFonte, semAprovador, nsaJustificados, nsaPendentes, integro: !faltantes.length && !dup.length && Object.keys(cont).length === esperadoTotal };
}
