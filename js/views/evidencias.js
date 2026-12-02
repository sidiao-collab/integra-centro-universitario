// Evidências: registro único com múltiplos vínculos (indicadores, requisitos, cursos, cartões).
// Guarda-se a REFERÊNCIA a um repositório institucional privado; no modo de equipe é possível anexar
// arquivo a um bucket privado, lido por URL assinada conferida no servidor a cada acesso.
import { esc, chip, fmtData, fmtQuando, hojeISO, diasAte, dialogo, dialogoForm, toast, ordNat } from '../ui.js';
import { podeLerEvidencia, CLASSIFICACOES, ehGestor } from '../logic/fluxo.js';
import { autoAposEvidencia } from '../logic/recomendacoes.js';

const SIT = { enviada: '… enviada — aguarda validação', aceita: '✓ aceita', devolvida: '↩ devolvida' };

function campos(app) {
  const lista = [
    { n: 'titulo', r: '1. O que é?', t: 'text', req: true, max: 200, ajuda: 'Ex.: Relatório agregado de atendimentos da clínica.' },
    { n: 'origem', r: 'Origem / autoria (setor, sistema, documento)', t: 'text', req: true },
    { n: 'periodo', r: '2. De que período?', t: 'text', req: true, ajuda: 'Ex.: 2026/1; jan–jun/2026.' },
    { n: 'versao', r: 'Versão', t: 'text', req: true }, { n: 'unidade', r: 'Unidade (curso, clínica, laboratório, setor)', t: 'text' },
    { n: 'classificacao', r: 'Classificação de acesso', t: 'select', o: Object.entries(CLASSIFICACOES) },
    { n: 'validade', r: 'Validade / vencimento (se houver)', t: 'date' },
    { n: 'referencia', r: '3. Onde está guardado?', t: 'text', url: true, req: true, max: 500, ajuda: 'Endereço ou pasta no repositório da Faculdade. Não cole aqui o conteúdo do documento.' },
    { n: 'descricao', r: 'Descrição (dados agregados)', t: 'area', ajuda: 'Sem nomes de pacientes, assistidos, estudantes ou valores individuais de folha. Prontuários e processos do NPJ nunca são anexados: use totais.' },
    { t: 'titulo', r: 'Vínculos — a mesma evidência pode servir a vários itens' },
    { n: 'indicadores', r: 'Indicadores', t: 'multi', o: app.opcoesIndicadores() }, { n: 'requisitos', r: 'Requisitos', t: 'multi', o: app.opcoesRequisitos() }, { n: 'cursos', r: 'Cursos', t: 'multi', o: app.opcoesCursos() },
  ];
  // três perguntas primeiro; o restante vem preenchido e fica em "Mais campos"
  const ESS = ['titulo', 'periodo', 'referencia'];
  return [...ESS.map(n => lista.find(c => c.n === n)), ...lista.filter(c => !ESS.includes(c.n)).map(c => ({ ...c, av: true }))];
}
const novoId = app => 'EV-' + String(app.store.lista('evidencias').map(e => Number(e.id.slice(3)) || 0).reduce((a, b) => Math.max(a, b), 0) + 1).padStart(4, '0');

