// Testes de aceite da lógica (executar: node --test tests/). Usam SOMENTE massas fictícias,
// criadas aqui; nada deste arquivo entra na base do projeto.
import test from 'node:test';
import assert from 'node:assert/strict';

// --- ambiente mínimo de navegador para o backend local
class Mem { constructor() { this.m = new Map(); } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } }
globalThis.localStorage = new Mem(); globalThis.sessionStorage = new Mem(); globalThis.addEventListener = () => {};
delete globalThis.BroadcastChannel; // em Node o canal manteria o processo aberto; a troca entre abas é testada no navegador

const { INDICADORES_2017, VERSAO_IAIE } = await import('../data/iaie-2017.js');
const { baseInicial, CARTOES, PERFIS, CANDIDATOS_CONFERENCIA } = await import('../data/seed.js');
const { minimoPessoas, atendeFracao, analisarDocentes, contarOito, faixa41, resumoElegibilidade } = await import('../js/logic/elegibilidade.js');
const { simular, relatorioCobertura, nsaValido } = await import('../js/logic/simulacao.js');
const { validarMovimento, podeGravar, podeLerEvidencia, destinosPossiveis } = await import('../js/logic/fluxo.js');
const { Store, ErroConflito } = await import('../js/store.js');
const { BackendLocal } = await import('../js/backend-local.js');

const base = baseInicial();

// ============================================================ 1. Cobertura do catálogo
test('1. cada código do IAIE aparece uma única vez; 50 indicadores; totais por eixo', () => {
  const cods = INDICADORES_2017.map(i => i.codigo);
  assert.equal(cods.length, 50); assert.equal(new Set(cods).size, 50);
  const r = relatorioCobertura(INDICADORES_2017, base.indicadores, base.cartoes, VERSAO_IAIE);
  assert.deepEqual(Object.fromEntries(Object.entries(r.porEixo).map(([k, v]) => [k, v.encontrado])), { 1: 5, 2: 7, 3: 12, 4: 8, 5: 18 });
  assert.equal(r.integro, true);
  assert.deepEqual(r.faltantes, []); assert.deepEqual(r.duplicados, []);
  assert.deepEqual(r.semAcao, [], 'todo indicador tem ao menos uma ação'); assert.deepEqual(r.semFonte, []); assert.deepEqual(r.semAprovador, []);
  assert.deepEqual(r.nsaJustificados, [], 'nenhum NSA nasce justificado');
  assert.ok(r.nsaPendentes.length > 0, 'há aplicabilidades a confirmar listadas');
  for (const i of INDICADORES_2017) { for (const n of [1, 2, 3, 4, 5]) assert.ok(i.niveis[n]?.length > 10, `${i.codigo} nível ${n}`); assert.ok(i.acao && i.produto && i.aceite && i.responsavel && i.provaEsperada && i.pagina >= 9, i.codigo); }
});
test('1b. o relatório acusa código faltante, duplicado e indicador sem ação', () => {
  const cat = [...INDICADORES_2017.filter(i => i.codigo !== '3.7'), INDICADORES_2017[0]];
  const r = relatorioCobertura(cat, base.indicadores, base.cartoes.filter(c => !c.indicadores.includes('5.12')), VERSAO_IAIE);
  assert.deepEqual(r.faltantes, ['3.7']); assert.deepEqual(r.duplicados, ['1.1']); assert.deepEqual(r.semAcao, ['5.12']); assert.equal(r.integro, false);
});

// ============================================================ 2. Contagem dos oito
const cursoOk = (id, extra = {}) => ({ id, nome: 'Curso fictício ' + id, nivel: 'graduacao', ofertante: 'propria', codigoEmec: 'T' + id, ato: { tipo: 'reconhecimento', verificado: true }, avaliacao: { tipo: 'in_loco', conceito: 4, verificada: true }, homologado: true, ...extra });
test('2. autorizado, técnico, oferta de outra IES e segundo registro não contam; motivo individual', () => {
  const sete = Array.from({ length: 7 }, (_, i) => cursoOk('c' + i));
  const extras = [
    cursoOk('aut', { ato: { tipo: 'autorizacao', verificado: true } }),
    cursoOk('tec', { nivel: 'tecnico' }),
    cursoOk('polo', { ofertante: 'polo_outra_ies' }),
    cursoOk('dup', { mesmoCursoQue: 'c0' }),
    cursoOk('dup2', { codigoEmec: 'Tc1' }),
    cursoOk('disp', { avaliacao: { tipo: 'dispensa' } }),
    cursoOk('naohom', { homologado: false }),
    cursoOk('c2ruim', { avaliacao: { tipo: 'in_loco', conceito: 2, verificada: true } }),
  ];
  const r = contarOito([...sete, ...extras]);
  assert.equal(r.total, 7); assert.equal(r.atende, false);
  const motivo = id => r.excluidos.find(x => x.id === id).motivos.join(' ');
  assert.match(motivo('aut'), /apenas autorizado/); assert.match(motivo('tec'), /Não é graduação/); assert.match(motivo('polo'), /outra IES/);
  assert.match(motivo('dup'), /Segundo registro/); assert.match(motivo('dup2'), /Código e-MEC repetido/); assert.match(motivo('disp'), /análise expressa/);
  assert.match(motivo('naohom'), /homologação/); assert.match(motivo('c2ruim'), /não satisfatório/);
  assert.equal(r.excluidos.length, extras.length, 'todo excluído tem motivo próprio');
  // dispensa com análise expressa validada passa a contar
  const comAnalise = contarOito([...sete, cursoOk('disp', { avaliacao: { tipo: 'dispensa' }, analiseExpressa: { fundamento: 'fundamento fictício', validadaPor: 'pi' } })]);
  assert.equal(comAnalise.total, 8);
});
test('2b. o oitavo curso válido muda somente o requisito correspondente', () => {
  const sete = Array.from({ length: 7 }, (_, i) => cursoOk('c' + i)), doc = { total: 100, tempoIntegral: 20, titulados: 34, validado: true };
  const antes = { oito: contarOito(sete), doc: analisarDocentes(doc), eleg: resumoElegibilidade(base.requisitos) };
  const depois = { oito: contarOito([...sete, cursoOk('c7')]), doc: analisarDocentes(doc), eleg: resumoElegibilidade(base.requisitos) };
  assert.equal(antes.oito.atende, false); assert.equal(depois.oito.atende, true);
  assert.deepEqual(depois.doc, antes.doc); assert.deepEqual(depois.eleg, antes.eleg);
});
test('2c. base real: contador começa em zero; oito candidatos ficam separados', () => {
  const r = contarOito(base.cursos);
  assert.equal(r.total, 0); assert.equal(CANDIDATOS_CONFERENCIA.length, 8);
  assert.ok(base.cursos.every(c => c.ofertante === 'em_verificacao' && !c.homologado && !c.ato.verificado));
  assert.ok(base.requisitos.every(q => q.status === 'a_verificar'));
});

