// Kanban colaborativo: A fazer → Em execução → Em validação → Concluído.
// Movimentação por arrastar, por teclado (Shift+← / Shift+→) ou pelo menu "Mover" (celular).
import { esc, chip, chipEv, fmtData, fmtQuando, hojeISO, diasAte, dialogo, dialogoForm, toast, ordNat, $, AVISO_EMAIL } from '../ui.js';
import { FASES, ROTULO_FASE, validarMovimento, destinosPossiveis, podeEditarCartao, podeComentar, ehGestor, podeAprovar, aprovadorPadrao } from '../logic/fluxo.js';
import { agoraISO } from '../store.js';
import { vencido } from '../logic/recesso.js';
import { novaEvidencia } from './evidencias.js';
import { autoAposSubtarefas, faltaParaValidacao, acaoDoExecutor } from '../logic/recomendacoes.js';
import { botaoAcao, termo, blocoExemplos, dialogoFormIA } from './comum.js';

const RISCO = { alto: '▲ risco alto', medio: '■ risco médio', baixo: '▼ risco baixo' };
const LIMITE_COLUNA = 12; // as mais prioritárias primeiro; o restante sob demanda
const VAZIO = { fazer: 'Nada na fila. Tarefas com evidência enviada pulam direto para "Em execução".', execucao: 'Nada em execução. Enviar a primeira evidência inicia a tarefa.', validacao: 'Nada aguardando aprovação.', concluido: 'Nenhuma entrega aprovada ainda.' };
const TIPOS = { acao: 'Ação', indicador: 'Indicador', curso_regulatorio: 'Curso · regulatório', curso_academico: 'Curso · acadêmico', frente: 'Frente', requisito: 'Requisito', planilha: 'Planilha da visita', prioritario: 'Prioritário', pendencia: 'Depende da instituição' };

/** "Em foco": o que pede atenção agora. As demais tarefas são o plano de trabalho e aparecem em "Ver todas". */
export const emFoco = c => !!c.critico || c.fase !== 'fazer' || !!c.bloqueio || c.evidencias.length > 0;

export function filtrarCartoes(app, f = app.params) {
  const hoje = hojeISO(), eu = app.perfil()?.id;
  return app.store.lista('cartoes').filter(c => {
    if (!!c.arquivado !== (f.arq === '1')) return false;
    if (f.meu && !(c.executor === eu || c.aprovador === eu || c.consultados.includes(eu))) return false;
    if (f.curso && !c.cursos.includes(f.curso)) return false;
    if (f.ind && !c.indicadores.includes(f.ind)) return false;
    if (f.eixo && !c.indicadores.some(i => i.startsWith(f.eixo + '.'))) return false;
    if (f.req && !c.requisitos.includes(f.req)) return false;
    if (f.resp && c.executor !== f.resp && c.aprovador !== f.resp) return false;
    if (f.fase && c.fase !== f.fase) return false;
    if (f.risco && c.risco !== f.risco) return false;
    if (f.tipo && c.tipo !== f.tipo) return false;
    if (f.bloq && !c.bloqueio) return false;
    if (f.direcao && !(c.decisaoDirecao || (c.fase === 'validacao' && String(c.aprovador).startsWith('dir_')))) return false;
    if (f.lacuna === 'sem_evidencia' && c.evidencias.length) return false;
    if (f.prazo) {
      const d = c.prazoOficial || c.prazoInterno, n = diasAte(d);
      if (f.prazo === 'vencido' && !(vencido(d, hoje) && c.fase !== 'concluido')) return false;
      if (f.prazo === '14d' && !(n !== null && n >= 0 && n <= 14 && c.fase !== 'concluido')) return false;
      if (f.prazo === 'sem' && d) return false;
    }
    if (f.q && !(c.id + ' ' + c.titulo).toLowerCase().includes(f.q.toLowerCase())) return false;
    return true;
  }).sort((a, b) => ({ alta: 0, media: 1, baixa: 2 }[a.prioridade] - { alta: 0, media: 1, baixa: 2 }[b.prioridade]) || (a.prazoInterno || '9').localeCompare(b.prazoInterno || '9') || ordNat(a.id, b.id));
}

