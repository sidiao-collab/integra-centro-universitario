// Núcleo da função "lembretes": segurança do agendador, quem recebe o quê, um por dia, falha do provedor e conteúdo do e-mail.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { executar } from '../supabase/functions/lembretes/nucleo.js';
import { montarDia, montarSemana } from '../supabase/functions/lembretes/pedido.js';
import { baseInicial } from '../data/seed.js';

const SEGREDO = 'segredo-de-teste-123', QUINTA = '2026-12-10', SABADO = '2026-12-12';
function estado() {
  const b = baseInicial(), cartoes = b.cartoes.map(c => ({ ...c }));
  const meu = cartoes.filter(c => c.executor === 'nupeex').slice(0, 2);
  meu[0].fase = 'execucao'; meu[0].prazoInterno = '2026-12-01'; meu[0].prazoOficial = ''; meu[0].titulo = 'Tarefa do NUPEEX atrasada';
  meu[0].comentarios = [{ texto: 'COMENTARIO-PROIBIDO' }]; meu[0].decisoes = [{ tipo: 'devolução', texto: 'JUSTIFICATIVA-PROIBIDA', quem: 'x', quando: '2026-12-02T10:00:00Z' }];
  const evidencias = [{ id: 'EV-1', titulo: 'TITULO-DE-EVIDENCIA-PROIBIDO', responsavel: 'nupeex', situacao: 'devolvida', parecer: { texto: 'PARECER-PROIBIDO' } }];
  const val = cartoes.find(c => c.executor !== 'nupeex' && c.aprovador === 'coord_acad'); val.fase = 'validacao'; val.enviadoEm = '2026-11-20T10:00:00Z';
  return { ...b, cartoes, evidencias, val };
}
function montar({ segredo = SEGREDO, provedor = true, hoje = QUINTA, destinatarios, falharPara, jaEnviado = [] } = {}) {
  const e = estado(), chamadas = { enviados: [], concluidos: [], reservas: [] };
  const dest = destinatarios || [
    { user_id: 'u-nupeex', email: 'nupeex@exemplo.invalid', perfil_id: 'nupeex', papel: 'executor', cursos: [] },
    { user_id: 'u-cpa', email: 'cpa@exemplo.invalid', perfil_id: 'cpa', papel: 'executor', cursos: [] },
    { user_id: 'u-coord', email: 'coord@exemplo.invalid', perfil_id: 'coord_acad', papel: 'gestor', cursos: ['*'] },
    { user_id: 'u-dir', email: 'dir@exemplo.invalid', perfil_id: 'dir_geral', papel: 'validador', cursos: ['*'] },
  ];
  const db = { destinatarios: async () => dest, registros: async col => (col === 'perfis' ? e.perfis : e[col] || []),
    reservar: async (u, t) => { chamadas.reservas.push([u, t]); return jaEnviado.includes(u) ? null : chamadas.reservas.length; },
    concluir: async (id, itens, ok, erro) => { chamadas.concluidos.push({ id, itens, ok, erro }); } };
  const enviar = async m => { if (m.para === falharPara) { const x = new Error('SEGREDO-NA-MENSAGEM'); x.name = 'ErroBrevo'; x.status = 401; throw x; } chamadas.enviados.push(m); };
  return { e, chamadas, deps: { projeto: 'integra-cu', segredo, provedor, hoje, db, enviar } };
}
const chamar = (deps, corpo = { tipo: 'dia' }, { cab = SEGREDO, metodo = 'POST' } = {}) => executar(new Request('https://x/functions/v1/lembretes', { method: metodo, headers: { 'x-cron-segredo': cab, 'content-type': 'application/json' }, body: metodo === 'POST' ? JSON.stringify(corpo) : undefined }), deps);

