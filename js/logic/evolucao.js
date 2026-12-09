// Dados do painel de evolução: o que mudou ao longo do tempo e a situação de hoje por eixo, curso e cargo.
// Só usa datas que o próprio sistema gravou (conclusão da tarefa, aceite da evidência, avaliação do indicador).
// Nada é estimado nem projetado: item sem data aparece em "sem data registrada", não some nem é inventado.
import { simular } from './simulacao.js';
import { vencido } from './recesso.js';
import { FASES } from './fluxo.js';

const DIA = 86400000;
const valida = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}/.test(d);
const ms = iso => Date.parse(iso.slice(0, 10) + 'T00:00:00Z');

/** Segunda-feira da semana de uma data ISO (AAAA-MM-DD). */
export function inicioSemana(iso) { const k = (new Date(ms(iso)).getUTCDay() + 6) % 7; return new Date(ms(iso) - k * DIA).toISOString().slice(0, 10); }

/**
 * Séries semanais acumuladas. grupos: [{ id, nome, datas: [ISO|undefined], itens }]; "itens" é quantos existem, com ou sem data.
 * Devolve as semanas (segundas-feiras, até `max`) e, por série, os novos da semana, o acumulado e quantos não têm data.
 */
export function serieSemanal(grupos, hoje, max = 26) {
  const prep = grupos.map(g => ({ ...g, ok: (g.datas || []).filter(valida).map(d => d.slice(0, 10)).filter(d => d <= hoje) }));
  const todas = prep.flatMap(g => g.ok);
  const vazio = prep.map(g => ({ id: g.id, nome: g.nome, novos: [], acumulado: [], total: g.ok.length, semData: Math.max(0, (g.itens ?? g.ok.length) - g.ok.length) }));
  if (!todas.length) return { semanas: [], series: vazio };
  const fim = ms(inicioSemana(hoje)), ini = ms(inicioSemana(todas.reduce((a, b) => (a < b ? a : b))));
  const semanas = []; for (let t = ini; t <= fim; t += 7 * DIA) semanas.push(new Date(t).toISOString().slice(0, 10));
  const recorte = semanas.slice(-max);
  const series = prep.map(g => {
    const w = g.ok.map(inicioSemana); let acc = w.filter(x => x < recorte[0]).length;
    const novos = recorte.map(s => w.filter(x => x === s).length), acumulado = novos.map(n => (acc += n));
    return { id: g.id, nome: g.nome, novos, acumulado, total: g.ok.length, semData: Math.max(0, (g.itens ?? g.ok.length) - g.ok.length) };
  });
  return { semanas: recorte, series };
}

const media = l => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);

/** e = estadoDe(store). Tudo o que o painel de evolução mostra. */
export function montarEvolucao(e, catalogo, versao, hoje) {
  const cart = e.cartoes.filter(c => !c.arquivado), aceitas = e.evidencias.filter(x => x.situacao === 'aceita');
  const concl = cart.filter(c => c.fase === 'concluido'), avaliados = e.indicadores.filter(i => Number.isInteger(i.nota));
  const vencida = c => c.fase !== 'concluido' && (vencido(c.prazoInterno, hoje) || vencido(c.prazoOficial, hoje));

  const serie = serieSemanal([
    { id: 'tarefas', nome: 'Tarefas concluídas', datas: concl.map(c => c.concluidoEm), itens: concl.length },
    { id: 'evidencias', nome: 'Evidências aceitas', datas: aceitas.map(x => x.parecer?.em), itens: aceitas.length },
    { id: 'indicadores', nome: 'Indicadores avaliados', datas: avaliados.map(i => i.avaliadoEm), itens: avaliados.length },
  ], hoje);

  const sim = simular(catalogo, e.indicadores, versao), est = new Map(e.indicadores.map(i => [i.id, i])), comEv = new Set(aceitas.flatMap(x => x.indicadores || []));
  const eixos = Object.values(sim.eixos).map(x => {
    const itens = catalogo.filter(i => i.eixo === x.eixo && !x.nsa.includes(i.codigo));
    return { eixo: x.eixo, nome: x.nome, peso: x.peso, aplicaveis: x.aplicaveis, avaliados: x.avaliados, faltam: x.faltam,
      notaMedia: media(itens.map(i => est.get(i.codigo)?.nota).filter(Number.isInteger)), comEvidencia: itens.filter(i => comEv.has(i.codigo)).length };
  });

  const cursos = e.cursos.map(c => {
    const t = cart.filter(k => (k.cursos || []).includes(c.id)), ok = t.filter(k => k.fase === 'concluido').length;
    return { id: c.id, nome: c.nome, tarefas: t.length, concluidas: ok, emValidacao: t.filter(k => k.fase === 'validacao').length, evidencias: aceitas.filter(x => (x.cursos || []).includes(c.id)).length, pct: t.length ? Math.floor((ok / t.length) * 100 + 1e-9) : 0 };
  }).filter(c => c.tarefas || c.evidencias);

  const porCargo = new Map();
  for (const c of cart) {
    const r = porCargo.get(c.executor) || { id: c.executor, abertas: 0, vencidas: 0, emValidacao: 0, concluidas: 0 };
    if (c.fase === 'concluido') r.concluidas++; else { r.abertas++; if (c.fase === 'validacao') r.emValidacao++; if (vencida(c)) r.vencidas++; }
    porCargo.set(c.executor, r);
  }
  const cargos = [...porCargo.values()].sort((a, b) => b.vencidas - a.vencidas || b.abertas - a.abertas || String(a.id).localeCompare(String(b.id)));

  return {
    etapas: FASES.map(([id, rotulo]) => ({ id, rotulo, n: cart.filter(c => c.fase === id).length })), totalTarefas: cart.length,
    serie, eixos, cursos, cargos,
    resumo: { concluidas: concl.length, tarefas: cart.length, evidenciasAceitas: aceitas.length, evidencias: e.evidencias.length,
      avaliados: sim.cobertura.avaliados, aplicaveis: sim.cobertura.aplicaveis, ci: sim.ciContinuo, intervalo: sim.intervalo },
  };
}
