// Evidências: registro único com múltiplos vínculos (indicadores, requisitos, cursos, cartões).
// Guarda-se a REFERÊNCIA a um repositório institucional privado; no modo de equipe é possível anexar
// arquivo a um bucket privado, lido por URL assinada conferida no servidor a cada acesso.
import { esc, chip, fmtData, fmtQuando, hojeISO, diasAte, dialogo, dialogoForm, toast, ordNat, AVISO_EMAIL } from '../ui.js';
import { podeLerEvidencia, CLASSIFICACOES, ehGestor } from '../logic/fluxo.js';
import { autoAposEvidencia } from '../logic/recomendacoes.js';
import { agoraISO } from '../store.js';
import { blocoExemplos, dialogoFormIA } from './comum.js';
import { conferenciasEvidencia, criteriosDe } from '../logic/conferencias.js';
import { anexosSelaveis, calcularSelos, hashCurto } from '../logic/selo.js';

const SIT = { enviada: '… enviada — aguarda validação', aceita: '✓ aceita', devolvida: '↩ devolvida' };

const LIMITE_MB = 20;
const semestre = () => { const d = new Date(); return `${d.getFullYear()}/${d.getMonth() < 6 ? 1 : 2}`; };
const anexosDe = e => e.anexos?.length ? e.anexos : e.anexo ? [e.anexo] : [];
function campos(app, { entrega = false } = {}) {
  const equipe = app.backend.modo === 'equipe';
  const lista = [
    { n: 'titulo', r: 'O que é?', t: 'text', req: true, max: 200, ajuda: 'Ex.: Relatório de atendimentos da clínica – 2026/2.' },
    { n: 'arquivos', r: 'Anexar arquivo (foto, PDF, planilha…)', t: 'file', ajuda: equipe ? `Pode escolher mais de um. Até ${LIMITE_MB} MB cada. Só quem tem autorização abre.` : 'Modo de demonstração: o arquivo não é guardado, fica só o nome.' },
    { n: 'referencia', r: 'Ou informe o link / a pasta onde está', t: 'text', url: true, max: 500, ajuda: 'Opcional se você anexou o arquivo.' },
    ...(entrega ? [{ n: 'concluir', r: 'Com este envio, minha parte está concluída: mandar para aprovação', t: 'check' }] : []),
    { n: 'periodo', r: 'Período a que se refere', t: 'text', req: true, ajuda: 'Ex.: 2026/1; jan–jun/2026.' },
    { n: 'origem', r: 'Origem / autoria (setor, sistema, documento)', t: 'text', req: true },
    { n: 'versao', r: 'Versão', t: 'text', req: true }, { n: 'unidade', r: 'Unidade (curso, clínica, laboratório, setor)', t: 'text' },
    { n: 'classificacao', r: 'Classificação de acesso', t: 'select', o: Object.entries(CLASSIFICACOES) },
    { n: 'validade', r: 'Validade / vencimento (se houver)', t: 'date' },
    { n: 'descricao', r: 'Descrição (dados agregados)', t: 'area', ajuda: 'Sem nomes de pacientes, assistidos, estudantes ou valores individuais de folha. Prontuários e processos do NPJ nunca são anexados: use totais.' },
    { t: 'titulo', r: 'Vínculos — a mesma evidência pode servir a vários itens' },
    { n: 'indicadores', r: 'Indicadores', t: 'multi', o: app.opcoesIndicadores() }, { n: 'requisitos', r: 'Requisitos', t: 'multi', o: app.opcoesRequisitos() }, { n: 'cursos', r: 'Cursos', t: 'multi', o: app.opcoesCursos() },
  ];
  // o essencial primeiro (o que é + arquivo ou link); o restante já vem preenchido e fica em "Mais campos"
  const ESS = ['titulo', 'arquivos', 'referencia', 'concluir'];
  return [...ESS.map(n => lista.find(c => c.n === n)).filter(Boolean), ...lista.filter(c => !ESS.includes(c.n)).map(c => ({ ...c, av: true }))];
}
/** Confere e envia os arquivos escolhidos; devolve a lista de anexos a gravar na evidência. */
async function enviarArquivos(app, id, arquivos) {
  const grande = arquivos.find(a => a.size > LIMITE_MB * 1024 * 1024);
  if (grande) throw new Error(`"${grande.name}" passa de ${LIMITE_MB} MB. Reduza o arquivo ou informe o link de onde ele está.`);
  const out = [];
  for (const arq of arquivos) out.push({ caminho: app.backend.modo === 'equipe' ? await app.backend.enviarAnexo(id, arq) : null, nome: arq.name, tamanho: arq.size });
  return out;
}
// No modo de equipe a pessoa não enxerga as evidências restritas dos outros: um número sequencial repetiria
// identificadores já usados (envio recusado, e o anexo cairia na pasta de outra evidência). Lá o identificador é único.
const novoId = app => app.backend.modo === 'equipe'
  ? 'EV-' + Date.now().toString(36).toUpperCase() + '-' + crypto.randomUUID().slice(0, 4).toUpperCase()
  : 'EV-' + String(app.store.lista('evidencias').map(e => Number(e.id.slice(3)) || 0).reduce((a, b) => Math.max(a, b), 0) + 1).padStart(4, '0');

