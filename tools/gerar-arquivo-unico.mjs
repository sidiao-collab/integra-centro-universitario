// Gera integra-arquivo-unico.html: todo o sistema (modo demonstrativo) em UM arquivo que abre com
// duplo clique ou toque, sem servidor. Uso: npm install && node tools/gerar-arquivo-unico.mjs
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
const raiz = fileURLToPath(new URL('..', import.meta.url)), ler = f => readFileSync(raiz + f, 'utf8');
const dataLogo = 'data:image/png;base64,' + readFileSync(raiz + 'assets/logo-integra.png').toString('base64');
const r = await build({ entryPoints: [raiz + 'js/main.js'], bundle: true, format: 'iife', write: false, minify: true, charset: 'utf8', target: 'es2020', external: ['https://*'], plugins: [{ name: 'config-local', setup(b) { b.onResolve({ filter: /\/config\.js$/ }, () => ({ path: raiz + 'js/config.example.js' })); } }], legalComments: 'none' });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script').split('assets/logo-integra.png').join(dataLogo);
const css = ['css/marca.css', 'css/app.css'].map(ler).join('\n') + '\n@media print {\n' + ler('css/impressao.css').replace(/@page[^}]*}/, '') + '\n}\n@page { size: A4 portrait; margin: 16mm 14mm; }';
const h = t => `'sha256-${createHash('sha256').update(t).digest('base64')}'`;
let html = ler('index.html');
html = html.replace(/<link rel="stylesheet"[^>]*>\s*/g, '').replace('</head>', `<style>${css}</style>\n</head>`)
  .replace('<script type="module" src="js/main.js"></script>', `<script>${js}</script>`)
  .replace(/script-src [^;]*;/, `script-src ${h(js)} https://esm.sh;`).replace(/style-src [^;]*;/, `style-src ${h(css)};`)
  .replace("default-src 'self'", "default-src 'none'");
// marca embutida: o arquivo único não depende da pasta assets/
for (const f of ['assets/logo-integra.png', 'assets/icone-integra.png']) html = html.split(f).join('data:image/png;base64,' + readFileSync(raiz + f).toString('base64'));
writeFileSync(raiz + 'integra-arquivo-unico.html', html);
console.log('integra-arquivo-unico.html', (html.length / 1024).toFixed(0) + ' kB');
