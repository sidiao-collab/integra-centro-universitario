import test from 'node:test';
import assert from 'node:assert/strict';
import { sha256Hex, hashValido, hashEmBlocos, hashCurto, ehPdf, anexosSelaveis, calcularSelos } from '../js/logic/selo.js';

test('selo: SHA-256 conhecido ("abc"), mesmo hash para os mesmos bytes e hash diferente se um byte muda', async () => {
  const abc = new TextEncoder().encode('abc');
  assert.equal(await sha256Hex(abc), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(await sha256Hex(abc.buffer), await sha256Hex(new Uint8Array([97, 98, 99])));
  assert.notEqual(await sha256Hex(new Uint8Array([97, 98, 100])), await sha256Hex(abc));
  assert.ok(hashValido(await sha256Hex(abc))); assert.ok(!hashValido('ABC')); assert.ok(!hashValido('a'.repeat(63)));
  assert.equal(hashEmBlocos('a'.repeat(16)), 'aaaaaaaa aaaaaaaa'); assert.equal(hashCurto('a'.repeat(64)).length, 19);
});

test('selo: só PDF com caminho guardado, e nunca de evidência sigilosa', async () => {
  assert.ok(ehPdf('Relato.PDF')); assert.ok(!ehPdf('relato.docx')); assert.ok(!ehPdf(null));
  const e = { classificacao: 'restrito', anexos: [{ nome: 'a.pdf', caminho: 'p/E/a.pdf' }, { nome: 'b.docx', caminho: 'p/E/b.docx' }, { nome: 'c.pdf', caminho: null }] };
  assert.deepEqual(anexosSelaveis(e).map(a => a.nome), ['a.pdf']);
  assert.deepEqual(anexosSelaveis({ ...e, classificacao: 'sigiloso' }), []);
  assert.deepEqual(anexosSelaveis({ classificacao: 'interno', anexo: { nome: 'x.pdf', caminho: 'p/E/x.pdf' } }).map(a => a.nome), ['x.pdf'], 'registro antigo com um só anexo');
  const lidos = []; const r = await calcularSelos(e, async c => { lidos.push(c); return new TextEncoder().encode('abc'); });
  assert.deepEqual(lidos, ['p/E/a.pdf']); assert.equal(r[0].sha256, 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});
