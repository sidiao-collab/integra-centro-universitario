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
const U = { admin: '00000000-0000-4000-8000-000000000001', acad: '00000000-0000-4000-8000-000000000002', odo: '00000000-0000-4000-8000-000000000003', enf: '00000000-0000-4000-8000-000000000004', leitor: '00000000-0000-4000-8000-000000000005', fora: '00000000-0000-4000-8000-000000000006', pi: '00000000-0000-4000-8000-000000000007', aux: '00000000-0000-4000-8000-000000000008' };
const P = 'integra-cu';

await db.exec(`
  create schema auth;
  create table auth.users (id uuid primary key, email text, encrypted_password text, raw_user_meta_data jsonb, updated_at timestamptz);
  create schema extensions; create function extensions.gen_salt(text) returns text language sql as $$ select 'sal' $$; create function extensions.crypt(text, text) returns text language sql as $$ select 'hash:' || md5($1 || $2) $$; -- dublês de pgcrypto só para o teste
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create role authenticated nologin; create role anon nologin; create role service_role nologin;
  grant usage on schema public, auth, extensions to authenticated, anon;
`);
await db.exec(sql('0001_esquema.sql'));
await db.exec(sql('0002_regras.sql'));
await db.exec(sql('0004_cadastro_convites.sql')); await db.exec(sql('0004_cadastro_convites.sql')); // idempotente
await db.exec(sql('0005_assistente_ia.sql')); await db.exec(sql('0005_assistente_ia.sql')); // idempotente
await db.exec(sql('0006_lembretes.sql')); await db.exec(sql('0006_lembretes.sql')); // idempotente
await db.exec(sql('0007_avisos.sql')); await db.exec(sql('0007_avisos.sql')); // idempotente
await db.exec(`
  insert into auth.users (id, email) values ${Object.entries(U).map(([k, id]) => `('${id}', '${k}@teste.invalid')`).join(',')};
  insert into public.projetos (id, nome) values ('${P}', 'Projeto de teste');
  insert into public.membros (projeto, user_id, perfil_id, papel, cursos) values
    ('${P}', '${U.admin}', 'admin_inst', 'admin', '{*}'), ('${P}', '${U.acad}', 'dir_acad', 'gestor', '{*}'), ('${P}', '${U.pi}', 'pi', 'gestor', '{*}'), ('${P}', '${U.aux}', 'gestor_aux', 'gestor', '{*}'),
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
  await mover(U.odo, ID, 'execucao');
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
    assert.equal(h.length, 6, 'carga inicial + 5 mudanças'); assert.ok(h.some(x => /período de supervisão/.test(x.detalhe))); assert.deepEqual([...new Set(h.map(x => x.perfil_id))].sort(), ['admin_inst', 'coord_odo', 'dir_acad']);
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
  await assert.rejects(lote(U.aux, [op('cartoes', { ...c2.dados, fase: 'concluido' }, c2.versao)]), /Somente o aprovador designado/);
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

test('SQL 8. cadastro por convite ou por aprovação: sem um dos dois, a conta não lê nada', async () => {
  const N1 = '00000000-0000-4000-8000-0000000000a1', N2 = '00000000-0000-4000-8000-0000000000a2', N3 = '00000000-0000-4000-8000-0000000000a3';
  await db.exec(`insert into auth.users (id, email) values ('${N1}','nova1@teste.invalid'),('${N2}','nova2@teste.invalid'),('${N3}','nova3@teste.invalid')`);
  const n = uid => como(uid, async () => (await db.query('select count(*)::int n from public.registros')).rows[0].n);
  const rpc = (uid, q, par = []) => como(uid, async () => (await db.query(q, par)).rows);
  // (a) aprovação: pede acesso, fica pendente e sem leitura; o administrador aprova com cargo
  assert.equal(await n(N1), 0);
  assert.equal((await rpc(N1, `select public.solicitar_acesso($1,'Pessoa Fictícia Um','Coordenação de Farmácia') r`, [P]))[0].r, 'pendente');
  assert.equal(await n(N1), 0, 'pendente não lê nada');
  await assert.rejects(rpc(N1, `select * from public.solicitacoes`), /permission denied/); await assert.rejects(rpc(N1, `select * from public.convites`), /permission denied/);
  await assert.rejects(rpc(U.acad, `select * from public.listar_solicitacoes($1)`, [P]), /Somente o administrador/);
  await assert.rejects(rpc(N1, `select public.aprovar_solicitacao($1,$2,'pi','gestor','{*}')`, [P, N1]), /Somente o administrador/);
  const pend = await rpc(U.admin, `select * from public.listar_solicitacoes($1)`, [P]);
  assert.deepEqual(pend.map(x => [x.email, x.nome, x.cargo]), [['nova1@teste.invalid', 'Pessoa Fictícia Um', 'Coordenação de Farmácia']]);
  await rpc(U.admin, `select public.aprovar_solicitacao($1,$2,'biblioteca','executor','{}')`, [P, N1]);
  assert.ok(await n(N1) > 200, 'aprovada passa a ler'); assert.equal((await rpc(U.admin, `select * from public.listar_solicitacoes($1)`, [P])).length, 0);
  assert.equal((await rpc(N1, `select public.solicitar_acesso($1) r`, [P]))[0].r, 'membro');
  assert.equal((await rpc(U.admin, `select nome from public.designacoes where perfil_id='biblioteca' and ate is null`))[0].nome, 'Pessoa Fictícia Um');
  // (b) convite: só o administrador cria; não cria administrador; código vale uma vez
  await assert.rejects(rpc(U.acad, `select public.criar_convite($1,'ti','executor','{}')`, [P]), /Somente o administrador/);
  await assert.rejects(rpc(U.admin, `select public.criar_convite($1,'x','admin','{*}')`, [P]), /não cria administrador/);
  const cod = (await rpc(U.admin, `select public.criar_convite($1,'ti','executor','{}','para a TI') c`, [P]))[0].c; assert.match(cod, /^[A-Z0-9]{10}$/);
  await assert.rejects(rpc(N2, `select public.solicitar_acesso($1,'Pessoa Dois','', 'CODIGOERRADO')`, [P]), /não encontrado/);
  assert.equal((await rpc(N2, `select public.solicitar_acesso($1,'Pessoa Fictícia Dois','',$2) r`, [P, ' ' + cod.toLowerCase().replace(/(.{5})/, '$1-') + ' ']))[0].r, 'aprovado', 'aceita minúsculas, hífen e espaços');
  assert.ok(await n(N2) > 200); assert.equal((await rpc(N2, `select perfil_id, papel from public.membros where user_id=$1`, [N2]))[0].perfil_id, 'ti');
  await assert.rejects(rpc(N3, `select public.solicitar_acesso($1,'Pessoa Três','',$2)`, [P, cod]), /já foi usado/); assert.equal(await n(N3), 0);
  const lista = await rpc(U.admin, `select * from public.listar_convites($1)`, [P]); assert.equal(lista[0].usado_por_email, 'nova2@teste.invalid');
  // (c) convite vencido e revogado
  const c2 = (await rpc(U.admin, `select public.criar_convite($1,'infra','executor','{}') c`, [P]))[0].c;
  await db.exec(`update public.convites set expira_em = now() - interval '1 day' where codigo='${c2}'`);
  await assert.rejects(rpc(N3, `select public.solicitar_acesso($1,'Pessoa Três','',$2)`, [P, c2]), /venceu/);
  const c3 = (await rpc(U.admin, `select public.criar_convite($1,'infra','executor','{}') c`, [P]))[0].c; await rpc(U.admin, `select public.revogar_convite($1,$2)`, [P, c3]);
  await assert.rejects(rpc(N3, `select public.solicitar_acesso($1,'Pessoa Três','',$2)`, [P, c3]), /não encontrado/);
  // (e) senha esquecida: só o administrador, só contas do projeto, nunca outro administrador; marca a senha como provisória
  await assert.rejects(rpc(U.acad, `select public.redefinir_senha($1,'nova1@teste.invalid','provisoria1')`, [P]), /Somente o administrador/);
  await assert.rejects(rpc(U.admin, `select public.redefinir_senha($1,'nova1@teste.invalid','curta')`, [P]), /pelo menos 8/);
  await assert.rejects(rpc(U.admin, `select public.redefinir_senha($1,'nova3@teste.invalid','provisoria1')`, [P]), /não pertence a este projeto/);
  await rpc(U.admin, `select public.redefinir_senha($1,' Nova1@teste.invalid ','provisoria1')`, [P]);
  const u1 = (await db.query(`select encrypted_password p, raw_user_meta_data m from auth.users where id='${N1}'`)).rows[0];
  assert.match(u1.p, /^hash:/); assert.equal(u1.m.senha_provisoria, true); assert.ok(!JSON.stringify((await db.query(`select * from public.historico where acao='senha provisória definida'`)).rows).includes('provisoria1'), 'a senha não vai para o histórico');
  // (d) recusa
  await rpc(N3, `select public.solicitar_acesso($1,'Pessoa Três','Setor X')`, [P]); await rpc(U.admin, `select public.recusar_solicitacao($1,$2)`, [P, N3]);
  assert.equal((await rpc(U.admin, `select * from public.listar_solicitacoes($1)`, [P])).length, 0); assert.equal(await n(N3), 0);
});

test('SQL 9. Direção Acadêmica e administrador concluem entrega de outro aprovador; os demais não', async () => {
  const DA = '00000000-0000-4000-8000-0000000000d1'; await db.exec(`insert into auth.users (id, email) values ('${DA}','diracad@teste.invalid'); insert into public.membros (projeto, user_id, perfil_id, papel, cursos) values ('${P}','${DA}','dir_acad','validador','{*}')`);
  for (const [id, quem] of [['PLN-17', DA], ['PLN-16', U.admin]]) {
    const r0 = await ler(U.acad, 'cartoes', id); await lote(U.acad, [op('cartoes', { ...r0.dados, aprovador: id === 'PLN-17' ? 'dir_geral' : 'dir_adm' }, r0.versao, 'aprovador')]); // a semente designa a Direção Acadêmica
    let c = await ler(U.acad, 'cartoes', id); assert.notEqual(c.dados.aprovador, 'dir_acad');
    await lote(U.acad, [op('cartoes', { ...c.dados, fase: 'validacao' }, c.versao, 'envio à validação')]); c = await ler(U.acad, 'cartoes', id);
    await assert.rejects(lote(U.aux, [op('cartoes', { ...c.dados, fase: 'concluido' }, c.versao, 'aprovação')]), /aprovador designado ou a Direção Acadêmica/);
    await lote(quem, [op('cartoes', { ...c.dados, fase: 'concluido' }, c.versao, 'aprovação')]); assert.equal((await ler(U.acad, 'cartoes', id)).dados.fase, 'concluido');
  }
});

test('SQL 10. número repetido de evidência é recusado, mesmo para quem não enxerga a primeira (por isso o identificador não pode ser sequencial)', async () => {
  assert.equal(await ler(U.enf, 'evidencias', 'EV-0001'), undefined, 'a restrita da Odontologia não aparece para a Enfermagem');
  const ev = { id: 'EV-0001', titulo: 'fictícia', classificacao: 'restrito', responsavel: 'coord_enf', situacao: 'enviada' };
  await assert.rejects(lote(U.enf, [op('evidencias', ev, 0, 'envio de evidência')]), /CONFLITO:evidencias:EV-0001/);
  // um arquivo enviado nessa pasta ficaria legível para a dona do número
  assert.equal(await como(U.odo, async () => (await db.query(`select app.pode_ler_anexo('${P}/EV-0001/da-enfermagem.pdf') as ok`)).rows[0].ok), true);
});


test('SQL 11. assistente de IA: leitor e quem não é membro são recusados; limite de 20 por dia; tabela fechada; só se conclui o próprio uso', async () => {
  const rpc = (uid, q, par = []) => como(uid, async () => (await db.query(q, par)).rows);
  await assert.rejects(rpc(U.leitor, `select public.ia_reservar($1,'explicar','PLN-01')`, [P]), /leitura não usa/);
  await assert.rejects(rpc('00000000-0000-4000-8000-0000000000a3', `select public.ia_reservar($1,'explicar','PLN-01')`, [P]), /sem designação/); // conta recusada no teste 8
  await assert.rejects(rpc(U.odo, `select public.ia_reservar($1,'conversar','PLN-01')`, [P]), /Ação inválida/);
  const id = (await rpc(U.odo, `select public.ia_reservar($1,'explicar','PLN-01') as id`, [P]))[0].id;
  await assert.rejects(rpc(U.odo, `select * from public.ia_usos`), /permission denied/);
  await rpc(U.enf, `select public.ia_concluir($1, 999, 999)`, [id]);
  assert.equal((await db.query(`select tokens_entrada from public.ia_usos where id=$1`, [id])).rows[0].tokens_entrada, null, 'outra pessoa não altera o uso alheio');
  await rpc(U.odo, `select public.ia_concluir($1, 1200, 300)`, [id]);
  assert.deepEqual((await db.query(`select tokens_entrada e, tokens_saida s from public.ia_usos where id=$1`, [id])).rows[0], { e: 1200, s: 300 });
  for (let i = 0; i < 19; i++) await rpc(U.odo, `select public.ia_reservar($1,'rascunhar','PLN-02')`, [P]);
  await assert.rejects(rpc(U.odo, `select public.ia_reservar($1,'explicar','PLN-01')`, [P]), /NEGADO:LIMITE/);
  await rpc(U.enf, `select public.ia_reservar($1,'explicar','PLN-01')`, [P]); // o limite é por pessoa
  assert.ok(!JSON.stringify((await db.query(`select * from public.ia_usos`)).rows).match(/texto|resposta/i), 'nenhum conteúdo é guardado');
});

test('SQL 12. lembretes: cada pessoa liga e desliga o seu; só o papel de serviço lê e-mails e registra; no máximo um envio por dia; sem conteúdo', async () => {
  const rpc = (uid, q, par = []) => como(uid, async () => (await db.query(q, par)).rows);
  assert.equal((await rpc(U.odo, `select public.lembretes_minha_pref($1) as v`, [P]))[0].v, true, 'padrão: ligado');
  await assert.rejects(rpc('00000000-0000-4000-8000-0000000000a3', `select public.lembretes_minha_pref($1)`, [P]), /sem designação/);
  await rpc(U.odo, `select public.lembretes_definir($1, false)`, [P]);
  assert.equal((await rpc(U.odo, `select public.lembretes_minha_pref($1) as v`, [P]))[0].v, false);
  assert.equal((await rpc(U.enf, `select public.lembretes_minha_pref($1) as v`, [P]))[0].v, true, 'a preferência é de cada um');
  await assert.rejects(rpc(U.odo, `select * from public.lembretes_pref`), /permission denied/); await assert.rejects(rpc(U.odo, `select * from public.lembretes_log`), /permission denied/);
  for (const q of [`select * from public.lembretes_destinatarios('${P}')`, `select public.lembretes_reservar('${P}', '${U.odo}', 'dia')`, `select public.lembretes_concluir(1, 1, true, null)`]) {
    await assert.rejects(rpc(U.odo, q), /permission denied/, 'authenticated não executa: ' + q.slice(0, 40));
    await assert.rejects(db.exec(`set role anon; ${q}`).finally(() => db.exec('reset role')), /permission denied/, 'anon não executa');
  }
  const dest = (await db.query(`select * from public.lembretes_destinatarios($1)`, [P])).rows.map(r => r.perfil_id);
  assert.ok(!dest.includes('coord_odo') && dest.includes('coord_enf'), 'quem desligou não recebe; quem não mexeu recebe');
  await rpc(U.odo, `select public.lembretes_definir($1, true)`, [P]);
  assert.ok((await db.query(`select * from public.lembretes_destinatarios($1)`, [P])).rows.map(r => r.perfil_id).includes('coord_odo'));
  await assert.rejects(db.query(`select public.lembretes_dados($1, 'historico')`, [P]), /Coleção não permitida/);
  await assert.rejects(rpc(U.odo, `select public.lembretes_dados($1, 'cartoes')`, [P]), /permission denied/);
  const id = (await db.query(`select public.lembretes_reservar($1, $2, 'dia') as id`, [P, U.odo])).rows[0].id;
  assert.ok(id, 'primeira reserva do dia'); assert.equal((await db.query(`select public.lembretes_reservar($1, $2, 'dia') as id`, [P, U.odo])).rows[0].id, null, 'segunda no mesmo dia é recusada');
  assert.ok((await db.query(`select public.lembretes_reservar($1, $2, 'semana') as id`, [P, U.odo])).rows[0].id, 'tipo diferente é outro envio');
  await db.query(`select public.lembretes_concluir($1, 2, false, $2)`, [id, 'ErroBrevo 401 ' + 'x'.repeat(500)]);
  const l = (await db.query(`select itens, ok, length(erro) as n from public.lembretes_log where id=$1`, [id])).rows[0]; assert.deepEqual({ ...l }, { itens: 2, ok: false, n: 200 });
  assert.ok(!(await db.query(`select column_name from information_schema.columns where table_name='lembretes_log'`)).rows.some(r => /texto|html|assunto|corpo|email/i.test(r.column_name)), 'o registro não guarda o conteúdo nem o e-mail');
});

test('SQL 13. avisos por movimentação: cada ato enfileira para as pessoas certas, nunca para quem agiu; texto some após o envio; fila fechada', async () => {
  const CARD = { id: 'AV-1', titulo: 'Cartão de aviso', fase: 'execucao', executor: 'coord_odo', aprovador: 'dir_acad', informados: ['pi'], consultados: [], comentarios: [], decisoes: [], evidencias: [], bloqueio: null, cursos: ['odo'] };
  await db.exec('delete from public.avisos_fila');
  await lote(U.admin, [op('cartoes', CARD, 0, 'criação')]);
  assert.equal((await db.query('select count(*)::int n from public.avisos_fila')).rows[0].n, 0, 'criar cartão não avisa ninguém (cargas em massa não inundam)');
  const fila = async () => (await db.query('select tipo, ator, destinos, dados from public.avisos_fila order by id')).rows;
  const dest = e => e.destinos.map(d => `${d.perfil}:${d.papel}`).sort();

  await mover(U.odo, 'AV-1', 'validacao');
  let f = await fila(); assert.deepEqual(f.map(e => e.tipo), ['envio']); assert.deepEqual(dest(f[0]), ['dir_acad:aprovador']); assert.equal(f[0].ator, 'coord_odo'); assert.equal(f[0].dados.titulo, 'Cartão de aviso');

  let c = await ler(U.acad, 'cartoes', 'AV-1');
  await lote(U.acad, [op('cartoes', { ...c.dados, fase: 'execucao', decisoes: [{ tipo: 'devolução', texto: 'Falta o anexo', quem: 'dir_acad', quando: '2026-12-09T10:00:00Z' }] }, c.versao, 'devolução')]);
  f = await fila(); assert.equal(f.at(-1).tipo, 'devolucao'); assert.deepEqual(dest(f.at(-1)), ['coord_odo:executor']); assert.equal(f.at(-1).dados.texto, 'Falta o anexo');

  c = await ler(U.odo, 'cartoes', 'AV-1');
  await lote(U.odo, [op('cartoes', { ...c.dados, comentarios: [{ texto: 'Anexei o relatório', quem: 'coord_odo', quando: '2026-12-09T11:00:00Z' }] }, c.versao, 'comentário')]);
  f = await fila(); assert.equal(f.at(-1).tipo, 'comentario'); assert.deepEqual(dest(f.at(-1)), ['dir_acad:aprovador', 'pi:informado']); assert.equal(f.at(-1).dados.texto, 'Anexei o relatório');

  c = await ler(U.odo, 'cartoes', 'AV-1');
  await lote(U.odo, [op('cartoes', { ...c.dados, bloqueio: { motivo: 'Aguardando a Secretaria' } }, c.versao, 'bloqueio')]);
  f = await fila(); assert.equal(f.at(-1).tipo, 'bloqueio'); assert.deepEqual(dest(f.at(-1)), ['dir_acad:aprovador']);

  const antes = f.length; c = await ler(U.acad, 'cartoes', 'AV-1');
  await lote(U.acad, [op('cartoes', { ...c.dados, prazoInterno: '2026-12-30' }, c.versao, 'prazo')]);
  assert.equal((await fila()).length, antes, 'mudança que não é movimentação não avisa');

  // evidência: o envio é resolvido na hora de enviar (validadores ativos, ou ninguém se há cartão já em validação)
  await lote(U.odo, [op('evidencias', { id: 'EV-AV1', titulo: 'Segredo do título', classificacao: 'restrito', responsavel: 'coord_odo', situacao: 'enviada', indicadores: [], cursos: ['odo'] }, 0, 'envio de evidência')]);
  await db.exec(`update public.avisos_fila set criado_em = now() - interval '5 minutes'`);
  const pend = (await db.query('select * from public.avisos_pendentes(100)')).rows;
  const env = pend.find(e => e.tipo === 'evidencia_enviada'); assert.deepEqual(env.destinos.map(d => d.perfil), ['dir_acad']); assert.ok(!JSON.stringify(env).includes('Segredo do título'), 'o título da evidência não vai para a fila');
  const ev = await ler(U.acad, 'evidencias', 'EV-AV1');
  await lote(U.acad, [op('evidencias', { ...ev.dados, situacao: 'devolvida', parecer: { texto: 'Faltou a assinatura', por: 'dir_acad', em: '2026-12-09' } }, ev.versao, 'devolver')]);
  f = await fila(); assert.equal(f.at(-1).tipo, 'evidencia_devolvida'); assert.deepEqual(dest(f.at(-1)), ['coord_odo:responsavel']); assert.equal(f.at(-1).dados.texto, undefined, 'evidência restrita: parecer fora do e-mail'); assert.equal(f.at(-1).dados.sem_texto, true);

  // envio: o texto digitado é apagado; falha repetida desiste na terceira tentativa
  const id = pend.find(e => e.tipo === 'comentario').id;
  await db.query('select public.avisos_concluir($1, true, null)', [id]);
  const r = (await db.query('select enviado_em, ok, dados from public.avisos_fila where id = $1', [id])).rows[0]; assert.ok(r.enviado_em); assert.equal(r.ok, true); assert.equal(r.dados.texto, undefined); assert.equal(r.dados.titulo, 'Cartão de aviso');
  for (let i = 0; i < 3; i++) await db.query(`select public.avisos_concluir($1, false, 'ErroBrevo 500')`, [pend.find(e => e.tipo === 'bloqueio').id]);
  assert.ok(!(await db.query('select * from public.avisos_pendentes(100)')).rows.some(e => e.tipo === 'bloqueio'), 'três falhas e a fila desiste');

  for (const q of ['select * from public.avisos_fila', 'select * from public.avisos_pendentes(10)', 'select public.avisos_concluir(1, true, null)']) await assert.rejects(como(U.odo, () => db.query(q)), /permission denied/);
  assert.equal((await db.query(`select has_function_privilege('service_role', 'public.avisos_pendentes(integer)', 'execute') as p`)).rows[0].p, true);
});

test('SQL 14. 0008: a função coord_acad é extinta nos dados já gravados, sem avisos e sem mexer no texto antigo; idempotente', async () => {
  const velho = (id, o) => ({ id, titulo: id, fase: 'execucao', executor: 'x', aprovador: 'y', consultados: [], informados: [], comentarios: [{ texto: 'coord_acad', quem: 'coord_acad' }], decisoes: [], evidencias: [], bloqueio: null, ...o });
  await db.exec('delete from public.avisos_fila');
  const ins = (col, id, dados) => db.query(`insert into public.registros (projeto, col, id, dados) values ($1, $2, $3, $4::jsonb)`, [P, col, id, JSON.stringify(dados)]);
  await ins('cartoes', 'OLD-1', velho('OLD-1', { executor: 'coord_acad', aprovador: 'dir_acad', consultados: ['coord_acad', 'cpa'], informados: ['pi', 'coord_acad'] }));
  await ins('cartoes', 'OLD-2', velho('OLD-2', { executor: 'cpa', aprovador: 'coord_acad', informados: ['coord_acad', 'pi'] }));
  await ins('cartoes', 'OLD-3', velho('OLD-3', { executor: 'cpa', aprovador: 'dir_geral' }));
  await ins('metas', 'M-OLD', { id: 'M-OLD', responsavel: 'coord_acad' }); await ins('perfis', 'coord_acad', { id: 'coord_acad', cargo: 'Coordenação Acadêmica' });
  await db.exec(sql('0008_extingue_coord_acad.sql'));
  const g = async id => (await db.query(`select dados, versao from public.registros where col='cartoes' and id=$1`, [id])).rows[0];
  const a = (await g('OLD-1')).dados, b = (await g('OLD-2')).dados, c = await g('OLD-3');
  assert.deepEqual([a.executor, a.aprovador, a.consultados, a.informados], ['dir_acad', 'dir_geral', ['cpa'], ['pi']], 'executor e aprovador distintos; sem repetir');
  assert.deepEqual([b.executor, b.aprovador, b.informados], ['cpa', 'dir_acad', ['pi']]);
  assert.equal(c.versao, 1, 'cartão sem coord_acad não é tocado'); assert.equal(a.comentarios[0].quem, 'coord_acad', 'texto antigo preservado');
  assert.equal((await db.query(`select dados->>'responsavel' r from public.registros where col='metas' and id='M-OLD'`)).rows[0].r, 'dir_acad');
  assert.equal((await db.query(`select count(*)::int n from public.registros where col='perfis' and id='coord_acad'`)).rows[0].n, 0);
  assert.equal((await db.query('select count(*)::int n from public.avisos_fila')).rows[0].n, 0, 'a migração não gera avisos');
  assert.equal((await db.query(`select tgenabled from pg_trigger where tgname='registros_avisos'`)).rows[0].tgenabled, 'O', 'gatilho religado');
  assert.equal((await db.query(`select count(*)::int n from public.historico where acao='cargo extinto'`)).rows[0].n, 2);
  const v = (await g('OLD-1')).versao; await db.exec(sql('0008_extingue_coord_acad.sql')); assert.equal((await g('OLD-1')).versao, v, 'segunda execução não muda nada');
});

test('SQL 15. 0009: o cargo Direção de Operações nasce como validador de escopo total e a migração é idempotente', async () => {
  await db.exec(sql('0009_dir_operacoes.sql')); await db.exec(sql('0009_dir_operacoes.sql'));
  const r = (await db.query(`select dados, versao from public.registros where col='perfis' and id='dir_op'`)).rows;
  assert.equal(r.length, 1); assert.deepEqual([r[0].dados.papel, r[0].dados.cursos, r[0].dados.cargo, r[0].versao], ['validador', ['*'], 'Direção de Operações', 1]);
});

test('SQL 16. 0010: todo aprovador passa a ser a Direção Acadêmica, menos nos cartões que ela mesma executa; idempotente; sem avisos', async () => {
  const mk = (id, o) => ({ id, titulo: id, fase: 'fazer', executor: 'cpa', aprovador: 'pi', consultados: ['dir_acad', 'juridico'], informados: ['dir_acad'], comentarios: [], decisoes: [], evidencias: [], bloqueio: null, ...o });
  await db.exec('delete from public.avisos_fila');
  for (const o of [mk('AP-1', {}), mk('AP-2', { executor: 'dir_acad', aprovador: 'dir_geral' }), mk('AP-3', { aprovador: 'dir_acad' })]) await db.query(`insert into public.registros (projeto, col, id, dados) values ($1, 'cartoes', $2, $3::jsonb)`, [P, o.id, JSON.stringify(o)]);
  await db.exec(sql('0010_aprovacao_na_dir_acad.sql'));
  const g = async id => (await db.query(`select dados, versao from public.registros where col='cartoes' and id=$1`, [id])).rows[0];
  const a = await g('AP-1'); assert.deepEqual([a.dados.aprovador, a.dados.consultados, a.dados.informados, a.versao], ['dir_acad', ['juridico'], [], 2]);
  assert.equal((await g('AP-2')).dados.aprovador, 'dir_geral', 'executada pela Direção Acadêmica: segue com outro aprovador'); assert.equal((await g('AP-3')).versao, 1);
  assert.equal((await db.query('select count(*)::int n from public.avisos_fila')).rows[0].n, 0); assert.equal((await db.query(`select count(*)::int n from public.historico where acao = 'aprovador único' and alvo like 'AP-%'`)).rows[0].n, 1);
  const v = (await g('AP-1')).versao; await db.exec(sql('0010_aprovacao_na_dir_acad.sql')); assert.equal((await g('AP-1')).versao, v);
});

test('SQL 17. avisos de evidência: interna leva o parecer; 0011 passa a aprovação dos cartões da Direção Acadêmica à Direção de Operações', async () => {
  await db.exec('delete from public.avisos_fila');
  await db.query(`insert into public.registros (projeto, col, id, dados) values ($1, 'evidencias', 'EV-INT', $2::jsonb)`, [P, JSON.stringify({ id: 'EV-INT', classificacao: 'interno', responsavel: 'coord_odo', situacao: 'enviada' })]);
  await db.exec('delete from public.avisos_fila');
  await db.query(`update public.registros set dados = dados || '{"situacao":"devolvida","parecer":{"texto":"Ajustar a data"}}'::jsonb, versao = versao + 1 where col='evidencias' and id='EV-INT'`);
  const f = (await db.query('select tipo, dados from public.avisos_fila')).rows; assert.equal(f.length, 1); assert.equal(f[0].dados.texto, 'Ajustar a data'); assert.equal(f[0].dados.sem_texto, undefined);
  await db.query(`insert into public.registros (projeto, col, id, dados) values ($1, 'cartoes', 'OP-1', $2::jsonb), ($1, 'cartoes', 'OP-2', $3::jsonb)`, [P, JSON.stringify({ id: 'OP-1', executor: 'dir_acad', aprovador: 'dir_geral' }), JSON.stringify({ id: 'OP-2', executor: 'cpa', aprovador: 'dir_acad' })]);
  await db.exec('delete from public.avisos_fila'); await db.exec(sql('0011_aprovador_operacoes.sql')); await db.exec(sql('0011_aprovador_operacoes.sql'));
  const g = async id => (await db.query(`select dados->>'aprovador' a, versao from public.registros where col='cartoes' and id=$1`, [id])).rows[0];
  assert.deepEqual(await g('OP-1'), { a: 'dir_op', versao: 2 }); assert.deepEqual(await g('OP-2'), { a: 'dir_acad', versao: 1 }); assert.equal((await db.query('select count(*)::int n from public.avisos_fila')).rows[0].n, 0);
});

test('SQL 18. 0012: a Equipe de educação digital passa a Equipe multidisciplinar, só no nome, e a migração é idempotente', async () => {
  await db.query(`insert into public.registros (projeto, col, id, dados) values ($1, 'perfis', 'ead-velho', '{"id":"ead","cargo":"Equipe de educação digital"}'::jsonb) on conflict do nothing`, [P]);
  await db.query(`delete from public.registros where col='perfis' and id='ead-velho'`); await db.query(`update public.registros set dados = dados || '{"cargo":"Equipe de educação digital"}'::jsonb where col='perfis' and id='ead'`);
  await db.exec(sql('0012_equipe_multidisciplinar.sql')); await db.exec(sql('0012_equipe_multidisciplinar.sql'));
  const r = (await db.query(`select dados, versao from public.registros where col='perfis' and id='ead'`)).rows[0];
  assert.deepEqual([r.dados.cargo, r.dados.papel], ['Equipe multidisciplinar', 'executor']);
});

test('SQL 19. 0013: "A planejar" vira "A fazer" e consultados se unem a informados; idempotente e sem gerar aviso', async () => {
  await db.query(`insert into public.registros (projeto, col, id, dados) values ($1, 'cartoes', 'ZZ-013', '{"id":"ZZ-013","fase":"planejar","executor":"pi","aprovador":"dir_acad","consultados":["cpa","dir_acad"],"informados":["juridico","cpa"]}'::jsonb)`, [P]);
  const fila = async () => (await db.query(`select count(*)::int n from public.avisos_fila`)).rows[0].n, antes = await fila();
  await db.exec(sql('0013_etapas_e_acompanhantes.sql'));
  const ver = (await db.query(`select versao from public.registros where col='cartoes' and id='ZZ-013'`)).rows[0].versao;
  await db.exec(sql('0013_etapas_e_acompanhantes.sql'));
  const r = (await db.query(`select dados, versao from public.registros where col='cartoes' and id='ZZ-013'`)).rows[0];
  assert.deepEqual([r.dados.fase, r.dados.consultados, r.dados.informados], ['fazer', [], ['cpa', 'juridico']]);
  assert.equal(r.versao, ver, 'a segunda execução não muda nada');
  assert.equal(await fila(), antes, 'a migração não gera aviso por e-mail');
  const sobra = (await db.query(`select count(*)::int n from public.registros where col='cartoes' and (dados->>'fase' = 'planejar' or jsonb_array_length(coalesce(dados->'consultados','[]'::jsonb)) > 0)`)).rows[0].n;
  assert.equal(sobra, 0);
});

test('SQL 20. 0014: contador de uso das telas só conta (sem quem), ignora nome inválido e o resumo é de quem gere', async () => {
  const rpc = (uid, q, par = []) => como(uid, async () => (await db.query(q, par)).rows);
  await db.exec(sql('0014_uso_das_telas.sql')); await db.exec(sql('0014_uso_das_telas.sql')); // idempotente
  for (const t of ['hoje', 'hoje', 'kanban', 'Hoje!', 'x', 'umnomemuitomuitolongoparaser']) await rpc(U.odo, `select public.uso_registrar($1, $2)`, [P, t]);
  await rpc('00000000-0000-4000-8000-0000000000a3', `select public.uso_registrar($1, 'hoje')`, [P]); // sem designação: ignora
  const r = await rpc(U.acad, `select * from public.uso_resumo($1, 14)`, [P]);
  assert.deepEqual(r.map(x => [x.r_tela, Number(x.r_aberturas), x.r_papeis]), [['hoje', 2, 'executor'], ['kanban', 1, 'executor']]);
  await assert.rejects(rpc(U.odo, `select * from public.uso_resumo($1, 14)`, [P]), /só do administrador e do gestor/);
  await assert.rejects(como(U.odo, () => db.query('select * from public.uso_telas')), /permission denied/);
  const cols = (await db.query(`select column_name from information_schema.columns where table_name = 'uso_telas' order by 1`)).rows.map(x => x.column_name);
  assert.deepEqual(cols, ['aberturas', 'dia', 'papel', 'projeto', 'tela'], 'nenhuma coluna identifica a pessoa');
});

test('SQL 21. 0015: ações de parecer da IA só para quem avalia; as antigas seguem valendo', async () => {
  const rpc = (uid, q, par = []) => como(uid, async () => (await db.query(q, par)).rows);
  await db.exec(sql('0015_ia_avaliador.sql')); await db.exec(sql('0015_ia_avaliador.sql')); // idempotente
  await db.exec('delete from public.ia_usos'); // testes anteriores já gastaram o limite diário
  for (const a of ['parecer_aceitar', 'parecer_devolver', 'parecer_aprovar', 'parecer_ajustes']) assert.ok((await rpc(U.acad, `select public.ia_reservar($1, $2, 'EV-1') as id`, [P, a]))[0].id, a + ' para gestor');
  await assert.rejects(rpc(U.odo, `select public.ia_reservar($1, 'parecer_aceitar', 'EV-1')`, [P]), /Só quem avalia/);
  await assert.rejects(rpc(U.leitor, `select public.ia_reservar($1, 'parecer_aceitar', 'EV-1')`, [P]), /leitura/);
  await assert.rejects(rpc(U.admin, `select public.ia_reservar($1, 'conferir', 'EV-1')`, [P]), /Ação inválida/);
  assert.ok((await rpc(U.odo, `select public.ia_reservar($1, 'explicar', 'PLN-05') as id`, [P]))[0].id, 'executor segue usando explicar');
  assert.ok((await rpc(U.admin, `select public.ia_reservar($1, 'parecer_aceitar', 'EV-1') as id`, [P]))[0].id, 'administrador avalia');
});

test('SQL 22. 0016 (auditoria): evidência alheia, segregação em dois passos, anexo, senha provisória e privilégios', async () => {
  const rpc = (uid, q, par = []) => como(uid, async () => (await db.query(q, par)).rows);
  await db.exec(sql('0016_auditoria_seguranca.sql')); await db.exec(sql('0016_auditoria_seguranca.sql')); // idempotente
  const VAL = '00000000-0000-4000-8000-0000000000a9';
  await db.exec(`insert into auth.users (id, email) values ('${VAL}', 'val@teste.invalid'); insert into public.membros (projeto, user_id, perfil_id, papel, cursos) values ('${P}', '${VAL}', 'validador_x', 'validador', '{*}')`);
  // (1) executor não vincula ao seu cartão a evidência restrita de outra pessoa (EV-0001 é da odontologia)
  const cEnf = (await db.query(`select dados from public.registros where col='cartoes' and dados->>'executor'='coord_enf' limit 1`)).rows[0].dados;
  const vEnf = (await ler(U.enf, 'cartoes', cEnf.id)).versao;
  await assert.rejects(lote(U.enf, [op('cartoes', { ...cEnf, evidencias: [...(cEnf.evidencias || []), 'EV-0001'] }, vEnf)]), /evidência sua ou de acesso interno/);
  const propria = { id: 'EV-ENF-22', titulo: 'Própria', classificacao: 'restrito', responsavel: 'coord_enf', situacao: 'enviada', cursos: ['enf'] };
  await lote(U.enf, [op('evidencias', propria, 0), op('cartoes', { ...cEnf, evidencias: [...(cEnf.evidencias || []), 'EV-ENF-22'] }, vEnf)]);
  // (2) quem não lê a evidência não a sobrescreve; ninguém além do gestor troca o responsável
  const sig = { id: 'EV-SIG-22', titulo: 'Sigilosa', classificacao: 'sigiloso', responsavel: 'coord_odo', autorizados: [], situacao: 'enviada', cursos: ['odo'] };
  await lote(U.odo, [op('evidencias', sig, 0)]);
  await assert.rejects(lote(VAL, [op('evidencias', { ...sig, situacao: 'aceita' }, 1)]), /não tem acesso a esta evidência/);
  const rest = (await ler(U.odo, 'evidencias', 'EV-0001'));
  await assert.rejects(lote(U.odo, [op('evidencias', { ...rest.dados, responsavel: 'coord_enf' }, rest.versao)]), /muda o responsável/);
  // (3) segregação: em "Em validação" ninguém muda critico/executor/aprovador, nem o administrador
  const alvo = (await db.query(`select dados from public.registros where col='cartoes' and dados->>'fase'='fazer' limit 1`)).rows[0].dados;
  let v = (await ler(U.admin, 'cartoes', alvo.id)).versao;
  await lote(U.admin, [op('cartoes', { ...alvo, fase: 'validacao' }, v)]); v++;
  await assert.rejects(lote(U.admin, [op('cartoes', { ...alvo, fase: 'validacao', critico: !alvo.critico }, v)]), /não é alterado/);
  await assert.rejects(lote(U.admin, [op('cartoes', { ...alvo, fase: 'validacao', executor: 'admin_inst' }, v)]), /não é alterado/);
  await lote(U.admin, [op('cartoes', { ...alvo, fase: 'fazer' }, v)]);
  // (4) anexo: só em pasta nova, sua, ou de gestor/admin; sem arquivo no caminho não vale
  const env = (uid, nome) => rpc(uid, `select app.pode_enviar_anexo($1) ok`, [nome]).then(r => r[0].ok);
  assert.equal(await env(U.enf, `${P}/EV-0001/a.pdf`), false, 'pasta de evidência alheia');
  assert.equal(await env(U.odo, `${P}/EV-0001/a.pdf`), true);
  assert.equal(await env(U.enf, `${P}/EV-NOVA-9/a.pdf`), true, 'evidência ainda não registrada');
  assert.equal(await env(U.acad, `${P}/EV-0001/a.pdf`), true, 'gestor');
  assert.equal(await env(U.leitor, `${P}/EV-NOVA-9/a.pdf`), false);
  assert.equal(await env(U.odo, `${P}/EV-0001`), false);
  // (5) contador só aceita telas conhecidas
  await db.exec('delete from public.uso_telas');
  for (const t of ['hoje', 'qualquercoisa', 'abc']) await rpc(U.odo, `select public.uso_registrar($1, $2)`, [P, t]);
  assert.equal((await db.query('select count(*)::int n from public.uso_telas')).rows[0].n, 1);
  // (6) senha provisória é do servidor: sem acesso até trocar a senha de verdade
  await rpc(U.admin, `select public.redefinir_senha($1,'enf@teste.invalid','provisoria22')`, [P]);
  assert.equal((await rpc(U.enf, `select public.senha_provisoria_pendente() p`))[0].p, true);
  await assert.rejects(lote(U.enf, [op('cartoes', { ...cEnf }, 1)]), /sem designação/);
  await assert.rejects(rpc(U.enf, `select public.senha_provisoria_concluir()`), /Troque a senha/);
  await assert.rejects(como(U.enf, () => db.query('select * from public.senha_provisoria')), /permission denied/);
  await db.exec(`update auth.users set encrypted_password = 'hash:novasenha' where email = 'enf@teste.invalid'`);
  await rpc(U.enf, `select public.senha_provisoria_concluir()`);
  assert.equal((await rpc(U.enf, `select public.senha_provisoria_pendente() p`))[0].p, false);
  assert.ok((await ler(U.enf, 'cartoes', cEnf.id)), 'volta a ler depois de trocar');
  // (7) funções internas fechadas para anon
  assert.equal((await db.query(`select has_function_privilege('anon', 'app.eu(text)', 'execute') a, has_function_privilege('authenticated', 'app.eu(text)', 'execute') b`)).rows[0].a, false);
  assert.equal((await db.query(`select has_function_privilege('authenticated', 'app.eu(text)', 'execute') b`)).rows[0].b, true);
});

test('SQL 23. 0017: toda aprovação vai para a Direção Acadêmica, sem aviso, com histórico; idempotente', async () => {
  await db.exec(`insert into public.registros (projeto, col, id, dados) values ('${P}', 'cartoes', 'OP-3', '{"id":"OP-3","executor":"dir_acad","aprovador":"dir_op","fase":"fazer"}'::jsonb), ('${P}', 'cartoes', 'OP-4', '{"id":"OP-4","executor":"nupeex","aprovador":"dir_op","fase":"fazer"}'::jsonb)`);
  await db.exec('delete from public.avisos_fila'); await db.exec(sql('0017_aprovacao_so_dir_acad.sql')); await db.exec(sql('0017_aprovacao_so_dir_acad.sql'));
  const r = (await db.query(`select id, dados->>'aprovador' a, versao from public.registros where col='cartoes' and id in ('OP-3','OP-4') order by id`)).rows;
  assert.deepEqual(r.map(x => [x.id, x.a, x.versao]), [['OP-3', 'dir_acad', 2], ['OP-4', 'dir_acad', 2]], 'ajustou uma vez só');
  assert.equal((await db.query(`select count(*)::int n from public.registros where col='cartoes' and dados->>'aprovador' is distinct from 'dir_acad'`)).rows[0].n, 0);
  assert.equal((await db.query('select count(*)::int n from public.avisos_fila')).rows[0].n, 0, 'sem avisos');
  assert.equal((await db.query(`select count(*)::int n from public.historico where acao='aprovador designado' and detalhe like '%dir_acad (toda aprovação%'`)).rows[0].n >= 2, true);
});

test('SQL 24. 0018: aceita enfileira; sigilosa não copia; ordem por indicador sem repetir; caminho alheio é ignorado; idempotente; só o serviço usa', async () => {
  await db.exec(sql('0018_drive.sql')); await db.exec(sql('0018_drive.sql')); // idempotente
  const ins = (id, dados) => db.query(`insert into public.registros (projeto, col, id, dados) values ($1, 'evidencias', $2, $3::jsonb)`, [P, id, JSON.stringify(dados)]);
  const anx = (id, n) => ({ nome: n, caminho: `${P}/${id}/${n}` });
  const fila = async () => (await db.query('select id, evidencia_id from public.drive_fila order by id')).rows;
  await db.exec('delete from public.drive_fila; delete from public.drive_arquivos');

  await ins('D-1', { titulo: 'Relato Institucional', classificacao: 'restrito', situacao: 'enviada', indicadores: ['1.1', '1.2'], anexos: [anx('D-1', 'relato.pdf')], parecer: { em: '2026-12-09' } });
  assert.equal((await fila()).length, 0, 'enviada não vai para o Drive');
  await db.query(`update public.registros set dados = jsonb_set(dados, '{situacao}', '"aceita"') where col='evidencias' and id='D-1'`);
  let f = await fila(); assert.equal(f.length, 1);
  await db.query(`update public.registros set dados = jsonb_set(dados, '{titulo}', '"Relato Institucional 2"') where col='evidencias' and id='D-1'`);
  assert.equal((await fila()).length, 1, 'mexer numa evidência já aceita não enfileira de novo');

  const plano = async id => (await db.query('select public.drive_planejar($1) as p', [id])).rows[0].p;
  let p = await plano(f[0].id);
  assert.equal(p.motivo, null); assert.equal(p.itens.length, 2, 'um anexo × dois indicadores');
  assert.deepEqual(p.itens.map(i => [i.indicador, i.ordem, i.data]), [['1.1', 1, '2026-12-09'], ['1.2', 1, '2026-12-09']]);
  assert.deepEqual((await plano(f[0].id)).itens.map(i => i.ordem), [1, 1], 'planejar de novo não gera outra ordem');

  // segunda evidência no mesmo indicador recebe a ordem seguinte
  await ins('D-2', { titulo: 'Ata', classificacao: 'interno', situacao: 'aceita', indicadores: ['1.1'], anexos: [anx('D-2', 'ata.docx'), anx('D-2', 'lista.xlsx')] });
  f = await fila(); assert.equal(f.length, 2);
  p = await plano(f[1].id); assert.deepEqual(p.itens.map(i => [i.indicador, i.ordem]), [['1.1', 2], ['1.1', 3]]);

  // marcar como copiado tira da lista de pendências do plano
  await db.query('select public.drive_arquivo_concluir($1, $2, $3, null)', [p.itens[0].arq, 'drive-xyz', 'IND-1.01_02_Ata_2026-12-09.docx']);
  assert.equal((await plano(f[1].id)).itens.length, 1);
  assert.deepEqual((await db.query(`select * from public.drive_contagem('${P}')`)).rows, [{ indicador: '1.1', arquivos: 1 }]);

  // regras de exclusão
  await ins('D-3', { titulo: 'Sigilosa', classificacao: 'sigiloso', situacao: 'aceita', indicadores: ['1.1'], anexos: [anx('D-3', 'x.pdf')] });
  await ins('D-4', { titulo: 'Sem indicador', classificacao: 'restrito', situacao: 'aceita', indicadores: [], anexos: [anx('D-4', 'x.pdf')] });
  await ins('D-5', { titulo: 'Só link', classificacao: 'restrito', situacao: 'aceita', indicadores: ['2.1'], referencia: 'https://exemplo.invalid', anexos: [] });
  await ins('D-6', { titulo: 'Caminho alheio', classificacao: 'restrito', situacao: 'aceita', indicadores: ['2.1'], anexos: [{ nome: 'x.pdf', caminho: `${P}/D-1/relato.pdf` }, { nome: 'y.pdf', caminho: `${P}/D-6/../D-1/relato.pdf` }] });
  await ins('D-7', { titulo: 'Indicador inválido', classificacao: 'restrito', situacao: 'aceita', indicadores: ['9.9', "1.1'; drop table x;--"], anexos: [anx('D-7', 'x.pdf')] });
  const motivo = async id => (await plano((await fila()).find(x => x.evidencia_id === id).id)).motivo;
  assert.equal(await motivo('D-3'), 'sigilosa_nao_copia');
  assert.equal(await motivo('D-4'), 'sem_indicador');
  assert.equal(await motivo('D-5'), 'sem_arquivo');
  assert.equal(await motivo('D-6'), 'sem_arquivo', 'caminho de outra evidência e caminho com ".." não entram');
  assert.equal(await motivo('D-7'), 'sem_indicador');
  assert.equal((await db.query(`select count(*)::int n from public.drive_arquivos where evidencia_id in ('D-3','D-4','D-5','D-6','D-7')`)).rows[0].n, 0, 'nada foi reservado');

  // concluir a fila e privilégios
  const id1 = f[0].id; await db.query('select public.drive_fila_concluir($1, true, null)', [id1]);
  assert.ok(!(await db.query('select * from public.drive_pendentes(50)')).rows.some(x => x.id === id1), 'concluído sai da fila');
  for (let i = 0; i < 3; i++) await db.query('select public.drive_fila_concluir($1, false, $2)', [f[1].id, 'ErroDrive 500']);
  assert.ok(!(await db.query('select * from public.drive_pendentes(50)')).rows.some(x => x.id === f[1].id), 'três falhas e desiste');
  for (const q of ['select * from public.drive_fila', 'select * from public.drive_arquivos', 'select * from public.drive_pendentes(10)', 'select public.drive_planejar(1)', `select * from public.drive_contagem('${P}')`, 'select public.drive_fila_concluir(1, true, null)'])
    await assert.rejects(como(U.odo, () => db.query(q)), /permission denied/);
  assert.equal((await db.query(`select has_function_privilege('service_role', 'public.drive_planejar(bigint)', 'execute') as p, has_function_privilege('anon', 'public.drive_planejar(bigint)', 'execute') as a`)).rows[0].p, true);
});

test('SQL 25. 0019: selo só de evidência aceita, não sigilosa, por quem valida e não é o responsável; imutável; conferência pública mínima; idempotente', async () => {
  await db.exec(sql('0019_selos.sql')); await db.exec(sql('0019_selos.sql')); // idempotente
  const H1 = 'a'.repeat(63) + '1', H2 = 'b'.repeat(64);
  const ins = (id, dados) => db.query(`insert into public.registros (projeto, col, id, dados) values ($1, 'evidencias', $2, $3::jsonb)`, [P, id, JSON.stringify(dados)]);
  const anx = (id, n) => ({ nome: n, caminho: `${P}/${id}/${n}` });
  const selar = (uid, id, selos) => como(uid, () => db.query('select public.selar_evidencia($1, $2, $3::jsonb) as n', [P, id, JSON.stringify(selos)]));
  await ins('S-1', { titulo: 'Relato', classificacao: 'restrito', situacao: 'aceita', responsavel: 'coord_odo', indicadores: ['1.1', '9.9'], anexos: [anx('S-1', 'relato.pdf'), anx('S-1', 'planilha.xlsx')] });

  await assert.rejects(selar(U.odo, 'S-1', [{ caminho: `${P}/S-1/relato.pdf`, nome: 'relato.pdf', sha256: H1 }]), /Só quem valida/);
  await assert.rejects(selar(U.leitor, 'S-1', []), /Só quem valida/);
  await assert.rejects(selar(U.fora, 'S-1', []), /NEGADO|Só quem valida|não é membro/);

  // caminho de outra evidência, caminho com "..", anexo que não existe e hash inválido são ignorados; entra só o certo
  const ruins = [{ caminho: `${P}/S-2/relato.pdf`, sha256: H2 }, { caminho: `${P}/S-1/../S-2/x.pdf`, sha256: H2 }, { caminho: `${P}/S-1/nao-existe.pdf`, sha256: H2 }, { caminho: `${P}/S-1/planilha.xlsx`, sha256: 'xyz' }];
  assert.equal((await selar(U.acad, 'S-1', [...ruins, { caminho: `${P}/S-1/relato.pdf`, nome: 'relato.pdf', sha256: H1.toUpperCase() }])).rows[0].n, 1);
  assert.equal((await selar(U.acad, 'S-1', [{ caminho: `${P}/S-1/relato.pdf`, nome: 'relato.pdf', sha256: H2 }])).rows[0].n, 0, 'selo não se troca: o primeiro vale');
  assert.equal((await db.query('select count(*)::int n, min(sha256) h, min(perfil_id) p from public.selos')).rows[0].h, H1, 'o hash foi guardado em minúsculas');

  // não aceita, sigilosa e o próprio responsável
  await ins('S-2', { titulo: 'Enviada', classificacao: 'restrito', situacao: 'enviada', responsavel: 'coord_odo', indicadores: ['1.1'], anexos: [anx('S-2', 'a.pdf')] });
  await ins('S-3', { titulo: 'Sigilosa', classificacao: 'sigiloso', situacao: 'aceita', responsavel: 'coord_odo', autorizados: [], indicadores: ['1.1'], anexos: [anx('S-3', 'a.pdf')] });
  await ins('S-4', { titulo: 'Da Direção', classificacao: 'restrito', situacao: 'aceita', responsavel: 'dir_acad', indicadores: ['1.1'], anexos: [anx('S-4', 'a.pdf')] });
  await assert.rejects(selar(U.acad, 'S-2', [{ caminho: `${P}/S-2/a.pdf`, sha256: H2 }]), /já aceita/);
  await assert.rejects(selar(U.acad, 'S-3', [{ caminho: `${P}/S-3/a.pdf`, sha256: H2 }]), /sigilosa/);
  await assert.rejects(selar(U.acad, 'S-4', [{ caminho: `${P}/S-4/a.pdf`, sha256: H2 }]), /Quem enviou/);
  await assert.rejects(selar(U.acad, 'S-9', []), /não encontrada/);
  assert.equal((await selar(U.admin, 'S-4', [{ caminho: `${P}/S-4/a.pdf`, nome: 'a.pdf', sha256: H2 }])).rows[0].n, 1, 'o administrador sela mesmo a evidência da Direção');

  // conferência pública: sem login, por hash completo, resposta mínima
  await db.exec(`set role anon`);
  try {
    const v = async h => (await db.query('select * from public.verificar_selo($1, $2)', [P, h])).rows;
    const r = await v(H1.toUpperCase()); assert.equal(r.length, 1);
    assert.deepEqual(Object.keys(r[0]).sort(), ['evidencia_id', 'indicadores', 'perfil_id', 'selado_em'], 'nada de título, nome ou conteúdo');
    assert.deepEqual(r[0].indicadores, ['1.1']); assert.equal(r[0].perfil_id, 'dir_acad');
    assert.equal((await v('a'.repeat(10))).length, 0, 'prefixo não serve'); assert.equal((await v('%')).length, 0); assert.equal((await v('c'.repeat(64))).length, 0);
    await assert.rejects(db.query('select * from public.selos'), /permission denied/);
    await assert.rejects(db.query('select public.selar_evidencia($1, $2, $3::jsonb)', [P, 'S-1', '[]']), /permission denied/);
  } finally { await db.exec('reset role'); }
  await assert.rejects(como(U.odo, () => db.query('select * from public.selos')), /permission denied/);
  await assert.rejects(como(U.acad, () => db.query(`update public.selos set sha256 = '${H2}'`)), /permission denied/);

  // quem lê a evidência vê os selos; quem não lê, não
  assert.equal((await como(U.acad, () => db.query('select * from public.selos_da_evidencia($1, $2)', [P, 'S-1']))).rows.length, 1);
  assert.equal((await como(U.leitor, () => db.query('select * from public.selos_da_evidencia($1, $2)', [P, 'S-1']))).rows.length, 0);
  assert.equal((await como(U.fora, () => db.query('select * from public.selos_da_evidencia($1, $2)', [P, 'S-1']))).rows.length, 0);
});

test('SQL 26. 0020: painel dos avaliadores devolve só contagens por indicador, sem sigilosas, aberto a anon; idempotente', async () => {
  await db.exec(sql('0020_painel_avaliadores.sql')); await db.exec(sql('0020_painel_avaliadores.sql')); // idempotente
  await db.exec(`delete from public.registros where col = 'evidencias'; delete from public.selos`);
  const ins = (id, dados) => db.query(`insert into public.registros (projeto, col, id, dados) values ($1, 'evidencias', $2, $3::jsonb)`, [P, id, JSON.stringify(dados)]);
  await ins('P-1', { titulo: 'Segredo de título', classificacao: 'restrito', situacao: 'aceita', indicadores: ['1.1', '2.5'], parecer: { em: '2026-12-01' }, anexos: [] });
  await ins('P-2', { classificacao: 'interno', situacao: 'aceita', indicadores: ['1.1'], parecer: { em: '2026-12-09' } });
  await ins('P-3', { classificacao: 'restrito', situacao: 'enviada', indicadores: ['1.1', '3.4'] });
  await ins('P-4', { classificacao: 'sigiloso', situacao: 'aceita', indicadores: ['4.5'], parecer: { em: '2026-12-02' } });
  await ins('P-5', { classificacao: 'restrito', situacao: 'devolvida', indicadores: ['5.1'] });
  await ins('P-6', { classificacao: 'restrito', situacao: 'aceita', indicadores: ['9.9', "1.1'; drop", '2.5'], parecer: { em: 'ontem' } });
  await db.query(`insert into public.selos (projeto, evidencia_id, anexo_caminho, sha256, indicadores, perfil_id) values ($1, 'P-1', 'x', $2, '{1.1,2.5}', 'dir_acad')`, [P, 'e'.repeat(64)]);
  await db.exec('set role anon');
  try {
    const r = (await db.query('select * from public.painel_avaliadores($1) order by indicador', [P])).rows;
    assert.deepEqual(Object.keys(r[0]).sort(), ['aceitas', 'em_validacao', 'indicador', 'selos', 'ultima'], 'só contagens, nada de título nem anexo');
    const por = Object.fromEntries(r.map(x => [x.indicador, x]));
    assert.deepEqual([por['1.1'].aceitas, por['1.1'].em_validacao, por['1.1'].selos], [2, 1, 1]);
    assert.equal(por['1.1'].ultima.toISOString().slice(0, 10), '2026-12-09');
    assert.deepEqual([por['2.5'].aceitas, por['2.5'].selos], [2, 1]); assert.equal(por['2.5'].ultima.toISOString().slice(0, 10), '2026-12-01', 'data inválida não derruba a consulta');
    assert.deepEqual([por['3.4'].aceitas, por['3.4'].em_validacao], [0, 1]);
    assert.equal(por['4.5'], undefined, 'sigilosa não aparece'); assert.equal(por['9.9'], undefined, 'indicador inválido não entra');
    assert.equal(por['5.1'].aceitas + por['5.1'].em_validacao, 0, 'devolvida não conta');
    assert.equal((await db.query('select * from public.painel_avaliadores($1)', ['outro-projeto'])).rows.length, 0);
  } finally { await db.exec('reset role'); }
});

test('SQL 27. 0021: o cargo NAD passa a NAP (Núcleo de Apoio Psicopedagógico), só no nome, sem gerar aviso e idempotente', async () => {
  await db.query(`insert into public.registros (projeto, col, id, dados) values ($1, 'perfis', 'nad', '{"id":"nad","cargo":"Núcleo de Apoio ao Discente (NAD)","papel":"executor"}'::jsonb) on conflict (projeto, col, id) do update set dados = excluded.dados`, [P]);
  const fila = async () => (await db.query(`select count(*)::int n from public.avisos_fila`)).rows[0].n, antes = await fila();
  await db.exec(sql('0021_nap_nome.sql'));
  const v1 = (await db.query(`select versao from public.registros where col='perfis' and id='nad'`)).rows[0].versao;
  await db.exec(sql('0021_nap_nome.sql'));
  const r = (await db.query(`select dados, versao from public.registros where col='perfis' and id='nad'`)).rows[0];
  assert.deepEqual([r.dados.cargo, r.dados.papel], ['Núcleo de Apoio Psicopedagógico (NAP)', 'executor']);
  assert.equal(r.versao, v1, 'a segunda execução não muda nada'); assert.equal(await fila(), antes);
});
