// Tela "Hoje": a tela inicial de cada pessoa. Poucos itens, em ordem de urgência, cada um com UMA ação recomendada.
import { esc, chip, hojeISO, fmtData } from '../ui.js';
import { itensHoje, GRUPOS_HOJE, proximosPassos, estadoDe, urgentes } from '../logic/recomendacoes.js';
import { ehGestor, destinosPossiveis } from '../logic/fluxo.js';
import { comCargos, botaoAcao, termo } from './comum.js';
import { resumoElegibilidade } from '../logic/elegibilidade.js';
import { checklistDe, barra } from './checklist.js';
import { progressoDe } from '../logic/checklist.js';

const LIMITE = 5;

export const semFaixa = true;

export function render(app) {
  const p = app.perfil(), e = estadoDe(app.store), hoje = hojeISO(), itens = itensHoje(p, e, hoje), todos = app.params.todos === '1';
  const mostra = todos ? itens : itens.slice(0, LIMITE), urg = urgentes(itens);
  const gestao = ehGestor(p) || p.papel === 'validador';
  const passos = gestao ? proximosPassos(e, app.cat, app.versao) : [];
  const eleg = resumoElegibilidade(e.requisitos);
  const feitas = e.cartoes.filter(c => c.executor === p.id && c.fase === 'concluido').length, emVal = e.cartoes.filter(c => c.executor === p.id && c.fase === 'validacao' && !c.arquivado).length;
  const segunda = new Date(hoje + 'T12:00:00').getDay() === 1, chk = checklistDe(app), meuProg = progressoDe(p.id, chk);

  /** Quem pode concluir a entrega decide daqui mesmo; a conferência do critério continua obrigatória no diálogo. */
  const decisao = it => {
    if (it.grupo !== 'validar' || it.acao.tipo !== 'cartao') return '';
    const c = app.store.get('cartoes', it.acao.alvo), dest = destinosPossiveis(c, p, e.meta.regras);
    if (!dest.includes('concluido')) return '';
    const botao = (d, rot, cls = '') => `<button class="btn${cls}" data-a="mover-para" data-id="${esc(c.id)}" data-d="${d}">${rot}</button>`;
    return botao('concluido', '✔ Aprovar', ' primario') + (dest.includes('execucao') ? botao('execucao', '↩ Devolver') : '') + `<button class="btn" data-a="cartao" data-id="${esc(c.id)}">Ver detalhes</button>`;
  };

  const item = (it, n) => { const [rot, cls] = GRUPOS_HOJE[it.grupo]; return `<li class="hoje-item g-${cls}">
      <div class="hoje-cab"><span class="hoje-n" aria-hidden="true">${n}</span>${chip(rot, 'g-' + cls)}<span class="cid">${esc(it.id)}</span></div>
      <p class="hoje-titulo">${esc(it.titulo)}</p>
      <p class="hoje-motivo">${comCargos(app, it.motivo)}</p>
      <div class="f-acoes">${decisao(it) || botaoAcao(app, it.acao) + (['nova-ev', 'mover'].includes(it.acao.tipo) ? `<button class="btn" data-a="cartao" data-id="${esc(it.acao.alvo)}">Ver detalhes</button>` : '')}</div>
    </li>`; };

  return `<section class="painel hoje-topo"><p class="sobre">${esc(p.cargo)} · ${fmtData(hoje)}</p>
      <h2>${itens.length === 0 ? 'Nada pendente com você agora' : urg ? `${urg} ${urg === 1 ? 'item pede' : 'itens pedem'} sua atenção` : 'Sua próxima entrega'}</h2>
      <p>${itens.length === 0 ? 'Novas tarefas, devoluções e pedidos de validação aparecem aqui sozinhos.' : 'Comece pelo primeiro. Cada item mostra o que fazer e por quê.'}
        ${emVal ? ` ${emVal} entrega(s) sua(s) aguardam aprovação.` : ''}${feitas ? ` ${feitas} concluída(s).` : ''}</p>
      ${meuProg.total ? `<a class="prog-faixa" href="${app.link('checklist', { ver: 'meus' })}"><span class="prog-txt"><strong>${meuProg.pct}%</strong> do que está sob sua responsabilidade <small>${String(meuProg.feitos).replace('.', ',')} de ${meuProg.total} itens do checklist</small></span>${barra(meuProg.pct, 'Seu progresso')}</a>` : ''}
    </section>
    ${mostra.length ? `<ol class="hoje-lista">${mostra.map((it, i) => item(it, i + 1)).join('')}</ol>` : ''}
    ${itens.length > LIMITE ? `<p class="centro"><a class="btn" href="${app.link('hoje', todos ? {} : { todos: 1 })}">${todos ? 'Mostrar só as 5 primeiras' : `Ver todas as ${itens.length}`}</a></p>` : ''}

    ${gestao ? `<section class="painel"><p class="sobre">Projeto</p><h2>Próximos passos do projeto</h2>
      <p>${{ apto: 'Requisitos impeditivos conferidos.', nao_confirmado: `Ainda não é possível instruir o pedido: ${eleg.pendentes.length} requisito(s) sem comprovação.`, impedido: `Há ${eleg.impedimentos.length} impedimento(s) regulatório(s).` }[eleg.situacao]} ${termo('requisito')}</p>
      <a class="prog-faixa" href="${app.link('checklist')}"><span class="prog-txt"><strong>${chk.pct}%</strong> Checklist geral da preparação <small>${String(chk.feitos).replace('.', ',')} de ${chk.total} itens</small></span>${barra(chk.pct, 'Checklist geral')}</a>
      <ol class="passos">${passos.map(s => `<li><p class="hoje-titulo">${esc(s.texto)}</p><p class="hoje-motivo">${esc(s.motivo)} Quem faz: ${app.pessoa(s.quem)}.</p>
        ${s.link ? `<a class="btn" href="${app.link(s.link.aba, s.link.params)}">Abrir</a>` : s.indicador ? `<button class="btn" data-a="indicador" data-id="${esc(s.indicador)}">Abrir ${s.indicador}</button>` : ''}
        ${s.cartao ? `<button class="btn" data-a="cartao" data-id="${esc(s.cartao)}">Ver tarefa</button>` : ''}</li>`).join('') || '<li>Nenhum passo pendente pelas regras do projeto.</li>'}</ol>
      <div class="f-acoes"><a class="btn" href="${app.link('painel')}">Painel da reunião</a><a class="btn${segunda ? ' primario' : ''}" href="${app.link('relatorios', { t: 'pauta' })}">Pauta da semana (pronta)</a><a class="btn" href="${app.link('relatorios', { t: 'executivo' })}">Relatório executivo</a></div>
      <p class="nota">A pauta e o relatório são montados automaticamente com os dados do momento em que você abre.</p>
    </section>` : ''}

    <section class="painel"><h2>Como funciona</h2>
      <ol class="como"><li><strong>Abra a tarefa</strong> e veja a entrega pedida.</li><li><strong>Envie a evidência</strong> em três perguntas. A tarefa começa sozinha.</li><li><strong>Marque as subtarefas.</strong> Na última, o sistema envia para aprovação.</li><li><strong>Se voltar</strong>, o motivo aparece aqui em "Devolvido".</li></ol>
      <p><a href="${app.link('ajuda')}">Ajuda e glossário</a></p>
    </section>`;
}
