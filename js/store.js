// Estado em memória + gravação com controle de versão. A persistência fica no backend
// (local ou Supabase); a interface nunca grava diretamente.
import { podeGravar } from './logic/fluxo.js';

export const COLECOES = ['perfis', 'fontes', 'requisitos', 'cursos', 'metas', 'cartoes', 'indicadores', 'evidencias', 'config'];
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));
export const agoraISO = () => new Date().toISOString();

/** Dados gravados antes de 09/12/2026: a etapa "A planejar" virou "A fazer" e "consultados" foi unido a "informados" (migração 0013). */
export const aoModelo = (col, r) => {
  if (col !== 'cartoes' || !(r.fase === 'planejar' || (r.consultados || []).length)) return r;
  return { ...r, fase: r.fase === 'planejar' ? 'fazer' : r.fase, informados: [...new Set([...(r.informados || []), ...(r.consultados || [])])], consultados: [] };
};

export class ErroConflito extends Error {
  constructor(col, id, atual) { super(`Conflito de edição em ${col}/${id}`); this.conflito = { col, id, atual }; }
}

export class Store {
  constructor(backend) { this.b = backend; this.dados = {}; this.historico = []; this.ouvintes = new Set(); this.sessao = null; }

  async iniciar() {
    this.sessao = await this.b.usuario();
    this.aplicar(await this.b.carregar());
    this.b.assinar(async () => { try { this.aplicar(await this.b.carregar()); this.emitir('remoto'); } catch (e) { console.warn('[integra] falha ao atualizar', e); } });
  }
  aplicar(s) {
    for (const col of COLECOES) this.dados[col] = new Map((s[col] || []).map(r => [r.id, aoModelo(col, r)]));
    this.historico = s.historico || [];
  }
  vazio() { return COLECOES.every(c => this.dados[c].size === 0); }
  lista(col) { return [...this.dados[col].values()]; }
  get(col, id) { return this.dados[col].get(id) || null; }
  cfg(id) { return this.get('config', id); }
  on(fn) { this.ouvintes.add(fn); return () => this.ouvintes.delete(fn); }
  emitir(origem) { this.ouvintes.forEach(fn => fn(origem)); }

  /** Perfil efetivo: cargo do cadastro + papel/escopo da sessão (no modo de equipe, vêm do servidor). */
  perfil() {
    if (!this.sessao?.perfilId) return null;
    const base = this.get('perfis', this.sessao.perfilId) || { id: this.sessao.perfilId, cargo: this.sessao.perfilId };
    return this.sessao.papel ? { ...base, papel: this.sessao.papel, cursos: this.sessao.cursos || [] } : base;
  }
  historicoDe(col, id) { return this.historico.filter(h => h.col === col && h.alvo === id).sort((a, b) => (a.quando < b.quando ? 1 : -1)); }

  /**
   * Grava um lote de forma atômica (tudo ou nada), com um registro de histórico por mudança.
   * mudancas: [{ col, rec, acao, detalhe }] — rec.v é a versão que o usuário leu.
   */
  async gravar(mudancas, { ignorarPermissao = false } = {}) {
    const perfil = this.perfil();
    const ops = [], hist = [], quando = agoraISO();
    for (const m of mudancas) {
      const antigo = this.get(m.col, m.rec.id);
      if (!ignorarPermissao) { const p = podeGravar(perfil, m.col, antigo, m.rec, this.cfg('meta')?.regras || {}); if (!p.ok) throw new Error(p.erro); }
      const vEsperada = m.rec.v || 0;
      ops.push({ col: m.col, id: m.rec.id, dados: { ...m.rec, v: vEsperada + 1, atualizadoEm: quando }, vEsperada });
      hist.push({ id: uid(), quando, quem: perfil?.id || 'sistema', col: m.col, alvo: m.rec.id, acao: m.acao || (antigo ? 'edição' : 'criação'), detalhe: m.detalhe || '' });
    }
    try {
      await this.b.gravar(ops, hist);
    } catch (e) {
      if (e.conflito) { if (e.conflito.atual) this.dados[e.conflito.col].set(e.conflito.id, e.conflito.atual); this.emitir('conflito'); }
      throw e;
    }
    ops.forEach(o => this.dados[o.col].set(o.id, o.dados));
    this.historico.push(...hist);
    this.emitir('local');
  }

  exportar() {
    const out = { formato: 'integra-cu', schema: 1, exportadoEm: agoraISO(), exportadoPor: this.perfil()?.id || null };
    for (const col of COLECOES) out[col] = this.lista(col);
    out.historico = this.historico;
    return out;
  }

  /** Restaura a partir de um arquivo exportado, sem duplicar: mescla por id; só substitui se a versão do arquivo for maior. */
  async restaurar(arq) {
    if (!arq || arq.formato !== 'integra-cu') throw new Error('Arquivo não reconhecido como exportação deste sistema.');
    const mud = []; let iguais = 0;
    for (const col of COLECOES) for (const rec of arq[col] || []) {
      if (!rec || typeof rec.id !== 'string') throw new Error(`Registro inválido em "${col}".`);
      const atual = this.get(col, rec.id);
      if (atual && (atual.v || 0) >= (rec.v || 0)) { iguais++; continue; }
      mud.push({ col, rec: { ...rec, v: atual?.v || 0 }, acao: 'restauração', detalhe: `versão ${rec.v || 0} do arquivo de ${arq.exportadoEm || '?'}` });
    }
    if (!['gestor', 'admin'].includes(this.perfil()?.papel)) throw new Error('Restauração restrita ao gestor acadêmico/PI ou ao administrador.');
    // No modo de equipe o servidor reaplica todas as regras, independentemente deste atalho.
    if (mud.length) await this.gravar(mud, { ignorarPermissao: true });
    let hist = 0;
    if (this.b.mesclarHistorico) hist = await this.b.mesclarHistorico(arq.historico || []);
    this.aplicar(await this.b.carregar()); this.emitir('local');
    return { inseridosOuAtualizados: mud.length, mantidos: iguais, historico: hist };
  }
}