/** "O que conferir": critério de aceite das tarefas ligadas e as conferências automáticas dos dados cadastrais. */
function blocoConferir(e, cart, p, hoje) {
  const crit = criteriosDe(cart), conf = conferenciasEvidencia(e, cart, hoje, p.id);
  return `<section class="conferir" aria-label="O que conferir"><h3>O que conferir</h3>
    ${crit.length ? `<ul class="lista">${crit.map(k => `<li><strong>${esc(k.id)}</strong> · critério de aceite: ${esc(k.aceite)}</li>`).join('')}</ul>` : '<p class="nota">Nenhuma tarefa vinculada tem critério de aceite.</p>'}
    <ul class="conf-lista">${conf.map(x => `<li class="${x.ok === false ? 'conf-nao' : x.ok ? 'conf-ok' : ''}"><span aria-hidden="true">${x.ok === false ? '✕' : x.ok ? '✓' : '•'}</span> ${esc(x.texto)}</li>`).join('')}</ul>
    <p class="nota">Estas conferências olham só os dados cadastrais. O conteúdo do arquivo é você quem confere: use "Visualizar".</p></section>`;
}
/** Prévia em texto, sem abrir a evidência: texto do documento (quando guardado), descrição e onde está o arquivo. */
function previaLinha(e) {
  const corpo = e.previaTexto ? `<pre class="previa-texto">${esc(e.previaTexto.length > 3000 ? e.previaTexto.slice(0, 3000) + ' […] texto completo: abra a evidência' : e.previaTexto)}</pre>` : '<p class="nota">Sem texto guardado para prévia: abra a evidência para ver o anexo.</p>';
  return `<details class="ev-previa"><summary>👁 Prévia</summary>${e.previaDe ? `<p class="nota">${esc(e.previaDe)}</p>` : ''}${e.descricao ? `<p>${esc(e.descricao)}</p>` : ''}${corpo}</details>`;
}
const EXT_IMG = /\.(png|jpe?g|gif|webp)$/i, EXT_PDF = /\.pdf$/i;
/** Visualização do anexo dentro do diálogo (imagem ou PDF). Outros tipos: orienta a abrir em outra aba. O acesso é conferido no servidor a cada pedido. */
async function previaDe(app, anexo) {
  const url = await app.backend.urlAnexo(anexo.caminho), nome = String(anexo.nome || '');
  if (EXT_IMG.test(nome)) { const i = document.createElement('img'); i.src = url; i.alt = `Visualização de ${nome}`; return i; }
  if (EXT_PDF.test(nome)) { const f = document.createElement('iframe'); f.src = url; f.title = `Visualização de ${nome}`; f.referrerPolicy = 'no-referrer'; return f; }
  const p = document.createElement('p'); p.textContent = `"${nome}" não abre aqui. Use "Abrir" para ver em outra aba ou baixar.`; return p;
}

