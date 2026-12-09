// Núcleo da função "drive" e nomes padronizados, sem rede: Drive e banco são falsos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { executar } from '../supabase/functions/drive/nucleo.js';
import { nomePadrao, slug } from '../supabase/functions/drive/nome.js';

const req = (segredo = 's3', metodo = 'POST') => new Request('http://x/drive', { method: metodo, headers: segredo ? { 'x-cron-segredo': segredo } : {} });
function deps(plano, extra = {}) {
  const reg = { fila: [], arq: [], copias: [] };
  return { reg, segredo: 's3', configurado: true,
    db: { pendentes: async () => [{ id: 1 }], planejar: async () => plano, arquivoConcluir: async (...a) => reg.arq.push(a), filaConcluir: async (...a) => reg.fila.push(a) },
    drive: { pasta: async i => 'pasta-' + i, copiar: async x => { reg.copias.push(x); return 'id-' + reg.copias.length; } }, ...extra };
}
const item = (o = {}) => ({ arq: 7, indicador: '1.1', ordem: 3, caminho: 'p/EV-1/a.pdf', nome_original: 'A.PDF', titulo: 'Relatório Institucional — versão final', data: '2026-12-09', ...o });

test('nome padronizado: código com 2 dígitos, ordem, título sem acento, data e extensão', () => {
  assert.equal(nomePadrao(item()), 'IND-1.01_03_Relatorio-Institucional-versao-final_2026-12-09.pdf');
  assert.equal(nomePadrao(item({ indicador: '3.10', ordem: 12 })), 'IND-3.10_12_Relatorio-Institucional-versao-final_2026-12-09.pdf');
  assert.equal(nomePadrao(item({ titulo: '', nome_original: 'ata final.docx' })), 'IND-1.01_03_ata-final_2026-12-09.docx');
  assert.equal(nomePadrao(item({ nome_original: 'semextensao', data: '' })), 'IND-1.01_03_Relatorio-Institucional-versao-final');
  assert.ok(!/[\\/:*?"<>|]/.test(nomePadrao(item({ titulo: 'a/b:c*d?"e' }))), 'sem caracteres proibidos em nome de arquivo');
  assert.ok(slug('x'.repeat(200)).length <= 60);
});

test('segurança: método, segredo e configuração', async () => {
  assert.equal((await executar(req('s3', 'GET'), deps(null))).status, 405);
  assert.equal((await executar(req('errado'), deps(null))).status, 401);
  assert.equal((await executar(req(''), deps(null))).status, 401);
  assert.equal((await executar(req(), deps(null, { configurado: false }))).status, 503);
  assert.equal((await executar(req(), deps(null, { segredo: '' }))).status, 503);
});

test('copia cada item com nome padronizado na pasta do indicador e conclui o pedido', async () => {
  const d = deps({ motivo: null, itens: [item(), item({ arq: 8, indicador: '1.2', ordem: 1 })] });
  const r = await (await executar(req(), d)).json();
  assert.deepEqual(r, { pedidos: 1, copiados: 2, ignorados: 0, falhas: 0 });
  assert.deepEqual(d.reg.copias.map(c => [c.pasta, c.nome]), [['pasta-1.1', 'IND-1.01_03_Relatorio-Institucional-versao-final_2026-12-09.pdf'], ['pasta-1.2', 'IND-1.02_01_Relatorio-Institucional-versao-final_2026-12-09.pdf']]);
  assert.deepEqual(d.reg.arq.map(a => [a[0], a[1]]), [[7, 'id-1'], [8, 'id-2']]);
  assert.deepEqual(d.reg.fila, [[1, true, null]]);
});

test('motivo de não copiar (sigilosa, sem indicador…) conclui sem tocar no Drive', async () => {
  const d = deps({ motivo: 'sigilosa_nao_copia', itens: [] });
  const r = await (await executar(req(), d)).json();
  assert.equal(r.ignorados, 1); assert.equal(d.reg.copias.length, 0);
  assert.deepEqual(d.reg.fila, [[1, true, 'sigilosa_nao_copia']]);
});

test('falha no Drive: registra só nome e status, pedido volta para nova tentativa; segue com os outros itens', async () => {
  const d = deps({ motivo: null, itens: [item(), item({ arq: 8 })] });
  let n = 0; d.drive.copiar = async () => { if (n++ === 0) { const e = new Error('segredo-vazado-no-texto'); e.name = 'ErroGravarDrive'; e.status = 403; throw e; } return 'ok'; };
  const r = await (await executar(req(), d)).json();
  assert.equal(r.copiados, 1); assert.equal(r.falhas, 1);
  assert.deepEqual(d.reg.arq[0], [7, null, null, 'ErroGravarDrive 403']);
  assert.deepEqual(d.reg.fila, [[1, false, 'ErroGravarDrive 403']]);
  assert.ok(!JSON.stringify(d.reg).includes('segredo-vazado'), 'a mensagem do erro não é gravada');
});

test('Drive recusando tudo: para depois de 5 falhas em vez de insistir', async () => {
  const d = deps({ motivo: null, itens: [item()] });
  d.db.pendentes = async () => Array.from({ length: 10 }, (_, i) => ({ id: i + 1 }));
  d.drive.pasta = async () => { const e = new Error('x'); e.name = 'ErroListarDrive'; e.status = 401; throw e; };
  const r = await (await executar(req(), d)).json();
  assert.equal(r.falhas, 5);
});

test('falha ao ler a fila devolve 500 sem detalhe', async () => {
  const d = deps(null); d.db.pendentes = async () => { throw new Error('banco caiu: senha=123'); };
  const res = await executar(req(), d); assert.equal(res.status, 500);
  assert.ok(!(await res.text()).includes('senha'));
});
