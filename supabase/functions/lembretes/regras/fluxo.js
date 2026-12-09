// Fluxo do cartão e regras de autorização. As mesmas regras são reaplicadas no servidor
// (supabase/migrations/0002_regras.sql); aqui servem à interface e ao modo demonstrativo local.

export const FASES = [
  ['fazer', 'A fazer'], ['execucao', 'Em execução'], ['validacao', 'Em validação'], ['concluido', 'Concluído'],
];
export const ROTULO_FASE = Object.fromEntries(FASES);
/** Aprovador padrão: a Direção Acadêmica; quando ela mesma executa, a Direção de Operações. */
// Toda aprovação é da Direção Acadêmica, inclusive das tarefas que ela mesma executa (decisão de 09/12/2026).
export const aprovadorPadrao = () => 'dir_acad';
const ORDEM = FASES.map(f => f[0]);

export const PAPEIS = { admin: 'Administrador institucional', gestor: 'Gestor acadêmico / PI', validador: 'Validador', executor: 'Executor', leitor: 'Leitor' };

const noEscopo = (perfil, cartao) => (perfil.cursos || []).includes('*') || (cartao.cursos || []).some(c => (perfil.cursos || []).includes(c));
export const ehGestor = p => !!p && (p.papel === 'gestor' || p.papel === 'admin');

/** Pode editar o conteúdo do cartão (campos, subtarefas, evidências)? */
export function podeEditarCartao(perfil, cartao) {
  if (!perfil || perfil.papel === 'leitor') return false;
  if (ehGestor(perfil)) return true;
  if (cartao.aprovador === perfil.id || perfil.id === 'dir_acad') return true;
  if (perfil.papel === 'executor' || perfil.papel === 'validador') return cartao.executor === perfil.id || (perfil.papel === 'executor' && noEscopo(perfil, cartao) && (perfil.cursos || []).length > 0 && !(perfil.cursos || []).includes('*'));
  return false;
}
/** Comentar: quem edita, mais consultados e informados. */
export function podeComentar(perfil, cartao) {
  if (!perfil) return false;
  return podeEditarCartao(perfil, cartao) || (cartao.consultados || []).includes(perfil.id) || (cartao.informados || []).includes(perfil.id);
}

/**
 * Valida uma movimentação. Retorna { ok, erro?, tipo } — tipo: avanço, envio, aprovação, devolução, reabertura, recuo.
 * extra: { justificativa, aceiteVerificado }
 */
/** Aprova qualquer entrega: o administrador (superadministrador) e a Direção Acadêmica. Regra espelhada em 0002_regras.sql. */
export const aprovaTudo = perfil => !!perfil && (perfil.papel === 'admin' || perfil.id === 'dir_acad');
/** Pode aprovar esta entrega: o aprovador designado ou quem aprova tudo. */
export const podeAprovar = (perfil, cartao) => !!perfil && !!cartao && (cartao.aprovador === perfil.id || aprovaTudo(perfil));