export function novaEvidencia(app, pre = {}) {
  const p = app.perfil();
  const cartao = pre.cartao && app.store.get('cartoes', pre.cartao);
  const podeConcluir = !!cartao && !!cartao.aprovador && !cartao.bloqueio && ['planejar', 'fazer', 'execucao'].includes(cartao.fase) && (cartao.executor === p.id || ehGestor(p));
  const cs = campos(app, { entrega: podeConcluir });
  dialogoForm({ titulo: cartao ? 'Entregar: enviar evidência' : 'Enviar evidência', campos: cs, enviar: 'Enviar',
    intro: cartao ? `<p>Para a tarefa <strong>${esc(cartao.id)}</strong>. Entrega pedida: ${esc(cartao.produto || cartao.titulo)}</p><p class="nota">Diga o que é e anexe o arquivo (ou informe o link). O resto já vem preenchido. Use dados agregados, sem nomes de pessoas.</p>${blocoExemplos(app, cartao, { aberto: false })}` : '<p class="nota">Diga o que é e anexe o arquivo (ou informe o link). Prefira enviar a partir da sua tarefa: os vínculos vêm preenchidos.</p>',
    valores: { classificacao: 'restrito', versao: '1', periodo: semestre(), concluir: podeConcluir, origem: app.cargo(p.id), indicadores: pre.indicadores || [], requisitos: pre.requisitos || [], cursos: pre.cursos || [] },
    async aoEnviar(v) {
      const { arquivos = [], concluir, ...dados } = v;
      if (!arquivos.length && !dados.referencia) throw new Error('Anexe o arquivo ou informe o link / a pasta onde ele está.');
      const id = novoId(app), anexos = await enviarArquivos(app, id, arquivos);
      const rec = { id, v: 0, ...dados, responsavel: p.id, situacao: 'enviada', parecer: null, autorizados: [], anexos, anexo: anexos[0] || null, criadaEm: hojeISO(), versoes: [] };
      const mud = [{ col: 'evidencias', rec, acao: 'envio de evidência', detalhe: dados.titulo + (anexos.length ? ` (${anexos.length} anexo${anexos.length > 1 ? 's' : ''})` : '') }];
      let aviso = '';
      if (pre.cartao) {
        const c = app.store.get('cartoes', pre.cartao), base = { ...c, evidencias: [...c.evidencias, rec.id] };
        if (concluir && podeConcluir) { // entrega em um passo: evidência + subtarefas + envio para aprovação, no mesmo lote
          mud.push({ col: 'cartoes', rec: { ...base, subtarefas: c.subtarefas.map(t => ({ ...t, ok: true })), fase: 'validacao', enviadoEm: agoraISO() }, acao: 'automação', detalhe: `${rec.id} — entrega em um passo: enviada para aprovação` });
          aviso = ` Tarefa enviada para ${app.cargo(c.aprovador)} aprovar.`;
        } else { const auto = autoAposEvidencia(c); mud.push({ col: 'cartoes', rec: { ...base, ...(auto ? { fase: auto.fase } : {}) }, acao: auto ? 'automação' : 'evidência vinculada', detalhe: rec.id + (auto ? ' — ' + auto.motivo : '') }); if (auto) aviso = ' A tarefa foi iniciada automaticamente.'; }
      }
      await app.store.gravar(mud);
      toast(`${rec.id} enviada.${aviso}`, 'ok');
      if (pre.cartao && !(concluir && podeConcluir)) app.abrirCartao(pre.cartao);
    } });
}

