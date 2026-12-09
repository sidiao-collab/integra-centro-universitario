// Elegibilidade regulatória: requisitos verificáveis, independentes do Kanban.
import { esc, chip, chipEv, fmtData, dialogoForm, hojeISO } from '../ui.js';
import { STATUS_REQ, resumoElegibilidade, contarOito, analisarDocentes, ROTULO_OFERTANTE } from '../logic/elegibilidade.js';
import { fmt2 } from '../logic/simulacao.js';
import { ehGestor } from '../logic/fluxo.js';
import { propostasRequisito, estadoDe } from '../logic/recomendacoes.js';
import { termo } from './comum.js';
import { CANDIDATOS_CONFERENCIA } from '../../data/seed.js';

const NAT = { obrigacao_legal: 'Obrigação legal', descritor: 'Descritor avaliativo', meta_pdi: 'Meta interna do PDI', gerencial: 'Escolha gerencial' };

/** Resultado do cálculo automático associado a um requisito (não substitui a validação do PI). */
export function calculoRequisito(req, store) {
  if (req.calc === 'oito') { const o = contarOito(store.lista('cursos')); return { rotulo: `${o.total} de ${o.minimo} graduações comprovadas`, atende: o.atende }; }
  if (req.calc === 'ti' || req.calc === 'titulados') {
    const a = analisarDocentes(store.cfg('docentes')); const r = req.calc === 'ti' ? a.tempoIntegral : a.titulados;
    if (!a.calculavel) return { rotulo: 'Sem censo docente lançado', atende: null };
    return { rotulo: `${r.atende ? 'Fração atingida' : 'Fração não atingida'}${a.validado ? '' : ' (provisório: denominador não validado)'}`, atende: a.validado ? r.atende : null };
  }
  return null;
}

function blocoDocentes(app) {
  const d = app.store.cfg('docentes'), a = analisarDocentes(d), pode = ehGestor(app.perfil());
  const linha = (rot, r, nat, extra = '') => `<tr><th scope="row">${rot}<br><small>${nat}</small></th><td>${r.atende === null ? chip('? indefinido', 'st-a_verificar') : r.atende ? chip('✓ atinge', 'st-atende') : chip('✕ não atinge', 'st-nao_atende')}</td><td>${r.minimo ?? '—'}</td><td>${a.validado ? (r.falta ?? '—') : '<span title="Exibido após validar o denominador">oculto</span>'}</td><td>${extra}</td></tr>`;
  return `<section class="painel" id="docentes"><h3>Corpo docente — frações exatas</h3>
    <p>Docentes únicos vinculados à mantida na data-base ${fmtData(d.dataBase)}: <strong>${d.total ?? 'não informado'}</strong> · tempo integral: <strong>${d.tempoIntegral ?? '—'}</strong> · mestres e doutores: <strong>${d.titulados ?? '—'}</strong>
      ${a.calculavel ? chip(a.validado ? '✓ denominador validado' : '? denominador não validado', a.validado ? 'st-atende' : 'st-a_verificar') : ''}</p>
    ${a.motivos.length ? `<ul class="avisos-lista">${a.motivos.map(m => `<li>${esc(m)}</li>`).join('')}</ul>` : ''}
    <div class="rolagem" tabindex="0" role="group" aria-label="Tabela: role para os lados"><table class="tabela"><thead><tr><th>Régua</th><th>Situação</th><th>Mínimo de pessoas</th><th>Déficit em pessoas</th><th>Observação</th></tr></thead><tbody>
      ${linha('1/5 em tempo integral', a.tempoIntegral, 'Obrigação legal — Decreto nº 9.235/2017, art. 16, I', a.calculavel ? fmt2(a.percentualTI) + '%' : '')}
      ${linha('1/3 de mestres e doutores', a.titulados, 'Obrigação legal — art. 16, II', a.calculavel ? fmt2(a.percentualTitulados) + '%' : '')}
      ${linha('70% de mestres e doutores', a.metaPdi70, 'Meta interna do PDI — Quadro 61 (2030)', 'O mesmo docente pode satisfazer os dois mínimos legais.')}
      ${linha('80% de mestres e doutores', a.nivel5_41, 'Descritor avaliativo — IAIE 2017, indicador 4.1, nível 5', a.faixa41 ? `Faixa atual do 4.1: ${a.faixa41}. Não é condição obrigatória para CI global 5.` : 'Não é condição obrigatória para CI global 5.')}
    </tbody></table></div>
    <p class="nota">${esc(d.notas || '')}</p>
    ${pode ? '<button class="btn" data-a="editar-docentes">Lançar / validar censo docente</button>' : ''}
  </section>`;
}

