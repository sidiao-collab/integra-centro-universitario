// Utilitários de interface: escape, formulários, diálogos, avisos, downloads.
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const hojeISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
export const fmtData = iso => { if (!iso) return '—'; const [a, m, d] = iso.slice(0, 10).split('-'); return `${d}/${m}/${a}`; };
export const fmtQuando = iso => { if (!iso) return '—'; const d = new Date(iso); return isNaN(d) ? esc(iso) : d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }); };
export const diasAte = iso => (iso ? Math.round((new Date(iso + 'T12:00:00') - new Date(hojeISO() + 'T12:00:00')) / 86400000) : null);
export const ordNat = (a, b) => String(a).localeCompare(String(b), 'pt', { numeric: true });

export function toast(msg, tipo = 'info') {
  let area = $('#avisos');
  if (!area) {
    area = document.createElement('div'); area.id = 'avisos';
    // dois canais: avisos comuns (educados) e erros (anunciados de imediato pelo leitor de tela)
    area.innerHTML = '<div id="avisos-info" role="status" aria-live="polite"></div><div id="avisos-erro" role="alert" aria-live="assertive"></div>';
    (document.querySelector('dialog[open]') || document.body).append(area);
  }
  const topo = [...document.querySelectorAll('dialog[open]')].at(-1) || document.body; if (area.parentElement !== topo) topo.append(area);
  const t = document.createElement('div'); t.className = 'aviso aviso-' + tipo;
  const txt = document.createElement('span'); txt.textContent = (tipo === 'erro' ? '✕ ' : tipo === 'ok' ? '✓ ' : 'ℹ ') + msg; t.append(txt);
  if (tipo === 'erro') { // erro fica na tela até ser fechado
    const b = document.createElement('button'); b.className = 'aviso-fechar'; b.setAttribute('aria-label', 'Fechar aviso'); b.textContent = '✕'; b.onclick = () => t.remove(); t.append(b);
    $('#avisos-erro').append(t);
  } else { $('#avisos-info').append(t); setTimeout(() => t.remove(), 4500); }
}

export const chip = (texto, cls = '', titulo = '') => `<span class="chip ${cls}"${titulo ? ` title="${esc(titulo)}"` : ''}>${esc(texto)}</span>`;

const EV = { enviada: '… enviada', aceita: '✓ aceita', devolvida: '↩ devolvida' };
export const chipEv = sit => chip(EV[sit] || sit, 'ev-' + sit);

// ---------------------------------------------------------------- formulários declarativos
// campo: { n: nome, r: rótulo, t: text|area|select|multi|date|number|check, o: [[valor, rótulo]], req, ajuda, max }
const pega = (obj, caminho) => caminho.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
function poe(obj, caminho, v) { const ks = caminho.split('.'); let o = obj; ks.slice(0, -1).forEach(k => { o[k] = o[k] && typeof o[k] === 'object' ? o[k] : {}; o = o[k]; }); o[ks.at(-1)] = v; }

