// Fontes e administração: cadastro versionado de fontes, cobertura do catálogo, metas do PDI,
// perfis e escopos, regras internas e dependências da instituição.
import { esc, chip, fmtData, hojeISO, dialogoForm, toast, $ } from '../ui.js';
import { relatorioCobertura } from '../logic/simulacao.js';
import { PAPEIS, ehGestor, ROTULO_FASE, podeVerNomes } from '../logic/fluxo.js';

const SIT = { aberta: ['✓ aberta na fonte', 'st-atende'], reproducao: ['≈ lida em reprodução', 'st-requer_interpretacao'], parcial: ['◐ leitura parcial', 'st-a_verificar'], nao_aberta: ['✕ não aberta — lacuna', 'st-nao_atende'] };
const NAT = { obrigacao_legal: 'Obrigação legal', descritor: 'Descritor avaliativo', meta_pdi: 'Meta interna do PDI', gerencial: 'Referência gerencial' };

function secFontes(app) {
  const s = app.store, f = app.params, gestor = ehGestor(app.perfil());
  const lista = s.lista('fontes').filter(x => (!f.f || x.id === f.f) && (!f.sit || x.situacao === f.sit));
  const cont = s.lista('fontes').reduce((a, x) => (a[x.situacao] = (a[x.situacao] || 0) + 1, a), {});
  return `<section class="painel" id="fontes"><div class="linha-titulo"><h2>Cadastro de fontes</h2>${gestor ? '<button class="btn primario" data-a="nova-fonte">+ Nova fonte</button>' : ''}</div>
    <p>Data de corte da consulta: <strong>${fmtData(s.cfg('meta').dataCorteFontes)}</strong>. Só consta como "aberta" a fonte efetivamente lida; reproduções e lacunas ficam identificadas para o PI importar a versão confirmada. Obrigação legal, descritor avaliativo, meta do PDI e escolha gerencial ficam separados.</p>
    <div class="filtros"><label>Situação <select name="sit" data-ac="filtro"><option value="">Todas (${s.lista('fontes').length})</option>${Object.entries(SIT).map(([k, v]) => `<option value="${k}"${f.sit === k ? ' selected' : ''}>${v[0]} (${cont[k] || 0})</option>`).join('')}</select></label>${f.f ? `<a class="btn mini" href="${app.link('admin')}">Mostrar todas</a>` : ''}</div>
    ${lista.map(x => `<article class="fonte compacto" id="${x.id}"><details${f.f === x.id ? ' open' : ''}><summary><h3>${esc(x.id)} · ${esc(x.ato)}</h3><span>${chip(SIT[x.situacao][0], SIT[x.situacao][1])}</span></summary>
      <p>${chip(NAT[x.natureza])} <span class="meta">${esc(x.orgao)} · dispositivo: ${esc(x.dispositivo)} · vigência: ${esc(x.vigencia)} · ${x.consulta ? 'consulta em ' + fmtData(x.consulta) : 'tentativa em ' + fmtData(x.tentativa)} · revisão: ${app.pessoa(x.revisor)}</span></p>
      <p>${esc(x.notas)}</p>
      ${x.divergencias.length ? `<ul class="avisos-lista">${x.divergencias.map(d => `<li><strong>Divergência:</strong> ${esc(d)}</li>`).join('')}</ul>` : ''}
      <p class="meta">${/^https?:/.test(x.url) ? `<a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.url)}</a>` : esc(x.url || 'sem endereço')} · afeta: ${[...s.lista('requisitos').filter(r => r.fontes.includes(x.id)).map(r => `<a href="${app.link('elegibilidade', { req: r.id })}">${r.id}</a>`)].join(', ') || '—'}${x.historico.length ? ` · ${x.historico.length} versão(ões) anterior(es) preservada(s)` : ''}</p>
      ${gestor ? `<button class="btn mini" data-a="editar-fonte" data-id="${esc(x.id)}">Atualizar consulta</button>` : ''}</details></article>`).join('')}
  </section>`;
}