export function novaEvidencia(app, pre = {}) {
  const p = app.perfil();
  const cartao = pre.cartao && app.store.get('cartoes', pre.cartao);
  dialogoForm({ titulo: 'Enviar evidência', campos: campos(app), enviar: 'Enviar',
    intro: cartao ? `<p>Para a tarefa <strong>${esc(cartao.id)}</strong>. Entrega pedida: ${esc(cartao.produto || cartao.titulo)}</p><p class="nota">Vínculos com indicadores, requisitos e cursos já vêm preenchidos. Use dados agregados, sem nomes de pessoas.</p>` : '<p class="nota">Prefira enviar a partir da sua tarefa: os vínculos vêm preenchidos.</p>',
    valores: { classificacao: 'restrito', versao: '1', origem: app.cargo(p.id), indicadores: pre.indicadores || [], requisitos: pre.requisitos || [], cursos: pre.cursos || [] },
    async aoEnviar(v) {
      const rec = { id: novoId(app), v: 0, ...v, responsavel: p.id, situacao: 'enviada', parecer: null, autorizados: [], anexo: null, criadaEm: hojeISO(), versoes: [] };
      const mud = [{ col: 'evidencias', rec, acao: 'envio de evidência', detalhe: v.titulo }];
      let auto = null;
      if (pre.cartao) { const c = app.store.get('cartoes', pre.cartao); auto = autoAposEvidencia(c); mud.push({ col: 'cartoes', rec: { ...c, evidencias: [...c.evidencias, rec.id], ...(auto ? { fase: auto.fase } : {}) }, acao: auto ? 'automação' : 'evidência vinculada', detalhe: rec.id + (auto ? ' — ' + auto.motivo : '') }); }
      await app.store.gravar(mud); // evidência, vínculo e início automático no mesmo lote
      toast(`${rec.id} enviada.${auto ? ' A tarefa foi iniciada automaticamente.' : ''}`, 'ok');
      if (pre.cartao) app.abrirCartao(pre.cartao);
    } });
}

