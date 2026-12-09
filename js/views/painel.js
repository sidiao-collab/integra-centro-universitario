// Tela inicial: as cinco perguntas da reunião semanal. Cada número leva à lista filtrada.
import { esc, chip, fmtData, hojeISO, diasAte, ordNat } from '../ui.js';
import { resumoElegibilidade, contarOito, analisarDocentes, STATUS_REQ } from '../logic/elegibilidade.js';
import { simular, coberturaEvidencias, fmt2 } from '../logic/simulacao.js';
import { ROTULO_FASE } from '../logic/fluxo.js';
import { vencido } from '../logic/recesso.js';
import { CANDIDATOS_CONFERENCIA } from '../../data/seed.js';
import { checklistDe } from './checklist.js';

export function indicadoresDoPainel(app) {
  const s = app.store, hoje = hojeISO();
  const reqs = s.lista('requisitos'), cart = s.lista('cartoes').filter(c => !c.arquivado), evs = s.lista('evidencias');
  const ativos = cart.filter(c => c.fase !== 'concluido');
  return {
    eleg: resumoElegibilidade(reqs), oito: contarOito(s.lista('cursos')), doc: analisarDocentes(s.cfg('docentes')),
    sim: simular(app.cat, s.lista('indicadores'), app.versao), cob: coberturaEvidencias(app.cat, s.lista('indicadores'), evs),
    vencidos: ativos.filter(c => vencido(c.prazoInterno, hoje) || vencido(c.prazoOficial, hoje)),
    direcao: ativos.filter(c => c.decisaoDirecao || (c.fase === 'validacao' && String(c.aprovador).startsWith('dir_'))),
    proximas: ativos.filter(c => c.prazoInterno && c.prazoInterno >= hoje).sort((a, b) => a.prazoInterno.localeCompare(b.prazoInterno) || ordNat(a.id, b.id)),
    bloqueados: ativos.filter(c => c.bloqueio), semProva: reqs.filter(r => r.status !== 'atende'),
    concluidos: cart.filter(c => c.fase === 'concluido').length, totalCartoes: cart.length,
  };
}

const SIT = {
  apto: ['ok', '✓ Requisitos conferidos', 'Todos os requisitos impeditivos constam como atendidos. Confirme janela de protocolo e documentos antes de instruir.'],
  nao_confirmado: ['pendente', '? Ainda não é possível afirmar', 'Há requisitos impeditivos sem verificação concluída. O pedido só deve ser instruído depois de conferidos.'],
  impedido: ['nao', '✕ Há impedimento regulatório', 'Ao menos um requisito impeditivo consta como não atendido.'],
};