function blocoOito(app) {
  const cursos = app.store.lista('cursos'), o = contarOito(cursos);
  return `<section class="painel" id="oito"><h3>Contagem dos oito cursos</h3>
    <div class="tiles compacto"><div class="tile"><strong>${o.total}</strong><span>comprovados e homologados</span></div>
      <div class="tile"><strong>${CANDIDATOS_CONFERENCIA.length}</strong><span>candidatos à conferência</span><small>relatados no PDI, ainda não homologados</small></div>
      <div class="tile"><strong>${o.minimo}</strong><span>mínimo exigido</span></div></div>
    <p class="nota">"Divulgado", "ofertante confirmada", "ato verificado" e "elegível para os oito" são campos independentes. Cursos alternativos que cumpram os requisitos são aceitos; técnicos, idiomas, pós-graduações e ofertas de outra IES nunca contam.</p>
    <div class="rolagem" tabindex="0" role="group" aria-label="Tabela: role para os lados"><table class="tabela"><thead><tr><th>Curso</th><th>Ofertante</th><th>Conta?</th><th>Motivo individual</th></tr></thead><tbody>
    ${cursos.map(c => { const ex = o.excluidos.find(x => x.id === c.id); return `<tr><th scope="row"><a href="${app.link('cursos', { c: c.id })}">${esc(c.nome)}</a>${CANDIDATOS_CONFERENCIA.includes(c.id) ? ' ' + chip('candidato', '') : ''}</th><td>${esc(ROTULO_OFERTANTE[c.ofertante])}</td><td>${ex ? chip('✕ não conta', 'st-a_verificar') : chip('✓ conta', 'st-atende')}</td><td>${ex ? `<ul class="motivos">${ex.motivos.map(m => `<li>${esc(m)}</li>`).join('')}</ul>` : 'Reconhecido, avaliação in loco satisfatória verificada, homologado pelo PI.'}</td></tr>`; }).join('')}
    </tbody></table></div></section>`;
}