test('só o agendador entra: segredo errado 401, GET 405, sem segredo configurado 503', async () => {
  const { deps } = montar();
  assert.equal((await chamar(deps, {}, { cab: 'errado' })).status, 401);
  assert.equal((await chamar(deps, {}, { cab: '' })).status, 401);
  assert.equal((await chamar(deps, {}, { metodo: 'GET' })).status, 405);
  assert.equal((await chamar(montar({ segredo: '' }).deps)).status, 503);
});

test('sem chave do provedor: 503 "ainda não ativados", nada enviado; a simulação funciona e não envia nem reserva', async () => {
  const { deps, chamadas } = montar({ provedor: false });
  const r = await chamar(deps); assert.equal(r.status, 503); assert.match((await r.json()).erro, /ainda não ativados/);
  const s = await chamar(deps, { tipo: 'dia', simular: true }), j = await s.json(); assert.equal(s.status, 200);
  assert.ok(j.previsao.some(p => p.cargo === 'nupeex' && p.itens >= 1)); assert.ok(!JSON.stringify(j).includes('@'), 'a simulação não mostra e-mails');
  assert.equal(chamadas.enviados.length, 0); assert.equal(chamadas.reservas.length, 0);
});

test('fim de semana: nada é enviado', async () => {
  const { deps, chamadas } = montar({ hoje: SABADO }); const j = await (await chamar(deps)).json();
  assert.equal(j.ignorado, 'fim de semana'); assert.equal(chamadas.enviados.length, 0);
});

test('lembrete do dia: cada pessoa recebe só o que é dela; quem não tem pendência não recebe; um por pessoa', async () => {
  const { deps, chamadas, e } = montar(); const j = await (await chamar(deps)).json();
  const para = chamadas.enviados.map(m => m.para);
  assert.ok(para.includes('nupeex@exemplo.invalid')); assert.ok(!para.includes('cpa@exemplo.invalid'), 'sem pendência, sem e-mail');
  assert.equal(new Set(para).size, para.length, 'nenhum e-mail repetido'); assert.equal(j.enviados, para.length);
  const nupeex = chamadas.enviados.find(m => m.para === 'nupeex@exemplo.invalid');
  assert.match(nupeex.assunto, /^Integra CU: \d+ (item pede|itens pedem) a sua atenção$/); assert.ok(nupeex.texto.includes('Tarefa do NUPEEX atrasada'));
  const coord = chamadas.enviados.find(m => m.para === 'coord@exemplo.invalid'); assert.ok(coord, 'a coordenação tem entrega para validar');
  assert.ok(!coord.texto.includes('Tarefa do NUPEEX atrasada'), 'tarefa alheia não vai para outra pessoa');
  assert.ok(coord.texto.includes(e.val.id));
});

test('conteúdo: nunca comentário, justificativa, parecer nem título de evidência; evidência só pelo código', async () => {
  const { deps, chamadas } = montar(); await chamar(deps);
  for (const m of chamadas.enviados) for (const proibido of ['COMENTARIO-PROIBIDO', 'JUSTIFICATIVA-PROIBIDA', 'PARECER-PROIBIDO', 'TITULO-DE-EVIDENCIA-PROIBIDO']) assert.ok(!(m.texto + m.html).includes(proibido), proibido);
  const nupeex = chamadas.enviados.find(m => m.para === 'nupeex@exemplo.invalid'); assert.match(nupeex.texto, /EV-1/);
  assert.match(nupeex.html, /logo-integra\.png/); assert.match(nupeex.texto, /desmarque "Receber lembretes por e-mail"/);
  const html = montarDia([{ grupo: 'vencido', id: 'X-1', titulo: '<script>alert(1)</script>' }]).html; assert.ok(!html.includes('<script>') && html.includes('&lt;script&gt;'), 'escape');
});

test('no máximo um por dia: quem já recebeu hoje é pulado', async () => {
  const { deps, chamadas } = montar({ jaEnviado: ['u-nupeex'] }); const j = await (await chamar(deps)).json();
  assert.ok(!chamadas.enviados.some(m => m.para === 'nupeex@exemplo.invalid')); assert.ok(j.ja_enviados >= 1);
});

