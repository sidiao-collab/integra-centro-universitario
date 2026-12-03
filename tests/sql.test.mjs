// Testa as migrações 0001 e 0002 em um PostgreSQL real embarcado (PGlite), com um substituto mínimo
// do esquema `auth` do Supabase. A 0003 (Realtime e Storage) depende de recursos do próprio Supabase
// e NÃO é executada aqui; as funções de autorização de anexo que ela usa são testadas diretamente.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { baseInicial } from '../data/seed.js';

const sql = f => readFileSync(new URL('../supabase/migrations/' + f, import.meta.url), 'utf8');
const db = new PGlite();
const U = { admin: '00000000-0000-4000-8000-000000000001', acad: '00000000-0000-4000-8000-000000000002', odo: '00000000-0000-4000-8000-000000000003', enf: '00000000-0000-4000-8000-000000000004', leitor: '00000000-0000-4000-8000-000000000005', fora: '00000000-0000-4000-8000-000000000006', pi: '00000000-0000-4000-8000-000000000007' };
const P = 'integra-cu';

await db.exec(`
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create role authenticated nologin; create role anon nologin;
  grant usage on schema public, auth to authenticated, anon;
`);
await db.exec(sql('0001_esquema.sql'));
await db.exec(sql('0002_regras.sql'));
await db.exec(`
  insert into auth.users values ${Object.entries(U).map(([k, id]) => `('${id}', '${k}@teste.invalid')`).join(',')};
  insert into public.projetos (id, nome) values ('${P}', 'Projeto de teste');
  insert into public.membros (projeto, user_id, perfil_id, papel, cursos) values
    ('${P}', '${U.admin}', 'admin_inst', 'admin', '{*}'), ('${P}', '${U.acad}', 'coord_acad', 'gestor', '{*}'), ('${P}', '${U.pi}', 'pi', 'gestor', '{*}'),
    ('${P}', '${U.odo}', 'coord_odo', 'executor', '{odo}'), ('${P}', '${U.enf}', 'coord_enf', 'executor', '{enf}'), ('${P}', '${U.leitor}', 'rep_discente', 'leitor', '{}');
`);

/** Executa como um usuário autenticado (papel `authenticated`, sujeito a RLS). */
async function como(uid, fn) {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${uid}', false);`);
  try { return await fn(); } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
}
const lote = (uid, ops) => como(uid, () => db.query('select public.gravar_lote($1, $2::jsonb) as n', [P, JSON.stringify(ops)]));
const ler = async (uid, col, id) => (await como(uid, () => db.query('select dados, versao from public.registros where projeto=$1 and col=$2 and id=$3', [P, col, id]))).rows[0];
const op = (col, rec, v, acao = 'edição', detalhe = '') => ({ col, id: rec.id, dados: rec, v_esperada: v, acao, detalhe });
const mover = async (uid, id, fase, detalhe = '') => { const r = await ler(uid, 'cartoes', id); return lote(uid, [op('cartoes', { ...r.dados, fase }, r.versao, 'movimentação', detalhe)]); };

test('SQL 1. carga inicial pelo administrador passa pela função de gravação', async () => {
  const b = baseInicial(); const ops = [];
  for (const col of Object.keys(b)) if (col !== 'historico') b[col].forEach(({ v, ...rec }) => ops.push(op(col, rec, 0, 'carga inicial')));
  for (let i = 0; i < ops.length; i += 200) await lote(U.admin, ops.slice(i, i + 200));
  const { rows } = await db.query('select count(*)::int n from public.registros');
  assert.equal(rows[0].n, ops.length);
  assert.equal((await db.query(`select count(*)::int n from public.registros where col='indicadores'`)).rows[0].n, 50);
});

test('SQL 2. RLS: quem não é membro não lê; ninguém escreve direto nas tabelas', async () => {
  assert.equal((await como(U.fora, () => db.query('select count(*)::int n from public.registros'))).rows[0].n, 0);
  assert.ok((await como(U.odo, () => db.query('select count(*)::int n from public.registros'))).rows[0].n > 200);
  await assert.rejects(como(U.acad, () => db.query(`update public.registros set dados = dados where col='cartoes'`)), /permission denied/);
  await assert.rejects(como(U.acad, () => db.query(`insert into public.historico (projeto, col, alvo, acao) values ('${P}','x','x','x')`)), /permission denied/);
  await assert.rejects(como(U.acad, () => db.query(`delete from public.historico`)), /permission denied/);
  await assert.rejects(como(U.fora, () => db.query('select public.gravar_lote($1, $2::jsonb)', [P, '[{"col":"cartoes","id":"X","dados":{},"v_esperada":0}]'])), /sem designação/);
});