// ============================================================ 3. Frações do corpo docente
test('3. base fictícia de 100 docentes: 33/34 titulados, 20 TI, 70 meta PDI, 80 faixa 5', () => {
  const d = (tit, ti = 20) => analisarDocentes({ total: 100, tempoIntegral: ti, titulados: tit, validado: true });
  assert.equal(d(33).titulados.atende, false); assert.equal(d(33).titulados.falta, 1);
  assert.equal(d(34).titulados.atende, true); assert.equal(d(34).titulados.minimo, 34);
  assert.equal(d(34, 20).tempoIntegral.atende, true); assert.equal(d(34, 19).tempoIntegral.atende, false); assert.equal(d(34, 19).tempoIntegral.falta, 1);
  assert.equal(d(69).metaPdi70.atende, false); assert.equal(d(70).metaPdi70.atende, true);
  assert.equal(d(79).faixa41, 4); assert.equal(d(80).faixa41, 5); assert.equal(d(80).nivel5_41.atende, true); assert.equal(d(70).nivel5_41.falta, 10);
  assert.equal(faixa41(24, 100), 1); assert.equal(faixa41(25, 100), 2); assert.equal(faixa41(40, 100), 3); assert.equal(faixa41(60, 100), 4);
  // o mesmo docente pode satisfazer os dois critérios: 34 titulados e 20 TI em 100 atendem a ambos
  const ambos = d(34, 20); assert.ok(ambos.titulados.atende && ambos.tempoIntegral.atende);
});
test('3b. frações exatas, arredondamento só do mínimo e denominador zero', () => {
  assert.equal(minimoPessoas(100, 1, 3), 34); assert.equal(minimoPessoas(99, 1, 3), 33); assert.equal(minimoPessoas(101, 1, 3), 34); assert.equal(minimoPessoas(3, 1, 3), 1);
  assert.equal(minimoPessoas(100, 1, 5), 20); assert.equal(minimoPessoas(101, 1, 5), 21); assert.equal(minimoPessoas(0, 1, 3), null);
  assert.equal(atendeFracao(33, 99, 1, 3), true, '33/99 é exatamente um terço'); assert.equal(atendeFracao(33, 100, 1, 3), false);
  assert.equal(atendeFracao(0, 0, 1, 3), null); assert.equal(atendeFracao(5, 4, 1, 3), null, 'quantidade maior que o total é inválida');
  const zero = analisarDocentes({ total: 0, tempoIntegral: 0, titulados: 0 });
  assert.equal(zero.calculavel, false); assert.equal(zero.titulados.atende, null); assert.match(zero.motivos.join(' '), /Denominador zero/);
  const vazio = analisarDocentes({ total: null }); assert.equal(vazio.calculavel, false);
  const prov = analisarDocentes({ total: 100, tempoIntegral: 20, titulados: 34, validado: false });
  assert.equal(prov.validado, false); assert.match(prov.motivos.join(' '), /não validado/);
});
test('3c. a base real não contém massa de teste nem números não validados do PDI', () => {
  const d = base.config.find(c => c.id === 'docentes');
  assert.equal(d.total, null); assert.equal(d.titulados, null); assert.equal(d.validado, false);
});

// ============================================================ 4. Simulação do CI
const estadosCom = (porEixo, extra = {}) => base.indicadores.map(e => ({ ...e, aplicabilidade: { status: 'aplicavel' }, nota: porEixo[e.id.split('.')[0]], ...(extra[e.id] || {}) }));
test('4. médias 4, 5, 4, 4 e 5 produzem CI contínuo interno 4,60 na referência 2017', () => {
  const r = simular(INDICADORES_2017, estadosCom({ 1: 4, 2: 5, 3: 4, 4: 4, 5: 5 }), VERSAO_IAIE);
  assert.equal(r.completo, true); assert.equal(r.ciContinuo, 4.6); assert.equal(r.ciContinuo.toFixed(2), '4.60');
  assert.deepEqual(VERSAO_IAIE.pesos, { 1: 10, 2: 30, 3: 10, 4: 20, 5: 30 });
  assert.equal(r.faixa, null, 'sem fonte para a conversão, só o contínuo'); assert.ok(r.pendenciaFaixa);
  assert.ok(r.memoria.some(m => /4,60/.test(m)));
});
test('4b. ausência de dados: sem nota não é 1 nem NSA; CI indefinido, intervalo definido', () => {
  const vazio = simular(INDICADORES_2017, base.indicadores, VERSAO_IAIE);
  assert.equal(vazio.ciContinuo, null); assert.equal(vazio.cobertura.avaliados, 0); assert.equal(vazio.cobertura.aplicaveis, 50);
  assert.deepEqual(vazio.intervalo, { conservador: 1, otimista: 5 });
  assert.deepEqual(Object.values(vazio.eixos).map(e => e.faltam), [5, 7, 12, 8, 18]);
  const parcial = simular(INDICADORES_2017, estadosCom({ 1: 4, 2: 5, 3: 4, 4: 4, 5: 5 }, { '5.1': { nota: null } }), VERSAO_IAIE);
  assert.equal(parcial.ciContinuo, null); assert.equal(parcial.eixos[5].faltam, 1);
  assert.ok(parcial.intervalo.conservador < 4.6 && parcial.intervalo.otimista === 4.6);
});
test('4c. critérios condicionais: NSA só sai do cálculo com fundamento e validação', () => {
  const notas = { 1: 4, 2: 5, 3: 4, 4: 4, 5: 5 };
  const semValidar = simular(INDICADORES_2017, estadosCom(notas, { '3.8': { nota: null, aplicabilidade: { status: 'nsa', fundamento: 'PDI não prevê', validadoPor: null } } }), VERSAO_IAIE);
  assert.equal(semValidar.ciContinuo, null, 'NSA não validado continua contando como pendente'); assert.deepEqual(semValidar.eixos[3].nsa, []);
  const validado = simular(INDICADORES_2017, estadosCom(notas, { '3.8': { nota: null, aplicabilidade: { status: 'nsa', fundamento: 'PDI não prevê (fictício)', validadoPor: 'pi' } } }), VERSAO_IAIE);
  assert.deepEqual(validado.eixos[3].nsa, ['3.8']); assert.equal(validado.eixos[3].aplicaveis, 11); assert.equal(validado.ciContinuo, 4.6);
  const indevido = { id: '4.1', aplicabilidade: { status: 'nsa', fundamento: 'qualquer', validadoPor: 'pi' } };
  assert.equal(nsaValido(indevido, INDICADORES_2017.find(i => i.codigo === '4.1')), false, 'indicador sem condição na rubrica nunca é NSA');
  // nota diferente em indicador condicional altera a média do eixo
  const baixo = simular(INDICADORES_2017, estadosCom(notas, { '3.8': { nota: 1 } }), VERSAO_IAIE);
  assert.equal(baixo.ciContinuo, 4.58);
});
test('4d. bloqueio regulatório simultâneo com CI elevado é exibido separadamente', () => {
  const sim = simular(INDICADORES_2017, estadosCom({ 1: 5, 2: 5, 3: 5, 4: 5, 5: 5 }), VERSAO_IAIE);
  const reqs = base.requisitos.map(r => ({ ...r, status: r.id === 'R08' ? 'nao_atende' : 'atende' }));
  const eleg = resumoElegibilidade(reqs);
  assert.equal(sim.ciContinuo, 5); assert.equal(eleg.situacao, 'impedido'); assert.deepEqual(eleg.impedimentos.map(r => r.id), ['R08']);
});
test('4e. cenário hipotético não altera a avaliação registrada; tarefa concluída não gera pontos', () => {
  const est = estadosCom({ 1: 4, 2: 5, 3: 4, 4: 4, 5: 5 }), copia = JSON.stringify(est);
  const hip = simular(INDICADORES_2017, est, VERSAO_IAIE, { '1.1': 5, '1.2': 5, '1.3': 5, '1.4': 5, '1.5': 5 });
  assert.equal(hip.hipotetico, true); assert.equal(hip.ciContinuo, 4.7); assert.equal(JSON.stringify(est), copia);
  const todosConcluidos = base.cartoes.map(c => ({ ...c, fase: 'concluido' }));
  assert.ok(todosConcluidos.length > 0); assert.equal(simular(INDICADORES_2017, base.indicadores, VERSAO_IAIE).ciContinuo, null);
});