function cartaoHTML(app, c) {
  const p = app.perfil(), dest = destinosPossiveis(c, p, app.store.cfg('meta').regras), d = c.prazoOficial || c.prazoInterno, n = diasAte(d);
  const venc = vencido(d, hojeISO()) && c.fase !== 'concluido';
  return `<li class="cartao pri-${c.prioridade}${c.bloqueio ? ' bloqueado' : ''}" draggable="${dest.length ? 'true' : 'false'}" tabindex="0" data-id="${esc(c.id)}" aria-label="${esc(c.id)}: ${esc(c.titulo)}. ${esc(ROTULO_FASE[c.fase])}${c.bloqueio ? '. Bloqueado' : ''}">
    <div class="cartao-topo"><span class="cid">${esc(c.id)}</span>${c.bloqueio ? chip('⛔ Bloqueado', 'bloq', c.bloqueio.motivo) : ''}${c.critico ? chip('crítico', 'forte') : ''}</div>
    <button class="cartao-titulo link" data-a="cartao" data-id="${esc(c.id)}">${esc(c.titulo.length > 120 ? c.titulo.slice(0, 118) + '…' : c.titulo)}</button>
    <div class="cartao-raci"><span>${c.fase === 'validacao' ? 'Aprova: ' + app.pessoa(c.aprovador) : 'Faz: ' + app.pessoa(c.executor)}</span></div>
    <div class="cartao-pe"><span class="${venc ? 'vencido' : ''}">${d ? (venc ? '⚠ venceu em ' : 'prazo ') + fmtData(d) : 'sem prazo'}</span>
      ${dest.length ? `<label class="mover">Mover <select data-ac="mover" data-id="${esc(c.id)}" aria-label="Mover ${esc(c.id)} para"><option value="">—</option>${dest.map(x => `<option value="${x}">${esc(ROTULO_FASE[x])}</option>`).join('')}</select></label>` : ''}</div>
  </li>`;
}