export function render(app) {
  const k = indicadoresDoPainel(app), s = app.store, meta = s.cfg('meta');
  const [cls, tit, txt] = SIT[k.eleg.situacao], chk = checklistDe(app);
  const tile = (n, rot, href, cls2 = '', sub = '') => `<a class="tile ${cls2}" href="${href}"><strong>${n}</strong><span>${rot}</span>${sub ? `<small>${sub}</small>` : ''}</a>`;
  const cartLinha = c => `<li><button class="link" data-a="cartao" data-id="${esc(c.id)}">${esc(c.id)}</button> ${esc(c.titulo.slice(0, 90))}${c.titulo.length > 90 ? '…' : ''}
      <span class="meta">${app.pessoa(c.executor)} → valida: ${app.pessoa(c.aprovador)} · prazo ${fmtData(c.prazoInterno)} · ${esc(ROTULO_FASE[c.fase])}</span></li>`;

  // 3. indicadores distantes do nível 5
  const est = new Map(s.lista('indicadores').map(e => [e.id, e]));
  const avaliados = app.cat.filter(i => Number.isInteger(est.get(i.codigo)?.nota)).sort((a, b) => est.get(a.codigo).nota - est.get(b.codigo).nota || ordNat(a.codigo, b.codigo));
  const distantes = avaliados.filter(i => est.get(i.codigo).nota < 5).slice(0, 5);
  // 4. cursos com prática demonstrável
  const aceitas = s.lista('evidencias').filter(e => e.situacao === 'aceita');
  const cursosProva = s.lista('cursos').map(c => ({ c, n: aceitas.filter(e => (e.cursos || []).includes(c.id)).length })).filter(x => x.n).sort((a, b) => b.n - a.n);
  const emAndamento = s.lista('cartoes').filter(c => c.tipo === 'curso_academico' && ['execucao', 'validacao'].includes(c.fase));
  const sim = k.sim;

  return `
  <section class="painel resposta ${cls}">
    <p class="sobre">1 · Podemos instruir o pedido?</p>
    <h2>${tit}</h2><p>${txt}</p>
    <p>${k.eleg.impedimentos.length ? `<a href="${app.link('elegibilidade', { status: 'nao_atende' })}">${k.eleg.impedimentos.length} não atendido(s)</a> · ` : ''}
       <a href="${app.link('elegibilidade', { status: 'a_verificar' })}">${k.eleg.cont.a_verificar} a verificar</a> ·
       <a href="${app.link('elegibilidade', { status: 'requer_interpretacao' })}">${k.eleg.cont.requer_interpretacao} requerem interpretação</a> ·
       <a href="${app.link('elegibilidade', { status: 'atende' })}">${k.eleg.cont.atende} atendem</a> de ${k.eleg.total}.
       Situação do processo: <a href="${app.link('agenda')}">${esc({ em_verificacao: 'em verificação', protocolado: 'processo já protocolado', novo_pedido: 'preparação de novo pedido' }[meta.situacaoProcesso])}</a>.</p>
    <p class="nota">Elegibilidade regulatória, andamento de tarefas, cobertura de evidências e conceito simulado são medidas separadas. Este sistema não estima probabilidade de deferimento.</p>
  </section>

  <section class="tiles${app.params.n ? ' com-extras' : ''}" aria-label="Números do projeto">
    ${tile(`${k.oito.total}/8`, 'graduações comprovadas', app.link('elegibilidade', { req: 'R05' }), '', `${CANDIDATOS_CONFERENCIA.length} candidatos à conferência`)}
    ${tile(`${chk.pct}%`, 'checklist geral', app.link('checklist'), '', `${String(chk.feitos).replace('.', ',')} de ${chk.total} itens`)}
    ${tile(sim.ciContinuo !== null ? fmt2(sim.ciContinuo) : '—', 'CI interno simulado', app.link('indicadores'), '', `${sim.cobertura.avaliados}/${sim.cobertura.aplicaveis} indicadores avaliados · meta ${meta.metaCI}`)}
    ${tile(`${k.cob.cobertos}/${k.cob.aplicaveis}`, 'indicadores com evidência aceita', app.link('indicadores', { lacuna: 'sem_evidencia' }))}
    ${tile(k.vencidos.length, 'atividades vencidas', app.link('kanban', { prazo: 'vencido' }), k.vencidos.length ? 'alerta' : '')}
    ${tile(k.direcao.length, 'decisões aguardando a Direção', app.link('kanban', { direcao: 1 }), 'extra')}
    ${tile(k.bloqueados.length, 'cartões bloqueados', app.link('kanban', { bloq: 1 }), 'extra' + (k.bloqueados.length ? ' alerta' : ''))}
    ${tile(`${k.concluidos}/${k.totalCartoes}`, 'cartões concluídos', app.link('kanban', { fase: 'concluido' }), 'extra', 'andamento não gera pontos')}
  </section>
  ${app.params.n ? '' : `<p class="so-cel centro"><a class="btn mini" href="${app.link('painel', { n: 1 })}">Mais números</a></p>`}

  <div class="grade2">
  <section class="painel">
    <p class="sobre">2 · Qual requisito carece de prova?</p>
    <h3>${k.semProva.length} de ${k.eleg.total} requisitos sem comprovação validada</h3>
    <ul class="lista">${k.semProva.slice(0, 6).map(r => `<li><a href="${app.link('elegibilidade', { req: r.id })}">${esc(r.id)}</a> ${esc(r.titulo)} ${chip(STATUS_REQ[r.status].icone + ' ' + STATUS_REQ[r.status].rotulo, 'st-' + r.status)} <span class="meta">${r.responsaveis.map(x => app.pessoa(x)).join(', ')}</span></li>`).join('')}</ul>
    <p><a href="${app.link('elegibilidade')}">Ver todos os requisitos →</a></p>
  </section>

  <section class="painel">
    <p class="sobre">3 · Qual indicador ainda está distante do nível 5?</p>
    ${avaliados.length === 0
      ? `<h3>Nenhum indicador avaliado ainda</h3><p>${sim.cobertura.aplicaveis} indicadores aguardam nota de avaliador interno. Ausência de nota não é nota 1 nem NSA.</p>`
      : `<h3>${distantes.length ? 'Menores notas registradas' : 'Todos os avaliados estão no nível 5'}</h3><ul class="lista">${distantes.map(i => `<li><button class="link" data-a="indicador" data-id="${esc(i.codigo)}">${esc(i.codigo)}</button> ${esc(i.titulo)} ${chip('nota ' + est.get(i.codigo).nota)} <span class="meta">${app.pessoa(est.get(i.codigo).responsavel)}</span></li>`).join('')}</ul>`}
    ${sim.intervalo ? `<p>Intervalo interno: <strong>${fmt2(sim.intervalo.conservador)}</strong> (conservador) a <strong>${fmt2(sim.intervalo.otimista)}</strong> (otimista), com ${sim.cobertura.aplicaveis - sim.cobertura.avaliados} sem nota.</p>` : ''}
    <p>Faltam avaliações: ${Object.values(sim.eixos).map(e => `<a href="${app.link('indicadores', { eixo: e.eixo, lacuna: 'sem_nota' })}">Eixo ${e.eixo}: ${e.faltam}</a>`).join(' · ')}</p>
    ${k.eleg.situacao !== 'apto' && sim.ciContinuo !== null ? '<p class="nota alerta-txt">⚠ O conceito simulado não afasta a pendência regulatória indicada acima.</p>' : ''}
  </section>

  <section class="painel">
    <p class="sobre">4 · Que curso pode demonstrar a prática?</p>
    ${cursosProva.length
      ? `<h3>Cursos com evidência aceita</h3><ul class="lista">${cursosProva.slice(0, 6).map(x => `<li><a href="${app.link('evidencias', { curso: x.c.id, sit: 'aceita' })}">${esc(x.c.nome)}</a> — ${x.n} evidência(s) aceita(s)</li>`).join('')}</ul>`
      : `<h3>Nenhum curso com evidência aceita ainda</h3><p>Evento anunciado, convênio assinado ou foto isolada apenas iniciam a busca de evidências.</p>`}
    <p>${emAndamento.length} entrega(s) acadêmica(s) de curso em execução ou validação. <a href="${app.link('kanban', { tipo: 'curso_academico' })}">Ver cartões por curso →</a> · <a href="${app.link('cursos')}">Carteira de cursos →</a></p>
  </section>

  <section class="painel">
    <p class="sobre">5 · Quem assumiu a próxima entrega, para quando e quem valida?</p>
    <h3>Próximas entregas</h3>
    <ul class="lista">${k.proximas.slice(0, 6).map(cartLinha).join('') || '<li>Nenhuma entrega com prazo futuro.</li>'}</ul>
    <p><a href="${app.link('kanban', { prazo: '14d' })}">Entregas dos próximos 14 dias →</a></p>
  </section>
  </div>

  ${k.vencidos.length ? `<section class="painel"><h3>Atividades vencidas (${k.vencidos.length})</h3><ul class="lista">${k.vencidos.slice(0, 8).map(cartLinha).join('')}</ul></section>` : ''}
  <section class="painel"><h3>Decisões aguardando a Direção (${k.direcao.length})</h3><ul class="lista">${k.direcao.slice(0, 8).map(cartLinha).join('') || '<li>Nenhuma.</li>'}</ul></section>
  <section class="painel"><h3>Corpo docente</h3>
    ${k.doc.calculavel ? `<p>Tempo integral ${fmt2(k.doc.percentualTI)}% · mestres e doutores ${fmt2(k.doc.percentualTitulados)}%${k.doc.validado ? '' : ' — <strong>provisório, denominador não validado</strong>'}.</p>` : `<p>Censo docente ainda não lançado: ${esc(k.doc.motivos[0] || '')}</p>`}
    <p><a href="${app.link('elegibilidade', { req: 'R04' })}">Abrir cálculo de frações e a meta de titulação →</a> · <button class="link" data-a="cartao" data-id="PRI-TITULACAO">Cartão prioritário de titulação</button></p>
  </section>`;
}