export function render(app) {
  const s = app.store, reqs = s.lista('requisitos'), res = resumoElegibilidade(reqs), f = app.params, pode = ehGestor(app.perfil());
  const evs = s.lista('evidencias'), propostas = propostasRequisito(estadoDe(s));
  const lista = reqs.filter(r => (!f.status || r.status === f.status) && (!f.req || r.id === f.req));
  const filtro = [['', 'Todos'], ...Object.entries(STATUS_REQ).map(([k, v]) => [k, `${v.icone} ${v.rotulo} (${res.cont[k]})`])];
  return `<section class="painel"><h2>Elegibilidade regulatória ${termo('requisito')}</h2>
    <p>Condições legais para pedir a transformação. Toque em um requisito para ver o que é exigido, quem responde e a tarefa ligada a ele.</p>
    <div class="filtros"><label>Situação <select name="status" data-ac="filtro">${filtro.map(([v, l]) => `<option value="${v}"${(f.status || '') === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      ${f.req ? `<a class="btn mini" href="${app.link('elegibilidade')}">Mostrar todos</a>` : ''}</div>
  </section>
  ${lista.map(r => {
    const st = STATUS_REQ[r.status], calc = calculoRequisito(r, s), ligadas = evs.filter(e => (e.requisitos || []).includes(r.id));
    const cartoes = s.lista('cartoes').filter(c => (c.requisitos || []).includes(r.id) && !c.arquivado);
    const prop = propostas.find(x => x.id === r.id);
    return `<article class="painel req compacto" id="${r.id}"><details${f.req === r.id || prop ? ' open' : ''}>
      <summary class="req-cab"><h3>${esc(r.id)} · ${esc(r.titulo)}</h3><span>${chip(st.icone + ' ' + st.rotulo, 'st-' + r.status)} ${r.impeditivo ? chip('pode impedir o pedido', 'forte') : ''}</span></summary>
      ${prop && pode ? `<aside class="recomendacao"><div><p class="rec-rotulo">Proposta do sistema</p><p class="rec-texto">Confirmar como "Atende"</p><p class="rec-motivo">Evidência(s) aceita(s): ${prop.evidencias.join(', ')}. Nenhuma pendente ou devolvida. A decisão é sua.</p></div><button class="btn primario" data-a="verificar-req" data-id="${esc(r.id)}" data-proposta="1">Conferir e confirmar</button></aside>` : ''}
      <p>${chip(NAT[r.natureza], '')}</p>
      <dl class="ficha">
        <dt>Fato exigido</dt><dd>${esc(r.fato)}</dd>
        <dt>Dispositivo</dt><dd>${esc(r.dispositivo)}</dd>
        <dt>Fontes</dt><dd>${r.fontes.map(id => { const fo = s.get('fontes', id); return `<a href="${app.link('admin', { f: id })}">${id}</a> ${fo ? chip({ aberta: '✓ aberta', reproducao: '≈ lida em reprodução', parcial: '◐ parcial', nao_aberta: '✕ não aberta' }[fo.situacao], 'fo-' + fo.situacao) : ''}`; }).join(' · ')}</dd>
        <dt>Data-base</dt><dd>${fmtData(r.dataBase)}</dd>
        <dt>Responsáveis</dt><dd>${r.responsaveis.map(x => app.pessoa(x)).join(' · ')}</dd>
        ${calc ? `<dt>Cálculo automático</dt><dd>${esc(calc.rotulo)} ${calc.atende === null ? '' : calc.atende ? chip('✓ atinge', 'st-atende') : chip('✕ não atinge', 'st-nao_atende')} <a href="#${r.calc === 'oito' ? 'oito' : 'docentes'}" data-a="rolar" data-alvo="${r.calc === 'oito' ? 'oito' : 'docentes'}">ver memória</a></dd>` : ''}
        <dt>Evidências</dt><dd>${ligadas.length ? ligadas.map(e => `<button class="link" data-a="evidencia" data-id="${esc(e.id)}">${esc(e.id)}</button> ${chipEv(e.situacao)}`).join(' · ') : 'Nenhuma evidência vinculada.'}</dd>
        <dt>Tarefas</dt><dd>${cartoes.map(c => `<button class="link" data-a="cartao" data-id="${esc(c.id)}">${esc(c.id)}</button>`).join(' · ') || '—'}</dd>
        <dt>Validação</dt><dd>${r.validacao ? `${esc(r.validacao.fundamento)} — ${app.pessoa(r.validacao.por)}, ${fmtData(r.validacao.em)}` : 'Não validado.'}</dd>
        ${r.notas ? `<dt>Notas</dt><dd>${esc(r.notas)}</dd>` : ''}
      </dl>
      <div class="f-acoes">${cartoes[0] ? `<button class="btn primario" data-a="cartao" data-id="${esc(cartoes[0].id)}">Abrir a tarefa deste requisito</button>` : ''}${pode ? `<button class="btn" data-a="verificar-req" data-id="${esc(r.id)}">Registrar verificação</button>` : ''}</div>
    </details></article>`;
  }).join('') || '<p class="painel">Nenhum requisito neste filtro.</p>'}
  ${blocoDocentes(app)}${blocoOito(app)}`;
}

export function depois(app, main) {
  const alvo = app.params.req && document.getElementById(app.params.req);
  if (alvo) requestAnimationFrame(() => alvo.scrollIntoView({ block: 'start' }));
}

export const acoes = {
  rolar: (app, el) => document.getElementById(el.dataset.alvo)?.scrollIntoView({ behavior: 'smooth' }),
  'verificar-req'(app, el) {
    const r = app.store.get('requisitos', el.dataset.id), prop = el.dataset.proposta && propostasRequisito(estadoDe(app.store)).find(x => x.id === r.id);
    const campos = [
      { n: 'status', r: 'Situação', t: 'select', o: Object.entries(STATUS_REQ).map(([k, v]) => [k, `${v.icone} ${v.rotulo}`]) },
      { n: 'fundamento', r: 'Fundamento da verificação (documento, página, extrato)', t: 'area', req: true, ajuda: 'Cite o documento autenticado ou o extrato do e-MEC. "Atende" exige evidência aceita vinculada ao requisito.' },
      { n: 'dataBase', r: 'Data-base do fato', t: 'date', req: true },
      { n: 'notas', r: 'Notas', t: 'area' },
    ];
    dialogoForm({ titulo: `${r.id} · registrar verificação`, campos, valores: { status: prop ? 'atende' : r.status, fundamento: prop ? `Evidências aceitas: ${prop.evidencias.join(', ')}.` : r.validacao?.fundamento || '', dataBase: r.dataBase, notas: r.notas }, enviar: 'Registrar', async aoEnviar(v) {
      if (v.status === 'atende' && !app.store.lista('evidencias').some(e => e.situacao === 'aceita' && (e.requisitos || []).includes(r.id))) throw new Error('Para marcar "Atende", vincule ao requisito ao menos uma evidência já aceita pelo validador.');
      await app.store.gravar([{ col: 'requisitos', rec: { ...r, status: v.status, dataBase: v.dataBase, notas: v.notas, validacao: v.status === 'a_verificar' ? null : { fundamento: v.fundamento, por: app.perfil().id, em: hojeISO() } }, acao: 'verificação de requisito', detalhe: `${STATUS_REQ[r.status].rotulo} → ${STATUS_REQ[v.status].rotulo}: ${v.fundamento}` }]);
    } });
  },
  'editar-docentes'(app) {
    const d = app.store.cfg('docentes');
    const campos = [
      { n: 'dataBase', r: 'Data-base', t: 'date', req: true },
      { n: 'total', r: 'Docentes únicos vinculados à mantida', t: 'number', ajuda: 'Cada pessoa conta uma vez, mesmo com vários contratos ou cursos.' },
      { n: 'tempoIntegral', r: 'Em regime de tempo integral', t: 'number' },
      { n: 'titulados', r: 'Com mestrado ou doutorado', t: 'number' },
      { t: 'titulo', r: 'Conciliação das fontes' },
      { n: 'conciliacao.contrato', r: 'Contratos conferidos', t: 'check' }, { n: 'conciliacao.regime', r: 'Regime de trabalho conferido', t: 'check' },
      { n: 'conciliacao.titulacao', r: 'Diplomas de titulação conferidos', t: 'check' }, { n: 'conciliacao.censo', r: 'Conciliado com o Censo da Educação Superior', t: 'check' },
      { n: 'validado', r: 'Denominador validado por Gestão de Pessoas e PI', t: 'check', ajuda: 'Só marque com as quatro conciliações concluídas. Libera a exibição do déficit em pessoas.' },
      { n: 'notas', r: 'Notas', t: 'area' },
    ];
    dialogoForm({ titulo: 'Censo docente', campos, valores: d, enviar: 'Gravar censo', async aoEnviar(v) {
      if (v.total !== null && ((v.tempoIntegral ?? 0) > v.total || (v.titulados ?? 0) > v.total)) throw new Error('Tempo integral e titulados não podem superar o total de docentes únicos.');
      if (v.validado && !Object.values(v.conciliacao).every(Boolean)) throw new Error('Conclua as quatro conciliações antes de validar o denominador.');
      if (v.validado && !v.total) throw new Error('Não é possível validar um denominador zero ou vazio.');
      await app.store.gravar([{ col: 'config', rec: { ...d, ...v, validadoPor: v.validado ? app.perfil().id : null }, acao: 'censo docente', detalhe: `total ${v.total ?? '—'}, TI ${v.tempoIntegral ?? '—'}, titulados ${v.titulados ?? '—'}${v.validado ? ', validado' : ''}` }]);
    } });
  },
};