export function validarMovimento(cartao, destino, perfil, regras = {}, extra = {}) {
  const de = cartao.fase, i = ORDEM.indexOf(de), j = ORDEM.indexOf(destino);
  if (j < 0) return { ok: false, erro: 'Etapa inexistente.' };
  if (cartao.arquivado) return { ok: false, erro: 'Cartão arquivado: reabra antes de mover.' };
  if (de === destino) return { ok: false, erro: 'O cartão já está nesta etapa.' };
  if (!perfil || perfil.papel === 'leitor') return { ok: false, erro: 'Perfil de leitura não movimenta cartões.' };
  const aprovador = podeAprovar(perfil, cartao);
  const operador = ehGestor(perfil) || cartao.executor === perfil.id || podeEditarCartao(perfil, cartao);
  const just = (extra.justificativa || '').trim();

  if (destino === 'concluido') {
    if (de !== 'validacao') return { ok: false, erro: 'Só se conclui a partir de "Em validação".' };
    if (!aprovador) return { ok: false, erro: 'Somente o aprovador designado ou a Direção Acadêmica conclui a entrega.' };
    if (cartao.bloqueio) return { ok: false, erro: 'Cartão bloqueado: registre o desbloqueio antes de concluir.' };
    if (cartao.critico && regras.segregacaoCriticos !== false && cartao.executor === perfil.id) return { ok: false, erro: 'Entrega crítica: executor e validador devem ser pessoas distintas.' };
    if (!extra.aceiteVerificado) return { ok: false, erro: 'Confirme a verificação do critério de aceite.' };
    return { ok: true, tipo: 'aprovacao' };
  }
  if (de === 'concluido') {
    if (!(aprovador || perfil.papel === 'gestor')) return { ok: false, erro: 'Reabertura cabe ao aprovador ou ao gestor acadêmico/PI.' };
    if (!just) return { ok: false, erro: 'Reabertura exige justificativa.' };
    if (destino !== 'execucao') return { ok: false, erro: 'A reabertura retorna o cartão a "Em execução".' };
    return { ok: true, tipo: 'reabertura' };
  }
  if (de === 'validacao') {
    if (!(aprovador || perfil.papel === 'gestor')) return { ok: false, erro: 'Em validação, só o aprovador ou o gestor devolve.' };
    if (!just) return { ok: false, erro: 'Devolução exige justificativa.' };
    return { ok: true, tipo: 'devolucao' };
  }
  if (!operador) return { ok: false, erro: 'Você não é executor deste cartão nem tem o curso no seu escopo.' };
  if (destino === 'validacao') {
    if (de !== 'execucao') return { ok: false, erro: 'Envie à validação a partir de "Em execução".' };
    if (cartao.bloqueio) return { ok: false, erro: 'Cartão bloqueado: registre o desbloqueio antes de enviar à validação.' };
    if (!cartao.aprovador) return { ok: false, erro: 'Defina o aprovador antes de enviar à validação.' };
    return { ok: true, tipo: 'envio' };
  }
  if (Math.abs(j - i) !== 1) return { ok: false, erro: 'Mova uma etapa por vez.' };
  return { ok: true, tipo: j > i ? 'avanco' : 'recuo' };
}

/** Destinos permitidos para o perfil (para o menu "Mover para" e atalhos de teclado). */
export function destinosPossiveis(cartao, perfil, regras) {
  return ORDEM.filter(d => { const r = validarMovimento(cartao, d, perfil, regras, { justificativa: 'x', aceiteVerificado: true }); return r.ok; });
}

// ---------------------------------------------------------------- Autorização por coleção
const IGUAL = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const PROTEGIDOS_EXECUTOR = ['aprovador', 'critico', 'arquivado', 'executor', 'requisitos', 'indicadores', 'cursos', 'decisoes'];