// ============================================================ 5. Fluxo com duas contas (modo local)
async function sessao(perfilId) { const b = new BackendLocal(); b.definirPerfil(perfilId); const s = new Store(b); await s.iniciar(); return s; }
const mov = async (s, id, destino, extra = {}) => {
  const c = s.get('cartoes', id), v = validarMovimento(c, destino, s.perfil(), s.cfg('meta').regras, extra);
  if (!v.ok) throw new Error(v.erro);
  await s.gravar([{ col: 'cartoes', rec: { ...c, fase: destino }, acao: v.tipo, detalhe: extra.justificativa || '' }]);
};
test('5. Odontologia envia, validador devolve com justificativa, executor complementa, validador aprova; histórico persiste', async () => {
  localStorage.m.clear();
  let odo = await sessao('coord_odo');
  const ID = 'CUR-ODO-ACA';
  assert.equal(odo.get('cartoes', ID).aprovador, 'dir_acad');
  await mov(odo, ID, 'execucao');
  const ev = { id: 'EV-0001', v: 0, titulo: 'Relatório agregado fictício da clínica', origem: 'teste', periodo: '2026/2', versao: '1', classificacao: 'restrito', responsavel: 'coord_odo', situacao: 'enviada', indicadores: ['3.5'], requisitos: [], cursos: ['odo'], autorizados: [] };
  await odo.gravar([{ col: 'evidencias', rec: ev, acao: 'envio de evidência' }, { col: 'cartoes', rec: { ...odo.get('cartoes', ID), evidencias: ['EV-0001'] }, acao: 'evidência vinculada' }]);
  await mov(odo, ID, 'validacao');
  await assert.rejects(mov(odo, ID, 'concluido', { aceiteVerificado: true }), /aprovador/, 'executor não conclui');

  let val = await sessao('dir_acad');
  await assert.rejects(mov(val, ID, 'execucao'), /justificativa/, 'devolução sem justificativa é recusada');
  await val.gravar([{ col: 'evidencias', rec: { ...val.get('evidencias', 'EV-0001'), situacao: 'devolvida', parecer: { texto: 'Falta o período de supervisão.' } }, acao: 'devolver', detalhe: 'Falta o período de supervisão.' }]);
  await mov(val, ID, 'execucao', { justificativa: 'Falta o período de supervisão.' });

  odo = await sessao('coord_odo');
  assert.equal(odo.get('cartoes', ID).fase, 'execucao'); assert.equal(odo.get('evidencias', 'EV-0001').situacao, 'devolvida');
  await assert.rejects(odo.gravar([{ col: 'evidencias', rec: { ...odo.get('evidencias', 'EV-0001'), situacao: 'aceita' }, acao: 'x' }]), /não a aceita/, 'executor não aceita a própria evidência');
  await odo.gravar([{ col: 'evidencias', rec: { ...odo.get('evidencias', 'EV-0001'), situacao: 'enviada', versao: '2' }, acao: 'complementação', detalhe: 'Incluído o período de supervisão.' }]);
  await mov(odo, ID, 'validacao');

  val = await sessao('dir_acad');
  await val.gravar([{ col: 'evidencias', rec: { ...val.get('evidencias', 'EV-0001'), situacao: 'aceita' }, acao: 'aceitar', detalhe: 'Conferido.' }]);
  await assert.rejects(mov(val, ID, 'concluido', {}), /critério de aceite/);
  await mov(val, ID, 'concluido', { aceiteVerificado: true });

  // recarga: novas sessões leem o mesmo armazenamento
  for (const quem of ['coord_odo', 'dir_acad']) {
    const s = await sessao(quem);
    assert.equal(s.get('cartoes', ID).fase, 'concluido'); assert.equal(s.get('evidencias', 'EV-0001').situacao, 'aceita');
    const acoes = s.historicoDe('cartoes', ID).map(h => h.acao);
    for (const a of ['envio', 'devolucao', 'aprovacao']) assert.ok(acoes.includes(a), `histórico de ${quem} contém ${a}`);
    assert.ok(s.historicoDe('cartoes', ID).some(h => /período de supervisão/.test(h.detalhe)), 'justificativa da devolução preservada');
    assert.deepEqual([...new Set(s.historicoDe('evidencias', 'EV-0001').map(h => h.quem))].sort(), ['coord_odo', 'dir_acad']);
  }
  // concluir não gerou nota
  assert.equal((await sessao('pi')).get('indicadores', '3.5').nota, null);
});
test('5b. usuário sem autorização não altera a nota nem lê o anexo restrito', async () => {
  const perfil = id => PERFIS.find(p => p.id === id);
  for (const id of ['coord_enf', 'nupeex', 'rep_discente']) {
    const s = await sessao(id), ind = s.get('indicadores', '3.5');
    await assert.rejects(s.gravar([{ col: 'indicadores', rec: { ...ind, nota: 5, justificativa: 'tentativa indevida de teste' }, acao: 'x' }]), /validadores|leitura/);
    assert.equal(s.get('indicadores', '3.5').nota, null);
  }
  const s = await sessao('pi'), ev = s.get('evidencias', 'EV-0001'), cart = s.lista('cartoes').filter(c => c.evidencias.includes(ev.id));
  assert.equal(podeLerEvidencia(perfil('coord_odo'), ev, cart), true, 'responsável lê');
  assert.equal(podeLerEvidencia(perfil('dir_acad'), ev, cart), true, 'gestor/aprovador lê');
  assert.equal(podeLerEvidencia(perfil('coord_enf'), ev, cart), false, 'outra coordenação não lê');
  assert.equal(podeLerEvidencia(perfil('rep_discente'), ev, cart), false, 'leitor não lê');
  assert.equal(podeLerEvidencia(perfil('admin_inst'), ev, cart), true, 'superadministrador lê tudo'); assert.equal(podeLerEvidencia(perfil('admin_inst'), { ...ev, classificacao: 'sigiloso' }, cart), true, 'inclusive sigiloso');
  assert.equal(podeLerEvidencia(perfil('dir_geral'), { ...ev, classificacao: 'sigiloso' }, cart), false, 'sigiloso exige autorização nominal');
  assert.equal(podeLerEvidencia(perfil('dir_geral'), { ...ev, classificacao: 'sigiloso', autorizados: ['dir_geral'] }, cart), true);
  // escopo: coordenação de Enfermagem não edita cartão de Odontologia nem troca aprovador do próprio
  const enf = await sessao('coord_enf');
  await assert.rejects(enf.gravar([{ col: 'cartoes', rec: { ...enf.get('cartoes', 'CUR-ODO-REG'), titulo: 'alterado' }, acao: 'x' }]), /escopo/);
  await assert.rejects(enf.gravar([{ col: 'cartoes', rec: { ...enf.get('cartoes', 'CUR-ENF-ACA'), aprovador: 'coord_enf' }, acao: 'x' }]), /aprovador/);
  // gestor grava nota com sucesso
  const pi = await sessao('pi');
  await pi.gravar([{ col: 'indicadores', rec: { ...pi.get('indicadores', '3.5'), nota: 3, justificativa: 'nota fictícia de teste' }, acao: 'avaliação interna' }]);
  assert.equal((await sessao('coord_enf')).get('indicadores', '3.5').nota, 3);
});
test('5c. entrega crítica: executor e validador distintos (regra configurável); salto de etapa negado', () => {
  const p = id => PERFIS.find(x => x.id === id), c = { id: 'X', fase: 'validacao', critico: true, executor: 'pi', aprovador: 'pi', cursos: [], consultados: [], informados: [] };
  assert.match(validarMovimento(c, 'concluido', p('pi'), { segregacaoCriticos: true }, { aceiteVerificado: true }).erro, /distintas/);
  assert.equal(validarMovimento(c, 'concluido', p('pi'), { segregacaoCriticos: false }, { aceiteVerificado: true }).ok, true);
  assert.equal(podeGravar(p('pi'), 'cartoes', c, { ...c, fase: 'concluido' }, { segregacaoCriticos: true }).ok, false, 'a gravação direta também é negada');
  const plan = { ...c, fase: 'fazer', critico: false, executor: 'coord_odo', aprovador: 'dir_acad' };
  assert.match(validarMovimento(plan, 'concluido', p('dir_acad'), {}, { aceiteVerificado: true }).erro, /Em validação/);
  assert.match(validarMovimento(plan, 'validacao', p('coord_odo'), {}).erro, /Em execução/);
  assert.match(validarMovimento({ ...plan, fase: 'execucao', bloqueio: { motivo: 'x' } }, 'validacao', p('coord_odo'), {}).erro, /bloqueado/i);
  assert.deepEqual(destinosPossiveis(plan, p('rep_discente'), {}), []);
  // Desde 09/12/2026 toda aprovação é da Direção Acadêmica, inclusive das tarefas dela: nesse caso a regra de entrega crítica impede a conclusão até se retirar a marca.
  for (const k of CARTOES.filter(x => x.critico && x.executor !== 'dir_acad')) assert.notEqual(k.executor, k.aprovador, `${k.id}: crítico com executor ≠ aprovador`);
});

