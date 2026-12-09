// Núcleo da função "assistente". Recebe tudo de fora (deps) para ser testado sem rede e sem Supabase.
// deps: { projeto, origens, chave (boolean), supabaseDeUsuario(token), modelo({ system, pedido }) }
import { ACOES, ACOES_AVALIADOR, SISTEMA, montarPedido, montarPedidoAvaliacao, idValido } from './pedido.js';

const AVISO = 'Rascunho gerado por IA: confira antes de usar. Nada foi gravado no sistema.';

export async function tratar(req, deps) {
  const origem = req.headers.get('origin') || '';
  const cors = {
    'access-control-allow-origin': deps.origens.includes(origem) ? origem : deps.origens[0],
    'access-control-allow-headers': 'authorization, content-type, apikey, x-client-info',
    'access-control-allow-methods': 'POST, OPTIONS',
    vary: 'origin',
  };
  const resp = (status, corpo) => new Response(JSON.stringify(corpo), { status, headers: { ...cors, 'content-type': 'application/json; charset=utf-8' } });

  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return resp(405, { erro: 'Método não permitido.' });

  const token = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') || '')?.[1];
  if (!token) return resp(401, { erro: 'Entre no sistema para usar o assistente.' });

  let corpo; try { corpo = await req.json(); } catch { return resp(400, { erro: 'Pedido inválido.' }); }
  const aval = ACOES_AVALIADOR[corpo?.acao], alvo = corpo?.alvoId ?? corpo?.cartaoId; // alvo: a tarefa ou, nos pareceres de evidência, a evidência
  if (!ACOES[corpo?.acao] && !aval) return resp(400, { erro: 'Ação inválida.' });
  if (!idValido(alvo)) return resp(400, { erro: 'Tarefa inválida.' });
  if (!deps.chave) return resp(503, { erro: 'Assistente ainda não ativado.' });

  const sb = deps.supabaseDeUsuario(token); // cliente com o token da pessoa: a RLS vale; nunca a chave de serviço
  const { data: u, error: eu } = await sb.auth.getUser(token);
  if (eu || !u?.user) return resp(401, { erro: 'Sessão inválida. Entre de novo.' });

  const { data: uso, error: er } = await sb.rpc('ia_reservar', { p_projeto: deps.projeto, p_acao: corpo.acao, p_cartao: alvo });
  if (er) {
    const m = String(er.message || '');
    if (m.startsWith('NEGADO:LIMITE:')) return resp(429, { erro: m.slice('NEGADO:LIMITE:'.length) });
    if (m.startsWith('NEGADO:')) return resp(403, { erro: m.slice('NEGADO:'.length) });
    return resp(502, { erro: 'O assistente não respondeu. Tente de novo.' });
  }

  const ler = (col, id) => sb.from('registros').select('dados').eq('projeto', deps.projeto).eq('col', col).eq('id', id).maybeSingle();
  let pedido;
  if (aval?.alvo === 'evidencia') {
    const { data: ev } = await ler('evidencias', alvo);
    if (!ev?.dados) return resp(404, { erro: 'Evidência não encontrada.' });
    if (ev.dados.classificacao === 'sigiloso') return resp(403, { erro: 'Evidência sigilosa: o assistente não é usado com ela. Escreva o parecer à mão.' });
    const { data: cs } = await sb.from('registros').select('dados').eq('projeto', deps.projeto).eq('col', 'cartoes').contains('dados', { evidencias: [alvo] }).limit(3);
    pedido = montarPedidoAvaliacao(corpo.acao, { evidencia: ev.dados, cartoes: (cs || []).map(x => x.dados) });
  } else {
    const { data: reg } = await ler('cartoes', alvo);
    if (!reg?.dados) return resp(404, { erro: 'Tarefa não encontrada.' });
    if (aval) { // parecer sobre a tarefa: junta as evidências dela que a pessoa enxerga (RLS) e que não são sigilosas
      const evs = [];
      for (const id of (Array.isArray(reg.dados.evidencias) ? reg.dados.evidencias : []).filter(idValido).slice(0, 10)) { const { data: ev } = await ler('evidencias', id); if (ev?.dados && ev.dados.classificacao !== 'sigiloso') evs.push(ev.dados); }
      pedido = montarPedidoAvaliacao(corpo.acao, { cartao: reg.dados, evidencias: evs });
    } else pedido = montarPedido(corpo.acao, reg.dados);
  }

  let r;
  try { r = await deps.modelo({ system: SISTEMA, pedido }); }
  catch (e) { console.error('assistente: falha do modelo', e?.name, e?.status); return resp(502, { erro: 'O assistente não respondeu. Tente de novo.' }); }

  try { await sb.rpc('ia_concluir', { p_id: uso, p_entrada: r.entrada ?? 0, p_saida: r.saida ?? 0 }); } catch { /* melhor esforço */ }
  if (r.parada === 'refusal') return resp(422, { erro: 'O assistente não pôde responder a este pedido. Escreva o documento sem ele.' });
  if (!r.texto?.trim()) return resp(502, { erro: 'O assistente não respondeu. Tente de novo.' });
  return resp(200, { texto: r.texto, aviso: r.parada === 'max_tokens' ? AVISO + ' A resposta foi cortada por ser longa.' : AVISO });
}
