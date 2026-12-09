// Carteira por curso e por ofertante.
import { esc, chip, dialogoForm, hojeISO, fmtData } from '../ui.js';
import { contarOito, ROTULO_OFERTANTE } from '../logic/elegibilidade.js';
import { ROTULO_FASE, ehGestor } from '../logic/fluxo.js';
import { CANDIDATOS_CONFERENCIA } from '../../data/seed.js';

const ATO = { '': 'não identificado', autorizacao: 'autorização', reconhecimento: 'reconhecimento', renovacao: 'renovação de reconhecimento' };
const AVAL = { '': 'não identificada', in_loco: 'visita in loco', dispensa: 'dispensa de visita', ambiguo: 'registro ambíguo' };
const NIVEL = { graduacao: 'Graduação', tecnico: 'Técnico (educação profissional)', pos: 'Pós-graduação', idiomas: 'Idiomas / livre' };

export function render(app) {
  const s = app.store, f = app.params, cursos = s.lista('cursos'), oito = contarOito(cursos), cart = s.lista('cartoes').filter(c => !c.arquivado);
  const comInd = f.ind ? new Set(cart.filter(c => c.indicadores.includes(f.ind)).flatMap(c => c.cursos)) : null;
  const lista = cursos.filter(c => (!f.c || c.id === f.c) && (!comInd || comInd.has(c.id)) && (!f.of || c.ofertante === f.of));
  const sel = (nome, opts, rot) => `<label>${rot} <select name="${nome}" data-ac="filtro">${opts.map(([v, l]) => `<option value="${esc(v)}"${(f[nome] || '') === String(v) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  return `<section class="painel"><h2>Cursos e ofertas <small>(${lista.length} de ${cursos.length})</small></h2>
    <p>12 cursos divulgados no bloco de graduação, 2 tecnológicos divulgados no catálogo e ofertas em verificação. A coluna "divulgado" guarda apenas a fonte da divulgação; ofertante, ato e elegibilidade são conferidos à parte.</p>
    <div class="filtros">${sel('c', [['', 'Todos os cursos'], ...app.opcoesCursos()], 'Curso')}
      ${sel('ind', [['', '—'], ...app.cat.map(i => [i.codigo, `${i.codigo} ${i.titulo.slice(0, 50)}`])], 'Contribuem para o indicador')}
      ${sel('of', [['', 'Todos'], ...Object.entries(ROTULO_OFERTANTE)], 'Ofertante')}
      ${Object.keys(f).length ? `<a class="btn mini" href="${app.link('cursos')}">Limpar</a>` : ''}</div>
    <p><strong>${oito.total}</strong> comprovados para os oito · <strong>${CANDIDATOS_CONFERENCIA.length}</strong> candidatos à conferência (PDI) · <a href="${app.link('elegibilidade', { req: 'R05' })}">ver motivos individuais</a></p>
  </section>
  <div class="grade-cursos">${lista.map(c => {
    const ex = oito.excluidos.find(x => x.id === c.id), cs = cart.filter(k => k.cursos.includes(c.id));
    const inds = [...new Set(cs.flatMap(k => k.indicadores))].sort((a, b) => a.localeCompare(b, 'pt', { numeric: true }));
    const evs = s.lista('evidencias').filter(e => (e.cursos || []).includes(c.id));
    return `<article class="painel curso compacto" id="curso-${c.id}"><details${f.c === c.id || lista.length === 1 ? ' open' : ''}>
      <summary><h3>${esc(c.nome)}</h3><span>${chip(NIVEL[c.nivel], c.nivel === 'graduacao' ? '' : 'alerta')} ${CANDIDATOS_CONFERENCIA.includes(c.id) ? chip('candidato à conferência', '') : ''} ${ex ? chip('✕ não conta para os oito', 'st-a_verificar') : chip('✓ conta para os oito', 'st-atende')}</span></summary>
      <dl class="ficha">
        <dt>Divulgado</dt><dd>${esc(c.divulgado?.onde || '—')} <a href="${app.link('admin', { f: c.divulgado?.fonte })}">${esc(c.divulgado?.fonte || '')}</a></dd>
        <dt>Grau · formato</dt><dd>${esc(c.grau)} · ${esc(c.formato)}</dd>
        <dt>Ofertante</dt><dd>${chip(ROTULO_OFERTANTE[c.ofertante], c.ofertante === 'propria' ? 'st-atende' : 'st-a_verificar')}</dd>
        <dt>Código e-MEC</dt><dd>${esc(c.codigoEmec || 'não informado')}</dd>
        <dt>Ato</dt><dd>${esc(ATO[c.ato.tipo || ''])}${c.ato.numero ? ' · ' + esc(c.ato.numero) : ''} ${c.ato.verificado ? chip('✓ verificado', 'st-atende') : chip('? não verificado', 'st-a_verificar')}</dd>
        <dt>Avaliação externa</dt><dd>${esc(AVAL[c.avaliacao.tipo || ''])}${c.avaliacao.conceito ? ' · conceito ' + c.avaliacao.conceito : ''} ${c.avaliacao.verificada ? chip('✓ verificada', 'st-atende') : chip('? não verificada', 'st-a_verificar')}${c.conceitoRelatadoPdi ? `<br><small>PDI relata conceito ${c.conceitoRelatadoPdi} — relato, não homologação.</small>` : ''}</dd>
        <dt>Coordenação</dt><dd>${app.pessoa(c.coordenacao)}</dd>
        ${ex ? `<dt>Por que não conta</dt><dd><ul class="motivos">${ex.motivos.map(m => `<li>${esc(m)}</li>`).join('')}</ul></dd>` : ''}
        <dt>Cartões</dt><dd>${cs.map(k => `<button class="link" data-a="cartao" data-id="${esc(k.id)}">${esc(k.id)}</button> <small>${esc(ROTULO_FASE[k.fase])}</small>`).join(' · ') || '—'} ${cs.length ? `<a href="${app.link('kanban', { curso: c.id })}">(abrir no Kanban)</a>` : ''}</dd>
        <dt>Indicadores</dt><dd>${inds.map(i => `<button class="link" data-a="indicador" data-id="${esc(i)}">${esc(i)}</button>`).join(' · ') || '—'}</dd>
        <dt>Evidências</dt><dd>${evs.length ? `<a href="${app.link('evidencias', { curso: c.id })}">${evs.length} registrada(s), ${evs.filter(e => e.situacao === 'aceita').length} aceita(s)</a>` : 'nenhuma'}</dd>
        ${c.notas ? `<dt>Notas</dt><dd>${esc(c.notas)}</dd>` : ''}
      </dl>
      ${ehGestor(app.perfil()) ? `<button class="btn" data-a="editar-curso" data-id="${esc(c.id)}">Conferência regulatória</button>` : ''}
    </details></article>`; }).join('')}</div>`;
}

export const acoes = {
  'editar-curso'(app, el) {
    const c = app.store.get('cursos', el.dataset.id), outros = app.store.lista('cursos').filter(x => x.id !== c.id).map(x => [x.id, x.nome]);
    const campos = [
      { n: 'nivel', r: 'Nível', t: 'select', o: Object.entries(NIVEL) }, { n: 'grau', r: 'Grau', t: 'text' }, { n: 'formato', r: 'Formato de oferta', t: 'text' },
      { n: 'ofertante', r: 'Ofertante (conferida em documento)', t: 'select', o: Object.entries(ROTULO_OFERTANTE) },
      { n: 'codigoEmec', r: 'Código do curso no e-MEC', t: 'text', max: 20 }, { n: 'denominacaoEmec', r: 'Denominação no e-MEC', t: 'text' },
      { n: 'mesmoCursoQue', r: 'É segundo registro do mesmo curso?', t: 'select', o: [['', 'Não'], ...outros], ajuda: 'Oferta/polo adicional, reedição de portaria ou mudança de denominação não somam.' },
      { t: 'titulo', r: 'Ato' },
      { n: 'ato.tipo', r: 'Tipo do ato', t: 'select', o: Object.entries(ATO) }, { n: 'ato.numero', r: 'Portaria / publicação', t: 'text' }, { n: 'ato.data', r: 'Data do ato', t: 'date' }, { n: 'ato.verificado', r: 'Ato verificado no e-MEC/DOU', t: 'check' },
      { t: 'titulo', r: 'Avaliação externa' },
      { n: 'avaliacao.tipo', r: 'Tipo', t: 'select', o: Object.entries(AVAL) }, { n: 'avaliacao.conceito', r: 'Conceito de curso (CC) da visita', t: 'select', o: [['', '—'], ...[1, 2, 3, 4, 5].map(n => [n, String(n)])] },
      { n: 'avaliacao.data', r: 'Data da visita', t: 'date' }, { n: 'avaliacao.relatorio', r: 'Relatório (código/ referência privada)', t: 'text' }, { n: 'avaliacao.verificada', r: 'Relatório verificado', t: 'check' },
      { n: 'fundamentoAnalise', r: 'Análise expressa (dispensa de visita ou registro ambíguo)', t: 'area', ajuda: 'Obrigatória para contar um curso sem visita in loco clara. Cite o fundamento normativo.' },
      { n: 'homologado', r: 'Homologado pelo PI para a contagem dos oito', t: 'check' }, { n: 'notas', r: 'Notas', t: 'area' },
    ];
    const val = { ...c, mesmoCursoQue: c.mesmoCursoQue || '', ato: { ...c.ato, tipo: c.ato.tipo || '' }, avaliacao: { ...c.avaliacao, tipo: c.avaliacao.tipo || '', conceito: c.avaliacao.conceito || '' }, fundamentoAnalise: c.analiseExpressa?.fundamento || '' };
    dialogoForm({ titulo: `${c.nome} · conferência regulatória`, campos, valores: val, largo: true, enviar: 'Gravar conferência', async aoEnviar(v) {
      const { fundamentoAnalise, ...r } = v;
      r.ato.tipo = r.ato.tipo || null; r.avaliacao.tipo = r.avaliacao.tipo || null; r.avaliacao.conceito = r.avaliacao.conceito ? Number(r.avaliacao.conceito) : null; r.mesmoCursoQue = r.mesmoCursoQue || null;
      if (r.homologado && app.perfil().id !== 'pi' && app.perfil().papel !== 'gestor') throw new Error('A homologação cabe ao PI.');
      r.analiseExpressa = fundamentoAnalise ? { fundamento: fundamentoAnalise, validadaPor: app.perfil().id, em: hojeISO() } : null;
      await app.store.gravar([{ col: 'cursos', rec: { ...c, ...r }, acao: 'conferência regulatória', detalhe: `ofertante: ${r.ofertante}; ato: ${r.ato.tipo || '—'}${r.ato.verificado ? ' (verificado)' : ''}; homologado: ${r.homologado ? 'sim' : 'não'}` }]);
    } });
  },
};
