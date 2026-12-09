// Texto de um arquivo .docx (zip com word/document.xml), sem dependências. Roda em Deno e em Node 18+.
const u16 = (b, i) => b[i] | (b[i + 1] << 8), u32 = (b, i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;
async function inflar(dados) {
  const fluxo = new Blob([dados]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(fluxo).arrayBuffer());
}
export async function lerEntrada(zip, nome) {
  let fim = -1;
  for (let i = zip.length - 22; i >= Math.max(0, zip.length - 70000); i--) if (u32(zip, i) === 0x06054b50) { fim = i; break; }
  if (fim < 0) throw new Error('ArquivoInvalido');
  let p = u32(zip, fim + 16);
  for (let n = u16(zip, fim + 10); n > 0; n--) {
    if (u32(zip, p) !== 0x02014b50) throw new Error('ArquivoInvalido');
    const metodo = u16(zip, p + 10), tam = u32(zip, p + 20), nomeLen = u16(zip, p + 28), extra = u16(zip, p + 30), com = u16(zip, p + 32), local = u32(zip, p + 42);
    const este = new TextDecoder().decode(zip.subarray(p + 46, p + 46 + nomeLen));
    if (este === nome) {
      const ini = local + 30 + u16(zip, local + 26) + u16(zip, local + 28), bruto = zip.subarray(ini, ini + tam);
      return metodo === 0 ? bruto : inflar(bruto);
    }
    p += 46 + nomeLen + extra + com;
  }
  throw new Error('SemTexto');
}
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
export function textoDoXml(x) {
  return x.replace(/<w:tab\/>/g, '\t').replace(/<\/w:tc>/g, ' | ').replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '')
    .replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos);/gi, (_, e) => e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENT[e.toLowerCase()])
    .replace(/ \| \n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
export async function textoDeDocx(bytes) { return textoDoXml(new TextDecoder().decode(await lerEntrada(bytes, 'word/document.xml'))); }