// ============================================================ 6. Edição concorrente e atomicidade
test('6. edição concorrente: a segunda gravação sobre a mesma versão é recusada e nada parcial é gravado', async () => {
  localStorage.m.clear();
  const a = await sessao('dir_acad'), b = await sessao('pi');
  const ca = a.get('cartoes', 'PEN-MARCA'), cb = b.get('cartoes', 'PEN-MARCA');
  await a.gravar([{ col: 'cartoes', rec: { ...ca, titulo: 'Título da pessoa A' }, acao: 'edição' }]);
  const nHist = (await sessao('pi')).historico.length;
  await assert.rejects(b.gravar([
    { col: 'cartoes', rec: { ...b.get('cartoes', 'PEN-TSB'), titulo: 'não deve gravar' }, acao: 'edição' },
    { col: 'cartoes', rec: { ...cb, titulo: 'Título da pessoa B' }, acao: 'edição' },
  ]), e => e instanceof ErroConflito && e.conflito.id === 'PEN-MARCA');
  const c = await sessao('pi');
  assert.equal(c.get('cartoes', 'PEN-MARCA').titulo, 'Título da pessoa A'); assert.equal(c.get('cartoes', 'PEN-MARCA').v, 2);
  assert.notEqual(c.get('cartoes', 'PEN-TSB').titulo, 'não deve gravar', 'lote é atômico');
  assert.equal(c.historico.length, nHist, 'histórico do lote recusado não foi gravado');
  assert.equal(b.get('cartoes', 'PEN-MARCA').titulo, 'Título da pessoa A', 'quem perdeu recebe a versão atual');
});
test('6b. dados locais ilegíveis são preservados em cópia e a base é recarregada', async () => {
  localStorage.m.clear(); localStorage.setItem('integra-cu:projeto:v1', '{quebrado');
  const b = new BackendLocal(); const s = await b.carregar();
  assert.equal(s.cartoes.length, base.cartoes.length); assert.ok(b.recuperado); assert.equal(localStorage.getItem(b.recuperado), '{quebrado');
});

// ============================================================ 7. Exportação e restauração
test('7. exportar e restaurar não duplica registros; arquivo inválido é recusado', async () => {
  localStorage.m.clear();
  const a = await sessao('pi');
  await a.gravar([{ col: 'cartoes', rec: { ...a.get('cartoes', 'PEN-MARCA'), titulo: 'Alterado antes de exportar' }, acao: 'edição' }]);
  const arq = JSON.parse(JSON.stringify(a.exportar()));
  const cont = s => Object.fromEntries(['cartoes', 'indicadores', 'requisitos', 'cursos', 'fontes', 'perfis', 'evidencias', 'metas', 'config'].map(c => [c, s.lista(c).length]));
  const r1 = await a.restaurar(arq);
  assert.equal(r1.inseridosOuAtualizados, 0, 'restaurar sobre a mesma base não muda nada'); assert.deepEqual(cont(a), cont(await sessao('pi')));
  localStorage.m.clear(); // navegador "novo"
  const b = await sessao('pi'), antes = cont(b);
  const r2 = await b.restaurar(arq);
  assert.equal(r2.inseridosOuAtualizados, 1); assert.deepEqual(cont(b), antes, 'mesma quantidade: nada duplicado');
  assert.equal(b.get('cartoes', 'PEN-MARCA').titulo, 'Alterado antes de exportar');
  const ids = b.lista('cartoes').map(c => c.id); assert.equal(new Set(ids).size, ids.length);
  const hIds = b.historico.map(h => h.id); assert.equal(new Set(hIds).size, hIds.length, 'histórico sem duplicatas');
  const r3 = await b.restaurar(arq); assert.equal(r3.inseridosOuAtualizados, 0); assert.equal(r3.historico, 0);
  await assert.rejects(b.restaurar({ qualquer: 1 }), /não reconhecido/);
  const leitor = await sessao('rep_discente'); await assert.rejects(leitor.restaurar({ ...arq, cartoes: [{ ...arq.cartoes[0], v: 99 }] }), /restrita/);
});

// ============================================================ 8. Integridade da base publicada
test('8. base inicial sem dados pessoais e com vínculos válidos', () => {
  assert.ok(base.perfis.every(p => p.nome === '' && p.portaria === ''), 'nenhum nome de pessoa no repositório');
  const txt = JSON.stringify(base); assert.ok(!/\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}/.test(txt), 'sem CNPJ'); assert.ok(!/@[a-z0-9.-]+\.(br|com)/i.test(txt), 'sem e-mails');
  const perfis = new Set(base.perfis.map(p => p.id)), cursos = new Set(base.cursos.map(c => c.id)), reqs = new Set(base.requisitos.map(r => r.id)), fontes = new Set(base.fontes.map(f => f.id));
  for (const c of base.cartoes) {
    assert.ok(perfis.has(c.executor) && perfis.has(c.aprovador), c.id); assert.ok(c.aceite && c.produto, c.id + ' tem produto e aceite');
    c.cursos.forEach(x => assert.ok(cursos.has(x), c.id)); c.requisitos.forEach(x => assert.ok(reqs.has(x), c.id)); c.indicadores.forEach(x => assert.ok(INDICADORES_2017.some(i => i.codigo === x), c.id + ' ' + x));
  }
  base.requisitos.forEach(r => r.fontes.forEach(f => assert.ok(fontes.has(f), r.id)));
  const pauta = base.cursos.slice(0, 14);
  for (const c of pauta) { assert.ok(base.cartoes.some(k => k.id === `CUR-${c.id.toUpperCase()}-REG`)); assert.ok(base.cartoes.some(k => k.id === `CUR-${c.id.toUpperCase()}-ACA`)); }
  const ag = base.config.find(c => c.id === 'agenda'); assert.equal(ag.marcos.protocolo.data, ''); assert.equal(ag.marcos.visita.data, '');
  assert.ok(!/"20(27|28)-\d\d-\d\d"/.test(JSON.stringify(base.config)), 'nenhuma data regulatória presumida de 2027');
  assert.ok(base.fontes.filter(f => f.situacao === 'nao_aberta').every(f => f.consulta === null), 'fonte não aberta nunca tem data de consulta');
});

// ============================================================ 9. Recomendações e automações
const R = await import('../js/logic/recomendacoes.js');
const estadoBase = () => { const b = baseInicial(), cfg = id => b.config.find(c => c.id === id); return { cartoes: b.cartoes, evidencias: [], requisitos: b.requisitos, cursos: b.cursos, indicadores: b.indicadores, fontes: b.fontes, meta: cfg('meta'), agenda: cfg('agenda'), docentes: cfg('docentes') }; };
const perfilDe = id => PERFIS.find(p => p.id === id);