function secCobertura(app) {
  const s = app.store, r = relatorioCobertura(app.cat, s.lista('indicadores'), s.lista('cartoes'), app.versao), meta = s.cfg('meta');
  const l = (rot, arr, ok = 'nenhum') => `<tr><th scope="row">${rot}</th><td>${arr.length ? arr.map(c => `<button class="link" data-a="indicador" data-id="${esc(c)}">${esc(c)}</button>`).join(', ') : ok}</td></tr>`;
  return `<section class="painel" id="cobertura"><h2>Cobertura do catálogo — ${esc(app.versao.id)}</h2>
    <p>${r.integro ? chip('✓ catálogo íntegro', 'st-atende') : chip('✕ catálogo com falhas', 'st-nao_atende')} ${r.total} códigos distintos de ${r.esperadoTotal} esperados. ${meta.versaoInstrumentoConfirmada ? chip('✓ versão confirmada', 'st-atende') : chip('? versão aplicável não confirmada', 'st-a_verificar')} ${meta.catalogoRevisadoPor ? `Sínteses revisadas por ${app.pessoa(meta.catalogoRevisadoPor)}.` : 'Sínteses ainda não conferidas com o PDF oficial.'}</p>
    <div class="rolagem" tabindex="0" role="group" aria-label="Tabela: role para os lados"><table class="tabela"><tbody>
      <tr><th scope="row">Total por eixo (encontrado/esperado)</th><td>${Object.entries(r.porEixo).map(([e, v]) => `Eixo ${e}: ${v.encontrado}/${v.esperado}`).join(' · ')}</td></tr>
      ${l('Códigos faltantes', r.faltantes)}${l('Códigos duplicados', r.duplicados)}${l('NSA justificados e validados', r.nsaJustificados)}${l('Aplicabilidade a confirmar', r.nsaPendentes)}${l('Sem ação cadastrada', r.semAcao)}${l('Sem fonte (versão/página)', r.semFonte)}${l('Sem aprovador', r.semAprovador)}
    </tbody></table></div>
    ${ehGestor(app.perfil()) ? '<button class="btn" data-a="confirmar-versao">Registrar versão aplicável e revisão do catálogo</button>' : ''}
    <p class="nota">A proposta de novo IAIE levada a consulta pública em 2026 permanece em monitoramento (fonte <a href="${app.link('admin', { f: 'F17' })}">F17</a>) até ato de adoção, vigência e enquadramento do processo. Ao mudar de instrumento, o catálogo anterior e as avaliações já registradas são preservados no histórico.</p></section>`;
}

function secMetas(app) {
  const s = app.store, gestor = ehGestor(app.perfil());
  return `<section class="painel" id="metas"><h2>Metas do PDI 2026–2030 <small>Quadro 61</small></h2>
    <p>Meta interna do PDI, com linha de base, resultado apurado, período e método de contagem em campos separados. A meta de conceito 5 nos cursos avaliados é distinta da meta de CI deste projeto.</p>
    <div class="rolagem" tabindex="0" role="group" aria-label="Tabela: role para os lados"><table class="tabela"><thead><tr><th>Objetivo</th><th>Meta 2030</th><th>Linha de base</th><th>Resultado apurado</th><th>Período · método</th><th>Responsável</th><th><span class="sr">Ações</span></th></tr></thead><tbody>
    ${s.lista('metas').map(m => `<tr><th scope="row">${esc(m.objetivo)}<br><small>${esc(m.perspectiva)}</small></th><td>${esc(m.meta)}</td><td>${esc(m.linhaBase ?? 'não apurada')}</td><td>${esc(m.resultado ?? 'não apurado')}</td><td>${esc(m.periodo || '—')}<br><small>${esc(m.metodo || '')}</small></td><td>${app.pessoa(m.responsavel)}</td><td>${gestor ? `<button class="btn mini" data-a="editar-meta" data-id="${esc(m.id)}">Apurar</button>` : ''}</td></tr>`).join('')}
    </tbody></table></div></section>`;
}

