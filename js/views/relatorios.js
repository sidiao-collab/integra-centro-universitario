// Relatórios para impressão em A4 e exportação/restauração permissionada.
import { esc, chip, fmtData, hojeISO, baixar, csv, toast, ordNat, diasAte } from '../ui.js';
import { STATUS_REQ, ROTULO_OFERTANTE, contarOito } from '../logic/elegibilidade.js';
import { fmt2, nsaValido } from '../logic/simulacao.js';
import { ROTULO_FASE, ehGestor, podeLerEvidencia, podeVerNomes } from '../logic/fluxo.js';
import { indicadoresDoPainel } from './painel.js';
import { checklistDe } from './checklist.js';

const TIPOS = { executivo: 'Relatório executivo', indicador: 'Dossiê por indicador', curso: 'Relatório da coordenação de curso', pauta: 'Pauta semanal' };
const cab = (app, titulo) => `<header class="rel-cab"><img class="rel-logo" src="assets/logo-integra.png" alt="Faculdade Integra"><p class="marca-txt">Preparação para Centro Universitário</p><h2>${esc(titulo)}</h2><p class="meta">Data-base ${fmtData(app.store.cfg('meta').dataBase)} · emitido em ${fmtData(hojeISO())} por ${esc(app.cargo(app.perfil().id))} · documento interno de planejamento</p></header>`;
const linhaCartao = (app, c) => `<tr><td>${esc(c.id)}</td><td>${esc(c.titulo)}</td><td>${esc(ROTULO_FASE[c.fase])}${c.bloqueio ? ' · ⛔ bloqueado' : ''}</td><td>${app.pessoa(c.executor)}</td><td>${app.pessoa(c.aprovador)}</td><td>${fmtData(c.prazoOficial || c.prazoInterno)}</td></tr>`;
const tabCartoes = (app, cs) => cs.length ? `<table class="tabela"><thead><tr><th>ID</th><th>Entrega</th><th>Etapa</th><th>Executor</th><th>Validador</th><th>Prazo</th></tr></thead><tbody>${cs.map(c => linhaCartao(app, c)).join('')}</tbody></table>` : '<p>Nenhum cartão.</p>';

