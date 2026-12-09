// Selo de integridade: SHA-256 de um arquivo (feito no navegador, o arquivo nunca sai do aparelho) e regras de quando selar.
// A regra de quem pode selar existe também em supabase/migrations/0019_selos.sql: o que vale é o servidor.
const HEX = /^[0-9a-f]{64}$/;

/** SHA-256 em hexadecimal minúsculo. Aceita ArrayBuffer ou Uint8Array. */
export async function sha256Hex(bytes) {
  const buf = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}
export const hashValido = h => HEX.test(String(h || ''));
export const ehPdf = nome => /\.pdf$/i.test(String(nome || ''));
/** Mostra o hash em blocos de 8 para conferência visual: "a1b2c3d4 e5f6…". */
export const hashEmBlocos = h => (String(h).match(/.{1,8}/g) || []).join(' ');
export const hashCurto = h => String(h).slice(0, 12) + '…' + String(h).slice(-6);

/** Anexos de uma evidência que recebem selo: PDF com caminho guardado, e só de evidência que não seja sigilosa. */
export function anexosSelaveis(e) {
  if (!e || e.classificacao === 'sigiloso') return [];
  const lista = e.anexos?.length ? e.anexos : e.anexo ? [e.anexo] : [];
  return lista.filter(a => a?.caminho && ehPdf(a.nome));
}

/** Calcula os selos dos anexos. `ler(caminho)` devolve os bytes do arquivo guardado. */
export async function calcularSelos(e, ler) {
  const out = [];
  for (const a of anexosSelaveis(e)) out.push({ caminho: a.caminho, nome: a.nome, sha256: await sha256Hex(await ler(a.caminho)) });
  return out;
}
