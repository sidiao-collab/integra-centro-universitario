// Checklist geral: tudo o que precisa estar pronto, em um só lugar, com porcentagem por bloco e geral.
// Os itens são lidos das outras telas; marcar aqui só é possível nos itens próprios e nos da lista da visita.
import { esc, chip, dialogoForm, hojeISO, toast } from '../ui.js';
import { montarChecklist, blocoDaTela, progressoDe } from '../logic/checklist.js';
import { estadoDe } from '../logic/recomendacoes.js';
import { ehGestor } from '../logic/fluxo.js';

export const checklistDe = app => montarChecklist(estadoDe(app.store), app.cat, app.versao);

// <progress> nativo: acessível e sem estilo embutido (a política de segurança do site bloqueia style="").
export const barra = (p, rotulo) => `<progress class="prog" max="100" value="${p}" aria-label="${esc(rotulo)}: ${p}%">${p}%</progress>`;

/** Faixa de progresso do bloco, mostrada no topo das telas de acompanhamento. */
export function faixaProgresso(app) {
  const c = checklistDe(app), b = blocoDaTela(app.aba, c, app.params); if (!b) return '';
  return `<a class="prog-faixa" href="${app.link('checklist', { g: b.ancora })}"><span class="prog-txt"><strong>${b.pct}%</strong> ${esc(b.titulo)} <small>${String(b.feitos).replace('.', ',')} de ${b.total} · geral ${c.pct}%</small><span class="sr"> — abrir o checklist geral</span></span>${barra(b.pct, b.titulo)}</a>`;
}

const EST = { feito: ['✓ feito', 'st-atende'], parcial: ['◐ em andamento', 'st-a_verificar'], pendente: ['○ pendente', ''] };

