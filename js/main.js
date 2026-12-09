// Inicialização, navegação por abas (hash — compatível com subdiretório do GitHub Pages) e contexto comum.
import { CONFIG } from './config.js';
import { Store } from './store.js';
import { BackendLocal } from './backend-local.js';
import { INDICADORES_2017, VERSAO_IAIE } from '../data/iaie-2017.js';
import { baseInicial, CARTOES } from '../data/seed.js';
import { PAPEIS, podeVerNomes } from './logic/fluxo.js';
import { $, $$, esc, toast, fmtData, qs, hojeISO, dialogo } from './ui.js';
import { itensHoje, urgentes, estadoDe, buscar } from './logic/recomendacoes.js';
import { faixaRecomendacao, abrirGlossario, baixarModelo } from './views/comum.js';
import * as hoje from './views/hoje.js';
import * as ajuda from './views/ajuda.js';
import * as checklist from './views/checklist.js';
import * as painel from './views/painel.js';
import * as evolucao from './views/evolucao.js';
import * as elegibilidade from './views/elegibilidade.js';
import * as indicadores from './views/indicadores.js';
import * as cursos from './views/cursos.js';
import * as kanban from './views/kanban.js';
import * as evidencias from './views/evidencias.js';
import * as agenda from './views/agenda.js';
import * as relatorios from './views/relatorios.js';
import * as admin from './views/admin.js';

const ABAS = [
  ['hoje', 'Hoje', hoje], ['painel', 'Painel', painel], ['evolucao', 'Evolução', evolucao], ['checklist', 'Checklist', checklist], ['elegibilidade', 'Elegibilidade', elegibilidade], ['indicadores', 'Eixos e indicadores', indicadores],
  ['cursos', 'Cursos', cursos], ['kanban', 'Kanban', kanban], ['evidencias', 'Evidências', evidencias],
  ['agenda', 'Agenda e visita', agenda], ['relatorios', 'Relatórios', relatorios], ['admin', 'Fontes e administração', admin], ['ajuda', 'Ajuda', ajuda],
];
const VISOES = Object.fromEntries(ABAS.map(a => [a[0], a[2]]));
const ROTULO = Object.fromEntries(ABAS.map(a => [a[0], a[1]]));
const memoria = { get(k) { try { return sessionStorage.getItem(k); } catch { return null; } }, set(k, v) { try { sessionStorage.setItem(k, v); } catch { /* sem armazenamento */ } } };

const app = {
  cat: INDICADORES_2017, versao: VERSAO_IAIE, store: null, backend: null, aba: 'hoje', params: {}, nomes: new Map(), estadoModo: 'local',
  perfil: () => app.store.perfil(),
  /** Visão completa: sempre para gestão; opcional para os demais (Conta › Visão completa). */
  completa: () => ['gestor', 'admin'].includes(app.perfil()?.papel) || memoria.get('integra-cu:completa') === '1',
  indicador: cod => INDICADORES_2017.find(i => i.codigo === cod),
  cargo(id) { return app.store.get('perfis', id)?.cargo || id || '—'; },
  /** Cargo e, só para perfis autorizados, o nome designado. */
  pessoa(id) {
    const p = app.store.get('perfis', id); if (!p) return esc(id || '—');
    const nome = app.nomes.get(id) || p.nome;
    return esc(p.cargo) + (nome && podeVerNomes(app.perfil()) ? ` <span class="nome">(${esc(nome)})</span>` : '');
  },
  link(aba, params = {}) { return `#/${aba}${qs(params)}`; },
  ir(aba, params = {}) { location.hash = app.link(aba, params).slice(1); },
  /** Atualiza só os parâmetros da aba atual (filtros). */
  filtrar(novos) { app.ir(app.aba, { ...app.params, ...novos }); },
  async gravar(mudancas, okMsg) {
    try { await app.store.gravar(mudancas); if (okMsg) toast(okMsg, 'ok'); return true; }
    catch (e) { toast(e.conflito ? 'Outra pessoa alterou este registro. Nada foi gravado; a versão atual foi recarregada.' : e.message, 'erro'); return false; }
  },
  opcoesPerfis: () => app.store.lista('perfis').filter(p => p.ativo !== false).map(p => [p.id, p.cargo]),
  opcoesCursos: () => app.store.lista('cursos').map(c => [c.id, c.nome]),
  opcoesIndicadores: () => INDICADORES_2017.map(i => [i.codigo, `${i.codigo} ${i.titulo.slice(0, 70)}`]),
  opcoesRequisitos: () => app.store.lista('requisitos').map(r => [r.id, `${r.id} ${r.titulo.slice(0, 70)}`]),
  abrirCartao: id => kanban.abrirCartao(app, id),
  abrirEvidencia: id => evidencias.abrirEvidencia(app, id),
  abrirIndicador: cod => indicadores.abrirIndicador(app, cod),
  render,
};
globalThis.__app = app; // usado pelos testes de interface

