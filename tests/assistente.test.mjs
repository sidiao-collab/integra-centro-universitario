// Testa o núcleo da função "assistente" sem rede: cliente do Supabase e modelo são falsos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { tratar } from '../supabase/functions/assistente/nucleo.js';
import { montarPedido, redigir, camposPermitidos } from '../supabase/functions/assistente/pedido.js';

const CARTAO = {
  id: 'PLN-05', titulo: 'Planilha da visita: preencher a aba "HISTÓRICO"', descricao: 'Contato: maria@exemplo.invalid, CPF 123.456.789-09, tel (64) 99999-1234.',
  produto: 'Planilha preenchida', aceite: 'Conferida com o sistema de origem', subtarefas: [{ t: 'Conferir os totais', ok: true }, { t: 'Salvar no repositório privado', ok: false }],
  indicadores: ['3.5', '4.1'], requisitos: ['R05'],
  executor: 'secretaria', aprovador: 'coord_acad', evidencias: ['EV-SEGREDO'], comentarios: [{ texto: 'COMENTARIO-PROIBIDO' }], decisoes: [{ texto: 'DECISAO-PROIBIDA' }], bloqueio: { motivo: 'BLOQUEIO-PROIBIDO' },
};

function montar({ chave = true, getUser = { user: { id: 'u1' } }, reservar = { data: 7, error: null }, cartao = CARTAO, modelo, rpcs = [] } = {}) {
  const chamadas = { modelo: [], rpcs, tabelas: [] };
  const q = t => { const o = { select: () => o, eq: () => o, maybeSingle: async () => ({ data: cartao ? { dados: cartao } : null, error: null }) }; chamadas.tabelas.push(t); return o; };
  const sb = { auth: { getUser: async () => ({ data: getUser, error: getUser ? null : { message: 'x' } }) }, from: q, rpc: async (fn, a) => { rpcs.push([fn, a]); return fn === 'ia_reservar' ? reservar : { data: null, error: null }; } };
  return { chamadas, deps: { projeto: 'integra-cu', origens: ['https://sidiao-collab.github.io', 'http://localhost:8080'], chave, supabaseDeUsuario: () => sb,
    modelo: modelo || (async p => { chamadas.modelo.push(p); return { texto: 'Passo 1.', parada: 'end_turn', entrada: 1200, saida: 300 }; }) } };
}
const pedir = (corpo, { token = 'tok', metodo = 'POST', origem = 'https://sidiao-collab.github.io' } = {}) =>
  new Request('https://x.supabase.co/functions/v1/assistente', { method: metodo, headers: { origin: origem, ...(token ? { authorization: 'Bearer ' + token } : {}), 'content-type': 'application/json' }, body: metodo === 'POST' ? (typeof corpo === 'string' ? corpo : JSON.stringify(corpo)) : undefined });
const ok = { acao: 'explicar', cartaoId: 'PLN-05' };

test('sem token: 401; método e corpo inválidos; ação e tarefa inválidas', async () => {
  const { deps } = montar();
  assert.equal((await tratar(pedir(ok, { token: null }), deps)).status, 401);
  assert.equal((await tratar(pedir(ok, { metodo: 'GET' }), deps)).status, 405);
  assert.equal((await tratar(pedir('não é json'), deps)).status, 400);
  assert.equal((await tratar(pedir({ acao: 'conferir', cartaoId: 'PLN-05' }), deps)).status, 400);
  assert.equal((await tratar(pedir({ acao: 'explicar', cartaoId: '../x; drop' }), deps)).status, 400);
});

test('CORS: só o site publicado e o servidor local; pré-requisição responde 204', async () => {
  const { deps } = montar();
  const r = await tratar(pedir(null, { metodo: 'OPTIONS', origem: 'https://sidiao-collab.github.io' }), deps);
  assert.equal(r.status, 204); assert.equal(r.headers.get('access-control-allow-origin'), 'https://sidiao-collab.github.io');
  assert.equal((await tratar(pedir(null, { metodo: 'OPTIONS', origem: 'https://mal.invalid' }), deps)).headers.get('access-control-allow-origin'), 'https://sidiao-collab.github.io');
});

test('chave ausente: 503 "Assistente ainda não ativado", sem consultar nada', async () => {
  const { deps, chamadas } = montar({ chave: false });
  const r = await tratar(pedir(ok), deps); assert.equal(r.status, 503); assert.match((await r.json()).erro, /ainda não ativado/); assert.equal(chamadas.rpcs.length, 0);
});