export function render(app) {
  const f = app.params, todas = filtrarCartoes(app), p = app.perfil();
  const sel = (nome, opts, rot) => `<label>${rot} <select name="${nome}" data-ac="filtro">${opts.map(([v, l]) => `<option value="${esc(v)}"${(f[nome] || '') === String(v) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  const ROT = { meu: 'Minhas', curso: 'Curso', eixo: 'Eixo', ind: 'Indicador', resp: 'Responsável', fase: 'Etapa', risco: 'Risco', prazo: 'Prazo', lacuna: 'Lacuna', tipo: 'Tipo', bloq: 'Bloqueados', direcao: 'Aguardando Direção', arq: 'Arquivados', req: 'Requisito', q: 'Texto' };
  const ativos = Object.entries(f).filter(([k]) => ROT[k]), nFiltros = ativos.length;
  const foco = nFiltros === 0 && f.todas !== '1', lista = foco ? todas.filter(emFoco) : todas; // com qualquer filtro, a pessoa procura algo específico: mostra tudo que casa
  const valor = (k, v) => k === 'curso' ? (app.store.get('cursos', v)?.nome || v) : k === 'resp' ? app.cargo(v) : k === 'fase' ? ROTULO_FASE[v] : k === 'tipo' ? TIPOS[v] : ['meu', 'bloq', 'direcao', 'arq'].includes(k) ? '' : v;
  const sem = k => { const r = { ...f }; delete r[k]; return app.link('kanban', r); };
  const et = FASES.some(x => x[0] === f.et) ? f.et : (FASES.find(([id]) => lista.some(c => c.fase === id)) || FASES[0])[0];
  return `<section class="painel"><div class="linha-titulo"><h2>${f.meu ? 'Minhas entregas' : foco ? 'Tarefas em foco' : 'Tarefas'} <small>(${foco ? `${lista.length} de ${todas.length}` : `${lista.length} ${lista.length === 1 ? 'cartão' : 'cartões'}`})</small></h2>
      <div>${ehGestor(p) ? '<button class="btn primario" data-a="novo-cartao">+ Novo cartão</button>' : ''}</div></div>
    <div class="filtros">
      <label class="f-check"><input type="checkbox" name="meu" data-ac="filtro"${f.meu ? ' checked' : ''}> Só as minhas</label>
      ${sel('curso', [['', 'Todos'], ...app.opcoesCursos()], 'Curso')}
      ${sel('resp', [['', 'Todos'], ...app.opcoesPerfis()], 'Responsável')}
      ${sel('prazo', [['', 'Todos'], ['vencido', 'Vencidos'], ['14d', 'Próximos 14 dias'], ['sem', 'Sem prazo']], 'Prazo')}
    </div>
    ${nFiltros ? `<p class="filtros-ativos" aria-label="Filtros ativos">${ativos.map(([k, v]) => `<a class="chip remov" href="${sem(k)}" aria-label="Remover filtro ${ROT[k]}">${ROT[k]}${valor(k, v) ? ': ' + esc(valor(k, v)) : ''} ✕</a>`).join(' ')} <a class="btn mini" href="${app.link('kanban')}">Limpar tudo</a></p>` : ''}
    <details class="filtros-det"${['fase', 'eixo', 'ind', 'risco', 'lacuna', 'tipo', 'bloq', 'direcao', 'arq'].some(k => f[k]) ? ' open' : ''}><summary>Mais filtros</summary><div class="filtros">
      ${sel('fase', [['', 'Todas'], ...FASES], 'Etapa')}
      ${sel('eixo', [['', 'Todos'], ...Object.keys(app.versao.eixos).map(k => [k, 'Eixo ' + k])], 'Eixo')}
      ${sel('ind', [['', 'Todos'], ...app.cat.map(i => [i.codigo, i.codigo])], 'Indicador')}
      ${sel('risco', [['', 'Todos'], ['alto', 'Alto'], ['medio', 'Médio'], ['baixo', 'Baixo']], 'Risco')}
      ${sel('lacuna', [['', 'Todas'], ['sem_evidencia', 'Sem evidência anexada']], 'Lacuna')}
      ${sel('tipo', [['', 'Todos'], ...Object.entries(TIPOS)], 'Tipo')}
      <label class="f-check"><input type="checkbox" name="bloq" data-ac="filtro"${f.bloq ? ' checked' : ''}> Bloqueados</label>
      <label class="f-check"><input type="checkbox" name="direcao" data-ac="filtro"${f.direcao ? ' checked' : ''}> Aguardando Direção</label>
      <label class="f-check"><input type="checkbox" name="arq" data-ac="filtro"${f.arq ? ' checked' : ''}> Arquivados</label>
    </div></details>
    ${foco ? `<p class="nota">Em foco: tarefas críticas, em andamento, bloqueadas ou com evidência. As outras ${todas.length - lista.length} são o plano de trabalho. <a class="btn mini" href="${app.link('kanban', { ...f, todas: '1' })}">Ver todas (${todas.length})</a></p>` : f.todas === '1' && nFiltros === 0 ? `<p class="nota"><a class="btn mini" href="${sem('todas')}">Voltar ao foco</a></p>` : ''}
    <p class="nota so-desk">Teclado: Tab alcança o cartão; Enter abre; Shift+→ e Shift+← movem uma etapa.</p>
  </section>
  <nav class="etapas so-cel" aria-label="Etapa exibida">${FASES.map(([id, rot]) => `<a href="${app.link('kanban', { ...f, et: id })}" class="etapa${id === et ? ' ativa' : ''}"${id === et ? ' aria-current="true"' : ''}>${rot} <span class="cont">${lista.filter(c => c.fase === id).length}</span></a>`).join('')}</nav>
  <div class="quadro">
    ${FASES.map(([id, rot]) => { const cs = lista.filter(c => c.fase === id); const vis = f.tudo ? cs : cs.slice(0, LIMITE_COLUNA); return `<section class="coluna${id === et ? '' : ' fora-cel'}" data-fase="${id}" aria-label="${rot}"><h3>${rot} <span class="cont">${cs.length}</span></h3><ul class="cartoes">${vis.map(c => cartaoHTML(app, c)).join('') || `<li class="vazio">${VAZIO[id]}</li>`}</ul>${cs.length > vis.length ? `<p class="centro"><a class="btn mini" href="${app.link('kanban', { ...f, tudo: 1 })}">Mostrar os ${cs.length} (mais ${cs.length - vis.length})</a></p>` : ''}</section>`; }).join('')}
  </div>`;
}

export function depois(app, main) {
  const q = $('.quadro', main); if (!q) return;
  q.addEventListener('dragstart', e => { const c = e.target.closest('.cartao'); if (c) { e.dataTransfer.setData('text/plain', c.dataset.id); e.dataTransfer.effectAllowed = 'move'; c.classList.add('arrastando'); } });
  q.addEventListener('dragend', e => e.target.closest('.cartao')?.classList.remove('arrastando'));
  q.addEventListener('dragover', e => { const col = e.target.closest('.coluna'); if (col) { e.preventDefault(); col.classList.add('alvo'); } });
  q.addEventListener('dragleave', e => e.target.closest('.coluna')?.classList.remove('alvo'));
  q.addEventListener('drop', e => { const col = e.target.closest('.coluna'); if (!col) return; e.preventDefault(); col.classList.remove('alvo'); mover(app, e.dataTransfer.getData('text/plain'), col.dataset.fase); });
  q.addEventListener('keydown', e => {
    const c = e.target.closest('.cartao'); if (!c || e.target.tagName === 'SELECT') return;
    if (e.key === 'Enter' && e.target === c) { e.preventDefault(); app.abrirCartao(c.dataset.id); return; }
    if (e.shiftKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      e.preventDefault(); const ordem = FASES.map(x => x[0]), cart = app.store.get('cartoes', c.dataset.id);
      const dest = ordem[ordem.indexOf(cart.fase) + (e.key === 'ArrowRight' ? 1 : -1)];
      if (dest) mover(app, cart.id, dest, true);
    }
  });
}

/** Movimentação: valida, coleta justificativa/aceite quando exigidos e grava cartão + histórico em um só lote. */
export async function mover(app, id, destino, focar = false) {
  const s = app.store, c = s.get('cartoes', id), p = app.perfil(), regras = s.cfg('meta').regras;
  if (!c || c.fase === destino) return;
  const previa = validarMovimento(c, destino, p, regras, { justificativa: 'x', aceiteVerificado: true });
  if (!previa.ok) { toast(previa.erro, 'erro'); return; }
  const efetivar = async (extra = {}) => {
    const v = validarMovimento(c, destino, p, regras, extra); if (!v.ok) throw new Error(v.erro);
    const quando = agoraISO(), novo = { ...c, fase: destino, decisoes: [...c.decisoes], comentarios: [...c.comentarios] };
    if (v.tipo === 'devolucao' || v.tipo === 'reabertura') novo.decisoes.push({ quando, quem: p.id, tipo: v.tipo === 'devolucao' ? 'devolução' : 'reabertura', texto: extra.justificativa });
    if (v.tipo === 'aprovacao') { novo.decisoes.push({ quando, quem: p.id, tipo: 'aprovação', texto: 'Critério de aceite verificado. ' + (extra.justificativa || '') }); novo.concluidoEm = quando; }
    if (v.tipo === 'envio') novo.enviadoEm = quando;
    const lote = [];
    if (v.tipo === 'aprovacao' && ['validador', 'gestor', 'admin'].includes(p.papel)) { // aprovar a tarefa já aceita as evidências dela: uma decisão só
      for (const eid of c.evidencias) { const ev = s.get('evidencias', eid); if (ev && ev.situacao === 'enviada' && ev.responsavel !== p.id) lote.push({ col: 'evidencias', rec: { ...ev, situacao: 'aceita', parecer: { texto: `Aceita na aprovação da tarefa ${c.id}. ${extra.justificativa || ''}`.trim(), por: p.id, em: hojeISO() } }, acao: 'aceitar', detalhe: `na aprovação de ${c.id}` }); }
    }
    await s.gravar([...lote, { col: 'cartoes', rec: novo, acao: { aprovacao: 'aprovação', devolucao: 'devolução', reabertura: 'reabertura', envio: 'envio à validação' }[v.tipo] || 'movimentação', detalhe: `${ROTULO_FASE[c.fase]} → ${ROTULO_FASE[destino]}${extra.justificativa ? ': ' + extra.justificativa : ''}` }]);
    if (lote.length) toast(`${lote.length} evidência(s) aceita(s) junto com a aprovação.`, 'ok');
    toast(`${c.id}: ${ROTULO_FASE[c.fase]} → ${ROTULO_FASE[destino]}`, 'ok');
    if (focar) setTimeout(() => document.querySelector(`.cartao[data-id="${CSS.escape(c.id)}"]`)?.focus(), 0);
  };
  if (previa.tipo === 'devolucao' || previa.tipo === 'reabertura') {
    dialogoFormIA(app, { titulo: `${c.id} · ${previa.tipo === 'devolucao' ? 'devolver ao executor' : 'reabrir'}`, campos: [{ n: 'justificativa', r: 'Justificativa (o que falta ou o que mudou)', t: 'area', req: true, ajuda: AVISO_EMAIL }], enviar: previa.tipo === 'devolucao' ? 'Devolver' : 'Reabrir', aoEnviar: v => efetivar({ justificativa: v.justificativa }) }, { acao: 'parecer_ajustes', alvo: c.id, campo: 'justificativa', ativo: previa.tipo === 'devolucao' });
  } else if (previa.tipo === 'aprovacao') {
    const evs = c.evidencias.map(e => s.get('evidencias', e)).filter(Boolean);
    const listaEv = evs.length ? `<ul class="lista">${evs.map(e => `<li><button type="button" class="link" data-a="evidencia" data-id="${esc(e.id)}">${esc(e.titulo || e.id)}</button> ${chipEv(e.situacao)}</li>`).join('')}</ul>` : '<p><strong>⚠ Nenhuma evidência vinculada.</strong></p>';
    dialogoFormIA(app, { titulo: `${c.id} · validar e concluir`, intro: `<p><strong>Critério de aceite:</strong> ${esc(c.aceite || 'não definido')}</p><p><strong>Produto:</strong> ${esc(c.produto || '—')}</p><p><strong>Evidências (toque para abrir):</strong></p>${listaEv}<p>Ao aprovar, as evidências desta tarefa são aceitas junto. Concluir não atribui nota a indicador algum.</p>`,
      campos: [{ n: 'aceiteVerificado', r: 'Verifiquei o critério de aceite e as evidências', t: 'check' }, { n: 'justificativa', r: 'Registro da decisão', t: 'area', ajuda: AVISO_EMAIL }], enviar: 'Aprovar e concluir', aoEnviar: v => efetivar(v) }, { acao: 'parecer_aprovar', alvo: c.id, campo: 'justificativa' });
  } else { try { await efetivar(); } catch (e) { toast(e.conflito ? 'Outra pessoa moveu este cartão. Nada foi gravado.' : e.message, 'erro'); } }
}

// ---------------------------------------------------------------- formulário do cartão
function camposCartao(app) {
  const perfis = app.opcoesPerfis();
  const ESS = new Set(['titulo', 'descricao', 'executor', 'prioridade', 'prazoInterno', 'produto', 'aceite']);
  return [
    { n: 'titulo', r: 'O que precisa ser feito', t: 'text', req: true, max: 300 }, { n: 'descricao', r: 'Descrição', t: 'area' },
    { n: 'prioridade', r: 'Prioridade', t: 'select', o: [['alta', 'Alta'], ['media', 'Média'], ['baixa', 'Baixa']] },
    { n: 'critico', r: 'Entrega crítica (quem faz e quem aprova devem ser pessoas diferentes)', t: 'check' }, { n: 'decisaoDirecao', r: 'Depende de decisão da Direção', t: 'check' },
    { t: 'titulo', r: 'Quem participa' },
    { n: 'executor', r: 'Quem faz', t: 'select', o: perfis }, { n: 'aprovador', r: 'Quem aprova (a Direção Acadêmica, se não mudar)', t: 'select', o: perfis },
    { n: 'informados', r: 'Quem acompanha', t: 'multi', o: perfis, ajuda: 'Recebe os avisos e pode comentar. Autoridades externas entram como interlocutores na descrição, sem tarefa atribuída.' },
    { t: 'titulo', r: 'Vínculos' },
    { n: 'requisitos', r: 'Requisitos de elegibilidade', t: 'multi', o: app.opcoesRequisitos() }, { n: 'indicadores', r: 'Indicadores', t: 'multi', o: app.opcoesIndicadores() }, { n: 'cursos', r: 'Cursos', t: 'multi', o: app.opcoesCursos() },
    { n: 'dependencias', r: 'Depende dos cartões', t: 'multi', o: app.store.lista('cartoes').map(c => [c.id, c.id + ' ' + c.titulo.slice(0, 50)]) },
    { t: 'titulo', r: 'Prazos e entrega' },
    { n: 'prazoInterno', r: 'Prazo interno', t: 'date' }, { n: 'prazoOficial', r: 'Prazo oficial', t: 'date', ajuda: 'Só preencha com ato ou sistema oficial como origem.' }, { n: 'origemPrazo', r: 'Origem do prazo', t: 'text' },
    { n: 'produto', r: 'Entrega esperada', t: 'area' }, { n: 'aceite', r: 'Critério de aceite', t: 'area' }, { n: 'recurso', r: 'Custo ou necessidade de recurso', t: 'text' },
  ].map(c => (ESS.has(c.n) ? c : { ...c, av: true }));
}

function novoId(app) {
  const n = app.store.lista('cartoes').map(c => /^CAR-(\d+)$/.exec(c.id)).filter(Boolean).reduce((m, x) => Math.max(m, Number(x[1])), 0);
  return 'CAR-' + String(n + 1).padStart(4, '0');
}

function editarCartao(app, c, aoSalvar) {
  const novo = !c, campos = camposCartao(app);
  const base = c || { fase: 'fazer', tipo: 'acao', prioridade: 'media', risco: 'medio', executor: app.perfil().id, aprovador: aprovadorPadrao(app.perfil().id), consultados: [], informados: [], requisitos: [], indicadores: [], cursos: [], dependencias: [], origemPrazo: 'definido pela Coordenação Acadêmica' };
  dialogoForm({ titulo: novo ? 'Novo cartão' : `${c.id} · editar`, campos, valores: base, largo: true, enviar: novo ? 'Criar cartão' : 'Gravar alterações', async aoEnviar(v0) {
    const ref = novo ? base : app.store.get('cartoes', c.id), v = { ...v0 };
    if (ref && v.executor !== ref.executor && v.aprovador === ref.aprovador) v.aprovador = aprovadorPadrao(v.executor); // trocou quem faz e não mexeu em quem aprova: vale a regra padrão
    if (v.critico && v.executor === v.aprovador && app.store.cfg('meta').regras.segregacaoCriticos !== false) throw new Error('Entrega crítica: escolha aprovador diferente do executor.');
    const atual = novo ? null : app.store.get('cartoes', c.id);
    const rec = novo ? { id: novoId(app), v: 0, arquivado: false, bloqueio: null, subtarefas: [], comentarios: [], decisoes: [], evidencias: [], etapa: 4, frente: '', ...base, ...v } : { ...atual, ...v, v: c.v };
    const mud = ['executor', 'aprovador', 'prazoInterno', 'prazoOficial'].filter(k => !novo && atual[k] !== v[k]).map(k => `${k}: ${atual[k] || '—'} → ${v[k] || '—'}`);
    await app.store.gravar([{ col: 'cartoes', rec, acao: novo ? 'criação' : 'edição', detalhe: mud.join('; ') }]);
    aoSalvar?.(rec.id);
  } });
}

export function abrirCartao(app, id) {
  const s = app.store, c = s.get('cartoes', id); if (!c) { toast('Cartão não encontrado.', 'erro'); return; }
  const p = app.perfil(), edita = podeEditarCartao(p, c), comenta = podeComentar(p, c), regras = s.cfg('meta').regras;
  const dest = destinosPossiveis(c, p, regras), hist = s.historicoDe('cartoes', id);
  const evs = c.evidencias.map(e => s.get('evidencias', e)).filter(Boolean);
  const corpo = `
    <p class="meta">${chip(ROTULO_FASE[c.fase], 'fase-' + c.fase)} ${c.critico ? chip('crítico', 'forte') : ''} ${c.arquivado ? chip('arquivado', 'alerta') : ''}</p>
    <p class="resumo"><strong>Faz:</strong> ${app.pessoa(c.executor)} · <strong>Aprova:</strong> ${app.pessoa(c.aprovador)} · <strong>Prazo:</strong> ${fmtData(c.prazoOficial || c.prazoInterno)}</p>
    ${c.fase === 'execucao' && c.decisoes.at(-1)?.tipo === 'devolução' ? `<div class="bloqueio" role="note"><strong>↩ Devolvido:</strong> ${esc(c.decisoes.at(-1).texto)}</div>` : ''}
    ${c.executor === p.id && c.fase !== 'concluido' && c.fase !== 'validacao' ? `<aside class="recomendacao" aria-label="Recomendação"><div><p class="rec-rotulo">Recomendação</p><p class="rec-texto">${esc(acaoDoExecutor(c).rotulo)}</p><p class="rec-motivo">${faltaParaValidacao(c).length ? 'Para ir à aprovação falta: ' + esc(faltaParaValidacao(c).join('; ')) + '. Na última subtarefa o envio é automático.' : c.fase === 'execucao' ? 'Tudo pronto para enviar a quem aprova.' : 'Enviar a primeira evidência inicia a tarefa automaticamente.'}</p></div>${acaoDoExecutor(c).tipo === 'cartao' ? '' : `<button class="btn primario" data-ak="${acaoDoExecutor(c).tipo === 'nova-ev' ? 'nova-ev' : 'mover'}" data-d="validacao">${esc(acaoDoExecutor(c).rotulo)}</button>`}</aside>` : ''}
    ${c.fase === 'validacao' && podeAprovar(p, c) ? `<aside class="recomendacao" aria-label="Recomendação"><div><p class="rec-rotulo">Recomendação</p><p class="rec-texto">Conferir o critério de aceite e decidir</p><p class="rec-motivo">${esc(c.aceite || 'Sem critério definido.')} ${termo('aceite')}</p></div></aside>` : ''}
    ${c.bloqueio ? `<div class="bloqueio" role="note"><strong>⛔ Bloqueado</strong> — ${esc(c.bloqueio.motivo)}<br>Dependência: ${esc(c.bloqueio.dependencia || '—')} · Desbloqueio: ${app.pessoa(c.bloqueio.responsavel)} · Revisão: ${fmtData(c.bloqueio.revisao)}</div>` : ''}
    ${c.descricao ? `<p>${esc(c.descricao)}</p>` : ''}
    <div class="entrega"><p><strong>O que entregar:</strong> ${esc(c.produto || c.titulo)}</p><p><strong>Como será conferido:</strong> ${esc(c.aceite || 'critério de aceite não definido')}</p>${blocoExemplos(app, c, { aberto: !['validacao', 'concluido'].includes(c.fase) })}</div>
    <h3>Subtarefas (${c.subtarefas.filter(x => x.ok).length}/${c.subtarefas.length})</h3>
    <ul class="subtarefas">${c.subtarefas.map((t, i) => `<li><label><input type="checkbox" data-ak="sub" data-i="${i}"${t.ok ? ' checked' : ''}${edita ? '' : ' disabled'}> ${esc(t.t)}</label></li>`).join('') || '<li class="mudo">Nenhuma.</li>'}</ul>
    ${edita ? '<form class="inline-form" data-ak="nova-sub"><input name="t" placeholder="Nova subtarefa" maxlength="200" aria-label="Nova subtarefa"><button class="btn mini">Adicionar</button></form>' : ''}
    <h3>Evidências (${evs.length})</h3>
    <ul class="lista">${evs.map(e => `<li><button class="link" data-a="evidencia" data-id="${esc(e.id)}">${esc(e.id)}</button> ${chipEv(e.situacao)}</li>`).join('') || '<li class="mudo">Nenhuma evidência vinculada.</li>'}</ul>
    ${edita ? '<button class="btn" data-ak="nova-ev">Enviar evidência</button>' : ''}
    <div class="f-acoes">
      ${dest.map(d => `<button class="btn${d === 'concluido' ? ' primario' : ''}" data-ak="mover" data-d="${d}">${c.fase === 'validacao' && d === 'execucao' ? '↩ Devolver ao executor' : d === 'concluido' ? '✔ Validar e concluir' : c.fase === 'concluido' ? '↺ Reabrir' : d === 'validacao' ? '➜ Enviar à validação' : 'Mover para ' + esc(ROTULO_FASE[d])}</button>`).join('')}
      ${edita || ehGestor(p) ? '<button class="btn" data-ak="editar">Editar</button>' : ''}
      ${edita && c.fase !== 'concluido' ? `<button class="btn" data-ak="bloqueio">${c.bloqueio ? 'Registrar desbloqueio' : 'Bloquear'}</button>` : ''}
      ${ehGestor(p) ? `<button class="btn" data-ak="arquivar">${c.arquivado ? 'Desarquivar' : 'Arquivar'}</button>` : ''}
    </div>
    ${app.backend?.modo === 'equipe' && app.backend.cfg?.assistente === true && p.papel !== 'leitor' ? `<section class="assistente" aria-label="Assistente (rascunho)"><h3>Assistente (rascunho)</h3><div class="f-acoes"><button class="btn" data-ak="ia" data-ia="explicar">Explicar o que entregar</button><button class="btn" data-ak="ia" data-ia="rascunhar">Rascunhar o documento</button></div><div class="ia-saida" aria-live="polite"></div></section>` : ''}
    <details class="mais"><summary>Mais detalhes (vínculos, decisões, comentários${c.comentarios.length ? ': ' + c.comentarios.length : ''})</summary>
    <p class="meta">${chip(TIPOS[c.tipo] || c.tipo)} ${chip(RISCO[c.risco], 'risco-' + c.risco)} ${chip('prioridade ' + c.prioridade)} ${c.decisaoDirecao ? chip('decisão da Direção', '') : ''}</p>
    <dl class="ficha">
      <dt>Acompanham</dt><dd>${[...new Set([...c.consultados, ...c.informados])].map(x => app.pessoa(x)).join(' · ') || '—'}</dd>
      <dt>Prazo interno</dt><dd>${fmtData(c.prazoInterno)} <small>(${esc(c.origemPrazo || 'sem origem')})</small></dd><dt>Prazo oficial</dt><dd>${fmtData(c.prazoOficial)}</dd>
      <dt>Requisitos</dt><dd>${c.requisitos.map(r => `<a href="${app.link('elegibilidade', { req: r })}" data-fechar>${r}</a>`).join(' · ') || '—'}</dd>
      <dt>Indicadores</dt><dd>${c.indicadores.map(i => `<button class="link" data-a="indicador" data-id="${esc(i)}">${esc(i)}</button>`).join(' · ') || '—'}</dd>
      <dt>Cursos</dt><dd>${c.cursos.map(x => `<a href="${app.link('cursos', { c: x })}" data-fechar>${esc(s.get('cursos', x)?.nome || x)}</a>`).join(' · ') || '—'}</dd>
      <dt>Ambiente</dt><dd>${esc(c.ambiente || '—')}</dd>
      <dt>Dependências</dt><dd>${c.dependencias.map(d => `<button class="link" data-a="cartao" data-id="${esc(d)}">${esc(d)}</button>`).join(' · ') || '—'}</dd>
      <dt>Recurso</dt><dd>${esc(c.recurso || '—')}</dd>
    </dl>
    <h3>Decisões</h3><ul class="hist">${c.decisoes.map(d => `<li>${fmtQuando(d.quando)} · ${app.pessoa(d.quem)} · <strong>${esc(d.tipo)}</strong> — ${esc(d.texto)}</li>`).join('') || '<li class="mudo">Nenhuma.</li>'}</ul>
    <h3>Comentários</h3><ul class="hist">${c.comentarios.map(d => `<li>${fmtQuando(d.quando)} · ${app.pessoa(d.quem)} — ${esc(d.texto)}</li>`).join('') || '<li class="mudo">Nenhum.</li>'}</ul>
    ${comenta ? '<form class="inline-form" data-ak="comentar"><input name="t" placeholder="Comentário" maxlength="1000" aria-label="Comentário" required><button class="btn mini">Comentar</button></form><p class="nota">' + esc(AVISO_EMAIL) + '</p>' : ''}
    </details>
    <details><summary>Histórico de mudanças (${hist.length})</summary><ul class="hist">${hist.map(h => `<li>${fmtQuando(h.quando)} · ${app.pessoa(h.quem)} · ${esc(h.acao)}${h.detalhe ? ' — ' + esc(h.detalhe) : ''}</li>`).join('') || '<li>Sem registros.</li>'}</ul></details>`;
  const dl = dialogo({ titulo: `${c.id} · ${c.titulo}`, corpo, largo: true });
  const reabrir = () => { dl.fechar(); abrirCartao(app, id); };
  const salvar = async (rec, acao, detalhe) => { if (await app.gravar([{ col: 'cartoes', rec, acao, detalhe }])) reabrir(); else reabrir(); };
  dl.el.addEventListener('change', async ev => {
    if (ev.target.dataset.ak !== 'sub') return;
    const st = c.subtarefas.map((t, i) => (i === Number(ev.target.dataset.i) ? { ...t, ok: ev.target.checked } : t)), novo = { ...c, subtarefas: st }, auto = autoAposSubtarefas(novo);
    if (auto) { // última subtarefa, com evidência: envio automático à validação, registrado no histórico
      if (await app.gravar([{ col: 'cartoes', rec: { ...novo, fase: auto.fase, enviadoEm: agoraISO() }, acao: 'automação', detalhe: auto.motivo }])) toast(`${c.id}: enviado automaticamente para ${app.cargo(c.aprovador)} aprovar.`, 'ok');
      reabrir(); return;
    }
    salvar(novo, 'subtarefa', `${ev.target.checked ? 'concluída' : 'reaberta'}: ${c.subtarefas[ev.target.dataset.i].t}`);
  });
  dl.el.addEventListener('submit', ev => {
    const f = ev.target.closest('[data-ak]'); if (!f) return; ev.preventDefault(); const t = f.elements.t.value.trim(); if (!t) return;
    if (f.dataset.ak === 'nova-sub') salvar({ ...c, subtarefas: [...c.subtarefas, { t, ok: false }] }, 'subtarefa', 'nova: ' + t);
    if (f.dataset.ak === 'comentar') salvar({ ...c, comentarios: [...c.comentarios, { quando: agoraISO(), quem: p.id, texto: t }] }, 'comentário', t);
  });
  dl.el.addEventListener('click', ev => {
    const b = ev.target.closest('button[data-ak]'); if (!b) return; const a = b.dataset.ak;
    if (a === 'ia') {
      const saida = dl.el.querySelector('.ia-saida'), botoes = dl.el.querySelectorAll('[data-ak="ia"]');
      botoes.forEach(x => { x.disabled = true; }); saida.textContent = 'Preparando o rascunho…';
      app.backend.assistente(b.dataset.ia, id).then(r => {
        saida.replaceChildren(); const t = document.createElement('p'); t.className = 'ia-texto'; t.textContent = r.texto;
        const av = document.createElement('p'); av.className = 'meta'; av.textContent = r.aviso || 'Rascunho gerado por IA: confira antes de usar.'; saida.append(t, av);
      }).catch(e => { saida.textContent = e.message; }).finally(() => botoes.forEach(x => { x.disabled = false; }));
      return;
    }
    if (a === 'mover') { dl.fechar(); mover(app, id, b.dataset.d); }
    if (a === 'editar') { dl.fechar(); editarCartao(app, c, () => abrirCartao(app, id)); }
    if (a === 'arquivar') salvar({ ...c, arquivado: !c.arquivado }, c.arquivado ? 'desarquivamento' : 'arquivamento', '');
    if (a === 'nova-ev') { dl.fechar(); novaEvidencia(app, { cartao: id, indicadores: c.indicadores, requisitos: c.requisitos, cursos: c.cursos }); }
    if (a === 'bloqueio') {
      if (c.bloqueio) dialogoForm({ titulo: `${c.id} · registrar desbloqueio`, campos: [{ n: 'texto', r: 'Como a dependência foi resolvida', t: 'area', req: true, ajuda: AVISO_EMAIL }], enviar: 'Desbloquear', async aoEnviar(v) { await s.gravar([{ col: 'cartoes', rec: { ...c, bloqueio: null, decisoes: [...c.decisoes, { quando: agoraISO(), quem: p.id, tipo: 'desbloqueio', texto: v.texto }] }, acao: 'desbloqueio', detalhe: v.texto }]); reabrir(); } });
      else dialogoForm({ titulo: `${c.id} · bloquear`, campos: [{ n: 'motivo', r: 'Motivo', t: 'area', req: true, ajuda: AVISO_EMAIL }, { n: 'dependencia', r: 'Dependência (documento, decisão, cartão)', t: 'text', req: true }, { n: 'responsavel', r: 'Responsável pelo desbloqueio', t: 'select', o: app.opcoesPerfis() }, { n: 'revisao', r: 'Data de revisão', t: 'date', req: true }], valores: { responsavel: c.aprovador }, enviar: 'Bloquear', async aoEnviar(v) { await s.gravar([{ col: 'cartoes', rec: { ...c, bloqueio: v }, acao: 'bloqueio', detalhe: `${v.motivo} (depende de: ${v.dependencia})` }]); reabrir(); } });
    }
  });
}

export const acoes = { 'novo-cartao': app => editarCartao(app, null, id => app.abrirCartao(id)) };
export const mudancas = { mover: (app, el) => { const d = el.value; el.value = ''; if (d) mover(app, el.dataset.id, d); } };
