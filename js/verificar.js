// Página pública de conferência de documento selado. Não usa o SDK nem a sessão: uma chamada à função verificar_selo com a chave pública.
import { CONFIG } from './config.js';
import { sha256Hex, hashEmBlocos } from './logic/selo.js';

const alvo = document.getElementById('resultado'), campo = document.getElementById('arq');
const CARGOS = { dir_acad: 'Direção Acadêmica', admin_inst: 'Administração', pi: 'Procuradoria Institucional' };
const dia = iso => { const [a, m, d] = String(iso).slice(0, 10).split('-'); return `${d}/${m}/${a}`; };
const mostrar = (classe, linhas) => {
  alvo.hidden = false; alvo.className = 'resposta ' + classe; alvo.replaceChildren();
  for (const [tag, texto] of linhas) { const el = document.createElement(tag); el.textContent = texto; alvo.append(el); }
};

campo.addEventListener('change', async () => {
  const arq = campo.files[0]; if (!arq) return;
  mostrar('', [['p', 'Calculando…']]);
  try {
    const hash = await sha256Hex(await arq.arrayBuffer());
    if (CONFIG.modo !== 'equipe') { mostrar('pendente', [['p', 'Este endereço está no modo de demonstração: não há registro de selos para consultar.'], ['p', 'Impressão digital do arquivo: ' + hashEmBlocos(hash)]]); return; }
    let r;
    try { r = await fetch(`${CONFIG.supabaseUrl}/rest/v1/rpc/verificar_selo`, { method: 'POST', headers: { 'content-type': 'application/json', apikey: CONFIG.supabaseAnonKey, authorization: 'Bearer ' + CONFIG.supabaseAnonKey }, body: JSON.stringify({ p_projeto: CONFIG.projeto, p_hash: hash }) }); }
    catch { mostrar('pendente', [['p', 'Sem conexão com o servidor. Tente de novo.']]); return; }
    if (!r.ok) { mostrar('pendente', [['p', 'O servidor não respondeu. Tente de novo em instantes.']]); return; }
    const achou = await r.json();
    if (Array.isArray(achou) && achou.length) {
      const s = achou[0];
      mostrar('ok', [['h2', '✓ Documento íntegro e selado'], ['p', `Este arquivo é idêntico ao aceito pela Instituição (evidência ${s.evidencia_id}${s.indicadores?.length ? ', indicador ' + s.indicadores.join(', ') : ''}).`], ['p', `Selado em ${dia(s.selado_em)} por ${CARGOS[s.perfil_id] || 'responsável da Instituição'}.`], ['p', 'Impressão digital (SHA-256): ' + hashEmBlocos(hash)]]);
    } else {
      mostrar('nao', [['h2', '✕ Não há selo para este arquivo'], ['p', 'Ou o arquivo foi alterado depois de aceito, ou não é o documento aceito, ou ainda não foi selado. Peça à Instituição o arquivo original.'], ['p', 'Impressão digital (SHA-256): ' + hashEmBlocos(hash)]]);
    }
  } catch { mostrar('pendente', [['p', 'Não foi possível ler o arquivo.']]); }
});
