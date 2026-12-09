// Checklist geral: uma lista única do que precisa estar pronto, com porcentagem por bloco e geral.
// Nada aqui é marcado à mão em duplicidade: cada item LÊ a situação da tela de origem (requisitos, cursos,
// indicadores, tarefas, agenda). Só os "itens próprios" (criados pela gestão) têm marcação manual.
// A porcentagem mede PREPARAÇÃO. Não é o CI simulado nem a elegibilidade, e não indica chance de deferimento.
import { contarOito } from './elegibilidade.js';
import { nsaValido } from './simulacao.js';

const item = (id, titulo, feito, o = {}) => ({ id, titulo, feito: Math.max(0, Math.min(1, feito)), estado: feito >= 1 ? 'feito' : feito > 0 ? 'parcial' : 'pendente', ...o });
const fechar = g => { g.total = g.itens.length; g.feitos = Math.round(g.itens.reduce((a, i) => a + i.feito, 0) * 100) / 100; g.pct = pct(g.feitos, g.total); return g; };
/** Inteiro, arredondado para baixo: 100% só quando tudo está feito. */
export const pct = (feitos, total) => (total ? Math.floor((feitos / total) * 100 + 1e-9) : 0);

export function montarChecklist(e, catalogo, versao) {
  const grupos = [], concl = c => c.fase === 'concluido', ativos = e.cartoes.filter(c => !c.arquivado);

  // 1. Enquadramento
  const lac = e.fontes.filter(f => f.situacao === 'nao_aberta').length, totF = e.fontes.length;
  grupos.push(fechar({ id: 'enquadramento', titulo: 'Enquadramento do processo', link: { aba: 'agenda', params: {} }, itens: [
    item('situacao', 'Situação do processo no e-MEC informada', e.meta.situacaoProcesso !== 'em_verificacao' ? 1 : 0, { link: { aba: 'agenda', params: {} }, quem: 'pi', detalhe: e.meta.situacaoProcesso === 'em_verificacao' ? 'Ainda em verificação.' : '' }),
    item('versao', 'Versão do instrumento de avaliação confirmada', e.meta.versaoInstrumentoConfirmada ? 1 : 0, { link: { aba: 'admin', params: { sec: 'cobertura' } }, quem: 'pi' }),
    item('catalogo', 'Sínteses dos indicadores conferidas com o PDF oficial', e.meta.catalogoRevisadoPor ? 1 : 0, { link: { aba: 'admin', params: { sec: 'cobertura' } }, quem: 'pi' }),
    item('fontes', 'Textos oficiais conferidos na fonte', totF ? (totF - lac) / totF : 0, { link: { aba: 'admin', params: { sit: 'nao_aberta' } }, quem: 'pi', detalhe: `${totF - lac} de ${totF} fontes lidas; ${lac} lacuna(s).` }),
    item('censo', 'Censo docente conciliado e validado', e.docentes?.validado ? 1 : 0, { link: { aba: 'elegibilidade', params: { req: 'R04' } }, quem: 'pessoas' }),
  ] }));

  // 2. Elegibilidade — um item por requisito
  grupos.push(fechar({ id: 'elegibilidade', titulo: 'Requisitos de elegibilidade', link: { aba: 'elegibilidade', params: {} }, itens: e.requisitos.map(r => {
    const evs = e.evidencias.filter(x => (x.requisitos || []).includes(r.id));
    const f = r.status === 'atende' ? 1 : evs.some(x => x.situacao === 'aceita') ? 0.5 : 0;
    return item(r.id, `${r.id} · ${r.titulo}`, f, { link: { aba: 'elegibilidade', params: { req: r.id } }, quem: r.responsaveis[0], alerta: r.status === 'nao_atende',
      detalhe: r.status === 'atende' ? 'Confirmado pelo PI.' : r.status === 'nao_atende' ? 'NÃO ATENDE: impedimento.' : f ? 'Evidência aceita; falta a confirmação do PI.' : evs.length ? 'Evidência enviada, aguardando aceite.' : 'Sem evidência.' });
  }) }));

  // 3. Cursos — os oito e a conferência de cada curso da pauta
  const oito = contarOito(e.cursos), pauta = e.cursos.filter(c => ativos.some(k => k.id === `CUR-${c.id.toUpperCase()}-REG`));
  grupos.push(fechar({ id: 'cursos', titulo: 'Cursos', link: { aba: 'cursos', params: {} }, itens: [
    item('oito', `Oito graduações comprovadas e homologadas (${oito.total} de ${oito.minimo})`, oito.total / oito.minimo, { link: { aba: 'elegibilidade', params: { req: 'R05' } }, quem: 'pi' }),
    ...pauta.map(c => {
      const reg = ativos.find(k => k.id === `CUR-${c.id.toUpperCase()}-REG`), aca = ativos.find(k => k.id === `CUR-${c.id.toUpperCase()}-ACA`);
      const partes = [c.ofertante !== 'em_verificacao', !!c.ato?.verificado, !!reg && concl(reg), !!aca && concl(aca)], n = partes.filter(Boolean).length;
      return item('curso:' + c.id, c.nome, n / partes.length, { link: { aba: 'cursos', params: { c: c.id } }, quem: c.coordenacao,
        detalhe: ['ofertante confirmada', 'ato verificado', 'conferência regulatória concluída', 'entrega acadêmica aprovada'].map((t, i) => (partes[i] ? '✓ ' : '○ ') + t).join(' · ') });
    }),
  ] }));

  // 4. Indicadores — por eixo
  const est = new Map(e.indicadores.map(x => [x.id, x])), aceitas = e.evidencias.filter(x => x.situacao === 'aceita');
  for (const ex of Object.keys(versao.eixos)) {
    grupos.push(fechar({ id: 'eixo' + ex, titulo: `Eixo ${ex} · ${versao.eixos[ex]}`, link: { aba: 'indicadores', params: { eixo: ex } }, itens: catalogo.filter(i => String(i.eixo) === ex).map(i => {
      const s = est.get(i.codigo);
      if (nsaValido(s, i)) return item(i.codigo, `${i.codigo} · ${i.titulo}`, 1, { indicador: i.codigo, quem: s.responsavel, detalhe: 'Não se aplica (validado).' });
      // só conta trabalho feito: evidência aceita e nota; nos indicadores condicionais, também a aplicabilidade validada
      const rot = ['evidência aceita', Number.isInteger(s.nota) ? `nota ${s.nota}` : 'nota interna'], partes = [aceitas.some(x => (x.indicadores || []).includes(i.codigo)), Number.isInteger(s.nota)];
      if (i.condicao) { rot.unshift('aplicabilidade validada'); partes.unshift(s.aplicabilidade.status === 'aplicavel' && !!s.aplicabilidade.validadoPor); }
      const n = partes.filter(Boolean).length;
      return item(i.codigo, `${i.codigo} · ${i.titulo}`, n / partes.length, { indicador: i.codigo, quem: s.responsavel, detalhe: rot.map((t, k) => (partes[k] ? '✓ ' : '○ ') + t).join(' · ') });
    }) }));
  }

  // 5. Entregas das frentes e prioritárias
  const frentes = ativos.filter(c => ['frente', 'prioritario', 'acao'].includes(c.tipo));
  grupos.push(fechar({ id: 'entregas', titulo: 'Entregas das frentes de trabalho', link: { aba: 'kanban', params: { tipo: 'frente' } }, itens: frentes.map(c =>
    item(c.id, `${c.id} · ${c.titulo}`, concl(c) ? 1 : c.fase === 'validacao' ? 0.75 : c.fase === 'execucao' ? 0.5 : 0, { cartao: c.id, quem: c.executor, detalhe: { planejar: 'A planejar.', fazer: 'A fazer.', execucao: 'Em execução.', validacao: 'Aguardando aprovação.', concluido: 'Aprovada.' }[c.fase] })) }));

  // 5b. Planilha geral da visita — cada aba é uma atividade; subtarefas marcadas contam como andamento
  const abas = ativos.filter(c => c.tipo === 'planilha');
  if (abas.length) grupos.push(fechar({ id: 'planilha', titulo: 'Planilha geral da visita', link: { aba: 'kanban', params: { tipo: 'planilha' } }, itens: abas.map(c => {
    const st = c.subtarefas.length ? c.subtarefas.filter(t => t.ok).length / c.subtarefas.length : 0;
    const f = concl(c) ? 1 : c.fase === 'validacao' ? 0.75 : Math.min(0.7, st * 0.7);
    return item(c.id, c.titulo.replace('Planilha da visita · ', ''), f, { cartao: c.id, quem: c.executor, detalhe: concl(c) ? 'Aba aprovada.' : c.fase === 'validacao' ? 'Aguardando aprovação.' : `${c.subtarefas.filter(t => t.ok).length} de ${c.subtarefas.length} blocos preenchidos.` });
  }) }));

  // 6. Dependências da instituição
  const pend = ativos.filter(c => c.tipo === 'pendencia');
  grupos.push(fechar({ id: 'dependencias', titulo: 'O que depende da instituição', link: { aba: 'admin', params: { sec: 'dependencias' } }, itens: pend.map(c =>
    item(c.id, `${c.id} · ${c.titulo}`, concl(c) ? 1 : c.fase === 'validacao' ? 0.75 : c.fase === 'execucao' ? 0.5 : 0, { cartao: c.id, quem: c.executor })) }));

  // 7. Preparação da visita — lê as marcações de Agenda e visita
  const ag = e.agenda, tipo = ag.marcos.visita.tipo, listas = [['comum', 'Sempre'], ...(tipo ? [[tipo, tipo === 'virtual' ? 'Visita virtual' : 'Visita presencial']] : [])];
  grupos.push(fechar({ id: 'visita', titulo: 'Preparação da visita', link: { aba: 'agenda', params: {} }, itens: [
    item('protocolo', 'Data de protocolo registrada com origem', ag.marcos.protocolo.data ? 1 : 0, { link: { aba: 'agenda', params: {} }, quem: 'pi' }),
    item('visita', 'Data e tipo da visita registrados', ag.marcos.visita.data && tipo ? 1 : 0, { link: { aba: 'agenda', params: {} }, quem: 'pi', detalhe: tipo ? '' : 'Sem designação: as listas presencial e virtual entram quando o tipo for definido.' }),
    ...listas.flatMap(([g, rot]) => ag.checklists[g].map((t, i) => item(`ag:${g}:${i}`, `${rot}: ${t}`, ag.feitos[`${g}:${i}`] ? 1 : 0, { link: { aba: 'agenda', params: {} }, agenda: `${g}:${i}` }))),
  ] }));

  // 8. Itens próprios (marcação manual pela gestão)
  const proprios = e.checklist?.itens || [];
  if (proprios.length) grupos.push(fechar({ id: 'proprios', titulo: 'Itens próprios da Coordenação', link: { aba: 'checklist', params: {} }, itens: proprios.map(p => item('p:' + p.id, p.titulo, p.feito ? 1 : 0, { proprio: p.id, quem: p.quem, detalhe: p.feito ? `Marcado por ${p.por || '—'}.` : '' })) }));

  const total = grupos.reduce((a, g) => a + g.total, 0), feitos = Math.round(grupos.reduce((a, g) => a + g.feitos, 0) * 100) / 100;
  return { grupos, total, feitos, pct: pct(feitos, total), pendentes: grupos.flatMap(g => g.itens.filter(i => i.estado !== 'feito').map(i => ({ ...i, grupo: g.titulo }))), alertas: grupos.flatMap(g => g.itens.filter(i => i.alerta)) };
}