test('9. Hoje: poucos itens, em ordem de urgência, cada um com uma ação recomendada', () => {
  const e = estadoBase(), odo = perfilDe('coord_odo');
  const inicio = R.itensHoje(odo, e, '2026-12-02');
  assert.deepEqual(inicio.map(i => i.id), ['CUR-ODO-ACA'], 'a coordenação vê só a própria entrega');
  assert.equal(inicio[0].grupo, 'comecar'); assert.equal(inicio[0].acao.rotulo, 'Enviar evidência'); assert.equal(R.urgentes(inicio), 0);
  assert.equal(R.itensHoje(odo, e, '2027-01-11')[0].grupo, 'prazo', 'a 7 dias do prazo vira alerta');
  assert.equal(R.itensHoje(odo, e, '2027-03-01')[0].grupo, 'vencido');
  // ordem: vencido → devolvido → validar → prazo → a começar
  const c = id => e.cartoes.find(k => k.id === id);
  Object.assign(c('PEN-DESIGNACOES'), { prazoInterno: '2026-11-01' });                                   // vencido (executor dir_acad)
  Object.assign(c('SIM-INTERNO'), { fase: 'execucao', prazoInterno: '2027-06-01', decisoes: [{ tipo: 'devolução', texto: 'faltou o anexo' }] }); // devolvido
  Object.assign(c('CUR-ODO-ACA'), { fase: 'validacao' });                                                // aguardando dir_acad
  Object.assign(c('FRT-1B'), { prazoInterno: '2026-12-05' });                                            // prazo próximo
  const acad = R.itensHoje(perfilDe('dir_acad'), e, '2026-12-02'), g = acad.map(i => i.grupo);
  assert.deepEqual(g.slice(0, 4), ['vencido', 'devolvido', 'validar', 'prazo']);
  assert.deepEqual(acad.slice(0, 4).map(i => i.acao.rotulo), ['Enviar evidência', 'Corrigir e reenviar', 'Validar', 'Enviar evidência']);
  assert.match(acad[1].motivo, /faltou o anexo/); assert.equal(new Set(acad.map(i => i.id)).size, acad.length, 'cada tarefa aparece uma vez');
  assert.ok(acad.every(i => i.acao && i.acao.rotulo && i.motivo !== undefined), 'todo item tem ação e motivo');
  assert.deepEqual(R.itensHoje(perfilDe('rep_discente'), e, '2026-12-02'), []);
});

test('9b. automações de fluxo: iniciam e enviam, nunca concluem nem dão nota', () => {
  const c = { id: 'X', fase: 'planejar', bloqueio: null, aprovador: 'dir_acad', evidencias: [], subtarefas: [{ t: 'a', ok: true }, { t: 'b', ok: false }] };
  assert.deepEqual(R.autoAposEvidencia(c).fase, 'execucao'); assert.equal(R.autoAposEvidencia({ ...c, fase: 'fazer' }).fase, 'execucao');
  assert.equal(R.autoAposEvidencia({ ...c, fase: 'execucao' }), null); assert.equal(R.autoAposEvidencia({ ...c, bloqueio: { motivo: 'x' } }), null);
  const ex = { ...c, fase: 'execucao', evidencias: ['EV-1'] };
  assert.equal(R.autoAposSubtarefas(ex), null, 'subtarefa pendente'); assert.deepEqual(R.faltaParaValidacao(ex), ['concluir 1 subtarefa(s)']);
  const pronto = { ...ex, subtarefas: ex.subtarefas.map(t => ({ ...t, ok: true })) };
  assert.equal(R.autoAposSubtarefas(pronto).fase, 'validacao'); assert.equal(R.acaoDoExecutor(pronto).rotulo, 'Enviar para validação');
  assert.equal(R.autoAposSubtarefas({ ...pronto, evidencias: [] }), null, 'sem evidência não envia'); assert.equal(R.autoAposSubtarefas({ ...pronto, bloqueio: { motivo: 'x' } }), null);
  assert.equal(R.autoAposSubtarefas({ ...pronto, fase: 'validacao' }), null);
  for (const r of [R.autoAposEvidencia(c), R.autoAposSubtarefas(pronto)]) { assert.ok(['execucao', 'validacao'].includes(r.fase)); assert.deepEqual(Object.keys(r).sort(), ['fase', 'motivo']); }
  // o executor pode gravar essas mudanças pelas mesmas regras de autorização
  const base2 = { ...pronto, executor: 'coord_odo', cursos: ['odo'], consultados: [], informados: [], critico: false, arquivado: false, requisitos: [], indicadores: [], decisoes: [] };
  assert.equal(podeGravar(perfilDe('coord_odo'), 'cartoes', { ...base2, fase: 'fazer' }, { ...base2, fase: 'execucao' }).ok, true);
  assert.equal(podeGravar(perfilDe('coord_odo'), 'cartoes', base2, { ...base2, fase: 'validacao' }).ok, true);
  assert.equal(podeGravar(perfilDe('coord_odo'), 'cartoes', { ...base2, fase: 'validacao' }, { ...base2, fase: 'concluido' }).ok, false);
});

test('9c. propostas ao PI: requisito com evidência aceita e curso já conferido; a confirmação é humana', () => {
  const e = estadoBase();
  assert.deepEqual(R.propostasRequisito(e), []); assert.deepEqual(R.filaHomologacao(e.cursos), []);
  e.evidencias = [{ id: 'EV-1', situacao: 'aceita', requisitos: ['R06'] }, { id: 'EV-2', situacao: 'aceita', requisitos: ['R07'] }, { id: 'EV-3', situacao: 'enviada', requisitos: ['R07'] }, { id: 'EV-4', situacao: 'aceita', requisitos: ['R05', 'R04'] }];
  assert.deepEqual(R.propostasRequisito(e).map(p => p.id), ['R06'], 'R07 tem evidência pendente; R05 depende da contagem dos oito; R04, do censo validado');
  assert.ok(e.requisitos.every(r => r.status === 'a_verificar'), 'propor não altera o requisito');
  const odo = e.cursos.find(c => c.id === 'odo'); Object.assign(odo, { ofertante: 'propria', ato: { tipo: 'reconhecimento', verificado: true }, avaliacao: { tipo: 'in_loco', conceito: 5, verificada: true } });
  assert.deepEqual(R.filaHomologacao(e.cursos).map(c => c.id), ['odo']); assert.equal(odo.homologado, false); assert.equal(contarOito(e.cursos).total, 0, 'sem homologação humana o curso não conta');
  const pi = R.itensHoje(perfilDe('pi'), e, '2026-12-02').filter(i => i.grupo === 'confirmar');
  assert.deepEqual(pi.map(i => i.acao.rotulo), ['Confirmar requisito', 'Homologar curso']);
  assert.equal(R.itensHoje(perfilDe('coord_odo'), e, '2026-12-02').some(i => i.grupo === 'confirmar'), false, 'só o gestor/PI recebe propostas');
});

test('9d. recomendações sempre claras: projeto, cada tela e cada indicador', () => {
  const e = estadoBase(), passos = R.proximosPassos(e, INDICADORES_2017, VERSAO_IAIE);
  assert.equal(passos.length, 3); assert.match(passos[0].texto, /situação do processo/); assert.match(passos[1].texto, /Comprovar R01/);
  e.requisitos.find(r => r.id === 'R08').status = 'nao_atende';
  assert.match(R.proximosPassos(e, INDICADORES_2017, VERSAO_IAIE)[0].texto, /impedimento R08/, 'impedimento regulatório vem antes de tudo');
  const e2 = estadoBase();
  for (const aba of ['painel', 'elegibilidade', 'indicadores', 'cursos', 'kanban', 'evidencias', 'agenda', 'relatorios', 'admin']) {
    const r = R.recomendacaoDaTela(aba, e2, perfilDe('dir_acad'), '2026-12-02', INDICADORES_2017, VERSAO_IAIE);
    assert.ok(r && r.texto && r.motivo, `${aba} tem recomendação com motivo`);
  }
  const i41 = INDICADORES_2017.find(i => i.codigo === '4.1'), est = n => ({ id: '4.1', nota: n, aplicabilidade: { status: 'aplicavel' } });
  assert.equal(R.recomendacaoIndicador(i41, est(3)).texto, 'Para subir do nível 3 ao 4 falta:'); assert.equal(R.recomendacaoIndicador(i41, est(3)).motivo, i41.niveis[4]);
  assert.match(R.recomendacaoIndicador(i41, est(null)).texto, /Reúna a prova/); assert.match(R.recomendacaoIndicador(i41, est(null), [{ situacao: 'aceita', indicadores: ['4.1'] }]).texto, /Peça a nota/);
  assert.match(R.recomendacaoIndicador(i41, est(5)).texto, /Nível 5/);
  const i27 = INDICADORES_2017.find(i => i.codigo === '2.7');
  assert.match(R.recomendacaoIndicador(i27, { id: '2.7', nota: null, aplicabilidade: { status: 'a_confirmar' } }).texto, /confirme se o indicador se aplica/);
});

