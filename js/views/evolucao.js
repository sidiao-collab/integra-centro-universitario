// Evolução: gráficos e tabelas para apresentar o andamento. Só lê o que o sistema já grava; não projeta resultado.
import { esc, fmtData, hojeISO } from '../ui.js';
import { estadoDe } from '../logic/recomendacoes.js';
import { montarEvolucao } from '../logic/evolucao.js';
import { fmt2 } from '../logic/simulacao.js';
import { checklistDe } from './checklist.js';

export const semFaixa = true;

const pct = (n, t) => (t ? Math.floor((n / t) * 100 + 1e-9) : 0);
/** Linha de barra acessível: rótulo, <progress> e o número escrito (a cor nunca é o único sinal). */
const linha = (rotulo, valor, max, texto, href) => `<li class="grafico-linha"><span class="gl-rotulo">${href ? `<a href="${href}">${esc(rotulo)}</a>` : esc(rotulo)}</span><progress class="prog" max="${max || 1}" value="${valor}" aria-label="${esc(rotulo)}: ${esc(texto)}">${esc(texto)}</progress><span class="gl-valor">${esc(texto)}</span></li>`;

/** Gráfico de linhas acumuladas por semana, em SVG. Cada série tem cor, traço e marcador diferentes, e rótulo direto. */
function linhas(serie) {
  const { semanas, series } = serie, W = 560, H = 250, e = 46, d = 18, t = 16, b = 38, n = semanas.length;
  const topo = Math.max(1, ...series.map(s => s.acumulado[n - 1] || 0)), passo = topo <= 5 ? 1 : topo <= 10 ? 2 : topo <= 50 ? 10 : 50, maxY = Math.ceil(topo / passo) * passo;
  const x = i => e + (n === 1 ? (W - e - d) / 2 : (i * (W - e - d)) / (n - 1)), y = v => H - b - (v / maxY) * (H - b - t);
  const grade = []; for (let v = 0; v <= maxY; v += passo) grade.push(`<line class="g-grade" x1="${e}" x2="${W - d}" y1="${y(v)}" y2="${y(v)}"/><text class="g-txt" x="${e - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`);
  const marca = [0, Math.floor((n - 1) / 2), n - 1].filter((v, i, a) => a.indexOf(v) === i).map(i => `<text class="g-txt" x="${x(i)}" y="${H - b + 18}" text-anchor="${i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}">${fmtData(semanas[i]).slice(0, 5)}</text>`);
  const cam = series.map((s, k) => {
    const pts = s.acumulado.map((v, i) => `${x(i)},${y(v)}`).join(' '), fim = s.acumulado[n - 1] || 0;
    const forma = [`<circle class="g-s${k + 1}" cx="${x(n - 1)}" cy="${y(fim)}" r="5"/>`, `<rect class="g-s${k + 1}" x="${x(n - 1) - 5}" y="${y(fim) - 5}" width="10" height="10"/>`, `<path class="g-s${k + 1}" d="M${x(n - 1)} ${y(fim) - 6} l6 11 h-12 z"/>`][k % 3];
    return `<polyline class="g-linha g-l${k + 1}" fill="none" points="${pts}"/>${forma}`;
  });
  return `<svg class="g-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolução semanal acumulada: ${series.map(s => `${esc(s.nome)} ${s.acumulado[n - 1] || 0}`).join('; ')}">${grade.join('')}${marca.join('')}<line class="g-eixo" x1="${e}" x2="${W - d}" y1="${H - b}" y2="${H - b}"/>${cam.join('')}</svg>
    <ul class="g-legenda">${series.map((s, k) => `<li><svg viewBox="0 0 34 12" aria-hidden="true" class="g-chave"><line class="g-linha g-l${k + 1}" x1="1" x2="33" y1="6" y2="6"/></svg> ${esc(s.nome)}: <strong>${s.acumulado[n - 1] || 0}</strong>${s.semData ? ` <small>(+${s.semData} sem data registrada)</small>` : ''}</li>`).join('')}</ul>`;
}

