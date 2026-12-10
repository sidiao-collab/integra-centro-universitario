// Modelos de documento (Word): padrão institucional, conteúdo da tarefa, escape e integridade do arquivo .docx.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { documentoDe, MODELOS } from '../js/logic/modelos.js';
import { montarDocx, crc32 } from '../js/logic/docx.js';
import { IDENTIDADE } from '../js/logic/identidade.js';
import { baseInicial } from '../data/seed.js';
import { INDICADORES_2017 } from '../data/iaie-2017.js';

const logo = new Uint8Array(readFileSync(new URL('../assets/logo-integra.png', import.meta.url)));
const cartao = { ...baseInicial().cartoes.find(c => c.id === 'IND-3.5'), titulo: 'Teste <b>&"' };
const ctx = { cargoExecutor: 'NUPEEX', cargoAprovador: 'Coordenação Acadêmica', catalogo: INDICADORES_2017, emitido: '09/12/2026' };

/** Lê o ZIP pelo diretório central e confere o CRC de cada parte. */
function ler(zip) {
  const v = new DataView(zip.buffer, zip.byteOffset, zip.length), fim = zip.length - 22; assert.equal(v.getUint32(fim, true), 0x06054b50, 'fim do diretório central');
  const n = v.getUint16(fim + 10, true); let p = v.getUint32(fim + 16, true); const partes = {};
  for (let i = 0; i < n; i++) {
    assert.equal(v.getUint32(p, true), 0x02014b50); const metodo = v.getUint16(p + 10, true), crc = v.getUint32(p + 16, true), tam = v.getUint32(p + 24, true), nome = v.getUint16(p + 28, true), extra = v.getUint16(p + 30, true), com = v.getUint16(p + 32, true), loc = v.getUint32(p + 42, true);
    const nm = new TextDecoder().decode(zip.subarray(p + 46, p + 46 + nome)), ini = loc + 30 + v.getUint16(loc + 26, true) + v.getUint16(loc + 28, true);
    const bruto = zip.subarray(ini, ini + tam), dados = metodo === 0 ? bruto : inflateRawSync(bruto); assert.equal(crc32(dados), crc, 'CRC de ' + nm); partes[nm] = dados; p += 46 + nome + extra + com;
  }
  return partes;
}
const texto = b => new TextDecoder().decode(b);

test('o .docx é um ZIP íntegro com as partes que o Word exige e o logotipo original', () => {
  const partes = ler(montarDocx(documentoDe('relatorio', cartao, ctx), logo));
  for (const n of ['[Content_Types].xml', '_rels/.rels', 'word/document.xml', 'word/styles.xml', 'word/header1.xml', 'word/footer1.xml', 'word/_rels/document.xml.rels', 'word/_rels/header1.xml.rels', 'word/media/logo.png', 'docProps/core.xml']) assert.ok(partes[n], n);
  assert.deepEqual([...partes['word/media/logo.png']], [...logo], 'logotipo sem alteração');
  assert.match(texto(partes['word/header1.xml']), /r:embed="rIdLogo"[\s\S]*PAGE/, 'logotipo e número da página no cabeçalho (ABNT: canto superior direito)');
  assert.match(texto(partes['word/_rels/header1.xml.rels']), /Id="rIdLogo"[^>]*Target="media\/logo\.png"/, 'o cabeçalho enxerga a imagem');
  assert.match(texto(partes['word/footer1.xml']), /REL-IND-3\.5 · versão 1\.0 · emitido em 09\/12\/2026[\s\S]*Faculdades Integradas da América do Sul[\s\S]*Não inclua nomes com CPF/);
});

test('padrão: cores e fonte vêm da identidade; A4; texto da tarefa escapado; dados preenchidos', () => {
  const partes = ler(montarDocx(documentoDe('relatorio', cartao, ctx), logo)), doc = texto(partes['word/document.xml']), est = texto(partes['word/styles.xml']);
  assert.ok(est.includes(`w:fill`) || est.includes(IDENTIDADE.cor)); assert.ok(est.includes(IDENTIDADE.fonte) && est.includes(`w:val="${IDENTIDADE.cor}"`));
  assert.match(doc, /w:pgSz w:w="11906" w:h="16838"/);
  assert.match(doc, /w:pgMar w:top="1701" w:right="1134" w:bottom="1134" w:left="1701"/, 'margens ABNT 3/2/2/3 cm');
  assert.match(est, /w:ascii="Arial"[\s\S]*w:sz w:val="24"[\s\S]*w:line="480"/, 'Arial 12, entrelinha dupla');
  assert.match(est, /w:styleId="Corpo"[\s\S]*w:firstLine="709"[\s\S]*w:jc w:val="both"/, 'recuo de 1,25 cm e texto justificado');
  assert.match(doc, /w:highlight w:val="yellow"/, 'campos a preencher em destaque');
  assert.match(texto(ler(montarDocx({ blocos: [{ t: 'titulo', texto: 'T' }, { t: 'paragrafos', itens: ['Texto com [CONFERIR: x] e [preencher: data].'] }], codigo: 'X' }, logo))['word/document.xml']), /w:highlight[^>]*\/><\/w:rPr><w:t[^>]*>\[CONFERIR: x\]/, 'marcadores destacados no corpo');
  assert.ok(doc.includes('IND-3.5 · Teste &lt;b&gt;&amp;&quot;') && !doc.includes('<b>'), 'escape');
  assert.match(doc, /Critério de aceite[\s\S]*1\. O que este documento comprova[\s\S]*5\. Melhorias[\s\S]*NUPEEX[\s\S]*Regulamento da extensão[\s\S]*Não envie listas com nome e CPF/);
  assert.ok(doc.includes(`w:fill="${IDENTIDADE.corSuave}"`));
});

test('os três modelos existem, têm código próprio e a mesma moldura', () => {
  for (const [tipo, m] of Object.entries(MODELOS)) {
    const d = documentoDe(tipo, cartao, ctx); assert.equal(d.codigo, `${m.sigla}-IND-3.5`); assert.equal(d.blocos[0].texto, m.rotulo);
    const partes = ler(montarDocx(d, logo)); assert.match(texto(partes['word/header1.xml']), /rIdLogo/); assert.match(texto(partes['word/footer1.xml']), new RegExp(m.sigla));
    assert.match(texto(partes['word/document.xml']), /headerReference[\s\S]*footerReference/);
  }
  assert.match(texto(ler(montarDocx(documentoDe('ata', cartao, ctx), logo))['word/document.xml']), /Participantes[\s\S]*Deliberações[\s\S]*Encaminhamentos[\s\S]*Responsável \(cargo\)/);
  assert.throws(() => documentoDe('carta', cartao, ctx), /Modelo inválido/);
});

test('todas as tarefas geram o relatório sem erro', () => {
  for (const c of baseInicial().cartoes) ler(montarDocx(documentoDe('relatorio', c, ctx), logo));
});
