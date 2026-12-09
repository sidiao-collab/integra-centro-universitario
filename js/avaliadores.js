// Checklist da comissão avaliadora: página única, sem login. Lê o catálogo dos 50 indicadores (embutido) e, ao abrir e a cada 5 minutos,
// pergunta ao servidor quantas evidências já foram aceitas por indicador (função pública painel_avaliadores: só contagens).
// Sem entrega manual: quando a Direção Acadêmica aceita uma evidência no sistema, o indicador passa a "disponível" aqui.
import { CONFIG } from './config.js';
import { INDICADORES_2017, VERSAO_IAIE } from '../data/iaie-2017.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PASTAS = (typeof window !== 'undefined' && window.PASTAS_AVALIADORES) || {};   // { '1.1': idDaPasta, eixo1: idDaPasta… } só no arquivo gerado para o Drive
const urlPasta = id => `https://drive.google.com/drive/folders/${id}`;
const SIT = { disponivel: { rot: '✓ Disponível', dica: 'Há evidência aceita pela Direção Acadêmica.' }, validacao: { rot: '… Em validação', dica: 'Evidência enviada, aguardando aceite.' }, preparo: { rot: '○ Em preparo', dica: 'Ainda sem evidência aceita.' } };
// Notas neutras por indicador: orientam a conferência, sem afirmar nada que ainda não esteja confirmado.
const NOTAS = { '1.1': 'Atos regulatórios: a situação do processo e-MEC 202527820 e os atos vigentes devem ser conferidos no e-MEC.', '4.5': 'Atos regulatórios: a situação do processo e-MEC 202527820 e os atos vigentes devem ser conferidos no e-MEC.' };
const dia = iso => { if (!iso) return ''; const [a, m, d] = String(iso).slice(0, 10).split('-'); return `${d}/${m}/${a}`; };

const estado = { dados: new Map(), lido: false, falha: false, quando: null, filtro: { q: '', eixo: '', sit: '' }, abertos: new Set() };
const linhas = INDICADORES_2017.map(i => ({ ...i }));
const situacaoDe = c => { const d = estado.dados.get(c.codigo); return d?.aceitas > 0 ? 'disponivel' : d?.em_validacao > 0 ? 'validacao' : 'preparo'; };

async function carregar() {
  if (CONFIG.modo !== 'equipe') { estado.lido = false; estado.falha = true; return; }
  try {
    const r = await fetch(`${CONFIG.supabaseUrl}/rest/v1/rpc/painel_avaliadores`, { method: 'POST', headers: { 'content-type': 'application/json', apikey: CONFIG.supabaseAnonKey, authorization: 'Bearer ' + CONFIG.supabaseAnonKey }, body: JSON.stringify({ p_projeto: CONFIG.projeto }) });
    if (!r.ok) throw new Error(String(r.status));
    const lista = await r.json();
    estado.dados = new Map(lista.map(x => [x.indicador, x])); estado.lido = true; estado.falha = false; estado.quando = new Date();
  } catch { estado.falha = true; }
}

const visiveis = () => linhas.filter(c => {
  const f = estado.filtro, alvo = `${c.codigo} ${c.titulo} ${c.produto} ${c.aceite}`.toLowerCase();
  return (!f.eixo || String(c.eixo) === f.eixo) && (!f.sit || situacaoDe(c) === f.sit) && (!f.q || alvo.includes(f.q.toLowerCase()));
});
const pct = (n, t) => (t ? Math.floor((n / t) * 100 + 1e-9) : 0);

function resumo() {
  const total = linhas.length, disp = linhas.filter(c => situacaoDe(c) === 'disponivel').length, val = linhas.filter(c => situacaoDe(c) === 'validacao').length;
  const selos = [...estado.dados.values()].reduce((a, d) => a + (d.selos || 0), 0);
  const kpi = (n, r, cls = '') => `<div class="kpi ${cls}"><strong>${n}</strong><span>${r}</span></div>`;
  const eixos = Object.entries(VERSAO_IAIE.eixos).map(([e, nome]) => {
    const t = linhas.filter(c => String(c.eixo) === e), d = t.filter(c => situacaoDe(c) === 'disponivel').length, p = pct(d, t.length);
    return `<button class="eixo${estado.filtro.eixo === e ? ' ativo' : ''}" data-eixo="${e}" aria-pressed="${estado.filtro.eixo === e}"><span class="eixo-nome">Eixo ${e} · ${esc(nome)}</span><span class="barra" role="img" aria-label="${p}% dos indicadores do eixo com evidência disponível"><i data-p="${p}"></i></span><span class="eixo-num">${d} de ${t.length} · ${p}%</span></button>`;
  }).join('');
  return `<div class="kpis">${kpi(`${pct(disp, total)}%`, 'dos indicadores com evidência disponível', 'destaque')}${kpi(disp, 'disponíveis')}${kpi(val, 'em validação')}${kpi(total - disp - val, 'em preparo')}${kpi(selos, 'PDFs selados')}</div><div class="eixos">${eixos}</div>`;
}

