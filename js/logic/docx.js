// Gerador mínimo de .docx (Word) sem dependências: ZIP sem compressão + XML. Roda no navegador e no Node (testes).
// Entrada: blocos neutros (ver modelos.js). Tudo o que é texto passa por esc().
import { IDENTIDADE as I } from './identidade.js';

const enc = new TextEncoder();
const esc = s => String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ---------- ZIP (método 0 = sem compressão) ----------
const TAB = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
export const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = TAB[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
export function zip(arquivos, agora = new Date()) {
  const d = ((agora.getFullYear() - 1980) << 9) | ((agora.getMonth() + 1) << 5) | agora.getDate(), h = (agora.getHours() << 11) | (agora.getMinutes() << 5) | (agora.getSeconds() >> 1);
  const partes = [], central = []; let pos = 0;
  const u16 = n => [n & 255, (n >> 8) & 255], u32 = n => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
  for (const [nome, dados] of arquivos) {
    const n = enc.encode(nome), c = crc32(dados);
    const loc = Uint8Array.from([0x50, 0x4B, 3, 4, ...u16(20), ...u16(0x0800), ...u16(0), ...u16(h), ...u16(d), ...u32(c), ...u32(dados.length), ...u32(dados.length), ...u16(n.length), ...u16(0)]);
    partes.push(loc, n, dados);
    central.push(Uint8Array.from([0x50, 0x4B, 1, 2, ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(h), ...u16(d), ...u32(c), ...u32(dados.length), ...u32(dados.length), ...u16(n.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(pos)]), n);
    pos += loc.length + n.length + dados.length;
  }
  const tc = central.reduce((a, x) => a + x.length, 0);
  const fim = Uint8Array.from([0x50, 0x4B, 5, 6, ...u16(0), ...u16(0), ...u16(arquivos.length), ...u16(arquivos.length), ...u32(tc), ...u32(pos), ...u16(0)]);
  const todos = [...partes, ...central, fim], saida = new Uint8Array(todos.reduce((a, x) => a + x.length, 0)); let o = 0;
  for (const x of todos) { saida.set(x, o); o += x.length; } return saida;
}

// ---------- WordprocessingML ----------
// Padrão ABNT (NBR 14724): A4, margens 3/3/2/2 cm, Arial 12, entrelinhas 1,5, parágrafo com recuo de 1,25 cm, texto justificado.
// Campos de preenchimento (marcadores [preencher], [CONFERIR], [DECIDIR], [CONFIRMAR], [PROPOSTA] e linhas ____) saem em negrito com marca-texto amarelo.
export const ABNT = { fonte: 'Arial', corpo: 24, tabela: 20, entrelinha: 360, recuo: 709, margens: { topo: 1701, esquerda: 1701, base: 1134, direita: 1134 } };
const MARCA = /(\[(?:preencher|conferir|decidir|confirmar|proposta)[^\]]*\]|_{3,})/i;
const run1 = (t, o = {}, marca = false) => `<w:r><w:rPr>${o.b || marca ? '<w:b/>' : ''}${o.i ? '<w:i/>' : ''}${o.cor && !marca ? `<w:color w:val="${o.cor}"/>` : ''}${o.sz ? `<w:sz w:val="${o.sz}"/><w:szCs w:val="${o.sz}"/>` : ''}${marca ? '<w:highlight w:val="yellow"/>' : ''}</w:rPr><w:t xml:space="preserve">${esc(t)}</w:t></w:r>`;
const run = (t, o = {}) => (o.semMarca ? [t] : String(t).split(MARCA)).map((x, i) => x === '' ? '' : run1(x, o, !o.semMarca && i % 2 === 1)).join('');
const par = (conteudo, { estilo, extra = '' } = {}) => `<w:p><w:pPr>${estilo ? `<w:pStyle w:val="${estilo}"/>` : ''}${extra}</w:pPr>${conteudo}</w:p>`;
const borda = (cor = I.corLinha, sz = 4) => ['top', 'left', 'bottom', 'right'].map(l => `<w:${l} w:val="single" w:sz="${sz}" w:space="0" w:color="${cor}"/>`).join('');
const celula = (conteudo, { w, fundo, altura } = {}) => (conteudo = conteudo.replace(/<w:p><w:pPr>/g, '<w:p><w:pPr><w:pStyle w:val="Tab"/>'), `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/><w:tcBorders>${borda()}</w:tcBorders>${fundo ? `<w:shd w:val="clear" w:color="auto" w:fill="${fundo}"/>` : ''}<w:tcMar><w:top w:w="80" w:type="dxa"/><w:left w:w="110" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:right w:w="110" w:type="dxa"/></w:tcMar></w:tcPr>${conteudo}</w:tc>`);
const CAMPO = 'FFF9C4'; // fundo das células a preencher
const tabela = (colunas, linhas) => `<w:tbl><w:tblPr><w:tblW w:w="${colunas.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${colunas.map(w => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${linhas.join('')}</w:tbl>`;
const linha = (cels, altura) => `<w:tr><w:trPr><w:cantSplit/>${altura ? `<w:trHeight w:val="${altura}" w:hRule="atLeast"/>` : ''}</w:trPr>${cels.join('')}</w:tr>`;
const vazio = () => par('', {});
const LARG = 11906 - ABNT.margens.esquerda - ABNT.margens.direita; // largura útil (A4, margens ABNT)

function bloco(b) {
  if (b.t === 'titulo') return par(run(b.texto), { estilo: 'Titulo' }) + (b.sub ? par(run(b.sub), { estilo: 'Dica' }) : '');
  if (b.t === 'quadro') return tabela([3000, LARG - 3000], b.linhas.map(([r, v]) => linha([celula(par(run(r, { b: true, cor: I.cor }), {}), { w: 3000, fundo: I.corSuave }), celula(par(run(v || '[preencher]'), {}), { w: LARG - 3000, fundo: v ? undefined : CAMPO })]))) + vazio();
  if (b.t === 'secao') return par(run(b.titulo), { estilo: 'Secao' }) + (b.dica ? par(run(b.dica), { estilo: 'Dica' }) : '') + tabela([LARG], [linha([celula(par(run('[preencher]'), {}), { w: LARG, fundo: CAMPO })], b.altura || 1700)]) + vazio();
  if (b.t === 'lista') return par(run(b.titulo), { estilo: 'Secao' }) + b.itens.map(x => par(run('•  ' + x), { extra: '<w:ind w:left="709" w:hanging="360"/><w:jc w:val="both"/>' })).join('');
  if (b.t === 'nota') return par(run(b.texto, { sz: 18, cor: I.corAviso }), { estilo: 'Tab' });
  if (b.t === 'tabela') { const n = b.colunas.length, w = Math.floor(LARG / n), cols = b.colunas.map((_, i) => (i === n - 1 ? LARG - w * (n - 1) : w));
    return par(run(b.titulo), { estilo: 'Secao' }) + tabela(cols, [linha(b.colunas.map((c, i) => celula(par(run(c, { b: true, cor: I.cor }), {}), { w: cols[i], fundo: I.corSuave }))), ...Array.from({ length: b.linhas || 3 }, () => linha(cols.map(w => celula(par('', {}), { w, fundo: CAMPO })), 520))]) + vazio(); }
  if (b.t === 'assinaturas') { const n = b.quem.length, w = Math.floor(LARG / n), cols = b.quem.map((_, i) => (i === n - 1 ? LARG - w * (n - 1) : w));
    return par(run(b.titulo || 'Responsáveis'), { estilo: 'Secao' }) + tabela(cols, [linha(b.quem.map(([papel, cargo], i) => celula(par('', {}) + par('', {}) + par(run('______________________________', { cor: I.corLinha, semMarca: true }), {}) + par(run(papel, { b: true, cor: I.cor }), {}) + par(run(cargo || 'Cargo: ____________'), {}) + par(run('Data: ____ / ____ / ________', { sz: 18, cor: I.corApoio }), {}), { w: cols[i] })), 1900)]);
  }
  // Blocos com conteúdo já escrito (documentos construídos a partir de uma fonte, como o PDI).
  if (b.t === 'paragrafos') return (b.titulo ? par(run(b.titulo), { estilo: 'Secao' }) : '') + (b.dica ? par(run(b.dica), { estilo: 'Dica' }) : '') + b.itens.map(x => par(run(x), { estilo: 'Corpo' })).join('');
  if (b.t === 'aviso') return tabela([LARG], [linha([celula(par(run(b.titulo, { b: true, cor: I.corAviso }), {}) + b.itens.map(x => par(run(x, { sz: 20 }), {})).join(''), { w: LARG, fundo: 'FFF6E0' })])]) + vazio();
  if (b.t === 'tabelaCheia') { const n = b.colunas.length, fr = b.larguras || b.colunas.map(() => 1), tot = fr.reduce((a, c) => a + c, 0);
    const cols = fr.map((f, i) => (i === n - 1 ? 0 : Math.floor(LARG * f / tot))); cols[n - 1] = LARG - cols.reduce((a, c) => a + c, 0);
    const lin = (cels, o = {}) => linha(cels.map((c, i) => celula(par(run(c || '', o), {}), { w: cols[i], fundo: o.fundo || (c === '[preencher]' ? CAMPO : undefined) })), o.altura);
    return (b.titulo ? par(run(b.titulo), { estilo: 'Secao' }) : '') + (b.dica ? par(run(b.dica), { estilo: 'Dica' }) : '')
      + tabela(cols, [lin(b.colunas, { b: true, cor: I.cor, fundo: I.corSuave, sz: 18 }), ...b.linhas.map(l => lin(l, { sz: 18 })), ...Array.from({ length: b.extras || 0 }, () => lin(b.colunas.map(() => ''), { altura: 480, fundo: CAMPO }))]) + vazio(); }
  return '';
}

function png(dados) { const v = new DataView(dados.buffer, dados.byteOffset); return { w: v.getUint32(16), h: v.getUint32(20) }; }

/** doc: { blocos, codigo, versao, emitido } · logo: Uint8Array (PNG). Devolve os bytes do .docx. */
export function montarDocx({ blocos, codigo, versao = I.versaoPadrao, emitido = '' }, logo) {
  const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
  const { w: pw, h: ph } = png(logo), cx = 1872000, cy = Math.round(cx * ph / pw);
  const imagem = `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="1" name="Logotipo" descr="Logotipo da ${esc(I.instituicao)}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="1" name="logo-integra.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdLogo"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  const campo = c => `<w:fldSimple w:instr="${c}"><w:r><w:rPr><w:sz w:val="20"/></w:rPr><w:t>1</w:t></w:r></w:fldSimple>`;
  const cabecalho = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr ${NS}>${par(imagem + `<w:r><w:tab/></w:r>` + campo('PAGE'), { estilo: 'Tab', extra: `<w:pBdr><w:bottom w:val="single" w:sz="12" w:space="4" w:color="${I.cor}"/></w:pBdr><w:tabs><w:tab w:val="right" w:pos="${LARG}"/></w:tabs>` })}</w:hdr>`;
  const rodape = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr ${NS}>${par(run(`${codigo} · versão ${versao}${emitido ? ' · emitido em ' + emitido : ''}`, { sz: 16, cor: I.corApoio }) + `<w:r><w:tab/></w:r>` + run(I.subtitulo, { sz: 16, cor: I.corApoio }), { estilo: 'Tab', extra: `<w:pBdr><w:top w:val="single" w:sz="4" w:space="4" w:color="${I.corLinha}"/></w:pBdr><w:tabs><w:tab w:val="right" w:pos="${LARG}"/></w:tabs>` })}${par(run(I.rodape, { sz: 14, cor: I.corApoio }), { estilo: 'Tab' })}</w:ftr>`;
  const corpo = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}><w:body>${blocos.map(bloco).join('')}<w:sectPr><w:headerReference w:type="default" r:id="rIdCab"/><w:footerReference w:type="default" r:id="rIdRod"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="${ABNT.margens.topo}" w:right="${ABNT.margens.direita}" w:bottom="${ABNT.margens.base}" w:left="${ABNT.margens.esquerda}" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const estilo = (id, nome, ppr, rpr) => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${nome}"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr>${ppr}</w:pPr><w:rPr>${rpr}</w:rPr></w:style>`;
  const estilos = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${ABNT.fonte}" w:hAnsi="${ABNT.fonte}" w:cs="${ABNT.fonte}" w:eastAsia="${ABNT.fonte}"/><w:color w:val="${I.corTexto}"/><w:sz w:val="${ABNT.corpo}"/><w:szCs w:val="${ABNT.corpo}"/><w:lang w:val="pt-BR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="${ABNT.entrelinha}" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>`
    + estilo('Titulo', 'Título', '<w:keepNext/><w:spacing w:before="120" w:after="240" w:line="276" w:lineRule="auto"/><w:jc w:val="center"/>', `<w:b/><w:caps/><w:color w:val="${I.cor}"/><w:sz w:val="32"/><w:szCs w:val="32"/>`)
    + estilo('Secao', 'Seção', '<w:keepNext/><w:spacing w:before="360" w:after="120"/>', `<w:b/><w:caps/><w:color w:val="${I.cor}"/><w:sz w:val="24"/><w:szCs w:val="24"/>`)
    + estilo('Dica', 'Dica', '<w:keepNext/><w:spacing w:after="120" w:line="240" w:lineRule="auto"/><w:jc w:val="both"/>', `<w:i/><w:color w:val="${I.corApoio}"/><w:sz w:val="20"/><w:szCs w:val="20"/>`)
    + estilo('Corpo', 'Corpo de texto', `<w:spacing w:after="0" w:line="${ABNT.entrelinha}" w:lineRule="auto"/><w:ind w:firstLine="${ABNT.recuo}"/><w:jc w:val="both"/>`, '')
    + estilo('Tab', 'Tabela e cabeçalho', '<w:spacing w:after="0" w:line="240" w:lineRule="auto"/>', `<w:sz w:val="${ABNT.tabela}"/><w:szCs w:val="${ABNT.tabela}"/>`) + '</w:styles>';
  const tipos = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`;
  const relsDoc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdSt" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rIdCab" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/><Relationship Id="rIdRod" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>`;
  // a imagem é usada no CABEÇALHO: a relação precisa estar nas relações do cabeçalho, senão o Word mostra a imagem quebrada
  const relsCab = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdLogo" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/logo.png"/></Relationships>`;
  const titulo = blocos.find(b => b.t === 'titulo')?.texto || codigo;
  const core = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${esc(titulo)} · ${esc(codigo)}</dc:title><dc:creator>${esc(I.instituicao)}</dc:creator></cp:coreProperties>`;
  const f = (n, s) => [n, typeof s === 'string' ? enc.encode(s) : s];
  return zip([f('[Content_Types].xml', tipos), f('_rels/.rels', rels), f('word/document.xml', corpo), f('word/styles.xml', estilos), f('word/header1.xml', cabecalho), f('word/footer1.xml', rodape), f('word/_rels/document.xml.rels', relsDoc), f('word/_rels/header1.xml.rels', relsCab), f('word/media/logo.png', logo), f('docProps/core.xml', core)]);
}