export function formulario(campos, valores = {}, { enviar = 'Gravar', id = 'f' } = {}) {
  const linha = c => {
    if (c.t === 'titulo') return `<h4 class="f-sec">${esc(c.r)}</h4>`;
    const v = pega(valores, c.n), idc = `${id}-${c.n.replace(/\W/g, '_')}`, req = c.req ? ' required' : '';
    const ajuda = c.ajuda ? `<small class="ajuda">${esc(c.ajuda)}</small>` : '';
    let ctrl;
    if (c.t === 'area') ctrl = `<textarea id="${idc}" name="${c.n}" rows="${c.linhas || 3}" maxlength="${c.max || 4000}"${req}>${esc(v)}</textarea>`;
    else if (c.t === 'select') ctrl = `<select id="${idc}" name="${c.n}"${req}>${c.o.map(([ov, ol]) => `<option value="${esc(ov)}"${String(v ?? '') === String(ov) ? ' selected' : ''}>${esc(ol)}</option>`).join('')}</select>`;
    else if (c.t === 'multi') {
      const sel = new Set(v || []);
      return `<fieldset class="f-multi"><legend>${esc(c.r)} <span class="cont">(${sel.size})</span></legend><details${sel.size && sel.size < 6 ? ' open' : ''}><summary>Selecionar</summary><div class="f-opcoes">${c.o.map(([ov, ol]) => `<label><input type="checkbox" name="${c.n}" value="${esc(ov)}"${sel.has(ov) ? ' checked' : ''}> ${esc(ol)}</label>`).join('')}</div></details>${ajuda}</fieldset>`;
    } else if (c.t === 'file') {
      return `<div class="f-campo f-arquivo"><label for="${idc}">${esc(c.r)}</label><input id="${idc}" name="${c.n}" type="file"${c.multiplo === false ? '' : ' multiple'}${c.aceita ? ` accept="${esc(c.aceita)}"` : ''}>${ajuda}</div>`;
    } else if (c.t === 'check') return `<label class="f-check"><input type="checkbox" id="${idc}" name="${c.n}"${v ? ' checked' : ''}> ${esc(c.r)}</label>${ajuda}`;
    else ctrl = `<input id="${idc}" name="${c.n}" type="${c.t === 'number' ? 'number' : c.t === 'date' ? 'date' : 'text'}" value="${esc(v ?? '')}" maxlength="${c.max || 300}"${c.t === 'number' ? ' min="0" step="1" inputmode="numeric"' : ''}${req}>`;
    return `<div class="f-campo"><label for="${idc}">${esc(c.r)}${c.req ? ' <span aria-hidden="true">*</span>' : ''}</label>${ctrl}${ajuda}</div>`;
  };
  // campos marcados com av:true ficam recolhidos em "Mais campos": o essencial vem primeiro
  const base = campos.filter(c => !c.av), av = campos.filter(c => c.av);
  const linhas = base.map(linha).join('') + (av.length ? `<details class="f-av"><summary>Mais campos (${av.filter(c => c.t !== 'titulo').length})</summary><div class="formulario">${av.map(linha).join('')}</div></details>` : '');
  return `<form class="formulario" id="${id}" novalidate>${linhas}<p class="f-erro" role="alert" hidden></p><div class="f-acoes"><button type="submit" class="btn primario">${esc(enviar)}</button><button type="button" class="btn" data-fechar>Cancelar</button></div></form>`;
}

