// Recomendações e automações. Funções puras: recebem o estado e devolvem o que mostrar ou o que propor.
// Regra de ouro: o sistema PROPÕE e uma pessoa confirma. Nenhuma função daqui atribui nota,
// conclui entrega, marca requisito como atendido ou homologa curso.
import { contarOito, resumoElegibilidade } from './elegibilidade.js';
import { simular, nsaValido } from './simulacao.js';
import { montarChecklist } from './checklist.js';
import { podeAprovar } from './fluxo.js';
import { emRecesso, vencido, diasVencido, prazoCobravel } from './recesso.js';

const dif = (a, b) => Math.round((Date.parse(a + 'T12:00:00Z') - Date.parse(b + 'T12:00:00Z')) / 864e5);
const PRI = { alta: 0, media: 1, baixa: 2 };
const ordCartao = (a, b) => (PRI[a.prioridade] - PRI[b.prioridade]) || (a.prazoInterno || '9').localeCompare(b.prazoInterno || '9') || a.id.localeCompare(b.id, 'pt', { numeric: true });

export function estadoDe(store) {
  return { cartoes: store.lista('cartoes'), evidencias: store.lista('evidencias'), requisitos: store.lista('requisitos'), cursos: store.lista('cursos'), indicadores: store.lista('indicadores'), fontes: store.lista('fontes'), meta: store.cfg('meta'), agenda: store.cfg('agenda'), docentes: store.cfg('docentes'), checklist: store.cfg('checklist') };
}

// ---------------------------------------------------------------- automações de fluxo
/** Primeira evidência enviada: o cartão que ainda não começou passa a "Em execução". */
export function autoAposEvidencia(cartao) {
  return ['planejar', 'fazer'].includes(cartao.fase) && !cartao.bloqueio ? { fase: 'execucao', motivo: 'evidência enviada: cartão iniciado automaticamente' } : null;
}
/** Última subtarefa marcada, com evidência e sem bloqueio: o cartão vai sozinho para validação. */
export function autoAposSubtarefas(cartao) {
  if (cartao.fase !== 'execucao' || cartao.bloqueio || !cartao.aprovador) return null;
  if (!cartao.subtarefas.length || !cartao.subtarefas.every(t => t.ok)) return null;
  if (!cartao.evidencias.length) return null;
  return { fase: 'validacao', motivo: 'todas as subtarefas concluídas: enviado automaticamente à validação' };
}
/** O que falta para o envio automático (mostrado ao executor). */
export function faltaParaValidacao(cartao) {
  if (cartao.fase !== 'execucao') return [];
  const f = [];
  if (!cartao.evidencias.length) f.push('enviar ao menos uma evidência');
  const pend = cartao.subtarefas.filter(t => !t.ok).length; if (pend) f.push(`concluir ${pend} subtarefa(s)`);
  if (cartao.bloqueio) f.push('registrar o desbloqueio');
  return f;
}

/** Requisitos prontos para o PI confirmar "Atende": há evidência aceita e nenhuma pendente ou devolvida. */
export function propostasRequisito(e) {
  const oito = contarOito(e.cursos);
  return e.requisitos.filter(r => r.status === 'a_verificar').filter(r => {
    const evs = e.evidencias.filter(x => (x.requisitos || []).includes(r.id));
    if (!evs.some(x => x.situacao === 'aceita') || evs.some(x => x.situacao !== 'aceita')) return false;
    if (r.calc === 'oito' && !oito.atende) return false;
    if ((r.calc === 'ti' || r.calc === 'titulados') && !e.docentes?.validado) return false;
    return true;
  }).map(r => ({ id: r.id, titulo: r.titulo, evidencias: e.evidencias.filter(x => (x.requisitos || []).includes(r.id)).map(x => x.id) }));
}