function lerHash() {
  const h = location.hash.replace(/^#\/?/, ''); const [aba, q = ''] = h.split('?');
  app.aba = VISOES[aba] ? aba : 'hoje';
  app.params = Object.fromEntries(new URLSearchParams(q));
}

/** Telas irmãs ficam num só destino do menu, com abas dentro dele: Painel (resumo, checklist, relatórios) e Regulatório (requisitos e cursos). */
const GRUPOS = { painel: ['painel', 'evolucao', 'checklist', 'relatorios'], regulatorio: ['elegibilidade', 'cursos'] };
const SUBROTULO = { painel: 'Resumo', evolucao: 'Evolução', checklist: 'Checklist', relatorios: 'Relatórios', elegibilidade: 'Requisitos e docentes', cursos: 'Cursos' };
const grupoDe = aba => Object.keys(GRUPOS).find(g => GRUPOS[g].includes(aba)) || '';
/** Telas de apoio da visão completa: ficam atrás de "Mais" para o menu da gestão ter só cinco destinos. A Ajuda é o "?" do topo. */
const SECUNDARIAS = [['indicadores', 'Indicadores', 'Os 50 indicadores do instrumento'], ['elegibilidade', 'Regulatório', 'Requisitos legais, corpo docente e cursos'], ['agenda', 'Agenda e visita', 'Processo, marcos e visita'], ['admin', 'Administração', 'Fontes, perfis e convites']];
const secundariasDe = p => SECUNDARIAS.filter(([id]) => id !== 'admin' || ['admin', 'gestor'].includes(p?.papel));
const noMais = aba => SECUNDARIAS.some(([id]) => id === aba) || grupoDe(aba) === 'regulatorio';

/** Navegação por nível: quem só entrega vê três itens; a gestão vê cinco (Hoje, Painel, Tarefas, Evidências, Mais). */
function navegacao() {
  const p = app.perfil(), item = (aba, rotulo = ROTULO[aba], params = {}, ativa = app.aba === aba) => ({ aba, rotulo, href: app.link(aba, params), ativa });
  const painel = item('painel', 'Painel', {}, grupoDe(app.aba) === 'painel');
  if (app.completa()) return [item('hoje'), painel, item('kanban', 'Tarefas', ['gestor', 'validador', 'executor'].includes(p.papel) ? { meu: 1 } : {}), item('evidencias'), { aba: 'mais', rotulo: 'Mais', botao: true, ativa: noMais(app.aba) }]; // Tarefas abre nas minhas; "todas" fica a um toque
  if (p.papel === 'validador') return [item('hoje'), painel, item('kanban', 'Validar', { fase: 'validacao', meu: 1 })];
  if (p.papel === 'leitor') return [item('hoje'), painel];
  const meus = (p.cursos || []).filter(c => c !== '*');
  const meio = meus.length === 1 ? item('cursos', 'Meu curso', { c: meus[0] }) : meus.length > 1 ? item('cursos', 'Meus cursos') : item('kanban', 'Minhas entregas', { meu: 1 });
  return [item('hoje'), meio, item('evidencias')];
}

function infoConta() {
  const meta = app.store.cfg('meta') || {}, p = app.perfil();
  const modo = app.estadoModo === 'equipe'
    ? `<span class="chip modo-equipe" title="Dados no servidor do projeto">● Modo de equipe · ${esc(app.store.sessao?.email || '')}</span> <button class="btn mini" data-a="trocar-senha">Trocar senha</button> <button class="btn mini" data-a="sair">Sair</button>`
    : app.estadoModo === 'equipe-sem-config'
      ? `<span class="chip alerta" title="js/config.js sem URL/chave do serviço">⚠ Modo de equipe não configurado — trabalhando localmente, sem sincronização</span>`
      : app.backend.volatil ? `<span class="chip alerta">⚠ Este navegador bloqueou o armazenamento: nada será guardado ao fechar. Exporte em Relatórios.</span>`
      : `<span class="chip modo-local" title="Nada é enviado a servidor algum">◌ Modo demonstrativo · alterações ficam neste navegador</span>`;
  const troca = app.backend.modo === 'local'
    ? `<label class="troca">Atuar como <select data-ac="trocar-perfil" aria-label="Perfil de demonstração">${app.store.lista('perfis').map(x => `<option value="${x.id}"${x.id === p?.id ? ' selected' : ''}>${esc(x.cargo)} · ${esc(PAPEIS[x.papel])}</option>`).join('')}</select></label>`
    : `<span class="chip">${esc(p?.cargo || '')} · ${esc(PAPEIS[p?.papel] || '')}</span>`;
  return `<span class="chip data-base" title="Data de referência dos dados e dos cálculos">Data-base ${fmtData(meta.dataBase)}</span> ${modo} ${troca}`;
}

function cabecalho() {
  const nav = navegacao(), n = urgentes(itensHoje(app.perfil(), estadoDe(app.store), hojeISO()));
  const selo = n ? ` <span class="selo" aria-label="${n} itens pedem atenção">${n}</span>` : '';
  const a = (x, cls) => x.botao ? `<button type="button" class="${cls}${x.ativa ? ' ativa' : ''}" data-a="mais" aria-haspopup="dialog"${x.ativa ? ' aria-current="page"' : ''}>${esc(x.rotulo)}</button>` : `<a href="${x.href}" class="${cls}${x.ativa ? ' ativa' : ''}"${x.ativa ? ' aria-current="page"' : ''}>${esc(x.rotulo)}${x.aba === 'hoje' ? selo : ''}</a>`;
  $('#topo-info').innerHTML = infoConta();
  $('#abas').innerHTML = nav.map(x => a(x, 'aba')).join('');
  // celular: barra inferior com até quatro destinos e "Mais"
  $('#barra').innerHTML = nav.map(x => a(x, 'bi')).join('');
}

/** Abas de dentro de um destino agrupado (só aparecem nas telas irmãs). */
function subabas() {
  const g = grupoDe(app.aba); if (!g) return '';
  const links = GRUPOS[g].map(id => `<a href="${app.link(id)}" class="subaba${id === app.aba ? ' ativa' : ''}"${id === app.aba ? ' aria-current="page"' : ''}>${esc(SUBROTULO[id])}</a>`).join('');
  return `<nav class="subabas" aria-label="${g === 'painel' ? 'Seções do painel' : 'Seções do regulatório'}">${links}</nav>`;
}

/** Conta a abertura da tela (só o nome da tela e o papel; nunca quem abriu nem o conteúdo). Só no modo de equipe e só quando a tela muda. */
let ultimaContada = '';
function contarUso() {
  if (app.backend?.modo !== 'equipe' || app.aba === ultimaContada) return;
  ultimaContada = app.aba; app.backend.admin('uso_registrar', { p_tela: app.aba }).catch(() => {});
}

function render() {
  if (!app.store) return;
  contarUso();
  const main = $('#conteudo'), y = scrollY, v = VISOES[app.aba];
  cabecalho();
  try { main.innerHTML = `<h1 class="sr">${esc(ROTULO[app.aba])}</h1>` + subabas() + (v.semFaixa ? '' : faixaRecomendacao(app) + checklist.faixaProgresso(app)) + v.render(app); v.depois?.(app, main); }
  catch (e) { console.error(e); main.innerHTML = `<div class="painel erro"><h2>Não foi possível montar esta tela</h2><p>${esc(e.message)}</p><p>Seus dados não foram alterados. Exporte o projeto em Relatórios e avise o administrador.</p></div>`; }
  document.title = `${ROTULO[app.aba]} · Faculdade Integra | Preparação para a visita de recredenciamento`;
  scrollTo(0, y);
}

// ---------------------------------------------------------------- conta, "Mais" e busca
function abrirConta() {
  const p = app.perfil(), gestao = ['gestor', 'admin'].includes(p.papel), lembretes = app.backend.modo === 'equipe' && app.backend.cfg?.lembretes === true;
  dialogo({ titulo: 'Conta', corpo: `<p>Você está como <strong>${esc(p.cargo)}</strong> (${esc(PAPEIS[p.papel])}).</p><div class="conta-info">${infoConta()}</div>
    ${gestao ? '<p class="nota">Seu perfil sempre vê a visão completa.</p>' : `<label class="f-check"><input type="checkbox" data-ac="visao-completa"${app.completa() ? ' checked' : ''}> Mostrar a visão completa (todas as telas)</label><p class="nota">A visão simples mostra só o que você precisa fazer. A completa é a mesma da gestão, em modo de consulta.</p>`}
    ${lembretes ? '<label class="f-check"><input type="checkbox" data-ac="lembretes" disabled> Receber lembretes e avisos por e-mail</label><p class="nota">Lembrete às 8h nos dias úteis, só se houver algo que peça a sua atenção, e um aviso a cada movimentação que envolva você (envio, aprovação, devolução, bloqueio, comentário). Os avisos trazem o que foi feito e o que fazer agora.</p>' : ''}
    <p><a href="#/ajuda" data-fechar>Ajuda e glossário</a></p>` });
  if (lembretes) app.backend.admin('lembretes_minha_pref').then(v => { const c = document.querySelector('dialog[open] [data-ac="lembretes"]'); if (c) { c.checked = v !== false; c.disabled = false; } }).catch(() => {});
}
function abrirMais() {
  const itens = app.completa() ? secundariasDe(app.perfil()).map(([id, rot, desc]) => `<li><a class="btn${app.aba === id || (id === 'elegibilidade' && grupoDe(app.aba) === 'regulatorio') ? ' primario' : ''}" href="${app.link(id)}" data-fechar><strong>${esc(rot)}</strong> <small>${esc(desc)}</small></a></li>`) : navegacao().map(x => `<li><a class="btn${x.ativa ? ' primario' : ''}" href="${x.href}" data-fechar>${esc(x.rotulo)}</a></li>`);
  dialogo({ titulo: app.completa() ? 'Mais telas' : 'Todas as telas', corpo: `<ul class="menu-mais">${itens.join('')}</ul>
    <div class="f-acoes"><button class="btn" data-a="buscar">Buscar</button><button class="btn" data-a="conta">Conta</button></div>` });
}
function abrirBusca() {
  const dl = dialogo({ titulo: 'Buscar', corpo: `<label class="sr" for="busca-q">Código ou palavra</label><input id="busca-q" type="search" placeholder="Ex.: odo, 4.1, R05, biblioteca" autocomplete="off" enterkeyhint="search"><p class="nota">Procura em indicadores, requisitos, cursos, tarefas e evidências.</p><ul class="lista busca-res" aria-live="polite"></ul>` });
  const q = $('#busca-q', dl.el), res = $('.busca-res', dl.el); q.focus();
  q.addEventListener('input', () => {
    const r = buscar(q.value, estadoDe(app.store), app.cat);
    res.innerHTML = r.map(x => { const t = `<strong>${esc(x.id)}</strong> ${esc(x.titulo.slice(0, 90))} <span class="meta">${x.tipo}</span>`;
      return `<li>${x.link ? `<a href="${app.link(x.link.aba, x.link.params)}" data-fechar>${t}</a>` : `<button class="link" data-a="${x.cartao ? 'cartao' : x.indicador ? 'indicador' : 'evidencia'}" data-id="${esc(x.cartao || x.indicador || x.evidencia)}">${t}</button>`}</li>`; }).join('') || (q.value.trim().length > 1 ? '<li class="mudo">Nada encontrado.</li>' : '');
  });
}

// ---------------------------------------------------------------- eventos (delegação)
const GLOBAIS = {
  cartao: (app, el) => app.abrirCartao(el.dataset.id),
  evidencia: (app, el) => app.abrirEvidencia(el.dataset.id),
  indicador: (app, el) => app.abrirIndicador(el.dataset.id),
  'modelo-doc': (app, el) => baixarModelo(app, el.dataset.id, el.dataset.tipo),
  'nova-ev-cartao': (app, el) => { const c = app.store.get('cartoes', el.dataset.id); evidencias.novaEvidencia(app, { cartao: c.id, indicadores: c.indicadores, requisitos: c.requisitos, cursos: c.cursos }); },
  'mover-para': (app, el) => kanban.mover(app, el.dataset.id, el.dataset.d),
  glossario: (app, el) => abrirGlossario(el.dataset.id),
  conta: () => abrirConta(), mais: () => abrirMais(), buscar: () => abrirBusca(),
  sair: app => app.backend.sair(),
  'trocar-senha': app => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); $('#abas').innerHTML = ''; $('#barra').innerHTML = ''; telaSenha(app.backend, { obrigatoria: false }); },
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]'); if (!el || el.tagName === 'SELECT' || !app.store) return;
  const fn = VISOES[app.aba].acoes?.[el.dataset.a] || GLOBAIS[el.dataset.a] || Object.values(VISOES).map(v => v.acoes?.[el.dataset.a]).find(Boolean);
  if (fn) { e.preventDefault(); fn(app, el, e); }
});
document.addEventListener('change', async e => {
  const el = e.target.closest('[data-ac]'); if (!el) return;
  if (el.dataset.ac === 'trocar-perfil') { app.backend.definirPerfil(el.value); app.store.sessao = await app.backend.usuario(); el.closest('dialog')?.querySelector('[data-fechar]')?.click(); render(); toast(`Atuando como ${app.cargo(el.value)} (demonstração).`); return; }
  if (el.dataset.ac === 'lembretes') {
    el.disabled = true; const ligado = el.checked;
    app.backend.admin('lembretes_definir', { p_ativo: ligado }).then(() => toast(ligado ? 'Lembretes por e-mail ligados.' : 'Lembretes por e-mail desligados.', 'ok')).catch(e => { el.checked = !ligado; toast(e.message, 'erro'); }).finally(() => { el.disabled = false; });
    return;
  }
  if (el.dataset.ac === 'visao-completa') { memoria.set('integra-cu:completa', el.checked ? '1' : '0'); render(); toast(el.checked ? 'Visão completa ligada.' : 'Visão simples ligada.'); return; }
  if (el.dataset.ac === 'filtro') { app.filtrar({ [el.name]: el.type === 'checkbox' ? (el.checked ? 1 : '') : el.value }); return; }
  const fn = VISOES[app.aba].mudancas?.[el.dataset.ac] || Object.values(VISOES).map(v => v.mudancas?.[el.dataset.ac]).find(Boolean);
  if (fn) fn(app, el, e);
});
// atalho: "/" abre a busca (fora de campos de texto)
document.addEventListener('keydown', e => { if (e.key === '/' && app.store && !e.ctrlKey && !e.metaKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && !document.querySelector('dialog[open]')) { e.preventDefault(); abrirBusca(); } });
addEventListener('hashchange', () => { lerHash(); render(); scrollTo(0, 0); });