/** Lê e valida entradas. Lança Error com mensagem em português. */
export function lerForm(form, campos) {
  const out = {};
  for (const c of campos) {
    if (c.t === 'titulo') continue;
    let v;
    if (c.t === 'multi') v = $$(`input[name="${c.n}"]:checked`, form).map(i => i.value);
    else if (c.t === 'file') v = [...(form.elements[c.n].files || [])];
    else if (c.t === 'check') v = form.elements[c.n].checked;
    else {
      v = form.elements[c.n].value.trim();
      if (c.req && !v) throw new Error(`Preencha "${c.r}".`);
      if (c.t === 'number') {
        if (v === '') v = null; else { const n = Number(v); if (!Number.isInteger(n) || n < 0) throw new Error(`"${c.r}" deve ser um número inteiro não negativo.`); v = n; }
      }
      if (c.t === 'date' && v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Error(`"${c.r}" não é uma data válida.`);
      if (c.t === 'select' && !c.o.some(([ov]) => String(ov) === v)) throw new Error(`Opção inválida em "${c.r}".`);
      if (c.url && v && !/^(https?:\/\/|\/|[\w.\-]+\/)/i.test(v)) throw new Error(`"${c.r}" deve ser um endereço (https://…) ou um caminho do repositório privado.`);
    }
    poe(out, c.n, v);
  }
  return out;
}

// ---------------------------------------------------------------- diálogo modal acessível
let seqDlg = 0;
/** Guarda de onde o foco saiu, de forma que resista à remontagem da tela. */
function origemDoFoco() {
  const el = document.activeElement; if (!el || el === document.body) return null;
  const alvo = el.closest('[data-id]');
  const sel = alvo ? `${alvo.classList.contains('cartao') ? '.cartao' : alvo.dataset.a ? `[data-a="${alvo.dataset.a}"]` : ''}[data-id="${CSS.escape(alvo.dataset.id)}"]` : el.id ? '#' + CSS.escape(el.id) : null;
  return { el, sel, dentro: el.closest('dialog') };
}
export function dialogo({ titulo, corpo, largo = false }) {
  const origem = origemDoFoco(), idT = 'dlg-t' + (++seqDlg);
  const d = document.createElement('dialog'); d.className = 'dlg' + (largo ? ' largo' : ''); d.setAttribute('aria-labelledby', idT);
  d.innerHTML = `<header class="dlg-cab"><h2 id="${idT}" tabindex="-1">${esc(titulo)}</h2><button class="btn icone" data-fechar aria-label="Fechar">✕</button></header><div class="dlg-corpo">${corpo}</div>`;
  document.body.append(d);
  const fechar = () => {
    d.close(); d.remove(); document.dispatchEvent(new CustomEvent('dlg-fechado'));
    // devolve o foco ao ponto de origem (depois de a tela ser remontada, se for o caso)
    setTimeout(() => { if (document.querySelector('dialog[open]') && !origem?.dentro?.isConnected) return; const alvo = origem?.el?.isConnected ? origem.el : origem?.sel ? document.querySelector(origem.sel) : null; (alvo || document.getElementById('conteudo'))?.focus({ preventScroll: !alvo }); }, 0); // setTimeout: funciona também com a aba em segundo plano
  };
  d.addEventListener('click', e => { if (e.target.closest('[data-fechar]')) fechar(); });
  d.addEventListener('cancel', e => { e.preventDefault(); fechar(); });
  d.showModal();
  d.querySelector('#' + idT).focus(); // o leitor de tela anuncia o título; Tab segue para o conteúdo
  return { el: d, fechar, corpo: html => { $('.dlg-corpo', d).innerHTML = html; } };
}

/** Diálogo com formulário; `aoEnviar(valores)` pode lançar erro (exibido no próprio formulário). */
/** Aviso nos campos de texto livre que seguem por e-mail aos envolvidos (LGPD: sem dados pessoais de estudantes). */
export const AVISO_EMAIL = 'Este texto também vai por e-mail para quem acompanha a tarefa. Não digite nome, CPF nem dados de estudantes.';
export function dialogoForm({ titulo, campos, valores, enviar, intro = '', aoEnviar, largo }) {
  const dl = dialogo({ titulo, corpo: (intro ? `<div class="intro">${intro}</div>` : '') + formulario(campos, valores, { enviar }), largo });
  const form = $('form', dl.el), erro = $('.f-erro', form);
  form.addEventListener('submit', async e => {
    e.preventDefault(); erro.hidden = true;
    const b = $('button[type=submit]', form); b.disabled = true;
    try { await aoEnviar(lerForm(form, campos), form); dl.fechar(); }
    catch (err) { erro.textContent = err.conflito ? 'Outra pessoa alterou este registro enquanto você editava. Nada foi gravado: feche, confira a versão atual e refaça a alteração.' : err.message; erro.hidden = false; b.disabled = false; }
  });
  return dl;
}

export function baixar(nome, conteudo, tipo = 'application/json') {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([conteudo], { type: tipo })); a.download = nome;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export function csv(cab, linhas) {
  // Prefixo com apóstrofo em células que começam com = + - @ evita execução de fórmulas ao abrir em planilhas.
  const cel = v => { let s = Array.isArray(v) ? v.join('; ') : String(v ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
  return '﻿' + [cab, ...linhas].map(l => l.map(cel).join(';')).join('\r\n');
}
export const qs = obj => { const p = new URLSearchParams(); Object.entries(obj).forEach(([k, v]) => { if (v !== '' && v != null) p.set(k, v); }); const s = p.toString(); return s ? '?' + s : ''; };

/** Região rolável acessível por teclado (tabelas largas). */
export const rolagem = (html, rotulo) => `<div class="rolagem" tabindex="0" role="group" aria-label="${esc(rotulo)}: role para os lados">${html}</div>`;