/** Cursos com tudo conferido, aguardando apenas a homologação do PI. */
export function filaHomologacao(cursos, conceitoSatisfatorio = 3) {
  return cursos.filter(c => !c.homologado && c.nivel === 'graduacao' && c.ofertante === 'propria' && !c.mesmoCursoQue
    && ['reconhecimento', 'renovacao'].includes(c.ato?.tipo) && c.ato.verificado
    && c.avaliacao?.tipo === 'in_loco' && c.avaliacao.verificada && c.avaliacao.conceito >= conceitoSatisfatorio);
}

// ---------------------------------------------------------------- tela "Hoje"
const ultimaDecisao = c => (c.decisoes || []).at(-1);

/** Ação recomendada para quem executa o cartão. */
export function acaoDoExecutor(c) {
  if (c.bloqueio) return { rotulo: 'Ver bloqueio', tipo: 'cartao', alvo: c.id };
  if (c.fase === 'execucao' && ultimaDecisao(c)?.tipo === 'devolução') return { rotulo: 'Corrigir e reenviar', tipo: 'cartao', alvo: c.id };
  if (!c.evidencias.length) return { rotulo: 'Enviar evidência', tipo: 'nova-ev', alvo: c.id };
  if (c.fase === 'execucao' && !faltaParaValidacao(c).length) return { rotulo: 'Enviar para validação', tipo: 'mover', alvo: c.id, destino: 'validacao' };
  return { rotulo: 'Continuar', tipo: 'cartao', alvo: c.id };
}

/**
 * Itens da tela "Hoje" de uma pessoa, já em ordem de urgência. Cada cartão aparece uma vez.
 * Grupos: vencido → devolvido → validar → confirmar → prazo próximo → documento a vencer → a começar.
 */