function executivo(app) {
  const k = indicadoresDoPainel(app), s = app.store, sim = k.sim, meta = s.cfg('meta'), chk = checklistDe(app);
  const recursos = s.lista('cartoes').filter(c => c.recurso && !c.arquivado && c.fase !== 'concluido');
  return `${cab(app, 'Relatório executivo')}
    <h3>1. Situação</h3>
    <table class="tabela"><tbody>
      <tr><th>Elegibilidade regulatória</th><td>${{ apto: 'Requisitos impeditivos conferidos', nao_confirmado: 'Não confirmada: há requisitos impeditivos sem verificação', impedido: 'Há requisito impeditivo não atendido' }[k.eleg.situacao]} — ${k.eleg.cont.atende} atendem, ${k.eleg.cont.a_verificar} a verificar, ${k.eleg.cont.requer_interpretacao} requerem interpretação, ${k.eleg.cont.nao_atende} não atendem (de ${k.eleg.total}).</td></tr>
      <tr><th>Graduações comprovadas</th><td>${k.oito.total} de ${k.oito.minimo} (contador inicia sem registros homologados).</td></tr>
      <tr><th>Checklist geral</th><td>${chk.pct}% da preparação (${String(chk.feitos).replace('.', ',')} de ${chk.total} itens). ${chk.grupos.map(g => `${esc(g.titulo.replace(/ · .*/, ''))}: ${g.pct}%`).join(' · ')}.</td></tr>
      <tr><th>Andamento das tarefas</th><td>${k.concluidos} de ${k.totalCartoes} cartões concluídos; ${k.vencidos.length} vencidos; ${k.bloqueados.length} bloqueados.</td></tr>
      <tr><th>Cobertura das evidências aceitas</th><td>${k.cob.cobertos} de ${k.cob.aplicaveis} indicadores aplicáveis.</td></tr>
      <tr><th>Conceito interno estimado</th><td>${sim.ciContinuo !== null ? 'CI contínuo ' + fmt2(sim.ciContinuo) : sim.intervalo ? `Incompleto (${sim.cobertura.avaliados}/${sim.cobertura.aplicaveis} avaliados). Intervalo interno ${fmt2(sim.intervalo.conservador)} a ${fmt2(sim.intervalo.otimista)}` : 'Indefinido'}. Meta de gestão: CI ${meta.metaCI}. Não é previsão de resultado nem de deferimento.</td></tr>
      <tr><th>Processo</th><td>${esc({ em_verificacao: 'Situação em verificação', protocolado: 'Protocolado: ' + (meta.processo.numero || 's/ nº') + ' — ' + (meta.processo.fase || ''), novo_pedido: 'Preparação de novo pedido' }[meta.situacaoProcesso])}</td></tr>
    </tbody></table>
    <h3>2. Requisitos sem comprovação validada</h3>
    <table class="tabela"><thead><tr><th>Requisito</th><th>Situação</th><th>Responsáveis</th></tr></thead><tbody>${k.semProva.map(r => `<tr><td>${esc(r.id)} · ${esc(r.titulo)}</td><td>${STATUS_REQ[r.status].icone} ${STATUS_REQ[r.status].rotulo}</td><td>${r.responsaveis.map(x => app.pessoa(x)).join(', ')}</td></tr>`).join('') || '<tr><td colspan="3">Nenhum.</td></tr>'}</tbody></table>
    <h3>3. Decisões aguardando a Direção</h3>${tabCartoes(app, k.direcao)}
    <h3>4. Prazos</h3><h4>Vencidos</h4>${tabCartoes(app, k.vencidos.slice(0, 15))}<h4>Próximas entregas</h4>${tabCartoes(app, k.proximas.slice(0, 12))}
    <h3>5. Recursos solicitados</h3>${recursos.length ? `<ul>${recursos.map(c => `<li>${esc(c.id)} — ${esc(c.recurso)}</li>`).join('')}</ul>` : '<p>Nenhum.</p>'}`;
}

function dossieIndicador(app, cod) {
  const i = app.indicador(cod) || app.cat[0], s = app.store, e = s.get('indicadores', i.codigo), p = app.perfil();
  const cart = s.lista('cartoes').filter(c => c.indicadores.includes(i.codigo) && !c.arquivado);
  const evs = s.lista('evidencias').filter(x => (x.indicadores || []).includes(i.codigo));
  return `${cab(app, `Dossiê do indicador ${i.codigo}`)}
    <h3>${esc(i.codigo)} · ${esc(i.titulo)}</h3>
    <p>Eixo ${i.eixo} (${esc(app.versao.eixos[i.eixo])}), peso ${app.versao.pesos[i.eixo]}% · p. ${i.pagina} · ${esc(app.versao.titulo)}</p>
    ${i.condicao ? `<p><strong>Aplicabilidade:</strong> ${esc(i.condicao)} — situação: ${nsaValido(e, i) ? 'NSA validado' : esc(e.aplicabilidade.status)}${e.aplicabilidade.fundamento ? ' (' + esc(e.aplicabilidade.fundamento) + ')' : ''}</p>` : ''}
    <table class="tabela"><thead><tr><th>Nível</th><th>Síntese do critério (conferir com o PDF oficial)</th></tr></thead><tbody>${[1, 2, 3, 4, 5].map(n => `<tr><th>${n}</th><td>${esc(i.niveis[n])}</td></tr>`).join('')}</tbody></table>
    <p><strong>Avaliação interna:</strong> ${Number.isInteger(e.nota) ? `nota ${e.nota} — ${esc(e.justificativa)} (${app.pessoa(e.avaliadoPor)}, ${fmtData(e.avaliadoEm)})` : 'sem nota'}</p>
    <p><strong>Responsável:</strong> ${app.pessoa(e.responsavel)} · <strong>Aprovador:</strong> ${app.pessoa(e.aprovador)}</p>
    <p><strong>Prova esperada:</strong> ${esc(i.provaEsperada)}</p><p><strong>Lacuna:</strong> ${esc(e.lacuna || '—')}</p>
    <h4>Evidências</h4>${evs.length ? `<table class="tabela"><thead><tr><th>ID</th><th>Título</th><th>Período</th><th>Situação</th><th>Referência</th></tr></thead><tbody>${evs.map(x => { const le = podeLerEvidencia(p, x, cart); return `<tr><td>${x.id}</td><td>${le ? esc(x.titulo) : 'restrita'}</td><td>${le ? esc(x.periodo) : '—'}</td><td>${esc(x.situacao)}</td><td>${le ? esc(x.referencia || '—') : '—'}</td></tr>`; }).join('')}</tbody></table>` : '<p>Nenhuma evidência vinculada.</p>'}
    <h4>Ações</h4>${tabCartoes(app, cart)}`;
}