function secPerfis(app) {
  const s = app.store, p = app.perfil(), adm = p.papel === 'admin', nomes = podeVerNomes(p), equipe = app.backend.modo === 'equipe';
  return `<section class="painel" id="perfis"><h2>Perfis, papéis e escopos</h2>
    <p>RACI editável por cargo e portaria de designação. ${equipe ? 'No modo de equipe, papel e escopo valem conforme a tabela <code>membros</code> do servidor.' : 'No modo demonstrativo a troca de perfil serve para ensaiar o fluxo; não é controle de acesso.'} Designações anteriores são preservadas no histórico.</p>
    <div class="rolagem" tabindex="0" role="group" aria-label="Tabela: role para os lados"><table class="tabela"><thead><tr><th>Cargo</th><th>Papel</th><th>Escopo de cursos</th>${nomes ? '<th>Designado(a) · portaria</th>' : ''}<th><span class="sr">Ações</span></th></tr></thead><tbody>
    ${s.lista('perfis').map(x => `<tr><th scope="row">${esc(x.cargo)}</th><td>${esc(PAPEIS[x.papel])}</td><td>${x.cursos.includes('*') ? 'todos' : x.cursos.map(c => esc(s.get('cursos', c)?.nome || c)).join(', ') || 'apenas cartões atribuídos'}</td>${nomes ? `<td>${esc(app.nomes.get(x.id) || x.nome || 'não designado')}${x.portaria ? ' · ' + esc(x.portaria) : ''}</td>` : ''}<td>${adm ? `<button class="btn mini" data-a="editar-perfil" data-id="${esc(x.id)}">Editar</button>` : ''}</td></tr>`).join('')}
    </tbody></table></div>
    ${adm && equipe ? `<div id="acessos" class="acessos"><h3>Cadastros aguardando aprovação</h3><div id="ac-pend" aria-live="polite"><p class="nota">Carregando…</p></div>
      <h3>Convidar uma pessoa</h3><p>Escolha o cargo e gere um convite. A pessoa abre o link, cria a própria senha e já entra com o cargo certo. Cada convite vale para uma pessoa, por 14 dias.</p>
      <form class="formulario" id="f-convite"><div class="f-campo"><label for="cv-p">Cargo</label><select id="cv-p">${s.lista('perfis').filter(x => x.papel !== 'admin').map(x => `<option value="${x.id}">${esc(x.cargo)}</option>`).join('')}</select></div>
        <div class="f-campo"><label for="cv-n">Para quem é <small>(anotação sua; opcional)</small></label><input id="cv-n" maxlength="120"></div><div class="f-acoes"><button class="btn primario">Gerar convite</button></div></form>
      <div id="ac-novo" aria-live="polite"></div><h3>Convites gerados</h3><div id="ac-conv"><p class="nota">Carregando…</p></div></div>
    <h3>Senha esquecida</h3><p>Defina uma senha provisória e informe à pessoa. No próximo acesso, o sistema obriga a criar uma senha nova.</p>
      <form class="formulario" id="f-senha-adm"><div class="f-campo"><label for="rs-e">E-mail da conta</label><input id="rs-e" type="email" required autocapitalize="none" spellcheck="false"></div>
        <div class="f-campo"><label for="rs-s">Senha provisória <small>(8 caracteres ou mais)</small></label><input id="rs-s" type="text" required minlength="8" autocomplete="off" autocapitalize="none" spellcheck="false"></div><div class="f-acoes"><button class="btn">Definir senha provisória</button></div></form>
    <h3>Designar ou trocar o cargo de uma conta já criada</h3><form class="formulario" id="f-membro"><div class="f-campo"><label for="mb-e">E-mail da conta</label><input id="mb-e" type="email" required></div><div class="f-campo"><label for="mb-p">Cargo</label><select id="mb-p">${s.lista('perfis').map(x => `<option value="${x.id}">${esc(x.cargo)}</option>`).join('')}</select></div><div class="f-acoes"><button class="btn primario">Designar com o papel e o escopo do cargo</button></div></form>` : ''}
  </section>`;
}