export function itensHoje(perfil, e, hoje) {
  const eu = perfil.id, out = [], vistos = new Set();
  const ativos = e.cartoes.filter(c => !c.arquivado && c.fase !== 'concluido');
  const meus = ativos.filter(c => c.executor === eu && c.fase !== 'validacao');
  const add = (grupo, chave, item) => { if (vistos.has(chave)) return; vistos.add(chave); out.push({ grupo, ...item }); };
  const prazo = c => c.prazoOficial || c.prazoInterno;

  for (const c of meus.filter(c => vencido(prazo(c), hoje)).sort(ordCartao))
    add('vencido', c.id, { id: c.id, titulo: c.titulo, motivo: `Venceu há ${diasVencido(prazo(c), hoje)} dia(s). Quem aprova: {${c.aprovador}}.`, acao: acaoDoExecutor(c) });

  for (const c of meus.filter(c => c.fase === 'execucao' && ultimaDecisao(c)?.tipo === 'devolução'))
    add('devolvido', c.id, { id: c.id, titulo: c.titulo, motivo: 'Devolvido: ' + ultimaDecisao(c).texto, acao: { rotulo: 'Corrigir e reenviar', tipo: 'cartao', alvo: c.id } });
  for (const x of e.evidencias.filter(x => x.responsavel === eu && x.situacao === 'devolvida'))
    add('devolvido', x.id, { id: x.id, titulo: x.titulo, motivo: 'Evidência devolvida: ' + (x.parecer?.texto || 'sem justificativa registrada'), acao: { rotulo: 'Complementar evidência', tipo: 'evidencia', alvo: x.id } });

  for (const c of ativos.filter(c => c.fase === 'validacao' && podeAprovar(perfil, c)).sort((a, b) => (b.aprovador === eu) - (a.aprovador === eu) || ordCartao(a, b)))
    add('validar', c.id, { id: c.id, titulo: c.titulo, motivo: `Enviado por {${c.executor}}. Confira o critério de aceite e as evidências.`, acao: { rotulo: 'Validar', tipo: 'cartao', alvo: c.id } });
  const validaEv = ['validador', 'gestor', 'admin'].includes(perfil.papel);
  for (const x of e.evidencias.filter(x => x.situacao === 'enviada' && x.responsavel !== eu)) {
    const donos = e.cartoes.filter(c => (c.evidencias || []).includes(x.id));
    // a tarefa já está na lista (aprovar a tarefa aceita a evidência) ou voltou para quem faz: não repetir
    if (donos.some(c => vistos.has(c.id) || (c.fase === 'execucao' && ultimaDecisao(c)?.tipo === 'devolução'))) continue;
    if (donos.some(c => c.aprovador === eu) || (validaEv && !donos.length))
      add('validar', x.id, { id: x.id, titulo: x.titulo, motivo: `Evidência enviada por {${x.responsavel}} aguarda aceite.`, acao: { rotulo: 'Avaliar evidência', tipo: 'evidencia', alvo: x.id } });
  }

  if (perfil.papel === 'gestor') {
    for (const r of propostasRequisito(e)) add('confirmar', r.id, { id: r.id, titulo: r.titulo, motivo: `Evidência(s) aceita(s): ${r.evidencias.join(', ')}. O sistema propõe "Atende"; a confirmação é sua.`, acao: { rotulo: 'Confirmar requisito', tipo: 'link', aba: 'elegibilidade', params: { req: r.id } } });
    for (const c of filaHomologacao(e.cursos)) add('confirmar', 'curso:' + c.id, { id: c.nome, titulo: 'Homologar para a contagem dos oito', motivo: 'Ofertante, ato e relatório da visita já estão verificados.', acao: { rotulo: 'Homologar curso', tipo: 'link', aba: 'cursos', params: { c: c.id } } });
  }

  for (const c of meus.filter(c => !emRecesso(hoje) && prazo(c) && dif(prazoCobravel(prazo(c)), hoje) >= 0 && dif(prazoCobravel(prazo(c)), hoje) <= 7).sort(ordCartao))
    add('prazo', c.id, { id: c.id, titulo: c.titulo, motivo: dif(prazoCobravel(prazo(c)), hoje) === 0 ? 'Vence hoje.' : `Vence em ${dif(prazoCobravel(prazo(c)), hoje)} dia(s).`, acao: acaoDoExecutor(c) });

  for (const x of e.evidencias.filter(x => x.responsavel === eu && x.validade && dif(x.validade, hoje) <= 60))
    add('documento', 'val:' + x.id, { id: x.id, titulo: x.titulo, motivo: dif(x.validade, hoje) < 0 ? 'Documento vencido: providencie a renovação.' : `Documento vence em ${dif(x.validade, hoje)} dia(s).`, acao: { rotulo: 'Renovar documento', tipo: 'evidencia', alvo: x.id } });

  for (const c of ativos.filter(c => c.bloqueio && c.bloqueio.responsavel === eu))
    add('prazo', 'bloq:' + c.id, { id: c.id, titulo: c.titulo, motivo: 'Bloqueado aguardando você: ' + c.bloqueio.motivo, acao: { rotulo: 'Resolver bloqueio', tipo: 'cartao', alvo: c.id } });

  for (const c of meus.sort(ordCartao))
    add('comecar', c.id, { id: c.id, titulo: c.titulo, motivo: (prazo(c) ? `Prazo em ${dif(prazo(c), hoje)} dia(s). ` : '') + (c.produto ? 'Entrega: ' + c.produto : ''), acao: acaoDoExecutor(c) });
  return out;
}

export const GRUPOS_HOJE = {
  vencido: ['⚠ Vencido', 'nao'], devolvido: ['↩ Devolvido para você', 'pend'], validar: ['✔ Aguardando sua validação', 'interp'],
  confirmar: ['✓ Pronto para você confirmar', 'ok'], prazo: ['⏱ Prazo próximo', 'pend'], documento: ['⏱ Documento a vencer', 'pend'], comecar: ['→ Próxima a fazer', ''],
};
export const urgentes = itens => itens.filter(i => i.grupo !== 'comecar').length;