export function abrirEvidencia(app, id) {
  const s = app.store, e = s.get('evidencias', id), p = app.perfil(); if (!e) { toast('Evidência não encontrada.', 'erro'); return; }
  const cart = s.lista('cartoes').filter(c => c.evidencias.includes(id));
  if (!podeLerEvidencia(p, e, cart)) { dialogo({ titulo: `${id} · acesso restrito`, corpo: `<p>Esta evidência está classificada como <strong>${esc(e.classificacao)}</strong> e o seu perfil não tem autorização de leitura.</p><p>Responsável: ${esc(app.cargo(e.responsavel))}.</p>` }); return; }
  const valida = p.papel === 'validador' || ehGestor(p), dono = e.responsavel === p.id || ehGestor(p);
  const hist = s.historicoDe('evidencias', id);
  const corpo = `<p class="meta">${chip(SIT[e.situacao], 'ev-' + e.situacao)} ${chip(e.classificacao, 'cls-' + e.classificacao)} versão ${esc(e.versao)}</p>
    <dl class="ficha"><dt>Origem / autoria</dt><dd>${esc(e.origem)}</dd><dt>Período</dt><dd>${esc(e.periodo)}</dd><dt>Unidade</dt><dd>${esc(e.unidade || '—')}</dd>
      <dt>Validade</dt><dd>${fmtData(e.validade)}${e.validade && diasAte(e.validade) < 60 ? ' ' + chip(diasAte(e.validade) < 0 ? '⚠ vencida' : '⚠ vence em ' + diasAte(e.validade) + ' dias', 'alerta') : ''}</dd>
      <dt>Responsável</dt><dd>${app.pessoa(e.responsavel)}</dd>
      <dt>Referência privada</dt><dd>${e.referencia ? (/^https?:\/\//i.test(e.referencia) ? `<a href="${esc(e.referencia)}" target="_blank" rel="noopener noreferrer">${esc(e.referencia)}</a>` : `<code>${esc(e.referencia)}</code>`) : '—'}</dd>
      <dt>Anexos</dt><dd>${anexosDe(e).map((a, i) => a.caminho ? `<button class="btn mini" data-ae="ver-anexo" data-i="${i}">👁 Visualizar ${esc(a.nome)}</button> <button class="btn mini" data-ae="abrir-anexo" data-i="${i}" aria-label="Abrir ${esc(a.nome)} em outra aba">↗ Abrir</button>` : `<span class="chip">📎 ${esc(a.nome)} (demonstração: não guardado)</span>`).join(' ') || 'Nenhum.'}</dd>
      <dt>Descrição</dt><dd>${esc(e.descricao || '—')}</dd>
      <dt>Indicadores</dt><dd>${(e.indicadores || []).map(i => `<button class="link" data-a="indicador" data-id="${esc(i)}">${esc(i)}</button>`).join(' · ') || '—'}</dd>
      <dt>Requisitos</dt><dd>${(e.requisitos || []).map(esc).join(' · ') || '—'}</dd>
      <dt>Cursos</dt><dd>${(e.cursos || []).map(c => esc(s.get('cursos', c)?.nome || c)).join(' · ') || '—'}</dd>
      <dt>Cartões</dt><dd>${cart.map(c => `<button class="link" data-a="cartao" data-id="${esc(c.id)}">${esc(c.id)}</button>`).join(' · ') || '—'}</dd>
      <dt>Selo de integridade</dt><dd id="selos-ev">${e.situacao === 'aceita' && app.backend.modo === 'equipe' && anexosSelaveis(e).length ? 'Consultando…' : '—'}</dd>
      <dt>Parecer</dt><dd>${e.parecer ? `${esc(e.parecer.texto)} — ${app.pessoa(e.parecer.por)}, ${fmtData(e.parecer.em)}` : 'Sem parecer.'}</dd></dl>
    <div class="previa" id="previa-anexo" tabindex="-1" hidden></div>
    ${e.previaTexto ? `<details open><summary>Conteúdo do documento${e.previaDe ? ' · ' + esc(e.previaDe) : ''}</summary><pre class="previa-texto">${esc(e.previaTexto)}</pre></details>` : ''}
    ${valida && e.situacao === 'enviada' ? blocoConferir(e, cart, p, hojeISO()) : ''}
    <div class="f-acoes">
      ${valida && e.situacao === 'enviada' ? '<button class="btn primario" data-ae="aceitar">✓ Aceitar</button><button class="btn" data-ae="devolver">↩ Devolver com justificativa</button>' : ''}
      ${dono && e.situacao !== 'aceita' ? '<button class="btn" data-ae="complementar">Complementar / nova versão</button>' : ''}
      ${dono && e.situacao !== 'aceita' ? '<label class="btn">📎 Anexar mais arquivos <input type="file" data-ae="arquivo" multiple class="sr"></label>' : ''}
      ${valida && e.situacao === 'aceita' && app.backend.modo === 'equipe' && anexosSelaveis(e).length ? '<button class="btn" data-ae="selar">Selar os PDFs</button>' : ''}
      ${valida && e.situacao === 'aceita' ? '<button class="btn" data-ae="reabrir">Reabrir validação</button>' : ''}
    </div>
    <details open><summary>Histórico (${hist.length})</summary><ul class="hist">${hist.map(h => `<li>${fmtQuando(h.quando)} · ${app.pessoa(h.quem)} · ${esc(h.acao)}${h.detalhe ? ' — ' + esc(h.detalhe) : ''}</li>`).join('') || '<li>Sem registros.</li>'}</ul></details>`;
  const dl = dialogo({ titulo: `${id} · ${e.titulo}`, corpo, largo: true });
  const reabrir = () => { dl.fechar(); abrirEvidencia(app, id); };
  // Selo de integridade: hash SHA-256 de cada PDF aceito, gravado no servidor; qualquer pessoa confere em verificar.html.
  const mostrarSelos = async () => {
    const alvo = dl.el.querySelector('#selos-ev'); if (!alvo || e.situacao !== 'aceita' || app.backend.modo !== 'equipe' || !anexosSelaveis(e).length) return;
    const ss = await app.backend.selosDe(id);
    alvo.innerHTML = ss.length ? ss.map(x => `<div><code title="${esc(x.sha256)}">${esc(hashCurto(x.sha256))}</code> · ${esc(x.arquivo || '')} · selado em ${fmtData(String(x.selado_em).slice(0, 10))} por ${esc(app.cargo(x.perfil_id))}</div>`).join('') + '<div class="nota">Confira um arquivo em <a href="verificar.html" target="_blank" rel="noopener">verificar.html</a>.</div>' : 'Ainda sem selo.';
  };
  const selar = async () => {
    const novos = await calcularSelos(e, c => app.backend.bytesAnexo(c));
    return novos.length ? app.backend.selar(id, novos) : 0;
  };
  mostrarSelos().catch(() => {});
  const parecer = (situacao, rot, exige) => dialogoFormIA(app, { titulo: `${id} · ${rot}`, campos: [{ n: 'texto', r: exige ? 'Justificativa (o que falta ou está inadequado)' : 'Parecer (o que foi conferido)', t: 'area', req: true, ajuda: AVISO_EMAIL }], enviar: rot,
    async aoEnviar(v) { if (situacao === 'aceita' && e.responsavel === p.id) throw new Error('Quem enviou a evidência não a aceita: peça a outro validador.'); await s.gravar([{ col: 'evidencias', rec: { ...e, situacao, parecer: { texto: v.texto, por: p.id, em: hojeISO() } }, acao: rot.toLowerCase(), detalhe: v.texto }]);
      // o aceite já valeu; se o selo falhar, a pessoa é avisada e pode usar "Selar os PDFs" depois
      if (situacao === 'aceita' && app.backend.modo === 'equipe' && anexosSelaveis(e).length) { try { const n = await selar(); if (n) toast(`${n} PDF selado(s).`, 'ok'); } catch (err) { toast('Evidência aceita, mas o selo não foi gravado: ' + err.message, 'erro'); } }
      reabrir(); } }, { acao: situacao === 'aceita' ? 'parecer_aceitar' : 'parecer_devolver', alvo: id, campo: 'texto', ativo: e.classificacao !== 'sigiloso' });
  dl.el.addEventListener('change', async ev => {
    if (ev.target.dataset.ae !== 'arquivo' || !ev.target.files.length) return;
    try { const novos = await enviarArquivos(app, id, [...ev.target.files]), todos = [...anexosDe(e), ...novos];
      await s.gravar([{ col: 'evidencias', rec: { ...e, anexos: todos, anexo: todos[0] }, acao: 'anexo', detalhe: novos.map(a => a.nome).join(', ') }]); toast(`${novos.length} arquivo(s) anexado(s).`, 'ok'); reabrir(); } catch (err) { toast(err.message, 'erro'); }
  });
  dl.el.addEventListener('click', async ev => {
    const a = ev.target.closest('button[data-ae]')?.dataset.ae; if (!a) return;
    if (a === 'aceitar') parecer('aceita', 'Aceitar', false);
    if (a === 'devolver') parecer('devolvida', 'Devolver', true);
    if (a === 'reabrir') parecer('enviada', 'Reabrir validação', true);
    if (a === 'selar') { try { const n = await selar(); toast(n ? `${n} PDF selado(s).` : 'Nada novo para selar.', 'ok'); reabrir(); } catch (err) { toast(err.message, 'erro'); } }
    if (a === 'ver-anexo') {
      const i = Number(ev.target.closest('button').dataset.i) || 0, a1 = anexosDe(e)[i], alvo = dl.el.querySelector('#previa-anexo'); alvo.hidden = false; alvo.textContent = 'Carregando o arquivo…';
      try { alvo.replaceChildren(await previaDe(app, a1)); alvo.focus(); } catch (err) { alvo.textContent = err.message; }
    }
    if (a === 'abrir-anexo') {
      // a aba é aberta no próprio toque: depois de esperar o servidor, o navegador do celular bloqueia a abertura
      const i = Number(ev.target.closest('button').dataset.i) || 0, aba = window.open('', '_blank'); if (aba) aba.opener = null;
      try { const url = await app.backend.urlAnexo(anexosDe(e)[i].caminho); if (aba) aba.location.href = url; else location.assign(url); } catch (err) { aba?.close(); toast(err.message, 'erro'); }
    }
    if (a === 'complementar') dialogoForm({ titulo: `${id} · complementar`, intro: e.parecer ? `<p><strong>Motivo da devolução:</strong> ${esc(e.parecer.texto)}</p>` : '', campos: [{ n: 'nota', r: 'O que foi complementado?', t: 'area', req: true }, ...campos(app)], valores: e, largo: true, enviar: 'Reenviar para validação',
      async aoEnviar(v) { const { nota, arquivos = [], concluir, ...resto } = v; const novos = await enviarArquivos(app, id, arquivos), todos = [...anexosDe(e), ...novos]; await s.gravar([{ col: 'evidencias', rec: { ...e, ...resto, anexos: todos, anexo: todos[0] || null, versao: resto.versao === e.versao && /^\d+$/.test(e.versao) ? String(Number(e.versao) + 1) : resto.versao, situacao: 'enviada', versoes: [...(e.versoes || []), { versao: e.versao, referencia: e.referencia, ate: hojeISO() }] }, acao: 'complementação', detalhe: nota }]); reabrir(); } });
  });
}