function secConfig(app) {
  const s = app.store, meta = s.cfg('meta'), gestor = ehGestor(app.perfil()), pend = s.lista('cartoes').filter(c => c.tipo === 'pendencia' && !c.arquivado);
  return `<section class="painel" id="config"><h2>Regras internas e modo de operação</h2>
    <p>Modo atual: <strong>${{ local: 'demonstrativo local — alterações ficam neste navegador', 'equipe-sem-config': 'equipe NÃO configurado — operando localmente, sem sincronização', equipe: 'equipe — dados no servidor, autorização por RLS' }[app.estadoModo]}</strong>.</p>
    <label class="f-check"><input type="checkbox" data-ac="regra-segregacao"${meta.regras.segregacaoCriticos !== false ? ' checked' : ''}${gestor ? '' : ' disabled'}> Nas entregas críticas, executor e validador devem ser pessoas distintas (regra interna)</label>
    ${app.backend.modo === 'local' ? `<p><button class="btn" data-a="reiniciar-local">Recarregar a base inicial neste navegador</button> <small>Exporte antes, se quiser guardar o que fez.</small></p>` : ''}
  </section>
  <section class="painel" id="dependencias"><h2>O que depende da instituição</h2>
    <ul class="lista">${pend.map(c => `<li><button class="link" data-a="cartao" data-id="${esc(c.id)}">${esc(c.id)}</button> ${esc(c.titulo)} <span class="meta">${app.pessoa(c.executor)} · ${esc(ROTULO_FASE[c.fase])} · preencher em: ${esc(c.produto)}</span></li>`).join('')}</ul></section>`;
}

export function render(app) {
  const nav = [['fontes', 'Fontes'], ['cobertura', 'Cobertura do catálogo'], ['metas', 'Metas do PDI'], ['perfis', 'Perfis'], ['config', 'Regras'], ['dependencias', 'Dependências']];
  return `<nav class="subnav so-tela" aria-label="Seções">${nav.map(([id, r]) => `<a href="#${id}" data-a="rolar" data-alvo="${id}">${r}</a>`).join('')}</nav>
    ${secFontes(app)}${secCobertura(app)}${secMetas(app)}${secPerfis(app)}${secConfig(app)}${secUso(app)}`;
}
const TELAS = { hoje: 'Hoje', painel: 'Painel (resumo)', evolucao: 'Evolução', checklist: 'Checklist', relatorios: 'Relatórios', elegibilidade: 'Requisitos e docentes', cursos: 'Cursos', indicadores: 'Indicadores', kanban: 'Tarefas', evidencias: 'Evidências', agenda: 'Agenda e visita', admin: 'Administração', ajuda: 'Ajuda' };
/** Uso das telas nos últimos 14 dias: só contagem, para decidir o que cortar. */
function secUso(app) {
  if (app.backend.modo !== 'equipe' || !['admin', 'gestor'].includes(app.perfil().papel)) return '';
  return `<section class="painel" id="uso"><h2>Uso das telas (últimos 14 dias)</h2>
    <p class="nota">Conta quantas vezes cada tela foi aberta e por qual papel. Não registra quem abriu nem o que foi digitado. Serve para decidir o que simplificar: tela que ninguém abre pode sair.</p>
    <div id="uso-res" aria-live="polite"><p class="nota">Carregando…</p></div></section>`;
}
async function usoTelas(app, main) {
  const alvo = $('#uso-res', main); if (!alvo) return;
  try {
    const l = await app.backend.admin('uso_resumo', { p_dias: 14 }), vistas = new Set(l.map(x => x.r_tela));
    const sem = Object.keys(TELAS).filter(t => !vistas.has(t));
    alvo.innerHTML = l.length ? `<div class="rolagem" tabindex="0" role="group" aria-label="Tabela: role para os lados"><table class="tabela"><thead><tr><th>Tela</th><th>Aberturas</th><th>Dias com uso</th><th>Papéis</th></tr></thead><tbody>${l.map(x => `<tr><th scope="row">${esc(TELAS[x.r_tela] || x.r_tela)}</th><td>${x.r_aberturas}</td><td>${x.r_dias}</td><td>${esc(x.r_papeis)}</td></tr>`).join('')}</tbody></table></div>${sem.length ? `<p class="nota">Sem nenhuma abertura no período: ${sem.map(t => esc(TELAS[t])).join(', ')}.</p>` : ''}` : '<p class="nota">Ainda sem aberturas registradas. Os números começam a aparecer conforme a equipe usa o sistema.</p>';
  } catch (e) { alvo.innerHTML = `<p class="nota">Não foi possível carregar: ${esc(e.message)}</p>`; }
}
export function depois(app, main) {
  usoTelas(app, main);
  const alvo = app.params.f || app.params.sec; if (alvo) requestAnimationFrame(() => document.getElementById(alvo)?.scrollIntoView({ block: 'start' }));
  if ($('#acessos', main)) acessos(app, main);
  $('#f-senha-adm', main)?.addEventListener('submit', async e => {
    e.preventDefault();
    try { await app.backend.admin('redefinir_senha', { p_email: $('#rs-e', main).value.trim().toLowerCase(), p_senha: $('#rs-s', main).value }); e.target.reset(); toast('Senha provisória definida. Informe à pessoa; ela será obrigada a trocá-la ao entrar.', 'ok'); }
    catch (err) { toast(err.message, 'erro'); }
  });
  $('#f-membro', main)?.addEventListener('submit', async e => {
    e.preventDefault(); const perfil = app.store.get('perfis', $('#mb-p').value);
    const { error } = await app.backend.sb.rpc('definir_membro', { p_projeto: app.backend.cfg.projeto, p_email: $('#mb-e').value.trim(), p_perfil: perfil.id, p_papel: perfil.papel, p_cursos: perfil.cursos });
    toast(error ? error.message.replace(/^NEGADO:/, '') : 'Acesso designado.', error ? 'erro' : 'ok');
  });
}