// ---------------------------------------------------------------- próximo passo do projeto
/** Até três passos, por regra fixa: impedimento → enquadramento → requisito sem prova → indicador de maior efeito. */
export function proximosPassos(e, catalogo, versao) {
  const out = [], eleg = resumoElegibilidade(e.requisitos);
  for (const r of eleg.impedimentos) out.push({ texto: `Tratar o impedimento ${r.id}: ${r.titulo}`, motivo: 'Requisito impeditivo marcado como não atendido. Nada mais importa antes disso.', link: { aba: 'elegibilidade', params: { req: r.id } }, quem: r.responsaveis[0] });
  if (e.meta.situacaoProcesso === 'em_verificacao') out.push({ texto: 'Informar a situação do processo no e-MEC', motivo: 'Sem saber se já há protocolo ou se é novo pedido, prazos e janela não podem ser definidos.', link: { aba: 'agenda', params: {} }, quem: 'pi' });
  const fila = e.requisitos.filter(r => r.impeditivo && r.status !== 'atende' && r.status !== 'nao_atende');
  for (const r of fila.slice(0, 3)) {
    const c = e.cartoes.find(k => k.id === 'REQ-' + r.id);
    out.push({ texto: `Comprovar ${r.id}: ${r.titulo}`, motivo: c && c.evidencias.length ? 'Já há evidência enviada: falta validar e confirmar.' : 'Ainda sem evidência enviada.', link: { aba: 'elegibilidade', params: { req: r.id } }, cartao: c?.id, quem: r.responsaveis[0] });
  }
  if (!e.meta.versaoInstrumentoConfirmada) out.push({ texto: 'Confirmar a versão do instrumento aplicável ao processo', motivo: 'As notas internas só valem para a versão que a comissão usará.', link: { aba: 'admin', params: { sec: 'cobertura' } }, quem: 'pi' });
  const sim = simular(catalogo, e.indicadores, versao);
  for (const f of sim.efeitos.slice(0, 2)) out.push({ texto: `${f.semNota ? 'Avaliar' : 'Elevar'} o indicador ${f.codigo}`, motivo: `Maior efeito potencial no CI: até +${f.ganhoMax.toFixed(2).replace('.', ',')}${f.semNota ? ' (ainda sem nota)' : ` (nota atual ${f.nota})`}.`, indicador: f.codigo, quem: e.indicadores.find(i => i.id === f.codigo)?.responsavel });
  return out.slice(0, 3);
}

/** "Para subir do nível X ao Y falta…", lido da rubrica. */
export function recomendacaoIndicador(item, estado, evidencias = []) {
  if (nsaValido(estado, item)) return { texto: 'Não se aplica à Integra (validado).', motivo: estado.aplicabilidade.fundamento };
  if (estado.aplicabilidade.status === 'a_confirmar') return { texto: 'Primeiro confirme se o indicador se aplica.', motivo: item.condicao };
  const aceitas = evidencias.filter(x => x.situacao === 'aceita' && (x.indicadores || []).includes(item.codigo)).length;
  if (!Number.isInteger(estado.nota)) return aceitas
    ? { texto: 'Peça a nota a um avaliador interno.', motivo: `Há ${aceitas} evidência(s) aceita(s). Compare-as com os níveis da rubrica.` }
    : { texto: 'Reúna a prova esperada e envie como evidência.', motivo: item.provaEsperada };
  if (estado.nota === 5) return { texto: 'Nível 5 registrado: mantenha as evidências atualizadas.', motivo: 'Confira validade e período das evidências antes da visita.' };
  const alvo = estado.nota + 1;
  return { texto: `Para subir do nível ${estado.nota} ao ${alvo} falta:`, motivo: item.niveis[alvo] };
}