test('sessão inválida: 401; leitor ou sem designação: 403; limite diário: 429', async () => {
  assert.equal((await tratar(pedir(ok), montar({ getUser: null }).deps)).status, 401);
  const leitor = montar({ reservar: { data: null, error: { message: 'NEGADO:O perfil de leitura não usa o assistente.' } } });
  const r = await tratar(pedir(ok), leitor.deps); assert.equal(r.status, 403); assert.match((await r.json()).erro, /leitura/); assert.equal(leitor.chamadas.modelo.length, 0, 'o modelo não é chamado');
  const lim = montar({ reservar: { data: null, error: { message: 'NEGADO:LIMITE:Você chegou ao limite de 20 pedidos por dia. Tente amanhã.' } } });
  const r2 = await tratar(pedir(ok), lim.deps); assert.equal(r2.status, 429); assert.match((await r2.json()).erro, /limite de 20/); assert.equal(lim.chamadas.modelo.length, 0);
});

test('tarefa que a pessoa não enxerga: 404 e o modelo não é chamado', async () => {
  const { deps, chamadas } = montar({ cartao: null });
  assert.equal((await tratar(pedir(ok), deps)).status, 404); assert.equal(chamadas.modelo.length, 0);
});

test('campos proibidos nunca chegam ao modelo; CPF, e-mail e telefone são removidos; o cartão é lido com o cliente do usuário', async () => {
  const { deps, chamadas } = montar();
  const r = await tratar(pedir(ok), deps); assert.equal(r.status, 200);
  const enviado = JSON.stringify(chamadas.modelo[0]);
  for (const proibido of ['EV-SEGREDO', 'COMENTARIO-PROIBIDO', 'DECISAO-PROIBIDA', 'BLOQUEIO-PROIBIDO', 'secretaria', 'coord_acad', 'maria@exemplo', '123.456.789-09', '99999-1234']) assert.ok(!enviado.includes(proibido), proibido + ' vazou');
  for (const permitido of ['PLN-05', 'Planilha preenchida', 'Conferida com o sistema de origem', 'Conferir os totais', 'feita\\": true', '3.5', 'R05']) assert.ok(enviado.includes(permitido), permitido + ' faltou');
  assert.match(enviado, /<tarefa>/); assert.deepEqual(chamadas.tabelas, ['registros']);
});

test('redigir: CPF com e sem pontuação, e-mail e telefones', () => {
  const t = redigir('CPF 12345678909, 123.456.789-09; ana.silva@escola.edu.br; (64) 3453-1234; 64 99999-1234; +55 64 98888-7777');
  assert.ok(!/\d{4}-?\d{4}|@|\d{3}\.\d{3}/.test(t), t); assert.equal((t.match(/\[removido\]/g) || []).length, 6);
  assert.equal(redigir('Indicador 4.1 e prazo de 14 dias'), 'Indicador 4.1 e prazo de 14 dias', 'não apaga o que não é dado pessoal');
  assert.deepEqual(Object.keys(camposPermitidos(CARTAO)).sort(), ['codigo', 'criterio_de_aceite', 'descricao', 'entrega', 'indicadores', 'requisitos', 'subtarefas', 'titulo']);
  assert.throws(() => montarPedido('conferir', CARTAO), /Ação inválida/);
});

test('resposta, aviso e tokens registrados (melhor esforço)', async () => {
  const { deps, chamadas } = montar();
  const r = await tratar(pedir({ acao: 'rascunhar', cartaoId: 'PLN-05' }), deps), j = await r.json();
  assert.equal(r.status, 200); assert.equal(j.texto, 'Passo 1.'); assert.match(j.aviso, /Rascunho gerado por IA/);
  await new Promise(x => setTimeout(x, 0));
  assert.deepEqual(chamadas.rpcs.find(c => c[0] === 'ia_concluir')[1], { p_id: 7, p_entrada: 1200, p_saida: 300 });
  assert.deepEqual(chamadas.rpcs.find(c => c[0] === 'ia_reservar')[1], { p_projeto: 'integra-cu', p_acao: 'rascunhar', p_cartao: 'PLN-05' });
});

test('recusa do modelo: mensagem amigável; falha do modelo: 502 sem detalhes; texto cortado avisa', async () => {
  const rec = await tratar(pedir(ok), montar({ modelo: async () => ({ texto: '', parada: 'refusal', entrada: 10, saida: 0 }) }).deps);
  assert.equal(rec.status, 422); assert.match((await rec.json()).erro, /não pôde responder/);
  const antes = console.error; let log = ''; console.error = (...a) => { log += a.join(' '); };
  const f = await tratar(pedir(ok), montar({ modelo: async () => { const e = new Error('SEGREDO-NA-MENSAGEM'); e.status = 529; throw e; } }).deps); console.error = antes;
  assert.equal(f.status, 502); assert.ok(!(await f.text()).includes('SEGREDO')); assert.ok(!log.includes('SEGREDO') && /529/.test(log), 'só nome e status no log');
  const cort = await (await tratar(pedir(ok), montar({ modelo: async () => ({ texto: 'abc', parada: 'max_tokens' }) }).deps)).json(); assert.match(cort.aviso, /cortada/);
});