const camposFonte = [
  { n: 'orgao', r: 'Órgão', t: 'text', req: true }, { n: 'ato', r: 'Ato', t: 'text', req: true }, { n: 'dispositivo', r: 'Dispositivo / página', t: 'text', req: true },
  { n: 'url', r: 'Endereço', t: 'text', max: 500 }, { n: 'situacao', r: 'Situação da leitura', t: 'select', o: Object.entries(SIT).map(([k, v]) => [k, v[0]]) },
  { n: 'natureza', r: 'Natureza', t: 'select', o: Object.entries(NAT) }, { n: 'vigencia', r: 'Vigência', t: 'text' }, { n: 'consulta', r: 'Data da consulta efetiva', t: 'date', ajuda: 'Preencha apenas se o texto foi de fato aberto e lido.' },
  { n: 'notas', r: 'O que foi conferido', t: 'area', req: true, linhas: 5 }, { n: 'divergenciasTxt', r: 'Divergências (uma por linha)', t: 'area' },
];

/** Convites e aprovações de cadastro (somente administrador, modo de equipe). */
function acessos(app, main) {
  const b = app.backend, perfis = app.store.lista('perfis'), cargo = id => app.store.get('perfis', id)?.cargo || id;
  const linkDe = cod => `${b.urlRetorno()}?convite=${cod}`;
  const msgDe = (cod, pid) => `Faculdade Integra | Preparação para a visita de recredenciamento\n\nVocê foi convidado(a) a acessar o sistema como ${cargo(pid)}.\n\n1. Abra: ${linkDe(cod)}\n2. Preencha nome, e-mail e crie a sua senha.\n3. Pronto: o acesso é liberado na hora.\n\nCódigo do convite: ${cod} (vale para uma pessoa, por 14 dias).`;
  const erro = e => toast(e.message, 'erro');
  async function pendentes() {
    const alvo = $('#ac-pend', main); if (!alvo) return;
    try {
      const l = await b.admin('listar_solicitacoes');
      alvo.innerHTML = l.length ? `<ul class="lista ac-lista">${l.map(x => `<li data-u="${esc(x.user_id)}"><div><strong>${esc(x.nome || '(sem nome)')}</strong> · ${esc(x.email)}<br><span class="meta">Informou: ${esc(x.cargo || 'não informado')} · pedido em ${fmtData(String(x.criado_em).slice(0, 10))}</span></div>
        <div class="f-acoes"><label class="sr" for="ap-${esc(x.user_id)}">Cargo para ${esc(x.nome || x.email)}</label><select id="ap-${esc(x.user_id)}"><option value="">Escolha o cargo…</option>${perfis.map(p => `<option value="${p.id}">${esc(p.cargo)}</option>`).join('')}</select>
        <button class="btn primario mini" data-k="aprovar">✓ Aprovar</button><button class="btn mini" data-k="recusar">✕ Recusar</button></div></li>`).join('')}</ul>` : '<p class="nota">Nenhum cadastro aguardando aprovação.</p>';
    } catch (e) { alvo.innerHTML = `<p class="f-erro">${esc(e.message)}</p>`; }
  }
  async function convites() {
    const alvo = $('#ac-conv', main); if (!alvo) return;
    try {
      const l = await b.admin('listar_convites'), agora = Date.now();
      alvo.innerHTML = l.length ? `<ul class="lista ac-lista">${l.map(c => { const usado = !!c.usado_em, vencido = !usado && new Date(c.expira_em).getTime() < agora;
        return `<li data-c="${esc(c.codigo)}" data-p="${esc(c.perfil_id)}"><div><strong>${esc(cargo(c.perfil_id))}</strong>${c.nota ? ' · ' + esc(c.nota) : ''}<br><span class="meta"><code>${esc(c.codigo)}</code> · ${usado ? `✓ usado por ${esc(c.usado_por_email || 'conta removida')}` : vencido ? '⚠ vencido' : `○ aguardando uso · vale até ${fmtData(String(c.expira_em).slice(0, 10))}`}</span></div>
        ${usado ? '' : `<div class="f-acoes">${vencido ? '' : '<button class="btn mini" data-k="copiar">Copiar mensagem</button><button class="btn mini" data-k="zap">WhatsApp</button>'}<button class="btn mini" data-k="revogar">Cancelar convite</button></div>`}</li>`; }).join('')}</ul>` : '<p class="nota">Nenhum convite gerado ainda.</p>';
    } catch (e) { alvo.innerHTML = `<p class="f-erro">${esc(e.message)}</p>`; }
  }
  const copiar = async txt => { try { await navigator.clipboard.writeText(txt); toast('Mensagem copiada. Cole no WhatsApp ou no e-mail da pessoa.', 'ok'); } catch { toast('Não foi possível copiar automaticamente; selecione o texto e copie.', 'erro'); } };
  const zap = txt => window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank', 'noopener');
  $('#acessos', main).addEventListener('click', async e => {
    const bt = e.target.closest('[data-k]'); if (!bt) return; const li = bt.closest('li'), k = bt.dataset.k;
    try {
      if (k === 'aprovar') { const p = app.store.get('perfis', li.querySelector('select').value); if (!p) return toast('Escolha o cargo antes de aprovar.', 'erro');
        await b.admin('aprovar_solicitacao', { p_user: li.dataset.u, p_perfil: p.id, p_papel: p.papel, p_cursos: p.cursos }); toast(`Cadastro aprovado como ${p.cargo}.`, 'ok'); (await b.nomes()).forEach(n => app.nomes.set(n.perfil_id, n.nome)); return pendentes(); }
      if (k === 'recusar') { await b.admin('recusar_solicitacao', { p_user: li.dataset.u }); toast('Cadastro recusado.', 'ok'); return pendentes(); }
      if (k === 'revogar') { await b.admin('revogar_convite', { p_codigo: li.dataset.c }); toast('Convite cancelado.', 'ok'); return convites(); }
      const txt = msgDe(li.dataset.c, li.dataset.p); if (k === 'copiar') return copiar(txt); if (k === 'zap') return zap(txt);
    } catch (err) { erro(err); }
  });
  $('#f-convite', main).addEventListener('submit', async e => {
    e.preventDefault(); const p = app.store.get('perfis', $('#cv-p', main).value);
    try {
      const cod = await b.admin('criar_convite', { p_perfil: p.id, p_papel: p.papel, p_cursos: p.cursos, p_nota: $('#cv-n', main).value.trim() });
      $('#ac-novo', main).innerHTML = `<div class="recomendacao" data-c="${esc(cod)}" data-p="${esc(p.id)}"><p><strong>Convite pronto para ${esc(p.cargo)}.</strong> Envie o link abaixo para a pessoa:</p><p><code class="quebra">${esc(linkDe(cod))}</code></p></div>`;
      $('#cv-n', main).value = ''; toast('Convite gerado. Use "Copiar mensagem" ou "WhatsApp" na lista abaixo.', 'ok'); convites();
    } catch (err) { erro(err); }
  });
  pendentes(); convites();
}