export function abrirEvidencia(app, id) {
  const s = app.store, e = s.get('evidencias', id), p = app.perfil(); if (!e) { toast('Evidência não encontrada.', 'erro'); return; }
  const cart = s.lista('cartoes').filter(c => c.evidencias.includes(id));
  if (!podeLerEvidencia(p, e, cart)) { dialogo({ titulo: `${id} · acesso restrito`, corpo: `<p>Esta evidência está classificada como <strong>${esc(e.classificacao)}</strong> e o seu perfil não tem autorização de leitura.</p><p>Responsável: ${esc(app.cargo(e.responsavel))}.</p>` }); return; }
  const valida = p.papel === 'validador' || p.papel === 'gestor', dono = e.responsavel === p.id || ehGestor(p);
  const hist = s.historicoDe('evidencias', id);
  const corpo = `<p class="meta">${chip(SIT[e.situacao], 'ev-' + e.situacao)} ${chip(e.classificacao, 'cls-' + e.classificacao)} versão ${esc(e.versao)}</p>
    <dl class="ficha"><dt>Origem / autoria</dt><dd>${esc(e.origem)}</dd><dt>Período</dt><dd>${esc(e.periodo)}</dd><dt>Unidade</dt><dd>${esc(e.unidade || '—')}</dd>
      <dt>Validade</dt><dd>${fmtData(e.validade)}${e.validade && diasAte(e.validade) < 60 ? ' ' + chip(diasAte(e.validade) < 0 ? '⚠ vencida' : '⚠ vence em ' + diasAte(e.validade) + ' dias', 'alerta') : ''}</dd>
      <dt>Responsável</dt><dd>${app.pessoa(e.responsavel)}</dd>
      <dt>Referência privada</dt><dd>${e.referencia ? (/^https?:\/\//i.test(e.referencia) ? `<a href="${esc(e.referencia)}" target="_blank" rel="noopener noreferrer">${esc(e.referencia)}</a>` : `<code>${esc(e.referencia)}</code>`) : '—'}</dd>
      <dt>Anexo</dt><dd>${e.anexo ? `<button class="btn mini" data-ae="abrir-anexo">Abrir anexo (autorização conferida agora)</button>` : app.backend.modo === 'equipe' ? 'Nenhum.' : 'Anexos de arquivo só existem no modo de equipe; aqui vale a referência privada.'}</dd>
      <dt>Descrição</dt><dd>${esc(e.descricao || '—')}</dd>
      <dt>Indicadores</dt><dd>${(e.indicadores || []).map(i => `<button class="link" data-a="indicador" data-id="${i}">${i}</button>`).join(' · ') || '—'}</dd>
      <dt>Requisitos</dt><dd>${(e.requisitos || []).join(' · ') || '—'}</dd>
      <dt>Cursos</dt><dd>${(e.cursos || []).map(c => esc(s.get('cursos', c)?.nome || c)).join(' · ') || '—'}</dd>
      <dt>Cartões</dt><dd>${cart.map(c => `<button class="link" data-a="cartao" data-id="${c.id}">${c.id}</button>`).join(' · ') || '—'}</dd>
      <dt>Parecer</dt><dd>${e.parecer ? `${esc(e.parecer.texto)} — ${app.pessoa(e.parecer.por)}, ${fmtData(e.parecer.em)}` : 'Sem parecer.'}</dd></dl>
    <div class="f-acoes">
      ${valida && e.situacao === 'enviada' ? '<button class="btn primario" data-ae="aceitar">✓ Aceitar</button><button class="btn" data-ae="devolver">↩ Devolver com justificativa</button>' : ''}
      ${dono && e.situacao !== 'aceita' ? '<button class="btn" data-ae="complementar">Complementar / nova versão</button>' : ''}
      ${dono && app.backend.modo === 'equipe' && e.situacao !== 'aceita' ? '<label class="btn">Anexar arquivo <input type="file" data-ae="arquivo" hidden></label>' : ''}
      ${valida && e.situacao === 'aceita' ? '<button class="btn" data-ae="reabrir">Reabrir validação</button>' : ''}
    </div>
    <details open><summary>Histórico (${hist.length})</summary><ul class="hist">${hist.map(h => `<li>${fmtQuando(h.quando)} · ${app.pessoa(h.quem)} · ${esc(h.acao)}${h.detalhe ? ' — ' + esc(h.detalhe) : ''}</li>`).join('') || '<li>Sem registros.</li>'}</ul></details>`;
  const dl = dialogo({ titulo: `${id} · ${e.titulo}`, corpo, largo: true });
  const reabrir = () => { dl.fechar(); abrirEvidencia(app, id); };
  const parecer = (situacao, rot, exige) => dialogoForm({ titulo: `${id} · ${rot}`, campos: [{ n: 'texto', r: exige ? 'Justificativa (o que falta ou está inadequado)' : 'Parecer (o que foi conferido)', t: 'area', req: true }], enviar: rot,
    async aoEnviar(v) { if (situacao === 'aceita' && e.responsavel === p.id) throw new Error('Quem enviou a evidência não a aceita: peça a outro validador.'); await s.gravar([{ col: 'evidencias', rec: { ...e, situacao, parecer: { texto: v.texto, por: p.id, em: hojeISO() } }, acao: rot.toLowerCase(), detalhe: v.texto }]); reabrir(); } });
  dl.el.addEventListener('change', async ev => {
    if (ev.target.dataset.ae !== 'arquivo' || !ev.target.files[0]) return; const arq = ev.target.files[0];
    if (arq.size > 20 * 1024 * 1024) { toast('Arquivo acima de 20 MB: use a referência ao repositório privado.', 'erro'); return; }
    try { const caminho = await app.backend.enviarAnexo(id, arq); await s.gravar([{ col: 'evidencias', rec: { ...e, anexo: { caminho, nome: arq.name, tamanho: arq.size } }, acao: 'anexo', detalhe: arq.name }]); reabrir(); } catch (err) { toast(err.message, 'erro'); }
  });
  dl.el.addEventListener('click', async ev => {
    const a = ev.target.closest('button[data-ae]')?.dataset.ae; if (!a) return;
    if (a === 'aceitar') parecer('aceita', 'Aceitar', false);
    if (a === 'devolver') parecer('devolvida', 'Devolver', true);
    if (a === 'reabrir') parecer('enviada', 'Reabrir validação', true);
    if (a === 'abrir-anexo') { try { window.open(await app.backend.urlAnexo(e.anexo.caminho), '_blank', 'noopener'); } catch (err) { toast(err.message, 'erro'); } }
    if (a === 'complementar') dialogoForm({ titulo: `${id} · complementar`, intro: e.parecer ? `<p><strong>Motivo da devolução:</strong> ${esc(e.parecer.texto)}</p>` : '', campos: [{ n: 'nota', r: 'O que foi complementado?', t: 'area', req: true }, ...campos(app)], valores: e, largo: true, enviar: 'Reenviar para validação',
      async aoEnviar(v) { const { nota, ...resto } = v; await s.gravar([{ col: 'evidencias', rec: { ...e, ...resto, versao: resto.versao === e.versao && /^\d+$/.test(e.versao) ? String(Number(e.versao) + 1) : resto.versao, situacao: 'enviada', versoes: [...(e.versoes || []), { versao: e.versao, referencia: e.referencia, ate: hojeISO() }] }, acao: 'complementação', detalhe: nota }]); reabrir(); } });
  });
}