export function render(app) {
  const s = app.store, hoje = hojeISO(), ev = montarEvolucao(estadoDe(s), app.cat, app.versao, hoje), r = ev.resumo, chk = checklistDe(app), meta = s.cfg('meta') || {};
  const semanas = ev.serie.semanas, comCurva = semanas.length >= 2;
  const tile = (n, rot, sub, href) => `<a class="tile" href="${href}"><strong>${n}</strong><span>${rot}</span>${sub ? `<small>${sub}</small>` : ''}</a>`;
  const tabela = (cab, linhas2, legenda) => `<div class="rolagem" tabindex="0" role="group" aria-label="Tabela: role para os lados"><table class="tabela"><caption class="sr">${esc(legenda)}</caption><thead><tr>${cab.map(c => `<th${c.n ? ' class="num"' : ''}>${esc(c.t)}</th>`).join('')}</tr></thead><tbody>${linhas2.join('')}</tbody></table></div>`;
  const num = (v, cls = '') => `<td class="num${cls}">${v}</td>`;

  const tEixos = tabela([{ t: 'Eixo' }, { t: 'Peso', n: 1 }, { t: 'Aplicáveis', n: 1 }, { t: 'Avaliados', n: 1 }, { t: 'Faltam nota', n: 1 }, { t: 'Com evidência aceita', n: 1 }, { t: 'Nota média', n: 1 }],
    ev.eixos.map(x => `<tr><th scope="row"><a href="${app.link('indicadores', { eixo: x.eixo })}">Eixo ${x.eixo}</a> <span class="meta">${esc(x.nome)}</span></th>${num(x.peso + '%')}${num(x.aplicaveis)}${num(x.avaliados)}${num(x.faltam)}${num(x.comEvidencia)}${num(x.notaMedia === null ? '—' : fmt2(x.notaMedia))}</tr>`), 'Indicadores por eixo');
  const tCursos = ev.cursos.length ? tabela([{ t: 'Curso' }, { t: 'Tarefas', n: 1 }, { t: 'Concluídas', n: 1 }, { t: 'Em validação', n: 1 }, { t: 'Evidências aceitas', n: 1 }, { t: '% concluído', n: 1 }],
    ev.cursos.map(c => `<tr><th scope="row"><a href="${app.link('cursos', { c: c.id })}">${esc(c.nome)}</a></th>${num(c.tarefas)}${num(c.concluidas)}${num(c.emValidacao)}${num(c.evidencias)}${num(c.pct + '%')}</tr>`), 'Andamento por curso') : '<p class="nota">Nenhuma tarefa nem evidência vinculada a curso ainda.</p>';
  const tCargos = tabela([{ t: 'Cargo (quem faz)' }, { t: 'Abertas', n: 1 }, { t: 'Vencidas', n: 1 }, { t: 'Em validação', n: 1 }, { t: 'Concluídas', n: 1 }],
    ev.cargos.map(c => `<tr><th scope="row"><a href="${app.link('kanban', { resp: c.id })}">${esc(app.cargo(c.id))}</a></th>${num(c.abertas)}${num(c.vencidas, c.vencidas ? ' alerta-txt' : '')}${num(c.emValidacao)}${num(c.concluidas)}</tr>`), 'Carga e andamento por cargo');
  const tSemanas = comCurva ? tabela([{ t: 'Semana (segunda-feira)' }, ...ev.serie.series.map(x => ({ t: x.nome + ' (novas)', n: 1 }))],
    semanas.map((w, i) => `<tr><th scope="row">${fmtData(w)}</th>${ev.serie.series.map(x => num(x.novos[i])).join('')}</tr>`).reverse(), 'Novos itens por semana') : '';

  return `<section class="painel"><div class="linha-titulo"><h2>Evolução do projeto <small>(posição em ${fmtData(hoje)}${meta.dataBase ? `; data-base dos dados ${fmtData(meta.dataBase)}` : ''})</small></h2><button class="btn mini" data-a="imprimir">Imprimir / PDF</button></div>
    <p class="nota">Mostra o que o sistema registrou: tarefas concluídas, evidências aceitas e indicadores avaliados. Não estima conceito nem chance de deferimento. As evidências contadas são as que o seu perfil pode ver.</p></section>

  <section class="tiles" aria-label="Números principais">
    ${tile(chk.pct + '%', 'checklist geral', `${String(chk.feitos).replace('.', ',')} de ${chk.total} itens`, app.link('checklist'))}
    ${tile(`${r.concluidas}/${r.tarefas}`, 'tarefas concluídas', `${pct(r.concluidas, r.tarefas)}%`, app.link('kanban', { fase: 'concluido' }))}
    ${tile(r.evidenciasAceitas, 'evidências aceitas', `de ${r.evidencias} enviadas`, app.link('evidencias', { sit: 'aceita' }))}
    ${tile(r.ci !== null ? fmt2(r.ci) : '—', 'CI interno simulado', `${r.avaliados}/${r.aplicaveis} indicadores avaliados${r.intervalo ? ` · entre ${fmt2(r.intervalo.conservador)} e ${fmt2(r.intervalo.otimista)}` : ''}`, app.link('indicadores'))}
  </section>

  <section class="painel"><h3>Evolução semana a semana (acumulado)</h3>
    ${comCurva ? linhas(ev.serie) : `<p>A curva aparece quando houver registros em duas semanas diferentes. Hoje: ${ev.serie.series.map(x => `${esc(x.nome.toLowerCase())}: ${x.total}${x.semData ? ` (+${x.semData} sem data)` : ''}`).join(' · ')}.</p>`}
    <p class="nota">Datas usadas: conclusão da tarefa, aceite da evidência e última avaliação do indicador. Itens sem data registrada entram no total, mas não na curva.</p>
    ${tSemanas ? `<details class="mais"><summary>Ver os números de cada semana</summary>${tSemanas}</details>` : ''}
  </section>

  <div class="grade2">
    <section class="painel"><h3>Tarefas por etapa</h3><ul class="grafico">${ev.etapas.map(x => linha(x.rotulo, x.n, ev.totalTarefas, `${x.n} (${pct(x.n, ev.totalTarefas)}%)`, app.link('kanban', { fase: x.id }))).join('')}</ul></section>
    <section class="painel"><h3>Checklist por bloco</h3><ul class="grafico">${chk.grupos.map(g => linha(g.titulo, g.pct, 100, `${g.pct}%`, app.link('checklist', { g: g.id }))).join('')}</ul></section>
    <section class="painel"><h3>Indicadores avaliados por eixo</h3><ul class="grafico">${ev.eixos.map(x => linha(`Eixo ${x.eixo}`, x.avaliados, x.aplicaveis, `${x.avaliados} de ${x.aplicaveis}`, app.link('indicadores', { eixo: x.eixo }))).join('')}</ul></section>
    <section class="painel"><h3>Indicadores com evidência aceita, por eixo</h3><ul class="grafico">${ev.eixos.map(x => linha(`Eixo ${x.eixo}`, x.comEvidencia, x.aplicaveis, `${x.comEvidencia} de ${x.aplicaveis}`, app.link('indicadores', { eixo: x.eixo, lacuna: 'sem_evidencia' }))).join('')}</ul></section>
  </div>

  <section class="painel"><h3>Indicadores por eixo</h3>${tEixos}<p class="nota">Nota média só dos indicadores já avaliados; ausência de nota não é nota 1.</p></section>
  <section class="painel"><h3>Andamento por curso</h3>${tCursos}</section>
  <section class="painel"><h3>Carga por cargo</h3>${tCargos}</section>`;
}