test('9e. busca global por código ou palavra, sem expor título de evidência restrita', () => {
  const e = estadoBase(); e.evidencias = [{ id: 'EV-0001', titulo: 'Relatório sigiloso da clínica', classificacao: 'restrito' }];
  assert.equal(R.buscar('4.1', e, INDICADORES_2017)[0].indicador, '4.1'); assert.ok(R.buscar('r05', e, INDICADORES_2017).some(x => x.tipo === 'Requisito' && x.id === 'R05'));
  const odo = R.buscar('odonto', e, INDICADORES_2017); assert.ok(odo.some(x => x.tipo === 'Curso')); assert.ok(odo.some(x => x.cartao === 'CUR-ODO-REG'));
  assert.ok(R.buscar('titulacao', e, INDICADORES_2017).some(x => x.indicador === '4.1'), 'ignora acentos');
  assert.deepEqual(R.buscar('sigiloso', e, INDICADORES_2017), []); assert.equal(R.buscar('EV-0001', e, INDICADORES_2017)[0].titulo, 'evidência'); assert.deepEqual(R.buscar('a', e, INDICADORES_2017), []);
});

// ============================================================ 10. Checklist geral
const CK = await import('../js/logic/checklist.js');
const estadoCk = () => ({ ...estadoBase(), checklist: baseInicial().config.find(c => c.id === 'checklist') });
test('10. checklist geral: começa em 0%, lê as outras telas e só chega a 100% com tudo feito', () => {
  const e = estadoCk(), c = CK.montarChecklist(e, INDICADORES_2017, VERSAO_IAIE);
  assert.equal(c.pct, 0); assert.equal(c.total, c.grupos.reduce((a, g) => a + g.total, 0));
  assert.deepEqual(c.grupos.map(g => g.id), ['enquadramento', 'elegibilidade', 'cursos', 'eixo1', 'eixo2', 'eixo3', 'eixo4', 'eixo5', 'entregas', 'planilha', 'dependencias', 'visita']);
  const g = id => CK.montarChecklist(e, INDICADORES_2017, VERSAO_IAIE).grupos.find(x => x.id === id);
  assert.equal(g('elegibilidade').total, 17); assert.equal(g('cursos').total, 15, 'os oito + 14 cursos da pauta'); assert.deepEqual(['eixo1', 'eixo2', 'eixo3', 'eixo4', 'eixo5'].map(x => g(x).total), [5, 7, 12, 8, 18]);
  assert.ok(g('eixo1').pct === 0 && g('eixo5').pct === 0, 'indicador aplicável por padrão não conta como trabalho feito');
  assert.equal(CK.pct(99.9, 100), 99, '100% só com tudo feito'); assert.equal(CK.pct(100, 100), 100); assert.equal(CK.pct(0, 0), 0);
  // correlação com Elegibilidade: evidência aceita = metade; confirmação do PI = inteiro; "não atende" vira alerta
  e.evidencias.push({ id: 'EV-1', situacao: 'aceita', requisitos: ['R06'], indicadores: ['3.5'] });
  assert.equal(g('elegibilidade').feitos, 0.5); assert.equal(g('eixo3').itens.find(i => i.id === '3.5').feito, 0.5);
  e.requisitos.find(r => r.id === 'R06').status = 'atende'; assert.equal(g('elegibilidade').feitos, 1);
  assert.equal(g('elegibilidade').feitos, resumoElegibilidade(e.requisitos).cont.atende, 'mesmo número da tela de Elegibilidade');
  e.requisitos.find(r => r.id === 'R08').status = 'nao_atende';
  assert.deepEqual(CK.montarChecklist(e, INDICADORES_2017, VERSAO_IAIE).alertas.map(a => a.id), ['R08']);
  // correlação com Indicadores: nota completa o item; condicional exige aplicabilidade validada; NSA validado conta como feito
  e.indicadores.find(i => i.id === '3.5').nota = 4; assert.equal(g('eixo3').itens.find(i => i.id === '3.5').feito, 1);
  const i38 = e.indicadores.find(i => i.id === '3.8'); assert.equal(g('eixo3').itens.find(i => i.id === '3.8').feito, 0);
  i38.aplicabilidade = { status: 'nsa', fundamento: 'PDI não prevê (fictício)', validadoPor: 'pi' }; assert.equal(g('eixo3').itens.find(i => i.id === '3.8').feito, 1);
  // correlação com Cursos, Kanban e Agenda
  const odo = e.cursos.find(x => x.id === 'odo'); Object.assign(odo, { ofertante: 'propria', codigoEmec: 'T1', ato: { tipo: 'reconhecimento', verificado: true }, avaliacao: { tipo: 'in_loco', conceito: 5, verificada: true }, homologado: true });
  assert.equal(g('cursos').itens[0].feito, contarOito(e.cursos).total / 8); assert.equal(g('cursos').itens.find(i => i.id === 'curso:odo').feito, 0.5);
  e.cartoes.find(k => k.id === 'FRT-1A').fase = 'execucao'; e.cartoes.find(k => k.id === 'PEN-EMEC').fase = 'concluido';
  assert.equal(g('entregas').itens.find(i => i.id === 'FRT-1A').feito, 0.5); assert.equal(g('dependencias').itens.find(i => i.id === 'PEN-EMEC').feito, 1);
  assert.equal(g('visita').total, 10, 'sem tipo de visita: marcos + lista comum'); e.agenda.feitos['comum:0'] = { por: 'pi' }; assert.equal(g('visita').feitos, 1);
  e.agenda.marcos.visita.tipo = 'virtual'; assert.equal(g('visita').total, 10 + e.agenda.checklists.virtual.length, 'a lista do tipo designado entra sozinha');
  // itens próprios e blocos por tela
  e.checklist.itens.push({ id: '1', titulo: 'Item fictício', quem: 'dir_acad', feito: true }); assert.equal(g('proprios').pct, 100);
  const fim = CK.montarChecklist(e, INDICADORES_2017, VERSAO_IAIE);
  assert.ok(fim.pct > 0 && fim.pct < 100); assert.equal(CK.blocoDaTela('elegibilidade', fim).total, 17); assert.equal(CK.blocoDaTela('indicadores', fim, { eixo: '3' }).total, 12); assert.equal(CK.blocoDaTela('indicadores', fim).total, 50); assert.equal(CK.blocoDaTela('hoje', fim), null);
  const meu = CK.progressoDe('pi', fim); assert.ok(meu.total > 0 && meu.feitos <= meu.total);
  assert.ok(R.recomendacaoDaTela('checklist', e, perfilDe('dir_acad'), '2026-12-02', INDICADORES_2017, VERSAO_IAIE).texto.startsWith('Tratar: R08'), 'impedimento vem primeiro na recomendação');
  // a porcentagem não mexe em nota, requisito ou simulação
  assert.equal(simular(INDICADORES_2017, estadoCk().indicadores, VERSAO_IAIE).ciContinuo, null);
});

