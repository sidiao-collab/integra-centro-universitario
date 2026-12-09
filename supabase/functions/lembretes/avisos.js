// Avisos por movimentação: monta o e-mail de cada evento, com "o que aconteceu" e "o que você faz agora".
// Módulo puro (Deno e Node). Entram: código e título do cartão, o cargo de quem agiu e o texto que a pessoa digitou
// (comentário, justificativa, parecer, motivo de bloqueio). Evidência é identificada só pelo código.
import { BASE, esc } from './pedido.js';

export const AGRUPAR_ACIMA = 5; // mais que isso para a mesma pessoa numa rodada vira um único e-mail

const ASSUNTO = {
  envio: id => `${id} aguarda a sua aprovação`, aprovacao: id => `${id} foi aprovada`, devolucao: id => `${id} foi devolvida`, reabertura: id => `${id} foi reaberta`,
  movimento: id => `${id} mudou de etapa`, bloqueio: id => `${id} foi bloqueada`, desbloqueio: id => `${id} foi desbloqueada`, comentario: id => `Novo comentário em ${id}`,
  atribuida: id => `${id} foi atribuída a você`, evidencia_enviada: id => `Evidência ${id} aguarda validação`, evidencia_aceita: id => `Evidência ${id} aceita`,
  evidencia_devolvida: id => `Evidência ${id} devolvida`, evidencia_reaberta: id => `Evidência ${id} reaberta`,
};
const FASE = { planejar: 'A planejar', fazer: 'A fazer', execucao: 'Em execução', validacao: 'Em validação', concluido: 'Concluído' };
const ROTULO_TEXTO = { aprovacao: 'Observação de quem aprovou', devolucao: 'Justificativa da devolução', reabertura: 'Justificativa da reabertura', bloqueio: 'Motivo do bloqueio', desbloqueio: 'Como foi resolvido', comentario: 'Comentário', evidencia_aceita: 'Parecer', evidencia_devolvida: 'Justificativa da devolução', evidencia_reaberta: 'Justificativa' };

const cartao = (id, t) => `${id}${t ? ' — ' + String(t).slice(0, 140) : ''}`;
function oQueAconteceu(ev, cargo) {
  const q = cargo(ev.ator) || 'O sistema', c = cartao(ev.alvo, ev.dados?.titulo), d = ev.dados || {};
  switch (ev.tipo) {
    case 'envio': return `${q} enviou a tarefa ${c} para validação.`;
    case 'aprovacao': return `${q} aprovou a tarefa ${c}. A entrega está concluída.`;
    case 'devolucao': return `${q} devolveu a tarefa ${c} para execução.`;
    case 'reabertura': return `${q} reabriu a tarefa ${c}.`;
    case 'movimento': return `${q} moveu a tarefa ${c} de "${FASE[d.de] || d.de}" para "${FASE[d.para] || d.para}".`;
    case 'bloqueio': return `${q} registrou um bloqueio na tarefa ${c}.`;
    case 'desbloqueio': return `${q} registrou o desbloqueio da tarefa ${c}.`;
    case 'comentario': return `${q} comentou na tarefa ${c}.`;
    case 'atribuida': return `${q} designou você como executor da tarefa ${c}.`;
    case 'evidencia_enviada': return `${q} enviou a evidência ${ev.alvo} para validação.`;
    case 'evidencia_aceita': return `${q} aceitou a evidência ${ev.alvo}.`;
    case 'evidencia_devolvida': return `${q} devolveu a evidência ${ev.alvo}.`;
    case 'evidencia_reaberta': return `${q} reabriu a validação da evidência ${ev.alvo}.`;
    default: return `${q} movimentou ${ev.alvo}.`;
  }
}
function proximoPasso(ev, papel) {
  const ciente = 'Apenas para sua ciência: nenhuma ação sua agora.';
  if (papel === 'informado') return ciente;
  switch (ev.tipo) {
    case 'envio': return 'Confira o critério de aceite e as evidências e aprove ou devolva, com justificativa, pela tela Hoje.';
    case 'aprovacao': return papel === 'executor' ? 'Nada a fazer nesta tarefa. Veja na tela Hoje o que é o próximo da sua lista.' : ciente;
    case 'devolucao': return 'Corrija o que foi apontado e reenvie a tarefa para validação.';
    case 'reabertura': return papel === 'executor' ? 'Retome a execução conforme a justificativa e reenvie para validação.' : 'Aguarde o novo envio para validação.';
    case 'movimento': return papel === 'executor' ? 'Siga a execução a partir da nova etapa.' : ciente;
    case 'bloqueio': return papel === 'executor' ? 'Resolva a dependência e registre o desbloqueio no cartão. O prazo pode ser afetado.' : 'Veja se pode ajudar a remover o bloqueio; o prazo da tarefa pode ser afetado.';
    case 'desbloqueio': return papel === 'executor' ? 'Retome a execução.' : ciente;
    case 'comentario': return 'Leia e, se couber, responda comentando no próprio cartão.';
    case 'atribuida': return 'Abra a tarefa, confira prazo, produto e critério de aceite, e comece a execução.';
    case 'evidencia_enviada': return 'Avalie a evidência: aceite ou devolva, com justificativa (tela Evidências).';
    case 'evidencia_aceita': return 'Nada a fazer agora: a evidência foi aceita.';
    case 'evidencia_devolvida': return 'Complemente a evidência conforme a justificativa e reenvie para validação.';
    case 'evidencia_reaberta': return 'Aguarde a nova avaliação ou complemente a evidência, se for pedido.';
    default: return ciente;
  }
}