test('falha do provedor: registra só nome e status, não derruba os outros e não vaza o texto do erro', async () => {
  const { deps, chamadas } = montar({ falharPara: 'nupeex@exemplo.invalid' }); const antes = console.error; let log = ''; console.error = (...a) => { log += a.join(' '); };
  const r = await chamar(deps); console.error = antes; const txt = await r.text(), j = JSON.parse(txt);
  assert.equal(j.falhas, 1); assert.ok(j.enviados >= 1, 'os demais seguem'); assert.ok(!txt.includes('SEGREDO') && !log.includes('SEGREDO'));
  assert.deepEqual(chamadas.concluidos.find(c => c.ok === false).erro, 'ErroBrevo 401');
});

test('resumo da semana: só Direção, Coordenação Acadêmica e PI; conta as entregas paradas', async () => {
  const { deps, chamadas, e } = montar(); const j = await (await chamar(deps, { tipo: 'semana' })).json();
  const para = chamadas.enviados.map(m => m.para).sort(); assert.deepEqual(para, ['coord@exemplo.invalid', 'dir@exemplo.invalid']); assert.equal(j.enviados, 2);
  const m = chamadas.enviados[0]; assert.match(m.assunto, /resumo da semana/); assert.match(m.texto, /aguarda aprovação, 1 há mais de 7 dias/); assert.ok(m.texto.includes(e.val.id));
  assert.equal(montarSemana([], QUINTA), null, 'sem nada a dizer, sem e-mail');
});

test('a regra do "urgente" da função é idêntica à da tela Hoje (cópia verificada)', () => {
  const lerN = p => readFileSync(new URL(p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  for (const f of ['recomendacoes', 'elegibilidade', 'simulacao', 'checklist', 'fluxo']) assert.equal(lerN(`../supabase/functions/lembretes/regras/${f}.js`), lerN(`../js/logic/${f}.js`), `${f}.js divergiu: rode npm run regras:lembretes`);
});

test('falha ao ler os dados: 500 com o nome do erro, sem e-mails e sem enviar nada', async () => {
  const { deps, chamadas } = montar(); deps.db.destinatarios = async () => { const e = new Error('permission denied for function x'); e.code = '42501'; throw e; };
  const antes = console.error; console.error = () => {}; const r = await chamar(deps); console.error = antes;
  assert.equal(r.status, 500); assert.match((await r.json()).detalhe, /42501/); assert.equal(chamadas.enviados.length, 0);
});

test('envio de teste: uma mensagem de exemplo para um endereço, sem ler dados nem registrar; erro do provedor é explicado', async () => {
  const { deps, chamadas } = montar(); deps.db.destinatarios = async () => { throw new Error('não deveria ler dados'); };
  const r = await chamar(deps, { teste_para: ' alguem@exemplo.invalid ' }); assert.equal(r.status, 200);
  assert.equal(chamadas.enviados.length, 1); assert.equal(chamadas.enviados[0].para, 'alguem@exemplo.invalid'); assert.match(chamadas.enviados[0].assunto, /^\[TESTE\] /); assert.ok(!chamadas.enviados[0].texto.includes('Tarefa do NUPEEX'));
  assert.equal(chamadas.reservas.length, 0); assert.equal((await chamar(deps, { teste_para: 'nao-e-email' })).status, 400); assert.equal((await chamar(montar({ provedor: false }).deps, { teste_para: 'a@exemplo.invalid' })).status, 503);
  const recusa = montar(); recusa.deps.enviar = async () => { const e = new Error('x'); e.name = 'ErroBrevo'; e.status = 400; e.detalhe = 'Sender not valid'; throw e; };
  const antes = console.error; console.error = () => {}; const f = await chamar(recusa.deps, { teste_para: 'a@exemplo.invalid' }); console.error = antes;
  assert.deepEqual(await f.json(), { erro: 'O provedor recusou o envio.', status: 400, detalhe: 'Sender not valid' });
});