export function render(app) {
  const c = checklistDe(app), f = app.params, p = app.perfil(), gestor = ehGestor(p), meu = progressoDe(p.id, c);
  const so = f.ver || 'todos';
  const mostra = i => so === 'todos' || (so === 'pendentes' ? i.estado !== 'feito' : so === 'meus' ? i.quem === p.id : true);
  const alvo = i => i.link ? `<a href="${app.link(i.link.aba, i.link.params)}">${esc(i.titulo)}</a>` : i.cartao ? `<button class="link" data-a="cartao" data-id="${esc(i.cartao)}">${esc(i.titulo)}</button>` : i.indicador ? `<button class="link" data-a="indicador" data-id="${esc(i.indicador)}">${esc(i.titulo)}</button>` : esc(i.titulo);
  const marca = i => i.proprio ? `<input type="checkbox" data-ac="check-proprio" data-id="${esc(i.proprio)}" aria-label="Marcar: ${esc(i.titulo)}"${i.feito ? ' checked' : ''}${gestor ? '' : ' disabled'}>`
    : i.agenda ? `<input type="checkbox" data-ac="agenda-check" data-k="${esc(i.agenda)}" aria-label="Marcar: ${esc(i.titulo)}"${i.feito ? ' checked' : ''}${gestor ? '' : ' disabled'}>`
    : `<span class="marca m-${i.estado}" aria-hidden="true">${i.estado === 'feito' ? '✓' : i.estado === 'parcial' ? '◐' : '○'}</span>`;
  return `<section class="painel check-topo"><div class="linha-titulo"><h2>Checklist geral</h2><div class="so-tela">${gestor ? '<button class="btn" data-a="novo-item">+ Item próprio</button> ' : ''}<button class="btn" data-a="imprimir">Imprimir</button></div></div>
      <p class="check-pct"><strong>${c.pct}%</strong> <span>da preparação concluída · ${String(c.feitos).replace('.', ',')} de ${c.total} itens</span></p>${barra(c.pct, 'Checklist geral')}
      ${c.alertas.length ? `<p class="destaque">⚠ ${c.alertas.length} requisito(s) marcado(s) como "não atende". A porcentagem não afasta um impedimento: ${c.alertas.map(a => `<a href="${app.link(a.link.aba, a.link.params)}">${esc(a.id)}</a>`).join(', ')}.</p>` : ''}
      <p class="nota">Cada item lê a situação da tela de origem e se atualiza sozinho; toque no item para ir até lá. Itens em andamento contam parcialmente. Esta porcentagem mede a preparação: não é o CI simulado, não é a elegibilidade e não indica chance de deferimento.</p>
      ${meu.total ? `<p>Sob sua responsabilidade: <strong>${meu.pct}%</strong> (${String(meu.feitos).replace('.', ',')} de ${meu.total}). <a href="${app.link('checklist', { ver: 'meus' })}">Ver só os meus</a></p>` : ''}
      <div class="filtros so-tela"><label>Mostrar <select name="ver" data-ac="filtro">${[['todos', 'Todos os itens'], ['pendentes', 'Só o que falta'], ['meus', 'Só os meus']].map(([v, l]) => `<option value="${v}"${so === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label></div>
    </section>
    <section class="check-resumo" aria-label="Progresso por bloco">${c.grupos.map(g => `<a class="tile" href="#g-${g.id}" data-a="rolar" data-alvo="g-${g.id}"><strong>${g.pct}%</strong><span>${esc(g.titulo)}</span><small>${String(g.feitos).replace('.', ',')} de ${g.total}</small>${barra(g.pct, g.titulo)}</a>`).join('')}</section>
    ${c.grupos.map(g => { const its = g.itens.filter(mostra); if (!its.length && so !== 'todos') return '';
      return `<article class="painel compacto check-grupo" id="g-${g.id}"><details${f.g === g.id || so !== 'todos' || c.grupos.length === 1 ? ' open' : ''}>
        <summary><h3>${esc(g.titulo)}</h3><span class="check-g-pct"><strong>${g.pct}%</strong> <small>${String(g.feitos).replace('.', ',')}/${g.total}</small></span></summary>
        ${barra(g.pct, g.titulo)}
        <p class="so-tela"><a href="${app.link(g.link.aba, g.link.params)}">Abrir a tela de acompanhamento deste bloco →</a></p>
        <ul class="check-lista">${its.map(i => `<li class="ci-${i.estado}${i.alerta ? ' ci-alerta' : ''}">${marca(i)}<div><p class="ci-t">${alvo(i)}</p><p class="ci-d">${chip(i.alerta ? '✕ não atende' : EST[i.estado][0], i.alerta ? 'st-nao_atende' : EST[i.estado][1])} ${i.quem ? `<span class="meta-l">${app.pessoa(i.quem)}</span>` : ''} ${i.detalhe ? `<span class="meta-l">${esc(i.detalhe)}</span>` : ''}${i.proprio && gestor ? ` <button class="link" data-a="remover-item" data-id="${esc(i.proprio)}">remover</button>` : ''}</p></div></li>`).join('')}</ul>
      </details></article>`; }).join('')}`;
}

export function depois(app) { const g = app.params.g && document.getElementById('g-' + app.params.g); if (g) requestAnimationFrame(() => g.scrollIntoView({ block: 'start' })); }

const registro = app => app.store.cfg('checklist') || { id: 'checklist', v: 0, itens: [] };
export const acoes = {
  rolar: (app, el) => { const a = document.getElementById(el.dataset.alvo); if (a) { a.querySelector('details').open = true; a.scrollIntoView({ behavior: 'smooth' }); } },
  imprimir: () => { document.querySelectorAll('.check-grupo details').forEach(d => { d.open = true; }); window.print(); },
  'novo-item'(app) {
    dialogoForm({ titulo: 'Novo item próprio', intro: '<p class="nota">Use para algo que não está em nenhuma outra tela. O que já existe como requisito, indicador, curso ou tarefa entra sozinho no checklist.</p>', campos: [{ n: 'titulo', r: 'O que precisa estar pronto?', t: 'text', req: true, max: 200 }, { n: 'quem', r: 'Quem responde', t: 'select', o: app.opcoesPerfis() }], valores: { quem: app.perfil().id }, enviar: 'Adicionar', async aoEnviar(v) {
      const r = registro(app), n = r.itens.reduce((m, x) => Math.max(m, Number(x.id) || 0), 0) + 1;
      await app.store.gravar([{ col: 'config', rec: { ...r, itens: [...r.itens, { id: String(n), titulo: v.titulo, quem: v.quem, feito: false, por: null, em: null }] }, acao: 'checklist', detalhe: 'novo item: ' + v.titulo }]); toast('Item adicionado ao checklist.', 'ok');
    } });
  },
  async 'remover-item'(app, el) { const r = registro(app), it = r.itens.find(x => x.id === el.dataset.id); await app.gravar([{ col: 'config', rec: { ...r, itens: r.itens.filter(x => x.id !== el.dataset.id) }, acao: 'checklist', detalhe: 'item removido: ' + (it?.titulo || '') }]); },
};
export const mudancas = {
  'check-proprio'(app, el) { const r = registro(app); app.gravar([{ col: 'config', rec: { ...r, itens: r.itens.map(x => (x.id === el.dataset.id ? { ...x, feito: el.checked, por: el.checked ? app.cargo(app.perfil().id) : null, em: el.checked ? hojeISO() : null } : x)) }, acao: 'checklist', detalhe: `${el.checked ? 'feito' : 'reaberto'}: ${r.itens.find(x => x.id === el.dataset.id)?.titulo || ''}` }]); },
};
