// Núcleo da função "lembretes", testável sem rede: tudo o que toca o mundo entra por `deps`.
// deps: { projeto, segredo, provedor (boolean), ativo (boolean: liberado pelo responsável), hoje (AAAA-MM-DD, Brasília), db, enviar, pausa }
import { itensHoje } from './regras/recomendacoes.js';
import { montarDia, montarSemana, CARGOS_RESUMO } from './pedido.js';
import { emRecesso } from './regras/recesso.js';
import { montarAviso, montarAvisosAgrupados, AGRUPAR_ACIMA } from './avisos.js';

const MAX_FALHAS = 5;
const LIMITE_POR_EXECUCAO = 250; // o plano gratuito do Brevo envia 300 por dia
// Comparação sem atalho: percorre sempre o maior tamanho, então nem o tempo revela o comprimento do segredo.
const igual = (a, b) => { if (!a || !b) return false; let r = a.length ^ b.length; const n = Math.max(a.length, b.length); for (let i = 0; i < n; i++) r |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0); return r === 0; };
const resp = (status, corpo) => new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });
const diaDaSemana = iso => new Date(iso + 'T12:00:00Z').getUTCDay();

/** Avisos por movimentação: envia a fila. Um e-mail por evento e por pessoa; passando de AGRUPAR_ACIMA para a mesma pessoa, um só. */
async function avisos(deps, simular) {
  let eventos, destinatarios, perfis;
  try { [eventos, destinatarios, perfis] = await Promise.all([deps.db.avisosPendentes(), deps.db.destinatarios(), deps.db.registros('perfis')]); }
  catch (e) { console.error('avisos: falha ao ler a fila', e?.name, e?.code); return resp(500, { erro: 'Falha ao ler a fila.', detalhe: `${e?.name || 'Erro'} ${e?.code || ''}`.trim() }); }
  const cargo = id => perfis.find(p => p.id === id)?.cargo || id;
  const saida = { tipo: 'avisos', simulado: simular, eventos: eventos.length, enviados: 0, sem_destinatario: 0, falhas: 0, agrupados: 0 };
  const porPessoa = new Map(), situacao = new Map(eventos.map(e => [e.id, { achou: false, ok: 0, falha: 0, erro: null }]));
  for (const ev of eventos) for (const d of destinatarios) {
    const alvo = (ev.destinos || []).find(x => x.perfil === d.perfil_id); if (!alvo) continue;
    situacao.get(ev.id).achou = true;
    if (!porPessoa.has(d.user_id)) porPessoa.set(d.user_id, { d, itens: [] });
    porPessoa.get(d.user_id).itens.push({ ev, papel: alvo.papel });
  }
  if (simular) { saida.sem_destinatario = [...situacao.values()].filter(s => !s.achou).length; saida.previsao = [...porPessoa.values()].map(p => ({ cargo: p.d.perfil_id, avisos: p.itens.length })); return resp(200, saida); }
  const enviarA = async (d, mensagem, itens) => {
    try { await deps.enviar({ para: d.email, assunto: mensagem.assunto, html: mensagem.html, texto: mensagem.texto, tag: 'avisos' }); saida.enviados++; for (const { ev } of itens) situacao.get(ev.id).ok++; }
    catch (e) { console.error('avisos: falha no envio', e?.name, e?.status); saida.falhas++; for (const { ev } of itens) { const s = situacao.get(ev.id); s.falha++; s.erro = `${e?.name || 'Erro'} ${e?.status || ''}`.trim(); } }
    await deps.pausa?.(300);
  };
  for (const { d, itens } of porPessoa.values()) {
    if (saida.enviados >= LIMITE_POR_EXECUCAO || saida.falhas >= MAX_FALHAS) break;   // provedor recusando tudo: para, em vez de insistir em cada par
    if (itens.length > AGRUPAR_ACIMA) { saida.agrupados++; await enviarA(d, montarAvisosAgrupados(itens, cargo), itens); continue; }
    for (const it of itens) { if (saida.enviados >= LIMITE_POR_EXECUCAO || saida.falhas >= MAX_FALHAS) break; await enviarA(d, montarAviso(it.ev, it.papel, cargo, { semTexto: deps.semTexto === true }), [it]); }
  }
  for (const [id, s] of situacao) {
    if (!s.achou) { saida.sem_destinatario++; await deps.db.avisoConcluir(id, true, 'sem destinatário').catch(() => {}); }
    else if (s.ok > 0) await deps.db.avisoConcluir(id, true, null).catch(() => {});
    else if (s.falha > 0) await deps.db.avisoConcluir(id, false, s.erro).catch(() => {});
  }
  return resp(200, saida);
}