function relCurso(app, id) {
  const s = app.store, c = s.get('cursos', id) || s.lista('cursos')[0], oito = contarOito(s.lista('cursos')), ex = oito.excluidos.find(x => x.id === c.id);
  const cart = s.lista('cartoes').filter(k => k.cursos.includes(c.id) && !k.arquivado), evs = s.lista('evidencias').filter(e => (e.cursos || []).includes(c.id));
  return `${cab(app, `Relatório da coordenação — ${c.nome}`)}
    <table class="tabela"><tbody><tr><th>Ofertante</th><td>${esc(ROTULO_OFERTANTE[c.ofertante])}</td></tr><tr><th>Grau · formato</th><td>${esc(c.grau)} · ${esc(c.formato)}</td></tr>
      <tr><th>Ato</th><td>${esc(c.ato.tipo || 'não identificado')} ${esc(c.ato.numero || '')} — ${c.ato.verificado ? 'verificado' : 'não verificado'}</td></tr>
      <tr><th>Contagem dos oito</th><td>${ex ? 'Não conta: ' + ex.motivos.map(esc).join(' ') : 'Conta (homologado).'}</td></tr><tr><th>Coordenação</th><td>${app.pessoa(c.coordenacao)}</td></tr></tbody></table>
    <h4>Entregas do curso</h4>${tabCartoes(app, cart)}
    <h4>Evidências do curso</h4><p>${evs.length} registrada(s); ${evs.filter(e => e.situacao === 'aceita').length} aceita(s); ${evs.filter(e => e.situacao === 'devolvida').length} devolvida(s).</p>
    <h4>Indicadores para os quais o curso contribui</h4><p>${[...new Set(cart.flatMap(k => k.indicadores))].sort(ordNat).map(esc).join(', ') || '—'}</p>`;
}

