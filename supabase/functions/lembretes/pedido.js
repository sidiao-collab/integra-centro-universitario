// Monta os e-mails de lembrete. Módulo puro (Deno e Node). Só entram: código e título da tarefa do próprio cargo,
// contagens e links. Nunca: comentários, decisões, justificativas, nomes de pessoas, anexos, nem título de evidência.
export const BASE = 'https://sidiao-collab.github.io/integra-centro-universitario/';
export const CARGOS_RESUMO = ['dir_geral', 'dir_acad', 'coord_acad', 'pi'];
const MAXIMO = 3;
const ROTULO = { vencido: 'Vencido', devolvido: 'Devolvido para você', validar: 'Aguardando sua validação', confirmar: 'Pronto para você confirmar', prazo: 'Prazo próximo', documento: 'Documento a vencer' };

export const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const dif = (a, b) => Math.round((Date.parse(a + 'T12:00:00Z') - Date.parse(b + 'T12:00:00Z')) / 864e5);
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/** Linha de um item do dia: título só quando é tarefa. Evidência é identificada pelo código, sem o título digitado por alguém. */
function linhaItem(i) {
  const tarefa = i.acao?.tipo !== 'evidencia' && !/^EV-/.test(i.id || '');
  return `${ROTULO[i.grupo] || 'Atenção'}: ${i.id}${tarefa && i.titulo ? ' — ' + String(i.titulo).slice(0, 140) : ''}`;
}

function moldura(titulo, linhas, rodape) {
  const li = linhas.map(l => `<li style="margin:0 0 6px">${esc(l)}</li>`).join('');
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f4f6fb;font-family:Calibri,Arial,sans-serif;color:#1b2233"><div style="max-width:560px;margin:0 auto;background:#fff">
<div style="padding:16px 20px;border-bottom:3px solid #011753"><img src="${BASE}assets/logo-integra.png" alt="Faculdade Integra" width="196" height="40" style="display:block;border:0"><div style="font-size:12px;color:#011753;margin-top:4px">Preparação para Centro Universitário</div></div>
<div style="padding:20px"><h1 style="font-size:18px;color:#011753;margin:0 0 12px">${esc(titulo)}</h1><ul style="padding-left:18px;margin:0 0 16px">${li}</ul>
<p style="margin:0 0 18px"><a href="${BASE}#/hoje" style="background:#011753;color:#fff;text-decoration:none;padding:10px 16px;border-radius:6px;display:inline-block">Abrir o sistema</a></p>
<p style="font-size:12px;color:#5a6478;margin:0">${esc(rodape)}</p></div></div></body></html>`;
  const texto = `${titulo}\n\n${linhas.map(l => '• ' + l).join('\n')}\n\nAbrir o sistema: ${BASE}#/hoje\n\n${rodape}`;
  return { html, texto };
}
const RODAPE = `Você recebe este aviso por ser membro da equipe do projeto. Para deixar de receber, entre no sistema e desmarque "Receber lembretes por e-mail" em Conta (${BASE}#/hoje). Nenhum dado pessoal de estudantes é enviado por e-mail.`;

/** Lembrete do dia: null se não há nada urgente. `itens` vem de itensHoje(); "comecar" não é urgente. */
export function montarDia(itens) {
  const urg = itens.filter(i => i.grupo !== 'comecar');
  if (!urg.length) return null;
  const linhas = urg.slice(0, MAXIMO).map(linhaItem); if (urg.length > MAXIMO) linhas.push(`e mais ${urg.length - MAXIMO} na tela Hoje`);
  const assunto = `Integra CU: ${urg.length === 1 ? '1 item pede' : urg.length + ' itens pedem'} a sua atenção`;
  return { assunto, itens: urg.length, ...moldura(assunto.replace('Integra CU: ', ''), linhas, RODAPE) };
}

/** Resumo da semana: contagens do projeto e as entregas que esperam aprovação há mais tempo. null se não há nada a dizer. */
export function montarSemana(cartoes, hoje) {
  const ativos = cartoes.filter(c => !c.arquivado && c.fase !== 'concluido'), prazo = c => c.prazoOficial || c.prazoInterno;
  const validacao = ativos.filter(c => c.fase === 'validacao').map(c => ({ c, dias: c.enviadoEm ? Math.max(0, dif(hoje, String(c.enviadoEm).slice(0, 10))) : 0 })).sort((a, b) => b.dias - a.dias);
  const vencidas = ativos.filter(c => prazo(c) && prazo(c) < hoje).length;
  const proximas = ativos.filter(c => prazo(c) && dif(prazo(c), hoje) >= 0 && dif(prazo(c), hoje) <= 14).length;
  const bloqueadas = ativos.filter(c => c.bloqueio).length;
  const parados = validacao.filter(v => v.dias > 7).length;
  if (!validacao.length && !vencidas && !proximas && !bloqueadas) return null;
  const linhas = [plural(validacao.length, 'entrega aguarda aprovação', 'entregas aguardam aprovação') + (parados ? `, ${parados} há mais de 7 dias` : ''), plural(vencidas, 'tarefa com prazo vencido', 'tarefas com prazo vencido'), plural(proximas, 'tarefa vence', 'tarefas vencem') + ' nos próximos 14 dias', plural(bloqueadas, 'tarefa bloqueada', 'tarefas bloqueadas')];
  for (const v of validacao.slice(0, 5)) linhas.push(`Aguardando há ${v.dias} dia(s): ${v.c.id} — ${String(v.c.titulo).slice(0, 120)}`);
  const assunto = 'Integra CU: resumo da semana';
  return { assunto, itens: validacao.length + vencidas + proximas + bloqueadas, ...moldura('Resumo da semana', linhas, RODAPE) };
}