const RODAPE = `Você recebe este aviso por fazer parte do fluxo desta tarefa. Para deixar de receber lembretes e avisos, entre no sistema e desmarque a opção de e-mail em Conta (${BASE}#/hoje). Nenhum dado pessoal de estudantes é enviado por e-mail.`;
function moldura(titulo, blocos) {
  const b = blocos.map(x => `<p style="margin:0 0 12px"><strong style="color:#011753">${esc(x.rotulo)}</strong><br>${esc(x.texto).replace(/\n/g, '<br>')}</p>`).join('');
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f4f6fb;font-family:Calibri,Arial,sans-serif;color:#1b2233"><div style="max-width:560px;margin:0 auto;background:#fff">
<div style="padding:16px 20px;border-bottom:3px solid #011753"><img src="${BASE}assets/logo-integra.png" alt="Faculdade Integra" width="196" height="40" style="display:block;border:0"><div style="font-size:12px;color:#011753;margin-top:4px">Preparação para Centro Universitário</div></div>
<div style="padding:20px"><h1 style="font-size:18px;color:#011753;margin:0 0 14px">${esc(titulo)}</h1>${b}
<p style="margin:6px 0 18px"><a href="${BASE}#/hoje" style="background:#011753;color:#fff;text-decoration:none;padding:10px 16px;border-radius:6px;display:inline-block">Abrir o sistema</a></p>
<p style="font-size:12px;color:#5a6478;margin:0">${esc(RODAPE)}</p></div></div></body></html>`;
  const texto = `${titulo}\n\n${blocos.map(x => `${x.rotulo}\n${x.texto}`).join('\n\n')}\n\nAbrir o sistema: ${BASE}#/hoje\n\n${RODAPE}`;
  return { html, texto };
}

/** Um e-mail para uma pessoa sobre um evento. `papel` é o papel dela nesse evento (executor, aprovador, informado...). */
export function montarAviso(ev0, papel, cargo, opcoes = {}) {
  const ev = { ...ev0, alvo: String(ev0.alvo || '').slice(0, 40) };   // o código vai no assunto: sem limite, texto livre ocuparia o assunto
  const titulo = (ASSUNTO[ev.tipo] || (id => `Movimentação em ${id}`))(ev.alvo);
  const blocos = [{ rotulo: 'O que aconteceu', texto: oQueAconteceu(ev, cargo) }];
  // Links digitados saem do e-mail: ele vem do remetente oficial e um link falso pareceria confiável.
  const t = String(ev.dados?.texto || '').replace(/(https?:\/\/|www\.)\S+/gi, '[link removido]').trim();
  // Texto digitado vai no e-mail, salvo: evidência restrita/sigilosa (sem_texto) ou chave de emergência (AVISOS_SEM_TEXTO=sim).
  if (ROTULO_TEXTO[ev.tipo] && (opcoes.semTexto || ev.dados?.sem_texto)) blocos.push({ rotulo: ROTULO_TEXTO[ev.tipo], texto: 'O texto está no sistema. Abra o item para ler.' });
  else if (t && ROTULO_TEXTO[ev.tipo]) blocos.push({ rotulo: ROTULO_TEXTO[ev.tipo], texto: `“${t}”` });
  blocos.push({ rotulo: 'O que fazer agora', texto: proximoPasso(ev, papel) });
  return { assunto: 'Integra CU: ' + titulo, ...moldura(titulo, blocos) };
}

/** Muitos eventos para a mesma pessoa de uma vez: um e-mail só, uma linha por evento, sem o texto digitado. */
export function montarAvisosAgrupados(itens, cargo) {
  const n = itens.length, titulo = `${n} movimentações para você`;
  const linhas = itens.slice(0, 30).map(({ ev, papel }) => `• ${oQueAconteceu(ev, cargo)} Para você: ${proximoPasso(ev, papel)}`);
  if (n > 30) linhas.push(`E mais ${n - 30} na tela Hoje.`);
  return { assunto: `Integra CU: ${titulo}`, ...moldura(titulo, [{ rotulo: 'O que aconteceu', texto: linhas.join('\n') }]) };
}