function pauta(app) {
  const k = indicadoresDoPainel(app), s = app.store, sem = s.lista('cartoes').filter(c => !c.arquivado && c.fase === 'validacao');
  const hist = s.historico.filter(h => diasAte(h.quando.slice(0, 10)) >= -7).length;
  return `${cab(app, 'Pauta da reunião semanal')}
    <ol class="pauta">
      <li><strong>Podemos instruir o pedido?</strong> ${{ apto: 'Requisitos conferidos.', nao_confirmado: `Ainda não: ${k.eleg.pendentes.length} requisito(s) impeditivo(s) sem verificação.`, impedido: `Não: ${k.eleg.impedimentos.length} impedimento(s).` }[k.eleg.situacao]}</li>
      <li><strong>Qual requisito carece de prova?</strong> ${k.semProva.slice(0, 6).map(r => esc(r.id)).join(', ') || 'nenhum'}${k.semProva.length > 6 ? ` e mais ${k.semProva.length - 6}` : ''}.</li>
      <li><strong>Qual indicador está distante do nível 5?</strong> ${k.sim.cobertura.avaliados}/${k.sim.cobertura.aplicaveis} avaliados. ${k.sim.efeitos.slice(0, 5).map(f => f.codigo).join(', ')} têm o maior efeito potencial.</li>
      <li><strong>Que curso pode demonstrar a prática?</strong> Conferir cartões acadêmicos em execução/validação.</li>
      <li><strong>Próximas entregas, responsáveis e validadores</strong></li>
    </ol>
    ${tabCartoes(app, k.proximas.slice(0, 10))}
    <h4>Aguardando validação (${sem.length})</h4>${tabCartoes(app, sem)}
    <h4>Vencidas (${k.vencidos.length})</h4>${tabCartoes(app, k.vencidos.slice(0, 10))}
    <h4>Bloqueadas (${k.bloqueados.length})</h4>${k.bloqueados.length ? `<ul>${k.bloqueados.map(c => `<li>${esc(c.id)} — ${esc(c.bloqueio.motivo)} (desbloqueio: ${app.pessoa(c.bloqueio.responsavel)}, revisão ${fmtData(c.bloqueio.revisao)})</li>`).join('')}</ul>` : '<p>Nenhuma.</p>'}
    <p class="meta">${hist} registro(s) de histórico nos últimos 7 dias.</p>
    <h4>Encaminhamentos</h4><div class="linhas-escrita"></div>`;
}