test('SQL 3. duas contas: envio, devolução com justificativa, complementação e aprovação; histórico protegido', async () => {
  const ID = 'CUR-ODO-ACA';
  await mover(U.odo, ID, 'fazer'); await mover(U.odo, ID, 'execucao');
  const c = await ler(U.odo, 'cartoes', ID);
  const ev = { id: 'EV-0001', titulo: 'Relatório agregado fictício', classificacao: 'restrito', responsavel: 'coord_odo', situacao: 'enviada', indicadores: ['3.5'], cursos: ['odo'] };
  await lote(U.odo, [op('evidencias', ev, 0, 'envio de evidência'), op('cartoes', { ...c.dados, evidencias: ['EV-0001'], fase: 'validacao' }, c.versao, 'envio à validação')]);
  await assert.rejects(mover(U.odo, ID, 'concluido'), /Somente o aprovador/);
  await assert.rejects(mover(U.odo, ID, 'execucao'), /Devolução e reabertura/, 'executor não desfaz o envio');
  await mover(U.acad, ID, 'execucao', 'Em validação → Em execução: falta o período de supervisão');
  const e1 = await ler(U.acad, 'evidencias', 'EV-0001');
  await lote(U.acad, [op('evidencias', { ...e1.dados, situacao: 'devolvida' }, e1.versao, 'devolver', 'falta o período')]);
  const e2 = await ler(U.odo, 'evidencias', 'EV-0001');
  await assert.rejects(lote(U.odo, [op('evidencias', { ...e2.dados, situacao: 'aceita' }, e2.versao)]), /não a aceita/);
  await lote(U.odo, [op('evidencias', { ...e2.dados, situacao: 'enviada', versao: '2' }, e2.versao, 'complementação')]);
  await mover(U.odo, ID, 'validacao');
  const e3 = await ler(U.acad, 'evidencias', 'EV-0001');
  await lote(U.acad, [op('evidencias', { ...e3.dados, situacao: 'aceita' }, e3.versao, 'aceitar')]);
  await mover(U.acad, ID, 'concluido', 'aprovado');
  assert.equal((await ler(U.odo, 'cartoes', ID)).dados.fase, 'concluido');
  for (const u of [U.odo, U.acad]) {
    const h = (await como(u, () => db.query(`select perfil_id, acao, detalhe from public.historico where projeto=$1 and col='cartoes' and alvo=$2 order by seq`, [P, ID]))).rows;
    assert.equal(h.length, 7, 'carga inicial + 6 mudanças'); assert.ok(h.some(x => /período de supervisão/.test(x.detalhe))); assert.deepEqual([...new Set(h.map(x => x.perfil_id))].sort(), ['admin_inst', 'coord_acad', 'coord_odo']);
  }
  assert.equal((await ler(U.acad, 'indicadores', '3.5')).dados.nota, null, 'concluir não atribui nota');
});

test('SQL 4. usuário sem autorização não altera a nota nem acessa o anexo restrito', async () => {
  const i = await ler(U.enf, 'indicadores', '3.5');
  for (const u of [U.enf, U.odo, U.leitor]) await assert.rejects(lote(u, [op('indicadores', { ...i.dados, nota: 5 }, i.versao)]), /NEGADO/);
  assert.equal((await ler(U.acad, 'indicadores', '3.5')).dados.nota, null);
  await lote(U.pi, [op('indicadores', { ...i.dados, nota: 3, justificativa: 'nota fictícia' }, i.versao, 'avaliação interna')]);
  assert.equal((await ler(U.enf, 'indicadores', '3.5')).dados.nota, 3);
  // evidência restrita: a linha simplesmente não existe para quem não tem autorização (RLS)
  assert.ok(await ler(U.odo, 'evidencias', 'EV-0001')); assert.ok(await ler(U.acad, 'evidencias', 'EV-0001'));
  assert.equal(await ler(U.enf, 'evidencias', 'EV-0001'), undefined); assert.equal(await ler(U.leitor, 'evidencias', 'EV-0001'), undefined); assert.ok(await ler(U.admin, 'evidencias', 'EV-0001'), 'superadministrador lê tudo');
  const anexo = uid => como(uid, async () => (await db.query(`select app.pode_ler_anexo('${P}/EV-0001/relatorio.pdf') as ok`)).rows[0].ok);
  assert.equal(await anexo(U.odo), true); assert.equal(await anexo(U.acad), true);
  assert.equal(await anexo(U.enf), false); assert.equal(await anexo(U.leitor), false); assert.equal(await anexo(U.fora), false);
  assert.equal(await como(U.leitor, async () => (await db.query(`select app.pode_enviar_anexo('${P}/EV-0001/x.pdf') as ok`)).rows[0].ok), false);
  // escopo de curso e campos protegidos
  const reg = await ler(U.enf, 'cartoes', 'CUR-ODO-REG');
  await assert.rejects(lote(U.enf, [op('cartoes', { ...reg.dados, titulo: 'x' }, reg.versao)]), /fora do seu escopo/);
  const meu = await ler(U.enf, 'cartoes', 'CUR-ENF-ACA');
  await assert.rejects(lote(U.enf, [op('cartoes', { ...meu.dados, aprovador: 'coord_enf' }, meu.versao)]), /não altera o campo "aprovador"/);
  await assert.rejects(lote(U.enf, [op('requisitos', { id: 'R05', status: 'atende' }, 1)]), /restrita ao gestor/);
  await assert.rejects(lote(U.leitor, [op('cartoes', { ...meu.dados, titulo: 'x' }, meu.versao)]), /leitura/);
});