/** Pode gravar o registro? Retorna { ok, erro }. `antigo` é null na criação. */
export function podeGravar(perfil, col, antigo, novo, regras = {}) {
  const nao = erro => ({ ok: false, erro });
  if (!perfil) return nao('Sem perfil autenticado.');
  const p = perfil.papel;
  if (p === 'leitor' && col !== 'cartoes') return nao('Perfil de leitura não altera registros.');
  if (col === 'perfis') return p === 'admin' ? { ok: true } : nao('Somente o administrador institucional altera perfis e escopos.');
  if (col === 'indicadores') {
    // Nota e aplicabilidade: gestor acadêmico/PI, validadores e o administrador (superadministrador, acesso integral).
    if (p === 'gestor' || p === 'validador' || p === 'admin') return { ok: true };
    return nao('Somente validadores e o gestor acadêmico/PI registram nota ou aplicabilidade.');
  }
  if (['requisitos', 'cursos', 'fontes', 'metas', 'config'].includes(col)) return p === 'gestor' || p === 'admin' ? { ok: true } : nao('Registro regulatório: alteração restrita ao gestor acadêmico/PI.');
  if (col === 'evidencias') {
    if (novo.situacao === 'aceita' && antigo?.situacao !== 'aceita' && (antigo?.responsavel || novo.responsavel) === perfil.id) return nao('Quem enviou a evidência não a aceita.');
    if (ehGestor(perfil)) return { ok: true };
    const situacaoMudou = (antigo?.situacao || 'enviada') !== (novo.situacao || 'enviada');
    if (p === 'validador') return { ok: true };
    if (situacaoMudou && novo.situacao !== 'enviada') return nao('Somente o validador aceita ou devolve uma evidência.');
    if (antigo && antigo.responsavel !== perfil.id) return nao('Você só altera evidências sob sua responsabilidade.');
    if (!antigo && novo.responsavel !== perfil.id) return nao('A evidência deve ficar sob responsabilidade de quem a envia.');
    return { ok: true };
  }
  if (col === 'cartoes') {
    // Regras de etapa: valem para todos os papéis (mesma lógica do servidor).
    if (!antigo && novo.fase === 'concluido') return nao('Um cartão não nasce concluído.');
    if (antigo && antigo.fase !== novo.fase) {
      const aprov = antigo.aprovador === perfil.id || aprovaTudo(perfil);
      if (novo.fase === 'concluido') {
        if (antigo.fase !== 'validacao') return nao('Só se conclui a partir de "Em validação".');
        if (!aprov) return nao('Somente o aprovador designado ou a Direção Acadêmica conclui a entrega.');
        if (novo.aprovador !== antigo.aprovador) return nao('O aprovador não pode ser trocado no ato da conclusão.');
        if (antigo.bloqueio) return nao('Cartão bloqueado: registre o desbloqueio antes de concluir.');
        if (antigo.critico && regras.segregacaoCriticos !== false && antigo.executor === perfil.id) return nao('Entrega crítica: executor e validador devem ser pessoas distintas.');
      } else if (['concluido', 'validacao'].includes(antigo.fase) && !(aprov || p === 'gestor' || p === 'admin')) return nao('Devolução e reabertura cabem ao aprovador ou ao gestor acadêmico/PI.');
    }
    if (ehGestor(perfil)) return { ok: true };
    if (p === 'leitor') {
      if (!antigo || !podeComentar(perfil, antigo)) return nao('Perfil de leitura não altera registros.');
      return IGUAL({ ...antigo, comentarios: 0, v: 0 }, { ...novo, comentarios: 0, v: 0 }) ? { ok: true } : nao('Consultados e informados apenas comentam.');
    }
    if (!antigo) return nao('Criação de cartões cabe ao gestor acadêmico/PI.');
    if (antigo.aprovador === perfil.id || aprovaTudo(perfil)) return { ok: true };
    if (podeEditarCartao(perfil, antigo)) {
      for (const k of PROTEGIDOS_EXECUTOR) if (!IGUAL(antigo[k], novo[k])) return nao(`O executor não altera o campo "${k}".`);
      if (novo.fase === 'concluido' && antigo.fase !== 'concluido') return nao('Somente o aprovador conclui.');
      return { ok: true };
    }
    if (podeComentar(perfil, antigo)) {
      const a = { ...antigo, comentarios: 0, v: 0 }, n = { ...novo, comentarios: 0, v: 0 };
      return IGUAL(a, n) ? { ok: true } : nao('Consultados e informados apenas comentam.');
    }
    return nao('Cartão fora do seu escopo.');
  }
  return nao('Coleção desconhecida.');
}

/** Leitura de evidência conforme a classificação de acesso. */
export function podeLerEvidencia(perfil, ev, cartoes = []) {
  if (!perfil) return false;
  if (ev.classificacao === 'interno') return true;
  if (perfil.papel === 'gestor' || aprovaTudo(perfil)) return true; // gestor/PI, superadministrador e Direção Acadêmica leem todas
  if (ev.responsavel === perfil.id) return true;
  if (ev.classificacao === 'sigiloso') return (ev.autorizados || []).includes(perfil.id);
  // restrito: validadores e quem executa/aprova cartão vinculado
  if (perfil.papel === 'validador') return true;
  if (perfil.papel === 'leitor') return false;
  return cartoes.some(c => (c.evidencias || []).includes(ev.id) && (c.executor === perfil.id || c.aprovador === perfil.id));
}
export const CLASSIFICACOES = { interno: 'Interno (equipe do projeto)', restrito: 'Restrito (executor, validadores, gestor)', sigiloso: 'Sigiloso (gestor/PI e autorizados nominais)' };
export const podeVerNomes = perfil => !!perfil && perfil.papel !== 'leitor';