export const acoes = {
  rolar: (app, el) => document.getElementById(el.dataset.alvo)?.scrollIntoView({ behavior: 'smooth' }),
  'nova-fonte'(app) {
    dialogoForm({ titulo: 'Nova fonte', campos: camposFonte, valores: { situacao: 'aberta', natureza: 'obrigacao_legal', consulta: hojeISO() }, largo: true, enviar: 'Cadastrar', async aoEnviar(v) {
      const n = app.store.lista('fontes').map(f => Number(f.id.slice(1)) || 0).reduce((a, b) => Math.max(a, b), 0) + 1; const { divergenciasTxt, ...r } = v;
      if (r.situacao !== 'nao_aberta' && !r.consulta) throw new Error('Informe a data da consulta efetiva ou marque a fonte como não aberta.');
      await app.store.gravar([{ col: 'fontes', rec: { id: 'F' + String(n).padStart(2, '0'), v: 0, ...r, consulta: r.consulta || null, tentativa: hojeISO(), revisor: app.perfil().id, divergencias: divergenciasTxt.split('\n').map(x => x.trim()).filter(Boolean), historico: [] }, acao: 'nova fonte', detalhe: r.ato }]);
    } });
  },
  'editar-fonte'(app, el) {
    const x = app.store.get('fontes', el.dataset.id);
    dialogoForm({ titulo: `${x.id} · atualizar consulta`, intro: 'A versão atual é preservada no histórico da fonte.', campos: camposFonte, valores: { ...x, consulta: x.consulta || '', divergenciasTxt: x.divergencias.join('\n') }, largo: true, enviar: 'Registrar nova versão', async aoEnviar(v) {
      const { divergenciasTxt, ...r } = v; const { historico, v: _v, ...anterior } = x;
      if (r.situacao !== 'nao_aberta' && !r.consulta) throw new Error('Informe a data da consulta efetiva ou marque a fonte como não aberta.');
      await app.store.gravar([{ col: 'fontes', rec: { ...x, ...r, consulta: r.consulta || null, tentativa: hojeISO(), revisor: app.perfil().id, divergencias: divergenciasTxt.split('\n').map(t => t.trim()).filter(Boolean), historico: [...x.historico, { ...anterior, substituidaEm: hojeISO() }] }, acao: 'nova versão da fonte', detalhe: `${x.situacao} → ${r.situacao}` }]);
    } });
  },
  'confirmar-versao'(app) {
    const meta = app.store.cfg('meta');
    dialogoForm({ titulo: 'Versão do instrumento e revisão do catálogo', campos: [{ n: 'versaoInstrumentoConfirmada', r: 'O IAIE de 2017 é a versão aplicável ao processo (confirmado em ato/e-MEC)', t: 'check' }, { n: 'revisado', r: 'As sínteses dos 50 indicadores foram conferidas com o PDF oficial', t: 'check' }, { n: 'fundamento', r: 'Fundamento (ato, data, onde consta)', t: 'area', req: true }], valores: { versaoInstrumentoConfirmada: meta.versaoInstrumentoConfirmada, revisado: !!meta.catalogoRevisadoPor }, enviar: 'Registrar', async aoEnviar(v) {
      await app.store.gravar([{ col: 'config', rec: { ...meta, versaoInstrumentoConfirmada: v.versaoInstrumentoConfirmada, catalogoRevisadoPor: v.revisado ? app.perfil().id : null }, acao: 'versão do instrumento', detalhe: v.fundamento }]);
    } });
  },
  'editar-meta'(app, el) {
    const m = app.store.get('metas', el.dataset.id);
    dialogoForm({ titulo: `${m.objetivo} · apuração`, intro: `Meta 2030: ${esc(m.meta)}`, campos: [{ n: 'linhaBase', r: 'Linha de base', t: 'text' }, { n: 'resultado', r: 'Resultado apurado', t: 'text' }, { n: 'periodo', r: 'Período de apuração', t: 'text' }, { n: 'metodo', r: 'Método de contagem', t: 'area', ajuda: 'Ex.: pessoas únicas × atendimentos; denominador por segmento.' }], valores: { ...m, linhaBase: m.linhaBase || '', resultado: m.resultado || '' }, enviar: 'Gravar', async aoEnviar(v) {
      if ((v.linhaBase || v.resultado) && !v.periodo) throw new Error('Informe o período da apuração.');
      await app.store.gravar([{ col: 'metas', rec: { ...m, ...v, linhaBase: v.linhaBase || null, resultado: v.resultado || null }, acao: 'apuração de meta', detalhe: `${v.resultado || '—'} (${v.periodo})` }]);
    } });
  },
  'editar-perfil'(app, el) {
    const x = app.store.get('perfis', el.dataset.id);
    dialogoForm({ titulo: `${x.cargo}`, campos: [{ n: 'cargo', r: 'Cargo', t: 'text', req: true }, { n: 'papel', r: 'Papel', t: 'select', o: Object.entries(PAPEIS) }, { n: 'todos', r: 'Escopo: todos os cursos', t: 'check' }, { n: 'cursos', r: 'Escopo por curso', t: 'multi', o: app.opcoesCursos() }, { n: 'nome', r: 'Pessoa designada', t: 'text', ajuda: 'No modo de equipe, o nome fica em tabela separada e não é exibido ao perfil leitor. Não publique nomes no repositório.' }, { n: 'portaria', r: 'Portaria de designação', t: 'text' }], valores: { ...x, todos: x.cursos.includes('*'), cursos: x.cursos.filter(c => c !== '*') }, enviar: 'Gravar', async aoEnviar(v) {
      const { todos, nome, ...r } = v; const equipe = app.backend.modo === 'equipe';
      const ant = x.nome && x.nome !== nome ? [...(x.designacoesAnteriores || []), { nome: x.nome, portaria: x.portaria, ate: hojeISO() }] : x.designacoesAnteriores || [];
      if (equipe && nome !== (app.nomes.get(x.id) || '')) { const { error } = await app.backend.sb.rpc('definir_designacao', { p_projeto: app.backend.cfg.projeto, p_perfil: x.id, p_nome: nome, p_portaria: r.portaria }); if (error) throw new Error(error.message); app.nomes.set(x.id, nome); }
      await app.store.gravar([{ col: 'perfis', rec: { ...x, ...r, nome: equipe ? '' : nome, cursos: todos ? ['*'] : r.cursos, designacoesAnteriores: equipe ? [] : ant }, acao: 'perfil', detalhe: `${PAPEIS[r.papel]}${x.nome !== nome ? '; nova designação' : ''}` }]);
    } });
  },
  async 'reiniciar-local'(app) { if (!confirm('Recarregar a base inicial apaga as alterações feitas neste navegador. Continuar?')) return; await app.backend.reiniciar(); location.reload(); },
};
export const mudancas = {
  'regra-segregacao'(app, el) { const meta = app.store.cfg('meta'); app.gravar([{ col: 'config', rec: { ...meta, regras: { ...meta.regras, segregacaoCriticos: el.checked } }, acao: 'regra interna', detalhe: 'segregação em entregas críticas: ' + (el.checked ? 'ativa' : 'inativa') }], 'Regra atualizada.'); },
};