export function render(app) {
  const s = app.store, f = app.params, p = app.perfil(), cart = s.lista('cartoes');
  const lista = s.lista('evidencias').filter(e => (!f.curso || (e.cursos || []).includes(f.curso)) && (!f.ind || (e.indicadores || []).includes(f.ind)) && (!f.req || (e.requisitos || []).includes(f.req)) && (!f.sit || e.situacao === f.sit) && (!f.cls || e.classificacao === f.cls) && (!f.resp || e.responsavel === f.resp)).sort((a, b) => ordNat(b.id, a.id));
  const sel = (nome, opts, rot) => `<label>${rot} <select name="${nome}" data-ac="filtro">${opts.map(([v, l]) => `<option value="${esc(v)}"${(f[nome] || '') === String(v) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  return `<section class="painel"><div class="linha-titulo"><h2>Evidências <small>(${lista.length})</small></h2>${p.papel !== 'leitor' ? '<button class="btn primario" data-a="nova-evidencia">+ Enviar evidência</button>' : ''}${ehGestor(p) && app.backend.modo === 'equipe' ? ' <button class="btn" data-a="atualizar-drive" title="Relê no Drive os documentos das evidências e atualiza a prévia">⟳ Atualizar do Drive</button>' : ''}</div>
    <p>Cada evidência tem ID, origem, período, versão, unidade, classificação de acesso, validade, responsável e vínculos. Um relatório da clínica pode comprovar extensão; o indicador de infraestrutura pede dado próprio sobre adequação, acessibilidade, manutenção e uso.</p>
    <div class="filtros">${sel('sit', [['', 'Todas'], ...Object.entries(SIT)], 'Situação')}${sel('curso', [['', 'Todos'], ...app.opcoesCursos()], 'Curso')}${sel('ind', [['', 'Todos'], ...app.cat.map(i => [i.codigo, i.codigo])], 'Indicador')}${sel('req', [['', 'Todos'], ...s.lista('requisitos').map(r => [r.id, r.id])], 'Requisito')}${sel('cls', [['', 'Todas'], ...Object.keys(CLASSIFICACOES).map(k => [k, k])], 'Acesso')}</div>
    ${lista.length ? `<div class="rolagem" tabindex="0" role="group" aria-label="Tabela: role para os lados"><table class="tabela"><thead><tr><th>ID</th><th>Título</th><th>Período · versão</th><th>Acesso</th><th>Situação</th><th>Validade</th><th>Responsável</th><th>Vínculos</th></tr></thead><tbody>
    ${lista.map(e => { const le = podeLerEvidencia(p, e, cart.filter(c => c.evidencias.includes(e.id)));
      return `<tr><th scope="row"><button class="link forte" data-a="evidencia" data-id="${esc(e.id)}">${esc(e.id)}</button></th><td>${le ? esc(e.titulo) + previaLinha(e) : '<em>conteúdo restrito ao seu perfil</em>'}</td><td>${le ? esc(e.periodo) + ' · v' + esc(e.versao) : '—'}</td><td>${chip(e.classificacao, 'cls-' + e.classificacao)}</td><td>${chip(SIT[e.situacao], 'ev-' + e.situacao)}</td><td>${fmtData(e.validade)}</td><td>${app.pessoa(e.responsavel)}</td><td>${[...(e.indicadores || []), ...(e.requisitos || [])].join(', ') || '—'}</td></tr>`; }).join('')}
    </tbody></table></div>` : '<p class="vazio-msg">Nenhuma evidência registrada neste filtro. Envie a primeira a partir de um cartão ou pelo botão acima.</p>'}
  </section>`;
}
let atualizando = false;
export const acoes = { 'nova-evidencia': app => novaEvidencia(app),
  async 'atualizar-drive'(app, el) {
    if (atualizando) return; atualizando = true; const rot = el.textContent; el.disabled = true; el.textContent = 'Lendo o Drive…';
    try {
      const r = await app.backend.atualizarPrevias();
      toast(`Drive lido: ${r.atualizadas.length} atualizada(s), ${r.iguais} sem mudança${r.falhas.length ? `, ${r.falhas.length} com falha (${r.falhas.slice(0, 3).map(f => f.id).join(', ')}${r.falhas.length > 3 ? '…' : ''})` : ''}.`, r.falhas.length ? 'erro' : 'ok');
      app.render();
    } catch (err) { toast(err.message, 'erro'); }
    finally { atualizando = false; el.disabled = false; el.textContent = rot; }
  } };