export function render(app) {
  const f = app.params, tipo = TIPOS[f.t] ? f.t : 'executivo', gestor = ehGestor(app.perfil());
  const corpo = { executivo: () => executivo(app), indicador: () => dossieIndicador(app, f.i), curso: () => relCurso(app, f.c), pauta: () => pauta(app) }[tipo]();
  const sel = (nome, opts, rot) => `<label>${rot} <select name="${nome}" data-ac="filtro">${opts.map(([v, l]) => `<option value="${esc(v)}"${(f[nome] || opts[0][0]) === String(v) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  return `<section class="painel so-tela"><h2>Relatórios</h2>
    <div class="filtros">${sel('t', Object.entries(TIPOS), 'Relatório')}
      ${tipo === 'indicador' ? sel('i', app.cat.map(i => [i.codigo, `${i.codigo} ${i.titulo.slice(0, 60)}`]), 'Indicador') : ''}${tipo === 'curso' ? sel('c', app.opcoesCursos(), 'Curso') : ''}
      <button class="btn primario" data-a="imprimir">Imprimir / salvar em PDF (A4)</button></div>
    <h3>Exportação e restauração</h3>
    <p>${gestor ? 'Seu perfil exporta o projeto completo.' : 'Seu perfil exporta apenas o que pode ler: evidências restritas e nomes são omitidos.'} Arquivos exportados podem conter informação interna: guarde-os em repositório institucional, nunca no GitHub público.</p>
    <div class="f-acoes"><button class="btn" data-a="exp-json">Exportar JSON</button><button class="btn" data-a="exp-csv" data-col="cartoes">CSV · cartões</button><button class="btn" data-a="exp-csv" data-col="requisitos">CSV · requisitos</button><button class="btn" data-a="exp-csv" data-col="indicadores">CSV · indicadores</button><button class="btn" data-a="exp-csv" data-col="evidencias">CSV · evidências</button>
      ${gestor ? '<label class="btn">Restaurar de JSON <input type="file" accept="application/json,.json" data-ac="restaurar" hidden></label>' : ''}</div>
  </section>
  <article class="painel relatorio" id="relatorio" tabindex="0" aria-label="Relatório para impressão">${corpo}</article>`;
}

function exportavel(app) {
  const p = app.perfil(), d = app.store.exportar(), cart = app.store.lista('cartoes');
  if (ehGestor(p)) return d;
  d.evidencias = d.evidencias.filter(e => podeLerEvidencia(p, e, cart.filter(c => c.evidencias.includes(e.id))));
  if (!podeVerNomes(p)) d.perfis = d.perfis.map(x => ({ ...x, nome: '', portaria: '' }));
  d.parcial = true; return d;
}

export const acoes = {
  imprimir: () => window.print(),
  'exp-json'(app) { baixar(`integra-cu-${hojeISO()}.json`, JSON.stringify(exportavel(app), null, 1)); toast('Exportação gerada.', 'ok'); },
  'exp-csv'(app, el) {
    const d = exportavel(app), col = el.dataset.col, cg = id => app.cargo(id); let cabec, linhas;
    if (col === 'cartoes') { cabec = ['id', 'titulo', 'etapa', 'bloqueado', 'tipo', 'prioridade', 'risco', 'executor', 'aprovador', 'consultados', 'informados', 'prazo_interno', 'prazo_oficial', 'requisitos', 'indicadores', 'cursos', 'evidencias', 'aceite']; linhas = d.cartoes.map(c => [c.id, c.titulo, ROTULO_FASE[c.fase], c.bloqueio ? 'sim' : 'não', c.tipo, c.prioridade, c.risco, cg(c.executor), cg(c.aprovador), c.consultados.map(cg), c.informados.map(cg), c.prazoInterno, c.prazoOficial, c.requisitos, c.indicadores, c.cursos, c.evidencias, c.aceite]); }
    if (col === 'requisitos') { cabec = ['id', 'titulo', 'situacao', 'impeditivo', 'dispositivo', 'fato', 'fontes', 'responsaveis', 'data_base', 'fundamento']; linhas = d.requisitos.map(r => [r.id, r.titulo, STATUS_REQ[r.status].rotulo, r.impeditivo ? 'sim' : 'não', r.dispositivo, r.fato, r.fontes, r.responsaveis.map(cg), r.dataBase, r.validacao?.fundamento || '']); }
    if (col === 'indicadores') { const est = new Map(d.indicadores.map(e => [e.id, e])); cabec = ['codigo', 'eixo', 'titulo', 'pagina', 'aplicabilidade', 'nota', 'justificativa', 'responsavel', 'aprovador', 'lacuna']; linhas = app.cat.map(i => { const e = est.get(i.codigo); return [i.codigo, i.eixo, i.titulo, i.pagina, e.aplicabilidade.status, e.nota ?? '', e.justificativa, cg(e.responsavel), cg(e.aprovador), e.lacuna]; }); }
    if (col === 'evidencias') { cabec = ['id', 'titulo', 'origem', 'periodo', 'versao', 'unidade', 'classificacao', 'validade', 'situacao', 'responsavel', 'indicadores', 'requisitos', 'cursos', 'referencia']; linhas = d.evidencias.map(e => [e.id, e.titulo, e.origem, e.periodo, e.versao, e.unidade, e.classificacao, e.validade, e.situacao, cg(e.responsavel), e.indicadores, e.requisitos, e.cursos, e.referencia]); }
    baixar(`integra-cu-${col}-${hojeISO()}.csv`, csv(cabec, linhas), 'text/csv;charset=utf-8');
  },
};
export const mudancas = {
  async restaurar(app, el) {
    const arq = el.files[0]; if (!arq) return;
    try { const r = await app.store.restaurar(JSON.parse(await arq.text())); toast(`Restauração concluída: ${r.inseridosOuAtualizados} registro(s) inserido(s) ou atualizado(s), ${r.mantidos} mantido(s) sem duplicar.`, 'ok'); app.render(); }
    catch (e) { toast('Restauração não realizada: ' + (e instanceof SyntaxError ? 'o arquivo não é um JSON válido.' : e.message), 'erro'); }
    el.value = '';
  },
};
