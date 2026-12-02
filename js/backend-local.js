// Modo demonstrativo local: os dados ficam SOMENTE neste navegador (localStorage).
// Não há sincronização com outras pessoas nem controle de acesso real: a troca de perfil serve
// para demonstrar o fluxo. Abas do mesmo navegador se atualizam entre si (BroadcastChannel).
import { baseInicial } from '../data/seed.js';
import { ErroConflito, COLECOES } from './store.js';

// Armazenamento tolerante: se o navegador bloquear o localStorage (arquivo aberto de certos apps,
// navegação privada), o sistema continua em memória e avisa que nada será guardado ao fechar.
class Memoria { constructor() { this.m = new Map(); } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } }
function armazenamento(nome) { try { const a = globalThis[nome]; a.setItem('integra-cu:teste', '1'); a.removeItem('integra-cu:teste'); return a; } catch { return null; } }
const LS = armazenamento('localStorage'), SS = armazenamento('sessionStorage');
const localStorage = LS || new Memoria(), sessionStorage = SS || LS || new Memoria();
export const ARMAZENAMENTO_VOLATIL = !LS;

const CHAVE = 'integra-cu:projeto:v1';
const CHAVE_PERFIL = 'integra-cu:perfil';

export class BackendLocal {
  constructor() { this.modo = 'local'; this.volatil = ARMAZENAMENTO_VOLATIL; this.recuperado = null; this.canal = 'BroadcastChannel' in globalThis ? new BroadcastChannel('integra-cu') : null; }

  ler() {
    const bruto = localStorage.getItem(CHAVE);
    if (!bruto) return null;
    try {
      const s = JSON.parse(bruto);
      if (!s || !Array.isArray(s.cartoes)) throw new Error('estrutura inesperada');
      return s;
    } catch (e) {
      // Recuperação de falha: preserva o conteúdo ilegível em outra chave e recomeça da base inicial.
      const copia = `${CHAVE}:ilegivel:${Date.now()}`;
      localStorage.setItem(copia, bruto);
      this.recuperado = copia;
      return null;
    }
  }
  salvar(s) {
    try { localStorage.setItem(CHAVE, JSON.stringify(s)); }
    catch (e) { throw new Error('Não foi possível gravar neste navegador (armazenamento cheio ou bloqueado). Exporte o projeto em Relatórios antes de continuar.'); }
  }
  async carregar() {
    let s = this.ler();
    if (!s) { s = baseInicial(); this.salvar(s); }
    for (const c of COLECOES) s[c] = s[c] || [];
    s.historico = s.historico || [];
    return s;
  }
  /** Gravação atômica: relê o armazenamento, confere TODAS as versões e só então aplica o lote e o histórico. */
  async gravar(ops, hist) {
    const s = await this.carregar();
    for (const o of ops) {
      const atual = s[o.col].find(r => r.id === o.id);
      if ((atual?.v || 0) !== o.vEsperada) throw new ErroConflito(o.col, o.id, atual || null);
    }
    for (const o of ops) {
      const i = s[o.col].findIndex(r => r.id === o.id);
      if (i >= 0) s[o.col][i] = o.dados; else s[o.col].push(o.dados);
    }
    s.historico.push(...hist);
    this.salvar(s);
    this.canal?.postMessage('mudou');
  }
  async mesclarHistorico(itens) {
    const s = await this.carregar(); const ids = new Set(s.historico.map(h => h.id)); let n = 0;
    for (const h of itens) if (h && h.id && !ids.has(h.id)) { s.historico.push(h); ids.add(h.id); n++; }
    s.historico.sort((a, b) => (a.quando < b.quando ? -1 : 1));
    this.salvar(s); return n;
  }
  assinar(cb) {
    this.canal?.addEventListener('message', cb);
    globalThis.addEventListener?.('storage', e => { if (e.key === CHAVE) cb(); });
  }
  async usuario() { return { perfilId: sessionStorage.getItem(CHAVE_PERFIL) || 'coord_acad', email: null }; }
  definirPerfil(id) { sessionStorage.setItem(CHAVE_PERFIL, id); }
  async reiniciar() { localStorage.removeItem(CHAVE); this.canal?.postMessage('mudou'); }
}