/** Acrescenta a bases já existentes as atividades de pacotes novos (ex.: planilha da visita), sem tocar no que já existe. */
async function instalarPacotes() {
  const s = app.store, faltam = CARTOES.filter(c => c.pacote && !s.get('cartoes', c.id));
  if (!faltam.length || s.vazio()) return;
  const local = app.backend.modo === 'local';
  if (!local && !['gestor', 'admin'].includes(app.perfil()?.papel)) return; // no modo de equipe, entra quando a gestão abrir o sistema
  try {
    await s.gravar(faltam.map(c => ({ col: 'cartoes', rec: { ...JSON.parse(JSON.stringify(c)), v: 0 }, acao: 'pacote de atividades', detalhe: c.pacote })), { ignorarPermissao: local });
    toast(`${faltam.length} atividades novas foram acrescentadas (${faltam[0].frente}).`, 'ok');
  } catch (e) { console.warn('[integra] pacote não instalado', e); }
}

// ---------------------------------------------------------------- telas de acesso (modo de equipe)
const SENHA_OK = s => s.length >= 8 && /[A-Za-zÀ-ÿ]/.test(s) && /\d/.test(s);
const codigoDoLink = () => (new URLSearchParams(location.search).get('convite') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
function telaAcesso(b, aba = codigoDoLink() ? 'criar' : 'entrar') {
  const cod = codigoDoLink(), criar = aba === 'criar';
  $('#conteudo').innerHTML = `<section class="painel estreito"><h2>Acesso da equipe</h2>
    <div class="abas-acesso" role="group" aria-label="Escolha"><button type="button" class="btn${criar ? '' : ' primario'}" data-aba="entrar" aria-pressed="${!criar}">Entrar</button><button type="button" class="btn${criar ? ' primario' : ''}" data-aba="criar" aria-pressed="${criar}">Criar conta</button></div>
    ${criar ? `<p>${cod ? 'Você recebeu um <strong>convite</strong>: preencha os dados e o acesso é liberado na hora.' : 'Preencha os dados. Com <strong>código de convite</strong>, o acesso é liberado na hora; sem código, o administrador aprova o seu cadastro.'}</p>
    <form id="f-cad" class="formulario">
      <div class="f-campo"><label for="cn">Nome completo</label><input id="cn" required maxlength="120" autocomplete="name"></div>
      <div class="f-campo"><label for="ce">E-mail</label><input id="ce" type="email" required autocomplete="username" inputmode="email" autocapitalize="none" spellcheck="false"></div>
      <div class="f-campo"><label for="cc">Cargo ou setor na Faculdade</label><input id="cc" required maxlength="120" placeholder="Ex.: Coordenação de Enfermagem"></div>
      <div class="f-campo"><label for="s1">Crie uma senha</label><input id="s1" type="password" required minlength="8" autocomplete="new-password"><small>Pelo menos 8 caracteres, com letras e números.</small></div>
      <div class="f-campo"><label for="s2">Repita a senha</label><input id="s2" type="password" required minlength="8" autocomplete="new-password"><label class="f-check"><input type="checkbox" id="ver-senha"> Mostrar as senhas</label></div>
      <div class="f-campo"><label for="ck">Código de convite <small>(se você recebeu um)</small></label><input id="ck" maxlength="20" autocapitalize="characters" autocomplete="off" spellcheck="false" value="${esc(cod)}"></div>
      <p class="f-erro" role="alert" hidden></p><div class="f-acoes"><button class="btn primario">Criar minha conta</button></div></form>`
    : `<p>Entre com o seu e-mail e a sua senha. Ainda não tem conta? Toque em <strong>Criar conta</strong>.</p>
    <form id="f-login" class="formulario"><div class="f-campo"><label for="lg">E-mail</label><input id="lg" type="email" required autocomplete="username" inputmode="email" autocapitalize="none" spellcheck="false"></div>
    <div class="f-campo"><label for="ls">Senha</label><input id="ls" type="password" required autocomplete="current-password">
      <label class="f-check"><input type="checkbox" id="ver-senha"> Mostrar a senha</label></div>
    <p class="f-erro" role="alert" hidden></p><div class="f-acoes"><button class="btn primario">Entrar</button></div></form>
    <p class="nota">Esqueceu a senha? Fale com o administrador do sistema (Coordenação Acadêmica).</p>`}</section>`;
  $$('[data-aba]').forEach(x => x.addEventListener('click', () => telaAcesso(b, x.dataset.aba)));
  $('#ver-senha').addEventListener('change', e => { for (const i of ['#ls', '#s1', '#s2']) if ($(i)) $(i).type = e.target.checked ? 'text' : 'password'; });
  const er = $('.f-erro'), falha = (m, foco) => { er.hidden = false; er.textContent = m; foco?.focus(); };
  $('#f-login')?.addEventListener('submit', async e => {
    e.preventDefault(); const bt = $('#f-login button.primario'); bt.disabled = true; er.hidden = true;
    try { await b.entrar($('#lg').value.trim().toLowerCase(), $('#ls').value); location.reload(); }
    catch (err) { falha(err.message, $('#ls')); bt.disabled = false; }
  });
  $('#f-cad')?.addEventListener('submit', async e => {
    e.preventDefault(); const a = $('#s1').value;
    if (a !== $('#s2').value) return falha('As duas senhas não são iguais.', $('#s2'));
    if (!SENHA_OK(a)) return falha('Use pelo menos 8 caracteres, com letras e números.', $('#s1'));
    const bt = $('#f-cad button.primario'); bt.disabled = true; er.hidden = true;
    try {
      const r = await b.cadastrar({ nome: $('#cn').value.trim(), email: $('#ce').value.trim().toLowerCase(), senha: a, cargo: $('#cc').value.trim(), codigo: $('#ck').value.trim() });
      if (r.aviso) sessionStorage.setItem('integra-cu:aviso-convite', r.aviso);
      location.replace(location.pathname + location.hash);
    } catch (err) { falha(err.message); bt.disabled = false; }
  });
  (criar ? $('#cn') : $('#lg')).focus();
}
/** Conta criada, ainda sem cargo: aguarda o administrador ou usa um código de convite. */
async function telaPendente(b, email) {
  let aviso = sessionStorage.getItem('integra-cu:aviso-convite') || ''; sessionStorage.removeItem('integra-cu:aviso-convite');
  try { const r = await b.pedirAcesso(); if (r.estado !== 'pendente') return location.reload(); } catch (e) { aviso = aviso || e.message; }
  $('#conteudo').innerHTML = `<section class="painel estreito"><h2>Cadastro aguardando aprovação</h2>
    <p>Sua conta <strong>${esc(email)}</strong> foi criada. Falta o administrador (Coordenação Acadêmica) aprovar o cadastro e definir o seu cargo. Você pode fechar esta página e voltar depois.</p>
    ${aviso ? `<p class="f-erro" role="alert">${esc(aviso)}</p>` : ''}
    <div class="f-acoes"><button class="btn primario" id="p-ver">Verificar agora</button><button class="btn" data-a="sair" id="p-sair">Sair</button></div>
    <form id="f-conv" class="formulario"><div class="f-campo"><label for="pk">Tem um código de convite?</label><input id="pk" maxlength="20" autocapitalize="characters" autocomplete="off" spellcheck="false" required></div>
      <p class="f-erro" role="alert" id="pk-erro" hidden></p><div class="f-acoes"><button class="btn">Usar o código</button></div></form></section>`;
  $('#p-ver').addEventListener('click', () => location.reload()); $('#p-sair').addEventListener('click', () => b.sair());
  $('#f-conv').addEventListener('submit', async e => {
    e.preventDefault(); const er = $('#pk-erro');
    try { const r = await b.pedirAcesso({ codigo: $('#pk').value.trim() }); if (r.estado === 'pendente') { er.hidden = false; er.textContent = r.aviso || 'Código não aceito.'; } else location.reload(); }
    catch (err) { er.hidden = false; er.textContent = err.message; }
  });
}
/** Troca de senha: obrigatória no primeiro acesso (senha provisória) e disponível depois em Conta. */
function telaSenha(b, { obrigatoria = true } = {}) {
  $('#conteudo').innerHTML = `<section class="painel estreito"><h2>${obrigatoria ? 'Crie a sua senha' : 'Trocar a senha'}</h2>
    <p>${obrigatoria ? 'Você entrou com a senha provisória. Antes de continuar, escolha uma senha só sua.' : 'Escolha a nova senha.'} Use pelo menos 8 caracteres, com letras e números.</p>
    <form id="f-senha" class="formulario"><div class="f-campo"><label for="s1">Nova senha</label><input id="s1" type="password" required minlength="8" autocomplete="new-password"></div>
    <div class="f-campo"><label for="s2">Repita a nova senha</label><input id="s2" type="password" required minlength="8" autocomplete="new-password">
      <label class="f-check"><input type="checkbox" id="ver-senha"> Mostrar as senhas</label></div>
    <p class="f-erro" role="alert" hidden></p><div class="f-acoes"><button class="btn primario">Salvar a senha e continuar</button>${obrigatoria ? '<button type="button" class="btn" id="s-sair">Sair</button>' : '<button type="button" class="btn" id="s-voltar">Cancelar</button>'}</div></form></section>`;
  $('#ver-senha').addEventListener('change', e => { for (const i of ['#s1', '#s2']) $(i).type = e.target.checked ? 'text' : 'password'; });
  $('#s-sair')?.addEventListener('click', () => b.sair()); $('#s-voltar')?.addEventListener('click', () => location.reload());
  $('#f-senha').addEventListener('submit', async e => {
    e.preventDefault(); const er = $('.f-erro'), a = $('#s1').value, c = $('#s2').value; er.hidden = false;
    if (a !== c) { er.textContent = 'As duas senhas não são iguais.'; return; }
    if (!SENHA_OK(a)) { er.textContent = 'Use pelo menos 8 caracteres, com letras e números.'; return; }
    try { await b.definirSenha(a); location.reload(); } catch (err) { er.textContent = err.message; }
  });
  $('#s1').focus();
}

async function iniciar() {
  let backend;
  if (CONFIG.modo === 'equipe' && CONFIG.supabaseUrl && CONFIG.supabaseAnonKey) {
    try {
      const { BackendSupabase } = await import('./backend-supabase.js');
      backend = new BackendSupabase(CONFIG);
      const logado = await backend.conectar();
      app.backend = backend; app.estadoModo = 'equipe';
      if (!logado) { $('#topo-info').innerHTML = '<span class="chip modo-equipe">Modo de equipe</span>'; return telaAcesso(backend); }
      if (backend.precisaDefinirSenha()) { $('#topo-info').innerHTML = '<span class="chip modo-equipe">Modo de equipe</span>'; return telaSenha(backend); }
    } catch (e) {
      $('#conteudo').innerHTML = `<section class="painel erro"><h2>Serviço da equipe indisponível</h2><p>${esc(e.message)}</p><p>Nenhum dado foi alterado. Tente novamente; se persistir, avise o administrador institucional.</p><button class="btn" data-a="recarregar">Tentar de novo</button></section>`;
      return;
    }
  } else {
    backend = new BackendLocal();
    app.estadoModo = CONFIG.modo === 'equipe' ? 'equipe-sem-config' : 'local';
  }
  app.backend = backend; app.store = new Store(backend);
  try { await app.store.iniciar(); }
  catch (e) { $('#conteudo').innerHTML = `<section class="painel erro"><h2>Falha ao carregar o projeto</h2><p>${esc(e.message)}</p><button class="btn" data-a="recarregar">Tentar de novo</button></section>`; return; }
  if (backend.modo === 'equipe') {
    if (app.store.sessao?.semDesignacao) return telaPendente(backend, app.store.sessao.email);
    (await backend.nomes()).forEach(n => app.nomes.set(n.perfil_id, n.nome));
    if (app.store.vazio()) {
      const adm = app.perfil()?.papel === 'admin';
      $('#conteudo').innerHTML = `<section class="painel estreito"><h2>Projeto ainda sem dados</h2><p>A base do servidor está vazia.</p>${adm ? '<button class="btn primario" id="carga">Carregar a base inicial (catálogo, requisitos, cursos e cartões)</button>' : '<p>Aguarde o administrador institucional carregar a base inicial.</p>'}</section>`;
      $('#carga')?.addEventListener('click', async ev => {
        ev.target.disabled = true; const b = baseInicial(); const mud = [];
        for (const col of Object.keys(b)) if (col !== 'historico') b[col].forEach(rec => mud.push({ col, rec: { ...rec, v: 0 }, acao: 'carga inicial' }));
        try { for (let i = 0; i < mud.length; i += 200) await app.store.gravar(mud.slice(i, i + 200)); location.reload(); } catch (e) { toast(e.message, 'erro'); ev.target.disabled = false; }
      });
      return;
    }
  }
  await instalarPacotes();
  if (backend.modo === 'equipe' && app.perfil()?.papel === 'admin') backend.admin('listar_solicitacoes').then(l => { if (l?.length) toast(`${l.length} cadastro(s) aguardando a sua aprovação: abra Mais › Fontes e administração › Perfis.`, 'ok'); }).catch(() => {});
  if (backend.recuperado) toast('Os dados locais estavam ilegíveis. Uma cópia foi preservada neste navegador e a base inicial foi recarregada.', 'erro');
  app.store.on(() => { if (!document.querySelector('dialog[open]')) render(); else app.pendenteRender = true; });
  document.addEventListener('dlg-fechado', () => { if (app.pendenteRender && !document.querySelector('dialog[open]')) { app.pendenteRender = false; render(); } });
  lerHash(); render();
}
iniciar();

// Aplicativo instalável (PWA): só em https ou localhost; o arquivo único (file://) e os testes (__SEM_SW) ficam de fora.
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1') && !globalThis.__SEM_SW) {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
// A CSP não aceita onclick inline: o botão "Tentar de novo" das telas de erro usa este ouvinte.
document.addEventListener('click', e => { if (e.target.closest?.('[data-a="recarregar"]')) location.reload(); });