export async function executar(req, deps) {
  if (req.method !== 'POST') return resp(405, { erro: 'Método não permitido.' });
  if (!deps.segredo) return resp(503, { erro: 'Lembretes ainda não ativados.' });
  if (!igual(req.headers.get('x-cron-segredo') || '', deps.segredo)) return resp(401, { erro: 'Não autorizado.' });
  let corpo = {}; try { corpo = await req.json(); } catch { /* corpo vazio = lembrete do dia */ }
  if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) corpo = {};
  const tipo = corpo.tipo === 'semana' ? 'semana' : 'dia', simular = corpo.simular === true;
  if (!simular && !deps.provedor) return resp(503, { erro: 'Lembretes ainda não ativados.' });
  // Trava de liberação: com a chave já gravada, o agendador só envia à equipe depois que o responsável grava LEMBRETES_ATIVOS=sim.
  // O teste de envio (teste_para) e a simulação não dependem dela.
  if (!simular && typeof corpo.teste_para !== 'string' && !deps.ativo) return resp(503, { erro: 'Lembretes ainda não ativados.' });
  // Teste de envio: UMA mensagem de exemplo (sem dados reais) para UM endereço. Não lê dados, não reserva, não registra.
  if (typeof corpo.teste_para === 'string') {
    const para = corpo.teste_para.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(para)) return resp(400, { erro: 'Endereço inválido.' });
    if (!deps.provedor || !deps.ativo) return resp(503, { erro: 'Lembretes ainda não ativados.' });
    const m = montarDia([{ grupo: 'vencido', id: 'TESTE-1', titulo: 'Mensagem de teste do sistema: nenhuma tarefa real' }]);
    try { await deps.enviar({ para, assunto: '[TESTE] ' + m.assunto, html: m.html, texto: m.texto, tag: 'lembretes-teste' }); return resp(200, { teste: true, enviado: true }); }
    catch (e) { console.error('lembretes: falha no teste', e?.name, e?.status); return resp(502, { erro: 'O provedor recusou o envio.', status: e?.status ?? null, detalhe: String(e?.detalhe || '').slice(0, 200) }); }
  }
  if (corpo.tipo === 'avisos') return avisos(deps, simular);
  if ([0, 6].includes(diaDaSemana(deps.hoje))) return resp(200, { tipo, ignorado: 'fim de semana', enviados: 0 });
  if (emRecesso(deps.hoje)) return resp(200, { tipo, ignorado: 'recesso de fim de ano (20/12 a 10/01): ninguém é cobrado', enviados: 0 });

  let destinatarios, cartoes, evidencias, requisitos, cursos, perfis;
  try { [destinatarios, cartoes, evidencias, requisitos, cursos, perfis] = await Promise.all([deps.db.destinatarios(), ...['cartoes', 'evidencias', 'requisitos', 'cursos', 'perfis'].map(c => deps.db.registros(c))]); }
  catch (e) { console.error('lembretes: falha ao ler os dados', e?.name, e?.code); return resp(500, { erro: 'Falha ao ler os dados.', detalhe: `${e?.name || 'Erro'} ${e?.code || ''}`.trim() }); } // só chega aqui quem passou pelo segredo
  const estado = { cartoes, evidencias, requisitos, cursos, indicadores: [], fontes: [], metas: [] };
  const resumo = tipo === 'semana' ? montarSemana(cartoes, deps.hoje) : null;
  const saida = { tipo, simulado: simular, enviados: 0, sem_pendencia: 0, ja_enviados: 0, falhas: 0, previsao: [] };

  for (const d of destinatarios) {
    if (saida.enviados >= LIMITE_POR_EXECUCAO) break;
    let mensagem;
    if (tipo === 'semana') mensagem = CARGOS_RESUMO.includes(d.perfil_id) ? resumo : null;
    else { const base = perfis.find(p => p.id === d.perfil_id) || {}; mensagem = montarDia(itensHoje({ ...base, id: d.perfil_id, papel: d.papel, cursos: d.cursos }, estado, deps.hoje)); }
    if (!mensagem) { saida.sem_pendencia++; continue; }
    if (simular) { saida.previsao.push({ cargo: d.perfil_id, itens: mensagem.itens }); continue; }
    const id = await deps.db.reservar(d.user_id, tipo);
    if (id == null) { saida.ja_enviados++; continue; }
    try { await deps.enviar({ para: d.email, assunto: mensagem.assunto, html: mensagem.html, texto: mensagem.texto, tag: 'lembretes-' + tipo }); await deps.db.concluir(id, mensagem.itens, true, null); saida.enviados++; }
    catch (e) { console.error('lembretes: falha no envio', e?.name, e?.status); await deps.db.concluir(id, mensagem.itens, false, `${e?.name || 'Erro'} ${e?.status || ''}`.trim()).catch(() => {}); saida.falhas++; }
    await deps.pausa?.(300);
  }
  return resp(200, saida);
}