test('SQL 5. edição concorrente: versão divergente gera CONFLITO e o lote inteiro é desfeito', async () => {
  const a = await ler(U.acad, 'cartoes', 'PEN-MARCA'), outro = await ler(U.pi, 'cartoes', 'PEN-TSB');
  await lote(U.acad, [op('cartoes', { ...a.dados, titulo: 'Título da pessoa A' }, a.versao)]);
  const nh = (await db.query('select count(*)::int n from public.historico')).rows[0].n;
  await assert.rejects(lote(U.pi, [op('cartoes', { ...outro.dados, titulo: 'não deve gravar' }, outro.versao), op('cartoes', { ...a.dados, titulo: 'Título da pessoa B' }, a.versao)]), /CONFLITO:cartoes:PEN-MARCA/);
  assert.equal((await ler(U.pi, 'cartoes', 'PEN-MARCA')).dados.titulo, 'Título da pessoa A'); assert.equal((await ler(U.pi, 'cartoes', 'PEN-MARCA')).versao, 2);
  assert.notEqual((await ler(U.pi, 'cartoes', 'PEN-TSB')).dados.titulo, 'não deve gravar');
  assert.equal((await db.query('select count(*)::int n from public.historico')).rows[0].n, nh, 'nenhum histórico do lote recusado');
});

test('SQL 6. regras de etapa valem para todos: crítico exige pessoas distintas; sem salto para concluído', async () => {
  const c = await ler(U.pi, 'cartoes', 'CUR-DIR-REG'); // crítico; executor pi; aprovador dir_geral
  await assert.rejects(lote(U.pi, [op('cartoes', { ...c.dados, fase: 'concluido' }, c.versao)]), /Só se conclui a partir/);
  await lote(U.pi, [op('cartoes', { ...c.dados, fase: 'validacao', aprovador: 'pi' }, c.versao)]); // gestor pode redesignar…
  const c2 = await ler(U.pi, 'cartoes', 'CUR-DIR-REG');
  await assert.rejects(lote(U.pi, [op('cartoes', { ...c2.dados, fase: 'concluido' }, c2.versao)]), /pessoas distintas/, '…mas não conclui a própria entrega crítica');
  await assert.rejects(lote(U.acad, [op('cartoes', { ...c2.dados, fase: 'concluido' }, c2.versao)]), /Somente o aprovador designado/);
  await assert.rejects(lote(U.acad, [op('cartoes', { id: 'CAR-9999', titulo: 'nasce pronto', fase: 'concluido' }, 0)]), /não nasce concluído/);
  await assert.rejects(lote(U.acad, [op('cartoes', { id: 'id inválido!', titulo: 'x' }, 0)]), /Identificador inválido/);
  await assert.rejects(lote(U.acad, [op('tabela_estranha', { id: 'x' }, 0)]), /Coleção inválida/);
});

test('SQL 7. membros e designações: só o administrador designa; leitor não recebe nomes', async () => {
  await assert.rejects(como(U.acad, () => db.query(`select public.definir_membro($1,'fora@teste.invalid','coord_far','executor','{far}')`, [P])), /Somente o administrador/);
  await como(U.admin, () => db.query(`select public.definir_membro($1,'fora@teste.invalid','coord_far','executor','{far}')`, [P]));
  assert.ok((await como(U.fora, () => db.query('select count(*)::int n from public.registros'))).rows[0].n > 200, 'conta designada passa a ler');
  await assert.rejects(como(U.admin, () => db.query(`select public.definir_membro($1,'naoexiste@teste.invalid','x','leitor','{}')`, [P])), /não convidado/);
  await assert.rejects(como(U.admin, () => db.query(`select public.definir_membro($1,'admin@teste.invalid','x','leitor','{}')`, [P])), /não rebaixa/);
  await como(U.acad, () => db.query(`select public.definir_designacao($1,'coord_far','Pessoa Fictícia','Portaria fictícia 1')`, [P]));
  await como(U.acad, () => db.query(`select public.definir_designacao($1,'coord_far','Outra Pessoa Fictícia','Portaria fictícia 2')`, [P]));
  const d = (await como(U.odo, () => db.query(`select nome, ate from public.designacoes where perfil_id='coord_far' order by seq`))).rows;
  assert.equal(d.length, 2); assert.ok(d[0].ate !== null && d[1].ate === null, 'designação anterior preservada com data de término');
  assert.equal((await como(U.leitor, () => db.query('select count(*)::int n from public.designacoes'))).rows[0].n, 0);
  assert.equal((await como(U.odo, () => db.query('select count(*)::int n from public.membros'))).rows[0].n, 1, 'executor só vê a própria designação de acesso');
});