/** Uma recomendação por tela: o que fazer agora, por quê e o botão para fazer. */
export function recomendacaoDaTela(aba, e, perfil, hoje, catalogo, versao) {
  const eleg = resumoElegibilidade(e.requisitos);
  if (aba === 'painel') { const p = proximosPassos(e, catalogo, versao)[0]; return p ? { texto: p.texto, motivo: p.motivo, link: p.link, indicador: p.indicador, rotulo: 'Abrir' } : null; }
  if (aba === 'elegibilidade') {
    const prop = propostasRequisito(e)[0];
    if (prop && perfil.papel === 'gestor') return { texto: `Confirmar ${prop.id} como atendido`, motivo: 'As evidências vinculadas já foram aceitas.', link: { aba: 'elegibilidade', params: { req: prop.id } }, rotulo: 'Abrir requisito' };
    const r = eleg.impedimentos[0] || eleg.pendentes[0];
    return r ? { texto: `Comece por ${r.id}: ${r.titulo}`, motivo: `${eleg.pendentes.length} requisito(s) impeditivo(s) ainda sem comprovação. Envie a evidência pelo cartão REQ-${r.id}.`, cartao: 'REQ-' + r.id, rotulo: 'Abrir tarefa' } : { texto: 'Todos os requisitos impeditivos estão comprovados.', motivo: 'Confira a janela de protocolo em Agenda e visita.', link: { aba: 'agenda', params: {} }, rotulo: 'Abrir agenda' };
  }
  if (aba === 'indicadores') {
    const conf = e.indicadores.filter(i => i.aplicabilidade.status === 'a_confirmar');
    if (conf.length) return { texto: `Confirmar se ${conf.length} indicador(es) se aplicam à Integra`, motivo: 'Sem isso a simulação conta todos como pendentes. Comece por ' + conf[0].id + '.', indicador: conf[0].id, rotulo: 'Abrir ' + conf[0].id };
    const f = simular(catalogo, e.indicadores, versao).efeitos[0];
    return f ? { texto: `${f.semNota ? 'Avaliar' : 'Elevar'} o indicador ${f.codigo}`, motivo: 'É o que mais pode mover o CI simulado agora.', indicador: f.codigo, rotulo: 'Abrir ' + f.codigo } : null;
  }
  if (aba === 'cursos') {
    const h = filaHomologacao(e.cursos)[0];
    if (h) return { texto: `Homologar ${h.nome}`, motivo: 'Ofertante, ato e visita já verificados.', link: { aba: 'cursos', params: { c: h.id } }, rotulo: 'Abrir curso' };
    const oito = contarOito(e.cursos), falta = Math.max(0, oito.minimo - oito.total);
    const prox = e.cursos.find(c => c.conceitoRelatadoPdi && !c.homologado && !c.ato.verificado) || e.cursos.find(c => !c.homologado && c.nivel === 'graduacao');
    return falta && prox ? { texto: `Conferir ${prox.nome} no e-MEC`, motivo: `Faltam ${falta} graduação(ões) comprovada(s) para as oito. Comece pelos candidatos relatados no PDI.`, link: { aba: 'cursos', params: { c: prox.id } }, rotulo: 'Abrir curso' } : null;
  }
  if (aba === 'kanban' || aba === 'hoje') {
    const it = itensHoje(perfil, e, hoje)[0];
    return it ? { texto: `${it.acao.rotulo}: ${it.id}`, motivo: it.motivo, item: it, rotulo: it.acao.rotulo } : { texto: 'Nada pendente com você agora.', motivo: 'Novas tarefas e devoluções aparecem aqui automaticamente.' };
  }
  if (aba === 'evidencias') {
    const n = e.evidencias.filter(x => x.situacao === 'enviada').length, d = e.evidencias.filter(x => x.situacao === 'devolvida' && x.responsavel === perfil.id).length;
    if (d) return { texto: `Complementar ${d} evidência(s) devolvida(s)`, motivo: 'Leia a justificativa do validador e reenvie.', link: { aba: 'evidencias', params: { sit: 'devolvida' } }, rotulo: 'Ver devolvidas' };
    if (n && ['validador', 'gestor', 'admin'].includes(perfil.papel)) return { texto: `Avaliar ${n} evidência(s) enviada(s)`, motivo: 'Aceite ou devolva com justificativa.', link: { aba: 'evidencias', params: { sit: 'enviada' } }, rotulo: 'Ver enviadas' };
    return { texto: 'Envie evidências a partir da sua tarefa', motivo: 'Assim os vínculos com indicadores e requisitos já vêm preenchidos.', link: { aba: 'hoje', params: {} }, rotulo: 'Ir para Hoje' };
  }
  if (aba === 'agenda') return e.meta.situacaoProcesso === 'em_verificacao' ? { texto: 'Informar a situação do processo', motivo: 'Já protocolado ou novo pedido? Disso dependem prazos e janela.', acao: 'editar-processo', rotulo: 'Informar agora' } : null;
  if (aba === 'checklist') {
    const c = montarChecklist(e, catalogo, versao), i = c.alertas[0] || c.pendentes[0];
    if (!i) return { texto: 'Checklist completo', motivo: 'Todos os itens estão feitos. Confira validade das evidências antes da visita.' };
    return { texto: `${i.alerta ? 'Tratar' : 'Próximo item'}: ${i.titulo}`, motivo: `${c.pct}% concluído. ${i.grupo ? i.grupo + '. ' : ''}${i.detalhe || ''}`, link: i.link, cartao: i.cartao, indicador: i.indicador, rotulo: 'Abrir' };
  }
  if (aba === 'relatorios') return { texto: 'A pauta desta semana está pronta', motivo: 'É montada automaticamente com os dados de agora.', link: { aba: 'relatorios', params: { t: 'pauta' } }, rotulo: 'Abrir pauta' };
  if (aba === 'admin') { const n = e.fontes.filter(f => f.situacao === 'nao_aberta').length; return n ? { texto: `Importar ${n} texto(s) oficial(is) ainda não conferido(s)`, motivo: 'Requisitos apoiados nessas fontes seguem com dispositivo a confirmar.', link: { aba: 'admin', params: { sit: 'nao_aberta' } }, rotulo: 'Ver lacunas' } : null; }
  return null;
}