export function render(app) {
  const s = app.store, f = app.params, p = app.perfil(), cart = s.lista('cartoes');
  const lista = s.lista('evidencias').filter(e => (!f.curso || (e.cursos || []).includes(f.curso)) && (!f.ind || (e.indicadores || []).includes(f.ind)) && (!f.req || (e.requisitos || []).includes(f.req)) && (!f.sit || e.situacao === f.sit) && (!f.cls || e.classificacao === f.cls) && (!f.resp || e.responsavel === f.resp)).sort((a, b) => ordNat(b.id, a.id));
  const sel = (nome, opts, rot) => `<label>${rot} <select name="${nome}" data-ac="filtro">${opts.map(([v, l]) => `<option value="${esc(v)}"${(f[nome] || '') === String(v) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  return `<section class="painel"><div class="linha-titulo"><h2>Evidências <small>(${lista.length})</small></h2>${p.papel !== 'leitor' ? '<button class="btn primario" data-a="nova-evidencia">+ Enviar evidência</button>' : ''}</div>
    <p>Cada evidência tem ID, origem, período, versão, unidade, classificação de acesso, validade, responsável e vínculos. Um relatório da clínica pode comprovar extensão; o indicador de infraestrutura pede dado próprio sobre adequação, acessibilidade, manutenção e uso.</p>
    <div class="filtros">${sel('sit', [['', 'Todas'], ...Object.entries(SIT)], 'Situação')}${sel('curso', [['', 'Todos'], ...app.opcoesCursos()], 'Curso')}${sel('ind', [['', 'Todos'], ...app.cat.map(i => [i.codigo, i.codigo])], 'Indicador')}${sel('req', [['', 'Todos'], ...s.lista('requisitos').map(r => [r.id, r.id])], 'Requisito')}${sel('cls', [['', 'Todas'], ...Object.keys(CLASSIFICACOES).map(k => [k, k])], 'Acesso')}</div>
    ${lista.length ? `<div class="rolagem" tabindex="0" role="group" aria-label="Tabela: role para os lados"><table class="tabela"><thead><tr><th>ID</th><th>Título</th><th>Período · versão</th><th>Acesso</th><th>Situação</th><th>Validade</th><th>Responsável</th><th>Vínculos</th></tr></thead><tbody>
    ${lista.map(e => { const le = podeLerEvidencia(p, e, cart.filter(c => c.evidencias.includes(e.id)));
      return `<tr><th scope="row"><button class="link forte" data-a="evidencia" data-id="${e.id}">${e.id}</button></th><td>${le ? esc(e.titulo) : '<em>conteúdo restrito ao seu perfil</em>'}</td><td>${le ? esc(e.periodo) + ' · v' + esc(e.versao) : '—'}</td><td>${chip(e.classificacao, 'cls-' + e.classificacao)}</td><td>${chip(SIT[e.situacao], 'ev-' + e.situacao)}</td><td>${fmtData(e.validade)}</td><td>${app.pessoa(e.responsavel)}</td><td>${[...(e.indicadores || []), ...(e.requisitos || [])].join(', ') || '—'}</td></tr>`; }).join('')}
    </tbody></table></div>` : '<p class="vazio-msg">Nenhuma evidência registrada neste filtro. Envie a primeira a partir de um cartão ou pelo botão acima.</p>'}
  </section>`;
}
export const acoes = { 'nova-evidencia': app => novaEvidencia(app) };