function itens() {
  const lista = visiveis();
  if (!lista.length) return '<p class="vazio">Nenhum indicador neste filtro.</p>';
  return lista.map(c => {
    const s = situacaoDe(c), d = estado.dados.get(c.codigo), aberto = estado.abertos.has(c.codigo), pasta = PASTAS[c.codigo];
    return `<article class="ind ${s}" id="i${c.codigo.replace('.', '-')}"><button class="ind-cab" data-abre="${esc(c.codigo)}" aria-expanded="${aberto}"><span class="cod">${esc(c.codigo)}</span><span class="tit">${esc(c.titulo)}</span><span class="chip ${s}" title="${esc(SIT[s].dica)}">${SIT[s].rot}</span></button>
      ${aberto ? `<div class="ind-corpo"><dl>
        <dt>Documento principal esperado</dt><dd>${esc(c.produto)}</dd>
        <dt>Evidências esperadas</dt><dd>${esc(c.provaEsperada)}</dd>
        <dt>Critério para aceite</dt><dd>${esc(c.aceite)}</dd>
        ${NOTAS[c.codigo] ? `<dt>Observação</dt><dd>${esc(NOTAS[c.codigo])}</dd>` : ''}
        <dt>Entregas</dt><dd>${d ? `${d.aceitas} aceita(s) · ${d.em_validacao} em validação · ${d.selos} PDF(s) selado(s)${d.ultima ? ' · última aceitação em ' + dia(d.ultima) : ''}` : estado.lido ? 'Nenhuma evidência enviada ainda.' : 'Sem leitura do painel.'}</dd></dl>
        <p class="acoes">${pasta ? `<a class="btn" href="${urlPasta(pasta)}" target="_blank" rel="noopener noreferrer">Abrir pasta ↗</a>` : ''}<a class="btn" href="verificar.html" target="_blank" rel="noopener">Conferir um PDF selado ↗</a></p></div>` : ''}</article>`;
  }).join('');
}

function desenhar() {
  $('#resumo').innerHTML = resumo();
  $('#lista').innerHTML = itens();
  $('#contagem').textContent = `${visiveis().length} de ${linhas.length} indicadores`;
  $('#carimbo').textContent = estado.lido ? `Atualizado em ${estado.quando.toLocaleDateString('pt-BR')} às ${estado.quando.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : '';
  const av = $('#aviso'); av.hidden = !estado.falha;
  av.textContent = estado.falha ? 'Não foi possível ler as entregas agora. Os critérios de cada indicador continuam visíveis; tente "Atualizar" em instantes.' : '';
  for (const i of document.querySelectorAll('.barra [data-p]')) i.style.width = i.dataset.p + '%';
}
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

function csv() {
  const cab = ['Eixo', 'Indicador', 'Título', 'Documento principal esperado', 'Critério para aceite', 'Situação', 'Aceitas', 'Em validação', 'PDFs selados', 'Última aceitação'];
  const cel = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const l = linhas.map(c => { const d = estado.dados.get(c.codigo) || {}; return [c.eixo, c.codigo, c.titulo, c.produto, c.aceite, SIT[situacaoDe(c)].rot.replace(/^\S+ /, ''), d.aceitas || 0, d.em_validacao || 0, d.selos || 0, dia(d.ultima)].map(cel).join(';'); });
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + [cab.map(cel).join(';'), ...l].join('\r\n')], { type: 'text/csv;charset=utf-8' })); a.download = 'checklist-avaliadores.csv'; a.click(); URL.revokeObjectURL(a.href);
}

function lerHash() { const p = new URLSearchParams(location.hash.slice(1)); estado.filtro = { q: p.get('q') || '', eixo: p.get('eixo') || '', sit: p.get('sit') || '' }; }
function gravarHash() { const p = new URLSearchParams(); for (const [k, v] of Object.entries(estado.filtro)) if (v) p.set(k, v); history.replaceState(null, '', '#' + p.toString()); }

document.addEventListener('click', e => {
  const t = e.target.closest('[data-abre],[data-eixo],[data-sit],[data-acao]'); if (!t) return;
  if (t.dataset.abre) { const c = t.dataset.abre; estado.abertos.has(c) ? estado.abertos.delete(c) : estado.abertos.add(c); }
  else if (t.dataset.eixo) estado.filtro.eixo = estado.filtro.eixo === t.dataset.eixo ? '' : t.dataset.eixo;
  else if (t.dataset.sit !== undefined) estado.filtro.sit = estado.filtro.sit === t.dataset.sit ? '' : t.dataset.sit;
  else if (t.dataset.acao === 'abrir') visiveis().forEach(c => estado.abertos.add(c.codigo));
  else if (t.dataset.acao === 'fechar') estado.abertos.clear();
  else if (t.dataset.acao === 'limpar') { estado.filtro = { q: '', eixo: '', sit: '' }; $('#busca').value = ''; }
  else if (t.dataset.acao === 'imprimir') { visiveis().forEach(c => estado.abertos.add(c.codigo)); desenhar(); window.print(); return; }
  else if (t.dataset.acao === 'csv') { csv(); return; }
  else if (t.dataset.acao === 'atualizar') { t.disabled = true; carregar().then(() => { t.disabled = false; desenhar(); }); return; }
  gravarHash(); marcarFiltros(); desenhar();
});
document.addEventListener('input', e => { if (e.target.id === 'busca') { estado.filtro.q = e.target.value; gravarHash(); desenhar(); } });
function marcarFiltros() { for (const b of $$('[data-sit]')) { const on = estado.filtro.sit === b.dataset.sit; b.classList.toggle('ativo', on); b.setAttribute('aria-pressed', String(on)); } }

lerHash(); $('#busca').value = estado.filtro.q; marcarFiltros(); desenhar();
carregar().then(desenhar);
setInterval(() => carregar().then(desenhar), 5 * 60 * 1000);