// ============================================================ 11. Planilha geral da visita como atividades
test('11. cada aba da planilha é uma atividade, com responsável, aprovador distinto, blocos e vínculos; entra no checklist', async () => {
  const { PACOTE_PLANILHA } = await import('../data/seed.js');
  const e = estadoCk(), abas = e.cartoes.filter(c => c.tipo === 'planilha');
  assert.equal(abas.length, 19, '18 abas + consolidação'); assert.ok(abas.every(c => c.pacote === PACOTE_PLANILHA));
  const nomes = abas.map(c => /aba "([^"]+)"/.exec(c.titulo)?.[1]).filter(Boolean);
  assert.deepEqual(nomes, ['IDENTIFICAÇÃO', 'MANTENEDORA E IES', 'ATOS E INDICADORES', 'CURSOS OFERTADOS', 'HISTÓRICO DE MATRÍCULAS', 'RELAÇÃO DE BOLSAS', 'INICIAÇÃO CIENTÍFICA', 'EXTENSÃO', 'MONITORIA', 'CORPO DOCENTE', 'COORDENADORES DE CURSO', 'TUTORES', 'POLOS EAD', 'EQUIPE MULTIDISCIPLINAR', 'TÉCNICO-ADMINISTRATIVO', 'INFRAESTRUTURA', 'CPA', 'AUTOAVALIAÇÃO (CPA)'], 'mesma ordem e nomes das abas do arquivo');
  for (const c of abas) { if (c.executor !== 'dir_acad') assert.notEqual(c.executor, c.aprovador, c.id); assert.ok(c.subtarefas.length >= 4 && c.produto && c.aceite && c.descricao, c.id); assert.ok(!/\d{3}\.\d{3}\.\d{3}-\d{2}/.test(JSON.stringify(c)), 'nenhum CPF no sistema'); }
  const por = id => abas.find(c => c.id === id);
  assert.deepEqual([por('PLN-10').executor, por('PLN-10').requisitos, por('PLN-10').indicadores], ['pessoas', ['R03', 'R04', 'R10'], ['4.1', '4.2']]);
  assert.deepEqual(por('PLN-08').requisitos, ['R06']); assert.deepEqual(por('PLN-07').requisitos, ['R07']); assert.deepEqual(por('PLN-04').requisitos, ['R05']);
  assert.deepEqual(por('PLN-00').dependencias.length, 18);
  // Hoje: a atividade aparece para quem preenche, com a ação recomendada
  const hj = R.itensHoje(perfilDe('pessoas'), e, '2026-12-02'); assert.ok(hj.slice(0, 5).some(i => i.id === 'PLN-10' && i.acao.rotulo === 'Enviar evidência'));
  // Checklist: blocos preenchidos contam como andamento; aprovação completa o item
  const g = () => CK.montarChecklist(e, INDICADORES_2017, VERSAO_IAIE).grupos.find(x => x.id === 'planilha');
  assert.equal(g().total, 19); assert.equal(g().pct, 0);
  por('PLN-17').subtarefas.slice(0, 2).forEach(t => { t.ok = true; }); assert.equal(g().itens.find(i => i.id === 'PLN-17').feito, 0.35); assert.match(g().itens.find(i => i.id === 'PLN-17').detalhe, /2 de 4 blocos/);
  por('PLN-17').fase = 'validacao'; assert.equal(g().itens.find(i => i.id === 'PLN-17').feito, 0.75);
  por('PLN-17').fase = 'concluido'; assert.equal(g().itens.find(i => i.id === 'PLN-17').feito, 1); assert.equal(g().pct, 5);
  assert.equal(CK.blocoDaTela('kanban', CK.montarChecklist(e, INDICADORES_2017, VERSAO_IAIE), { tipo: 'planilha' }).total, 19);
  // última subtarefa + evidência → envio automático para aprovação
  const c = { ...por('PLN-05'), fase: 'execucao', evidencias: ['EV-9'], subtarefas: por('PLN-05').subtarefas.map(t => ({ ...t, ok: true })) };
  assert.equal(R.autoAposSubtarefas(c).fase, 'validacao');
});

// ============================================================ 12. Direção Acadêmica e administrador aprovam todas
test('12. Direção Acadêmica e administrador aprovam qualquer entrega; os demais só as suas; quem executa entrega crítica não aprova a própria', async () => {
  const F = await import('../js/logic/fluxo.js'); const b = baseInicial(), per = id => b.perfis.find(x => x.id === id), regras = { segregacaoCriticos: true };
  const c = { ...b.cartoes.find(x => x.id === 'PLN-17'), aprovador: 'dir_geral', fase: 'validacao' }; assert.equal(c.aprovador, 'dir_geral'); // a semente designa a Direção Acadêmica; aqui um aprovador diferente de propósito
  const pode = id => F.validarMovimento(c, 'concluido', per(id), regras, { aceiteVerificado: true }).ok;
  assert.deepEqual(['dir_geral', 'dir_acad', 'admin_inst', 'dir_adm', 'cpa'].map(pode), [true, true, true, false, false]);
  for (const id of ['dir_acad', 'admin_inst']) { assert.equal(F.podeGravar(per(id), 'cartoes', c, { ...c, fase: 'concluido' }, regras).ok, true); assert.equal(F.podeLerEvidencia(per(id), { id: 'E', classificacao: 'sigiloso', autorizados: [] }, []), true); }
  assert.equal(F.podeGravar(per('dir_adm'), 'cartoes', c, { ...c, fase: 'concluido' }, regras).ok, false);
  const crit = { ...c, critico: true, executor: 'dir_acad' }; assert.equal(F.validarMovimento(crit, 'concluido', per('dir_acad'), regras, { aceiteVerificado: true }).ok, false, 'segregação continua valendo');
  // Hoje: tudo o que está em validação aparece para a Direção Acadêmica
  const e = estadoCk(); Object.assign(e.cartoes.find(x => x.id === 'PLN-17'), { fase: 'validacao', aprovador: 'dir_geral' }); e.cartoes.find(x => x.id === 'PLN-10').fase = 'validacao';
  const ids = perfil => R.itensHoje(perfilDe(perfil), e, '2026-12-08').filter(i => i.grupo === 'validar').map(i => i.id);
  assert.deepEqual(ids('dir_acad').sort(), ['PLN-10', 'PLN-17']); assert.deepEqual(ids('dir_geral'), ['PLN-17']); assert.deepEqual(ids('cpa'), []);
});

// ============================================================ 13. Exemplos de evidência e modelo de documento
test('13. toda tarefa tem exemplos do que serve como evidência (o modelo de documento é testado em modelos.test.mjs)', async () => {
  const X = await import('../js/logic/exemplos.js'); const b = baseInicial();
  for (const c of b.cartoes) { const ex = X.exemplosDe(c, INDICADORES_2017); assert.ok(ex.itens.length >= 3 && ex.itens.length <= 8, c.id); assert.ok(ex.itens.every(x => x && x[0] === x[0].toUpperCase() && !x.endsWith('.')), c.id); assert.equal(new Set(ex.itens).size, ex.itens.length, c.id); }
  const ind = b.cartoes.find(c => c.id === 'IND-3.5'), ex = X.exemplosDe(ind, INDICADORES_2017); assert.equal(ex.doCatalogo, true); assert.equal(ex.itens[0], 'Regulamento da extensão');
  assert.equal(X.exemplosDe(b.cartoes.find(c => c.id === 'PLN-10'), INDICADORES_2017).itens.some(x => /planilha geral/.test(x)), true);
});

