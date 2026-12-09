// Função "previas": leitura de .docx e núcleo com Drive e banco falsos (sem rede).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { textoDeDocx, textoDoXml } from '../supabase/functions/previas/docx.js';
import { tratar } from '../supabase/functions/previas/nucleo.js';

test('textoDoXml: parágrafos, células e entidades', () => {
  assert.equal(textoDoXml('<w:p><w:r><w:t>A &amp; B</w:t></w:r></w:p><w:tc><w:p><w:t>x</w:t></w:p></w:tc><w:tc><w:p><w:t>y</w:t></w:p></w:tc>'), 'A & B\nx\n | y\n |');
});
test('textoDeDocx lê um .docx gerado pelo próprio sistema', async () => {
  const dir = 'tests/saida'; const f = readdirSync(dir).find(n => n.endsWith('.docx'));
  if (!f) return; // sem amostra local: o teste de interface gera .docx e cobre o formato
  const t = await textoDeDocx(new Uint8Array(readFileSync(`${dir}/${f}`)));
  assert.ok(t.length > 20);
});
const ev = (id, extra = {}) => ({ id, versao: 1, dados: { id, driveId: 'a'.repeat(12), previaTexto: 'velho', ...extra } });
const cadeia = (dado, aoGravar) => { const p = new Proxy(() => {}, { get: (_, k) => k === 'then' ? r => r(dado) : k === 'maybeSingle' ? async () => dado : k === 'update' ? d => { aoGravar?.(d); return cadeia({ error: null }); } : () => p }); return p; };
function deps({ papel = 'gestor', logado = true, regs = [ev('EV-1')] } = {}) {
  const gravados = [];
  const servico = { from: t => t === 'membros' ? cadeia({ data: papel ? { papel } : null }) : cadeia({ data: regs }, d => gravados.push(d)) };
  return { gravados, projeto: 'p', origens: ['https://x'], formatar: i => i, servico,
    supabaseDeUsuario: () => ({ auth: { getUser: async () => logado ? { data: { user: { id: 'u' } } } : { error: {} } } }),
    drive: { baixar: async () => ({ bytes: new Uint8Array(0), modifiedTime: '2026-12-09T00:00:00Z' }) } };
}
const req = (t = 'tok', m = 'POST') => new Request('http://x/previas', { method: m, headers: t ? { authorization: 'Bearer ' + t } : {} });
test('segurança: sem login, sem papel e método errado', async () => {
  assert.equal((await tratar(req(null), deps())).status, 401);
  assert.equal((await tratar(req(), deps({ logado: false }))).status, 401);
  assert.equal((await tratar(req(), deps({ papel: 'executor' }))).status, 403);
  assert.equal((await tratar(req('t', 'GET'), deps())).status, 405);
});
test('arquivo ilegível vira falha por evidência, sem derrubar o lote', async () => {
  const d = deps({ regs: [ev('EV-1'), ev('EV-2', { driveId: '' })] });
  const j = await (await tratar(req(), d)).json();
  assert.equal(j.falhas.length, 1); assert.equal(j.falhas[0].id, 'EV-1'); assert.equal(d.gravados.length, 0);
});