// ---------------------------------------------------------------- busca global
const norm = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export function buscar(q, e, catalogo, limite = 8) {
  const k = norm(q).trim(); if (k.length < 2) return [];
  const tem = (...ts) => ts.some(t => norm(t).includes(k)), out = [];
  catalogo.filter(i => i.codigo === k || tem(i.codigo + ' ' + i.titulo)).slice(0, limite).forEach(i => out.push({ tipo: 'Indicador', id: i.codigo, titulo: i.titulo, indicador: i.codigo }));
  e.requisitos.filter(r => tem(r.id, r.titulo)).slice(0, limite).forEach(r => out.push({ tipo: 'Requisito', id: r.id, titulo: r.titulo, link: { aba: 'elegibilidade', params: { req: r.id } } }));
  e.cursos.filter(c => tem(c.id, c.nome)).slice(0, limite).forEach(c => out.push({ tipo: 'Curso', id: c.nome, titulo: 'Carteira do curso', link: { aba: 'cursos', params: { c: c.id } } }));
  e.cartoes.filter(c => !c.arquivado && tem(c.id, c.titulo)).slice(0, limite).forEach(c => out.push({ tipo: 'Tarefa', id: c.id, titulo: c.titulo, cartao: c.id }));
  e.evidencias.filter(x => tem(x.id) || (x.classificacao === 'interno' && tem(x.titulo))).slice(0, limite).forEach(x => out.push({ tipo: 'Evidência', id: x.id, titulo: x.classificacao === 'interno' ? x.titulo : 'evidência', evidencia: x.id }));
  return out;
}