// ---------------------------------------------------------------- painel de evolução
const { inicioSemana, serieSemanal, montarEvolucao } = await import('../js/logic/evolucao.js');
test('E1. evolução: semana começa na segunda-feira; série acumulada ignora o futuro e conta o que não tem data à parte', () => {
  assert.equal(inicioSemana('2026-12-09'), '2026-12-07'); assert.equal(inicioSemana('2026-12-07'), '2026-12-07'); assert.equal(inicioSemana('2026-12-13'), '2026-12-07');
  const s = serieSemanal([{ id: 'a', nome: 'A', datas: ['2026-11-18T10:00:00Z', '2026-11-19', '2026-12-08', '2027-01-05', undefined], itens: 6 }, { id: 'b', nome: 'B', datas: [], itens: 2 }], '2026-12-09');
  assert.deepEqual(s.semanas, ['2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07']);
  assert.deepEqual(s.series[0].novos, [2, 0, 0, 1]); assert.deepEqual(s.series[0].acumulado, [2, 2, 2, 3]);
  assert.deepEqual([s.series[0].total, s.series[0].semData, s.series[1].total, s.series[1].semData], [3, 3, 0, 2], 'o futuro e o item sem data não entram na curva, mas aparecem');
  assert.deepEqual(serieSemanal([{ id: 'a', nome: 'A', datas: [], itens: 0 }], '2026-12-09').semanas, []);
  const longa = serieSemanal([{ id: 'a', nome: 'A', datas: ['2025-01-06', '2026-12-08'], itens: 2 }], '2026-12-09', 4);
  assert.equal(longa.semanas.length, 4); assert.deepEqual(longa.series[0].acumulado, [1, 1, 1, 2], 'o que veio antes do recorte entra no acumulado inicial');
});
test('E2. evolução: números da base inicial batem com a soma das partes e não inventam datas', () => {
  const e = { ...estadoBase(), evidencias: [{ id: 'EV-1', situacao: 'aceita', parecer: { em: '2026-12-01' }, indicadores: ['3.5'], cursos: ['odo'] }, { id: 'EV-2', situacao: 'enviada', cursos: ['odo'] }] };
  const ev = montarEvolucao(e, INDICADORES_2017, VERSAO_IAIE, '2026-12-09');
  assert.equal(ev.etapas.reduce((a, x) => a + x.n, 0), ev.totalTarefas); assert.deepEqual(ev.etapas.map(x => x.id), ['fazer', 'execucao', 'validacao', 'concluido']);
  assert.equal(ev.eixos.reduce((a, x) => a + x.aplicaveis, 0), ev.resumo.aplicaveis); assert.equal(ev.eixos.reduce((a, x) => a + x.comEvidencia, 0), 1);
  assert.deepEqual([ev.resumo.evidenciasAceitas, ev.resumo.evidencias], [1, 2]); assert.equal(ev.resumo.ci, null, 'sem notas, sem CI');
  assert.equal(ev.eixos.every(x => x.notaMedia === null), true, 'ausência de nota não vira nota 1');
  assert.equal(ev.cursos.find(c => c.id === 'odo').evidencias, 1); assert.equal(ev.cargos.reduce((a, c) => a + c.abertas + c.concluidas, 0), ev.totalTarefas);
  assert.deepEqual(ev.serie.series.map(x => x.total), [0, 1, 0]); assert.equal(ev.serie.semanas.length, 2, 'de 30/11 a 07/12');
});

// ---------------------------------------------------------------- quem avalia: conferências e botões
const { conferenciasEvidencia, criteriosDe } = await import('../js/logic/conferencias.js');
test('C1. conferências da evidência olham só os dados cadastrais e acusam o que falta', () => {
  const ok = { id: 'EV-1', anexos: [{ nome: 'a.pdf' }], periodo: '2026/2', validade: '2027-01-01', indicadores: ['3.5'], responsavel: 'coord_odo' };
  assert.deepEqual(conferenciasEvidencia(ok, [], '2026-12-09', 'dir_acad').map(x => x.ok), [true, true, true, true]);
  const ruim = conferenciasEvidencia({ id: 'EV-2', periodo: ' ', validade: '2026-01-01', responsavel: 'dir_acad', classificacao: 'sigiloso' }, [], '2026-12-09', 'dir_acad');
  assert.deepEqual(ruim.map(x => x.ok), [false, false, false, false, false, null]);
  assert.match(ruim[2].texto, /Vencida em 01\/01\/2026/); assert.match(ruim[4].texto, /outra pessoa deve avaliar/); assert.match(ruim[5].texto, /IA não é usado/);
  assert.deepEqual(criteriosDe([{ id: 'A', titulo: 't', aceite: 'x', produto: 'p' }, { id: 'B', titulo: 'u', aceite: '' }]).map(x => x.id), ['A']);
});
test('C2. o administrador (Direção Acadêmica) vê a evidência enviada na lista "validar" do Hoje', () => {
  const e = { ...estadoBase(), evidencias: [{ id: 'EV-9', titulo: 'Sem tarefa', situacao: 'enviada', responsavel: 'coord_odo' }] };
  const { itensHoje } = R; const admin = { id: 'admin_inst', papel: 'admin' };
  assert.ok(itensHoje(admin, e, '2026-12-09').some(i => i.grupo === 'validar' && i.id === 'EV-9'), 'admin avalia a evidência');
  assert.ok(!itensHoje({ id: 'coord_enf', papel: 'executor', cursos: ['enf'] }, e, '2026-12-09').some(i => i.id === 'EV-9'));
});

import { emRecesso, prazoCobravel, vencido, diasVencido } from '../js/logic/recesso.js';
import { itensHoje as itensRecesso } from '../js/logic/recomendacoes.js';
import { aprovadorPadrao } from '../js/logic/fluxo.js';
test('recesso 20/12 a 10/01: ninguém é cobrado; prazo dentro dele vale 11/01; atraso não conta o recesso', () => {
  assert.equal(emRecesso('2026-12-19'), false); assert.equal(emRecesso('2026-12-20'), true); assert.equal(emRecesso('2027-01-10'), true); assert.equal(emRecesso('2027-01-11'), false);
  assert.equal(prazoCobravel('2026-12-25'), '2027-01-11'); assert.equal(prazoCobravel('2026-12-19'), '2026-12-19'); assert.equal(prazoCobravel(''), '');
  assert.equal(vencido('2026-12-15', '2026-12-18'), true); assert.equal(vencido('2026-12-15', '2026-12-24'), false, 'durante o recesso nada vence');
  assert.equal(vencido('2026-12-25', '2027-01-11'), false, 'prazo do recesso vale 11/01: vence a partir de 12/01'); assert.equal(vencido('2026-12-25', '2027-01-12'), true);
  assert.equal(diasVencido('2026-12-15', '2027-01-11'), 5, '27 dias corridos menos os 22 do recesso');
  assert.equal(diasVencido('2026-12-15', '2026-12-18'), 3); assert.equal(diasVencido('2027-01-20', '2027-01-22'), 2);
  assert.equal(aprovadorPadrao('dir_acad'), 'dir_acad'); assert.equal(aprovadorPadrao('nupeex'), 'dir_acad');
});
test('recesso: a tela Hoje não lista vencido nem "vence em breve" durante o recesso, e volta depois', () => {
  const c = { id: 'T-1', titulo: 'Tarefa', fase: 'execucao', executor: 'nupeex', aprovador: 'dir_acad', prazoInterno: '2026-12-15', prioridade: 'media', evidencias: [], subtarefas: [], arquivado: false };
  const est = { cartoes: [c], evidencias: [], requisitos: [], cursos: [], indicadores: [], fontes: [], metas: [] }, perfil = { id: 'nupeex', papel: 'executor', cursos: [] };
  assert.ok(itensRecesso(perfil, est, '2026-12-18').some(i => i.grupo === 'vencido'));
  assert.equal(itensRecesso(perfil, est, '2026-12-24').filter(i => ['vencido', 'prazo'].includes(i.grupo)).length, 0);
  const depois = itensRecesso(perfil, est, '2027-01-12').find(i => i.grupo === 'vencido'); assert.match(depois.motivo, /Venceu há 6 dia/);
});