/** Progresso de um bloco, para mostrar no topo da tela correspondente. */
export function blocoDaTela(aba, check, params = {}) {
  const ids = { elegibilidade: ['elegibilidade'], cursos: ['cursos'], agenda: ['enquadramento', 'visita'], indicadores: params.eixo ? ['eixo' + params.eixo] : ['eixo1', 'eixo2', 'eixo3', 'eixo4', 'eixo5'], kanban: params.tipo === 'planilha' ? ['planilha'] : ['entregas', 'planilha', 'dependencias'], admin: ['enquadramento', 'dependencias'] }[aba];
  if (!ids) return null;
  const gs = check.grupos.filter(g => ids.includes(g.id)), total = gs.reduce((a, g) => a + g.total, 0), feitos = gs.reduce((a, g) => a + g.feitos, 0);
  return { titulo: gs.length === 1 ? gs[0].titulo : gs.map(g => g.titulo.replace(/ · .*/, '')).join(' + '), total, feitos: Math.round(feitos * 100) / 100, pct: pct(feitos, total), ancora: gs[0]?.id };
}

/** Progresso pessoal: itens do checklist sob responsabilidade de um cargo. */
export function progressoDe(perfilId, check) {
  const meus = check.grupos.flatMap(g => g.itens).filter(i => i.quem === perfilId), feitos = meus.reduce((a, i) => a + i.feito, 0);
  return { total: meus.length, feitos: Math.round(feitos * 100) / 100, pct: pct(feitos, meus.length) };
}
