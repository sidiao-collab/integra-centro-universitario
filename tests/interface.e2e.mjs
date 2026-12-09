// Testes de interface no navegador (Playwright + Chrome), em modo demonstrativo local.
// Serve o repositório em um SUBDIRETÓRIO, como no GitHub Pages (https://USUARIO.github.io/REPOSITORIO/).
// Executar: node tests/interface.e2e.mjs   (variável CHROME aponta para o executável, se necessário)
import http from 'node:http';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

let chromium;
try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = await import('/opt/npm-tools/node_modules/playwright/index.mjs')); }

const RAIZ = fileURLToPath(new URL('..', import.meta.url)), PREFIXO = '/REPOSITORIO/', SAIDA = join(RAIZ, 'tests', 'saida');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.md': 'text/markdown', '.png': 'image/png' };
const pedidos404 = [];
const srv = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (!u.pathname.startsWith(PREFIXO)) { pedidos404.push(u.pathname); res.writeHead(404).end('fora do subdiretório'); return; }
  // no Windows normalize() devolve "\"; sem converter, a troca abaixo não casa e o teste abre o Supabase real
  let rel = normalize(decodeURIComponent(u.pathname.slice(PREFIXO.length))).replaceAll('\\', '/') || 'index.html'; if (rel === '.' || rel.endsWith('/')) rel = 'index.html';
  if (rel === 'js/config.js') rel = 'js/config.example.js'; // os testes rodam sempre no modo local, qualquer que seja a configuração publicada
  try { const dados = await readFile(join(RAIZ, rel)); res.writeHead(200, { 'content-type': MIME[extname(rel)] || 'application/octet-stream' }).end(dados); }
  catch { pedidos404.push(u.pathname); res.writeHead(404).end('não encontrado'); }
});
await new Promise(r => srv.listen(0, r));
const BASE = `http://localhost:${srv.address().port}${PREFIXO}`;
await mkdir(SAIDA, { recursive: true });

const exe = process.env.CHROME || (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
const nav = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
{ const nc = nav.newContext.bind(nav); nav.newContext = (o = {}) => nc({ serviceWorkers: 'block', ...o }); } // o service worker só entra no caso do aplicativo instalável
const resultados = []; const errosJS = [];
async function caso(nome, fn) { try { await fn(); resultados.push(['ok', nome]); console.log('ok  -', nome); } catch (e) { resultados.push(['FALHOU', nome, e.message]); console.log('FALHOU -', nome, '\n   ', e.message.split('\n').slice(0, 6).join(' | ')); try { await A.screenshot({ path: join(SAIDA, 'falha-' + resultados.length + '.png') }); } catch {} } }
const vigiar = pg => { pg.on('pageerror', e => errosJS.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errosJS.push(m.text()); }); return pg; };
const como = (pg, perfil) => pg.selectOption('select[data-ac="trocar-perfil"]', perfil);
const fase = (pg, id) => pg.evaluate(i => globalThis.__app.store.get('cartoes', i).fase, id);
const moverPeloMenu = (pg, id, destino) => pg.selectOption(`.cartao[data-id="${id}"] select[data-ac="mover"]`, destino);
const enviarForm = pg => pg.locator('dialog[open] form.formulario button[type=submit]').last().click();
const fecharDialogos = async pg => { while (await pg.locator('dialog[open]').count()) await pg.locator('dialog[open] .dlg-cab [data-fechar]').last().click(); };

const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
const A = vigiar(await ctx.newPage()), B = vigiar(await ctx.newPage());

await caso('navegação em subdiretório (GitHub Pages): nove abas carregam, sem 404 e sem erro de script', async () => {
  for (const aba of ['hoje', 'painel', 'checklist', 'elegibilidade', 'indicadores', 'cursos', 'kanban', 'evidencias', 'agenda', 'relatorios', 'admin', 'ajuda']) {
    await A.goto(BASE + '#/' + aba); await A.waitForSelector('#conteudo .painel');
    assert.equal(await A.locator('#conteudo h1').count(), 1, aba + ' tem um título principal');
    assert.ok((await A.locator('#conteudo').innerText()).length > 300, aba + ' renderizou');
  }
  await A.goto(BASE + 'index.html#/kanban?curso=odo'); await A.waitForSelector('.cartao');
  assert.equal(await A.locator('.cartao').count(), 3, 'tudo de Odontologia: 2 cartões do curso + técnico em saúde bucal');
  assert.deepEqual(pedidos404, [], 'nenhum recurso pedido fora do subdiretório'); assert.deepEqual(errosJS, []);
  assert.match(await A.locator('#topo-info').innerText(), /Modo demonstrativo · alterações ficam neste navegador/);
  assert.equal(await A.locator('.marca img.marca-logo').getAttribute('alt'), 'Faculdade Integra'); assert.match(await A.locator('.marca').innerText(), /\|\s*Preparação para a visita de recredenciamento/);
  await A.waitForFunction(() => document.querySelector('.marca-logo')?.complete);
  assert.ok(await A.evaluate(() => { const i = document.querySelector('.marca-logo'); return i.complete && i.naturalWidth > 0 && Math.abs(i.naturalWidth / i.naturalHeight - i.width / i.height) < .08; }), 'logotipo carregado e na proporção original');
});

await caso('painel: cada número abre a lista filtrada; contador dos oito começa em zero', async () => {
  await A.goto(BASE + '#/painel'); await A.waitForSelector('.tiles');
  assert.match(await A.locator('.tile').first().innerText(), /0\/8[\s\S]*8 candidatos à conferência/);
  await A.locator('a', { hasText: 'a verificar' }).first().click();
  await A.waitForURL(/elegibilidade\?status=a_verificar/); await A.waitForFunction(() => document.querySelectorAll('article.req').length === 17);
  await A.goto(BASE + '#/cursos?ind=3.5'); await A.waitForSelector('.grade-cursos');
  assert.ok(await A.locator('article.curso').count() >= 5, 'cursos que contribuem para o indicador de extensão');
});

const ID = 'CUR-ODO-ACA';
await caso('duas contas: Odontologia envia evidência; validador devolve; executor complementa; validador aprova', async () => {
  await A.goto(BASE + '#/kanban?curso=odo'); await B.goto(BASE + '#/kanban?curso=odo');
  await como(A, 'coord_odo'); await como(B, 'dir_acad');
  await moverPeloMenu(A, ID, 'execucao'); await A.waitForFunction(i => globalThis.__app.store.get('cartoes', i).fase === 'execucao', ID);
  await A.locator(`.cartao[data-id="${ID}"] .cartao-titulo`).click();
  await A.locator('dialog[open] button[data-ak="nova-ev"]').first().click();
  const f = A.locator('dialog[open] form.formulario');
  await f.locator('[name=titulo]').fill('Relatório agregado fictício da clínica-escola'); await f.locator('[name=concluir]').uncheck();
  assert.equal(await f.locator('[name=origem]').isVisible(), false, 'envio rápido: só três perguntas à vista');
  await f.locator('[name=referencia]').fill('https://repositorio.invalid/odo/relatorio-agregado'); await enviarForm(A);
  await A.waitForFunction(() => globalThis.__app.store.lista('evidencias').length === 1);
  await A.locator('dialog[open] button[data-ak="mover"][data-d="validacao"]').first().click();
  await A.waitForFunction(i => globalThis.__app.store.get('cartoes', i).fase === 'validacao', ID);
  assert.equal(await A.locator(`.cartao[data-id="${ID}"] select[data-ac="mover"]`).count(), 0, 'executor não tem para onde mover em validação');

  // B recebe a atualização SEM recarregar (outra aba do mesmo navegador)
  await B.waitForFunction(i => globalThis.__app.store.get('cartoes', i).fase === 'validacao', ID);
  await B.waitForSelector(`.coluna[data-fase="validacao"] .cartao[data-id="${ID}"]`);
  await B.locator(`.cartao[data-id="${ID}"] .cartao-titulo`).click();
  await B.locator('dialog[open] button[data-ak="mover"][data-d="execucao"]').click();
  await enviarForm(B); // sem justificativa
  assert.match(await B.locator('dialog[open] .f-erro').innerText(), /Preencha/);
  await B.locator('dialog[open] [name=justificativa]').fill('Falta informar o período de supervisão.'); await enviarForm(B);
  await B.waitForFunction(i => globalThis.__app.store.get('cartoes', i).fase === 'execucao', ID);
  await B.evaluate(() => globalThis.__app.abrirEvidencia('EV-0001'));
  await B.locator('dialog[open] button[data-ae="devolver"]').click(); await B.locator('dialog[open] [name=texto]').last().fill('Falta o período de supervisão.'); await enviarForm(B); await fecharDialogos(B);

  await A.waitForFunction(i => globalThis.__app.store.get('cartoes', i).fase === 'execucao', ID); await fecharDialogos(A);
  await A.evaluate(() => globalThis.__app.abrirEvidencia('EV-0001'));
  assert.equal(await A.locator('dialog[open] button[data-ae="aceitar"]').count(), 0, 'executor não vê botão de aceite');
  await A.locator('dialog[open] button[data-ae="complementar"]').click();
  await A.locator('dialog[open] [name=nota]').fill('Incluído o período de supervisão.'); await enviarForm(A);
  await A.waitForFunction(() => globalThis.__app.store.get('evidencias', 'EV-0001').versao === '2'); await fecharDialogos(A); // a versão sobe sozinha
  await moverPeloMenu(A, ID, 'validacao');

  await B.waitForFunction(i => globalThis.__app.store.get('cartoes', i).fase === 'validacao', ID);
  await B.evaluate(() => globalThis.__app.abrirEvidencia('EV-0001'));
  await B.locator('dialog[open] button[data-ae="aceitar"]').click(); await B.locator('dialog[open] [name=texto]').last().fill('Conferido com a referência.'); await enviarForm(B); await fecharDialogos(B);
  await B.evaluate(i => globalThis.__app.abrirCartao(i), ID);
  await B.locator('dialog[open] button[data-ak="mover"][data-d="concluido"]').click();
  await enviarForm(B); assert.match(await B.locator('dialog[open] .f-erro').innerText(), /critério de aceite/);
  await B.locator('dialog[open] [name=aceiteVerificado]').check(); await enviarForm(B);
  await B.waitForFunction(i => globalThis.__app.store.get('cartoes', i).fase === 'concluido', ID);
  assert.equal(await fase(A, ID) === 'concluido' || await A.waitForFunction(i => globalThis.__app.store.get('cartoes', i).fase === 'concluido', ID).then(() => true), true);
});

await caso('após recarga, o histórico aparece para as duas contas', async () => {
  for (const pg of [A, B]) {
    await pg.reload(); await pg.waitForSelector('.cartao');
    await pg.evaluate(i => globalThis.__app.abrirCartao(i), ID);
    await pg.locator('dialog[open] details:has-text("Histórico de mudanças") summary').click();
    const h = await pg.locator('dialog[open] details:has-text("Histórico de mudanças")').innerText();
    for (const t of ['envio à validação', 'devolução', 'aprovação', 'Falta informar o período de supervisão', 'Coordenação de Odontologia', 'Direção Acadêmica']) assert.ok(h.includes(t), 'histórico contém: ' + t);
    await fecharDialogos(pg);
  }
  assert.match(await A.locator('select[data-ac="trocar-perfil"]').inputValue(), /coord_odo/, 'o perfil de cada aba é mantido na recarga');
});

await caso('usuário sem autorização não altera a nota nem acessa a evidência restrita', async () => {
  await como(A, 'coord_enf'); await A.goto(BASE + '#/indicadores?eixo=3'); await A.waitForSelector('table.ind');
  await A.locator('button[data-a="indicador"][data-id="3.5"]').first().click();
  assert.equal(await A.locator('dialog[open] button[data-ai="avaliar"]').count(), 0);
  const negado = await A.evaluate(async () => { const s = globalThis.__app.store; try { await s.gravar([{ col: 'indicadores', rec: { ...s.get('indicadores', '3.5'), nota: 5 } }]); return 'gravou'; } catch (e) { return e.message; } });
  assert.match(negado, /Somente validadores/); await fecharDialogos(A);
  await A.goto(BASE + '#/evidencias'); await A.waitForSelector('table.tabela');
  assert.match(await A.locator('table.tabela tbody tr').first().innerText(), /conteúdo restrito ao seu perfil/);
  await A.locator('button[data-a="evidencia"]').first().click();
  assert.match(await A.locator('dialog[open]').innerText(), /acesso restrito/); assert.ok(!(await A.locator('dialog[open]').innerText()).includes('repositorio.invalid')); await fecharDialogos(A);
  await como(A, 'rep_discente'); await A.goto(BASE + '#/kanban'); await A.waitForSelector('.cartao');
  assert.equal(await A.locator('select[data-ac="mover"]').count(), 0, 'leitor não movimenta'); assert.equal(await A.locator('button[data-a="novo-cartao"]').count(), 0);
});

await caso('edição concorrente: a segunda pessoa é avisada e nada é sobrescrito', async () => {
  await como(A, 'pi'); await como(B, 'dir_acad');
  for (const pg of [A, B]) { await pg.goto(BASE + '#/kanban?tipo=pendencia'); await pg.waitForSelector('.cartao'); await pg.evaluate(() => globalThis.__app.abrirCartao('PEN-MARCA')); await pg.locator('dialog[open] button[data-ak="editar"]').click(); }
  await A.locator('dialog[open] [name=titulo]').fill('Título gravado pela pessoa A'); await enviarForm(A);
  await A.waitForFunction(() => globalThis.__app.store.get('cartoes', 'PEN-MARCA').titulo === 'Título gravado pela pessoa A');
  await B.locator('dialog[open] [name=titulo]').fill('Título da pessoa B'); await enviarForm(B);
  await B.waitForSelector('dialog[open] .f-erro:not([hidden])');
  assert.match(await B.locator('dialog[open] .f-erro').innerText(), /Outra pessoa alterou este registro/);
  assert.equal(await B.evaluate(() => globalThis.__app.store.get('cartoes', 'PEN-MARCA').titulo), 'Título gravado pela pessoa A');
  await fecharDialogos(A); await fecharDialogos(B);
});

await caso('movimentação por teclado (Shift+→ / Shift+←), com foco preservado', async () => {
  await A.goto(BASE + '#/kanban?tipo=pendencia'); await A.waitForSelector('.cartao');
  const c = A.locator('.cartao[data-id="PEN-TSB"]'); await c.focus();
  await A.keyboard.press('Shift+ArrowRight'); await A.waitForFunction(() => globalThis.__app.store.get('cartoes', 'PEN-TSB').fase === 'execucao');
  await A.waitForFunction(() => document.activeElement?.dataset?.id === 'PEN-TSB');
  await A.keyboard.press('Shift+ArrowLeft'); await A.waitForFunction(() => globalThis.__app.store.get('cartoes', 'PEN-TSB').fase === 'fazer');
  await A.locator('.cartao[data-id="PEN-TSB"]').focus(); await A.keyboard.press('Enter');
  await A.waitForSelector('dialog[open]'); assert.match(await A.locator('dialog[open] h2').first().innerText(), /PEN-TSB/);
  assert.ok(await A.evaluate(() => { const d = document.querySelector('dialog[open]'); return document.getElementById(d.getAttribute('aria-labelledby')) === document.activeElement; }), 'diálogo nomeado e com foco no título');
  await A.keyboard.press('Escape'); assert.equal(await A.locator('dialog[open]').count(), 0, 'Esc fecha o diálogo');
  await A.waitForFunction(() => document.activeElement?.dataset?.id === 'PEN-TSB'); // o foco volta ao cartão de origem
});

await caso('arrastar e soltar move o cartão uma etapa', async () => {
  await A.goto(BASE + '#/kanban?tipo=pendencia'); await A.waitForSelector('.cartao');
  // o quadro começa ~775 px abaixo do topo (recomendação, progresso, filtros abertos) e as abas fixas (.abas, 43 px) cobrem o que fica rente ao topo; fora desta faixa o Playwright rola a página no meio do gesto e o arrasto morre antes do dragstart
  await A.evaluate(() => scrollTo(0, document.querySelector('.quadro').getBoundingClientRect().top + scrollY - 260));
  const primeiro = A.locator('.coluna[data-fase="fazer"] .cartao').first(), id = await primeiro.getAttribute('data-id');
  await primeiro.locator('.cid').dragTo(A.locator('.coluna[data-fase="execucao"] h3')); // origem e destino visíveis, sem rolagem no meio do gesto
  await A.waitForFunction(i => globalThis.__app.store.get('cartoes', i).fase === 'execucao', id);
  await A.waitForSelector(`.coluna[data-fase="execucao"] .cartao[data-id="${id}"]`);
});

await caso('celular (390 px): filtros funcionam, menu "Mover" disponível, sem rolagem horizontal da página', async () => {
  const m = await nav.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); const pg = vigiar(await m.newPage());
  await pg.goto(BASE + '#/kanban'); await pg.waitForSelector('.cartao');
  const antes = await pg.locator('.cartao').count();
  await pg.selectOption('select[name=curso]', 'odo'); await pg.waitForURL(/curso=odo/);
  assert.match(await pg.locator('.filtros-ativos').innerText(), /Curso: Odontologia/, 'filtro ativo aparece como etiqueta removível');
  await pg.locator('details.filtros-det summary').tap();
  await pg.selectOption('select[name=risco]', 'alto'); await pg.waitForURL(/risco=alto/);
  const depois = await pg.locator('.cartao').count(); assert.ok(depois > 0 && depois < antes, `filtrou ${antes} → ${depois}`);
  assert.ok(await pg.locator('.cartao select[data-ac="mover"]').first().isVisible());
  assert.equal(await pg.locator('.coluna:visible').count(), 1, 'no celular, uma etapa por vez'); assert.equal(await pg.locator('.barra-inferior .bi:visible').count(), 5); assert.equal(await pg.locator('#abas').isVisible(), false);
  for (const aba of ['hoje', 'painel', 'checklist', 'elegibilidade', 'indicadores', 'cursos', 'evidencias', 'agenda', 'relatorios', 'admin', 'ajuda']) {
    await pg.goto(BASE + '#/' + aba); await pg.waitForSelector('#conteudo .painel');
    const sobra = await pg.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(sobra <= 1, `${aba}: página não rola na horizontal (sobra ${sobra}px)`);
  }
  const alvo = await pg.evaluate(() => [...document.querySelectorAll('.btn:not(.mini), .bi, .etapa')].filter(e => e.offsetParent).map(e => e.getBoundingClientRect().height).reduce((a, b) => Math.min(a, b), 99));
  assert.ok(alvo >= 36, `alvos de toque com altura mínima adequada (${alvo}px)`);
  await pg.screenshot({ path: join(SAIDA, 'celular-kanban.png') }); await m.close();
});

await caso('contraste: textos e estados com razão ≥ 4,5:1; estado nunca só pela cor', async () => {
  await A.goto(BASE + '#/elegibilidade'); await A.waitForSelector('.chip');
  const medir = sel => A.evaluate(s => {
    const rgba = c => { const v = c.match(/[\d.]+/g).map(Number); return [v[0], v[1], v[2], v.length > 3 ? v[3] : 1]; };
    const lum = v => { const k = v.slice(0, 3).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * k[0] + .7152 * k[1] + .0722 * k[2]; };
    const sobre = (c, f) => [0, 1, 2].map(i => c[i] * c[3] + f[i] * (1 - c[3])).concat(1);
    const fundo = el => { const pilha = []; for (let e = el; e; e = e.parentElement) { const b = rgba(getComputedStyle(e).backgroundColor); if (b[3] > 0) { pilha.push(b); if (b[3] === 1) break; } } let f = [255, 255, 255, 1]; while (pilha.length) f = sobre(pilha.pop(), f); return f; };
    return [...document.querySelectorAll(s)].filter(e => e.offsetParent && e.textContent.trim()).map(e => { const f = fundo(e), a = lum(sobre(rgba(getComputedStyle(e).color), f)), b = lum(f); return { r: (Math.max(a, b) + .05) / (Math.min(a, b) + .05), t: e.className + ' "' + e.textContent.trim().slice(0, 24) + '"' }; });
  }, sel);
  const telas = [['#/hoje', '.chip, .hoje-motivo, .hoje-titulo, .rec-rotulo, .rec-texto, .rec-motivo, .btn, .cid, .aba, .selo'], ['#/elegibilidade', '.chip, .btn, .aba, .nota, .meta, dt, a, p'], ['#/kanban', '.chip, .cid, .cartao-raci span, .cartao-pe span, .coluna h3, .cont'], ['#/admin', '.chip, .meta, .avisos-lista li'], ['#/checklist?ver=pendentes', '.chip, .ci-t a, .ci-t .link, .ci-d, .meta-l, .check-pct span, .check-g-pct, .tile small, .prog-txt, .nota'], ['#/painel', '.tile strong, .tile small, .sobre, .resposta h2, .chip']];
  let n = 0;
  for (const [h, sel] of telas) { await A.goto(BASE + h); await A.waitForSelector('#conteudo .painel'); for (const m of await medir(sel)) { n++; assert.ok(m.r >= 4.5, `contraste ${m.r.toFixed(2)} em ${h}: ${m.t}`); } }
  assert.ok(n > 300, `${n} elementos medidos`);
  await A.goto(BASE + '#/elegibilidade');
  const semTexto = await A.evaluate(() => [...document.querySelectorAll('.chip[class*="st-"], .chip.bloq, .chip[class*="ev-"], .chip[class*="fo-"]')].filter(e => !/[✓✕?§≈◐⛔↩…]/.test(e.textContent) || e.textContent.trim().length < 3).length);
  assert.equal(semTexto, 0, 'todo chip de estado tem ícone e texto');
});

await caso('impressão A4: relatório executivo, dossiê, coordenação e pauta geram PDF sem a navegação', async () => {
  await como(A, 'pi');
  try {
  await A.emulateMedia({ media: 'print' });
  for (const [q, nome] of [['t=executivo', 'relatorio-executivo'], ['t=indicador&i=4.1', 'dossie-indicador-4.1'], ['t=curso&c=odo', 'relatorio-odontologia'], ['t=pauta', 'pauta-semanal']]) {
    await A.goto(BASE + '#/relatorios?' + q); await A.waitForSelector('#relatorio .rel-cab');
    assert.equal(await A.evaluate(() => ['.abas', '.topo-linha', '.rodape', '.filtros'].filter(q => document.querySelector(q)?.getClientRects().length).length), 0, 'navegação, cabeçalho e filtros não são impressos');
    assert.equal(await A.evaluate(() => getComputedStyle(document.querySelector('#relatorio')).display), 'block');
    const pdf = await A.pdf({ preferCSSPageSize: true, printBackground: false }); await writeFile(join(SAIDA, nome + '.pdf'), pdf);
    const txt = pdf.toString('latin1'), box = /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)/.exec(txt);
    assert.ok(box && Math.abs(box[1] - 595) < 2 && Math.abs(box[2] - 842) < 2, `página A4 (${box?.[1]} × ${box?.[2]} pt)`); assert.ok(pdf.length > 8000);
  }
  } finally { await A.emulateMedia({ media: 'screen' }); }
});

await caso('exportação e restauração pela interface, sem duplicar registros', async () => {
  await A.goto(BASE + '#/relatorios'); await A.waitForSelector('button[data-a="exp-json"]');
  const cont = () => A.evaluate(() => Object.fromEntries(['cartoes', 'indicadores', 'requisitos', 'cursos', 'fontes', 'evidencias'].map(c => [c, globalThis.__app.store.lista(c).length]).concat([['historico', globalThis.__app.store.historico.length]])));
  const antes = await cont();
  const [d] = await Promise.all([A.waitForEvent('download'), A.click('button[data-a="exp-json"]')]); const arq = join(SAIDA, 'exportacao.json'); await d.saveAs(arq);
  const j = JSON.parse(await readFile(arq, 'utf8')); assert.equal(j.formato, 'integra-cu'); assert.equal(j.cartoes.length, antes.cartoes);
  const [c] = await Promise.all([A.waitForEvent('download'), A.click('button[data-a="exp-csv"][data-col="cartoes"]')]); const csvArq = join(SAIDA, 'cartoes.csv'); await c.saveAs(csvArq);
  assert.equal((await readFile(csvArq, 'utf8')).trim().split('\r\n').length, antes.cartoes + 1);
  await A.setInputFiles('input[data-ac="restaurar"]', arq); await A.waitForSelector('.aviso-ok:has-text("Restauração concluída")');
  assert.match(await A.locator('.aviso-ok:has-text("Restauração concluída")').innerText(), /: 0 registro\(s\) inserido/); assert.deepEqual(await cont(), antes);
  await A.evaluate(() => globalThis.__app.store.gravar([{ col: 'cartoes', rec: { ...globalThis.__app.store.get('cartoes', 'PEN-TSB'), titulo: 'mudança posterior à exportação' } }]));
  await A.setInputFiles('input[data-ac="restaurar"]', arq); await A.waitForTimeout(400);
  assert.equal(await A.evaluate(() => globalThis.__app.store.get('cartoes', 'PEN-TSB').titulo), 'mudança posterior à exportação', 'versão mais nova não é sobrescrita');
  assert.equal((await cont()).cartoes, antes.cartoes);
  await como(A, 'coord_enf'); await A.goto(BASE + '#/relatorios'); await A.waitForSelector('button[data-a="exp-json"]');
  assert.equal(await A.locator('input[data-ac="restaurar"]').count(), 0);
  const [p] = await Promise.all([A.waitForEvent('download'), A.click('button[data-a="exp-json"]')]); const parcial = join(SAIDA, 'exportacao-parcial.json'); await p.saveAs(parcial);
  const jp = JSON.parse(await readFile(parcial, 'utf8')); assert.equal(jp.parcial, true); assert.equal(jp.evidencias.length, 0, 'exportação permissionada omite a evidência restrita');
});


await caso('visão simples: coordenação vê Hoje com ação recomendada; evidência em três perguntas inicia a tarefa; última subtarefa envia sozinha', async () => {
  const c3 = await nav.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); const pg = vigiar(await c3.newPage());
  await pg.goto(BASE); await pg.waitForSelector('.hoje-topo');                                  // a tela inicial é "Hoje"
  await pg.locator('button[data-a="conta"]').tap(); await pg.selectOption('dialog[open] select[data-ac="trocar-perfil"]', 'coord_enf');
  await pg.waitForFunction(() => globalThis.__app.perfil().id === 'coord_enf' && !document.querySelector('dialog[open]'));
  assert.deepEqual(await pg.locator('.barra-inferior .bi').allInnerTexts(), ['Hoje', 'Meu curso', 'Evidências'], 'três destinos, sem "Mais"');
  assert.equal(await pg.locator('.hoje-item').count(), 1); assert.match(await pg.locator('.hoje-item').innerText(), /CUR-ENF-ACA[\s\S]*Enviar evidência/);
  await pg.locator('.hoje-item button[data-a="nova-ev-cartao"]').tap();
  const f = pg.locator('dialog[open] form.formulario');
  assert.equal(await f.locator('.f-campo:visible').count(), 3, 'três perguntas visíveis');
  await f.locator('[name=titulo]').fill('Escalas e supervisão agregadas (fictício)'); await f.locator('[name=concluir]').uncheck(); await f.locator('[name=referencia]').fill('repositorio/enfermagem/escalas-2026-2');
  await enviarForm(pg);
  await pg.waitForFunction(() => globalThis.__app.store.get('cartoes', 'CUR-ENF-ACA').fase === 'execucao');   // iniciou sozinha, de "A planejar"
  const ev = await pg.evaluate(() => globalThis.__app.store.lista('evidencias')[0]);
  assert.deepEqual([ev.indicadores, ev.cursos, ev.origem, ev.classificacao, ev.responsavel], [['3.5', '5.7'].sort().reverse().sort(), ['enf'], 'Coordenação de Enfermagem', 'restrito', 'coord_enf'].map((x, i) => i === 0 ? ev.indicadores : x), 'vínculos e demais campos vieram preenchidos');
  assert.deepEqual(ev.indicadores.slice().sort(), ['3.5', '5.7']);
  await pg.waitForSelector('dialog[open] input[data-ak="sub"]');
  const n = await pg.locator('dialog[open] input[data-ak="sub"]').count();
  for (let i = 0; i < n; i++) { await pg.locator(`dialog[open] input[data-ak="sub"][data-i="${i}"]`).check(); await pg.waitForFunction(k => { const c = globalThis.__app.store.get('cartoes', 'CUR-ENF-ACA'); return c.subtarefas[k].ok; }, i); await pg.waitForSelector('dialog[open]'); }
  await pg.waitForFunction(() => globalThis.__app.store.get('cartoes', 'CUR-ENF-ACA').fase === 'validacao');  // enviada sozinha na última subtarefa
  const h = await pg.evaluate(() => globalThis.__app.store.historicoDe('cartoes', 'CUR-ENF-ACA').filter(x => x.acao === 'automação').map(x => x.detalhe));
  assert.equal(h.length, 2, 'as duas automações ficaram no histórico'); await pg.waitForSelector('dialog[open] .chip.fase-validacao'); await fecharDialogos(pg);
  assert.match(await pg.locator('.hoje-topo').innerText(), /Nada pendente com você agora[\s\S]*1 entrega\(s\) sua\(s\) aguardam aprovação/);
  // quem aprova recebe o item no topo de "Hoje", com selo na navegação
  await pg.locator('button[data-a="conta"]').tap(); await pg.selectOption('dialog[open] select[data-ac="trocar-perfil"]', 'dir_acad'); await pg.waitForFunction(() => globalThis.__app.perfil().id === 'dir_acad' && !document.querySelector('dialog[open]'));
  await pg.goto(BASE + '#/hoje'); await pg.waitForSelector('.hoje-item');
  assert.match(await pg.locator('.hoje-item').first().innerText(), /Aguardando sua validação[\s\S]*CUR-ENF-ACA[\s\S]*Aprovar[\s\S]*Devolver/);
  assert.ok(Number(await pg.locator('.barra-inferior .selo').innerText()) >= 1); assert.match(await pg.locator('.passos').innerText(), /situação do processo/);
  assert.equal(await pg.evaluate(() => globalThis.__app.store.get('indicadores', '3.5').nota), null, 'nenhuma nota foi atribuída por automação');
  await pg.screenshot({ path: join(SAIDA, 'celular-hoje.png') }); await c3.close();
});

await caso('recomendação visível em todas as telas; busca por "/"; glossário de um toque', async () => {
  await como(A, 'pi');
  for (const aba of ['painel', 'checklist', 'elegibilidade', 'indicadores', 'cursos', 'kanban', 'evidencias', 'agenda', 'relatorios', 'admin']) {
    await A.goto(BASE + '#/' + aba); await A.waitForSelector('#conteudo > .recomendacao');
    const t = await A.locator('#conteudo > .recomendacao').innerText(); assert.match(t, /^RECOMENDAÇÃO/i, aba); assert.ok(t.length > 40, aba + ': texto e motivo');
  }
  await A.goto(BASE + '#/painel'); await A.waitForSelector('.tiles'); await A.keyboard.press('/');
  await A.locator('#busca-q').fill('4.1'); await A.locator('.busca-res button[data-a="indicador"][data-id="4.1"]').click();
  assert.match(await A.locator('dialog[open]').last().locator('.recomendacao').innerText(), /Reúna a prova esperada/); await fecharDialogos(A);
  await A.goto(BASE + '#/elegibilidade'); await A.waitForSelector('article.req');
  assert.equal(await A.locator('article.req details[open]').count(), 0, 'lista compacta: nada aberto por padrão');
  await A.locator('button.gloss').first().click(); assert.match(await A.locator('dialog[open]').innerText(), /Requisito de elegibilidade/); await fecharDialogos(A);
  await A.goto(BASE + '#/elegibilidade?req=R05'); await A.waitForSelector('article#R05 details[open]');
});

await caso('checklist geral: porcentagem por bloco e geral, correlacionada às telas de acompanhamento', async () => {
  const c4 = await nav.newContext({ viewport: { width: 1280, height: 900 } }); const pg = vigiar(await c4.newPage());
  const pct = () => pg.evaluate(async () => { const m = await import('./js/logic/checklist.js'), r = await import('./js/logic/recomendacoes.js'); const c = m.montarChecklist(r.estadoDe(globalThis.__app.store), globalThis.__app.cat, globalThis.__app.versao); return { geral: c.pct, total: c.total, visita: c.grupos.find(g => g.id === 'visita'), eleg: c.grupos.find(g => g.id === 'elegibilidade').pct }; });
  await pg.goto(BASE + '#/checklist'); await pg.waitForSelector('.check-topo');
  assert.match(await pg.locator('.check-pct').innerText(), /^0%\s+da preparação concluída · 0,48 de 138 itens/);
  assert.equal(await pg.locator('.check-resumo .tile').count(), 12); assert.equal(await pg.locator('.check-grupo').count(), 12);
  assert.equal(await pg.locator('progress.prog').first().getAttribute('value'), '0');
  // marcar um item da visita AQUI aparece em Agenda e visita (mesmo registro)
  await pg.locator('.check-resumo .tile', { hasText: 'Preparação da visita' }).click();
  await pg.locator('#g-visita input[data-ac="agenda-check"]').first().check();
  await pg.waitForFunction(() => Object.values(globalThis.__app.store.cfg('agenda').feitos).filter(Boolean).length === 1);
  assert.equal((await pct()).visita.pct, 10); await pg.waitForSelector('#g-visita .check-g-pct:has-text("10%")');
  await pg.goto(BASE + '#/agenda'); await pg.waitForSelector('.prog-faixa');
  assert.equal(await pg.locator('input[data-ac="agenda-check"]').first().isChecked(), true, 'a marcação aparece na Agenda');
  assert.match(await pg.locator('#conteudo > .prog-faixa').innerText(), /Enquadramento do processo \+ Preparação da visita/);
  await pg.locator('input[data-ac="agenda-check"]').nth(1).check(); await pg.waitForFunction(() => Object.values(globalThis.__app.store.cfg('agenda').feitos).filter(Boolean).length === 2);
  assert.equal((await pct()).visita.pct, 20, 'e a marcação feita na Agenda sobe o checklist');
  // cada tela de acompanhamento mostra o progresso do seu bloco e leva ao checklist
  for (const [aba, txt] of [['elegibilidade', /0% Requisitos de elegibilidade/], ['cursos', /0% Cursos/], ['indicadores?eixo=4', /0% Eixo 4/], ['kanban', /Entregas das frentes/]]) { await pg.goto(BASE + '#/' + aba); await pg.waitForSelector('#conteudo > .prog-faixa'); assert.match(await pg.locator('#conteudo > .prog-faixa').innerText(), txt, aba); }
  await pg.goto(BASE + '#/elegibilidade'); await pg.locator('#conteudo > .prog-faixa').click(); await pg.waitForURL(/checklist\?g=elegibilidade/); await pg.waitForSelector('#g-elegibilidade details[open]');
  await pg.locator('#g-elegibilidade .ci-t a').first().click(); await pg.waitForURL(/elegibilidade\?req=R01/); await pg.waitForSelector('article#R01 details[open]');
  // um requisito confirmado na tela de origem sobe o bloco sem ninguém marcar nada no checklist
  await pg.evaluate(async () => { const s = globalThis.__app.store; await s.gravar([{ col: 'requisitos', rec: { ...s.get('requisitos', 'R01'), status: 'atende' } }]); });
  assert.equal((await pct()).eleg, 5); await pg.goto(BASE + '#/checklist?g=elegibilidade'); await pg.waitForSelector('#g-elegibilidade .ci-feito');
  assert.equal(await pg.locator('#g-elegibilidade input[type=checkbox]').count(), 0, 'itens lidos de outras telas não têm caixa para marcar aqui');
  // item próprio, com marcação manual
  await pg.locator('button[data-a="novo-item"]').click(); await pg.locator('dialog[open] [name=titulo]').fill('Ensaio geral com a comissão interna (fictício)'); await enviarForm(pg);
  await pg.waitForSelector('#g-proprios'); const antes = await pct(); assert.equal(antes.total, 139);
  await pg.locator('.check-resumo .tile', { hasText: 'Itens próprios' }).click(); await pg.locator('#g-proprios input[data-ac="check-proprio"]').check();
  await pg.waitForSelector('#g-proprios .check-g-pct:has-text("100%")'); assert.ok((await pct()).geral >= antes.geral);
  // Painel, Hoje e relatório executivo mostram o mesmo número
  const g = (await pct()).geral;
  await pg.goto(BASE + '#/painel'); await pg.waitForSelector('.tiles'); assert.match(await pg.locator('.tile', { hasText: 'checklist geral' }).innerText(), new RegExp('^' + g + '%'));
  await pg.goto(BASE + '#/hoje'); await pg.waitForSelector('.prog-faixa'); assert.match(await pg.locator('.prog-faixa', { hasText: 'Checklist geral' }).innerText(), new RegExp('^' + g + '%'));
  await pg.goto(BASE + '#/relatorios?t=executivo'); await pg.waitForSelector('#relatorio'); assert.match(await pg.locator('#relatorio').innerText(), new RegExp('Checklist geral\\s+' + g + '% da preparação'));
  // leitor vê, mas não marca
  await pg.selectOption('select[data-ac="trocar-perfil"]', 'rep_discente'); await pg.goto(BASE + '#/checklist?g=visita'); await pg.waitForSelector('#g-visita details[open]');
  assert.equal(await pg.locator('#g-visita input[data-ac="agenda-check"]:not([disabled])').count(), 0); assert.equal(await pg.locator('button[data-a="novo-item"]').count(), 0);
  await pg.emulateMedia({ media: 'print' }); const pdf = await pg.pdf({ preferCSSPageSize: true }); await writeFile(join(SAIDA, 'checklist-geral.pdf'), pdf); assert.ok(pdf.length > 8000); await c4.close();
});

await caso('planilha da visita: as abas entram como atividades (inclusive em base antiga) e o preenchimento sobe o checklist', async () => {
  const c5 = await nav.newContext({ viewport: { width: 1280, height: 900 } }); const pg = vigiar(await c5.newPage());
  await pg.goto(BASE + '#/hoje'); await pg.waitForSelector('.hoje-topo');
  // simula um navegador que já usava a versão anterior (sem as atividades da planilha)
  await pg.evaluate(() => { const k = 'integra-cu:projeto:v1', s = JSON.parse(localStorage.getItem(k)); s.cartoes = s.cartoes.filter(c => c.tipo !== 'planilha'); localStorage.setItem(k, JSON.stringify(s)); });
  await pg.reload(); await pg.waitForSelector('.aviso-ok:has-text("19 atividades novas")');
  assert.equal(await pg.evaluate(() => globalThis.__app.store.lista('cartoes').filter(c => c.tipo === 'planilha').length), 19);
  assert.equal(await pg.evaluate(() => globalThis.__app.store.lista('cartoes').length), 136, 'nada duplicado nem perdido');
  await pg.reload(); await pg.waitForSelector('.hoje-topo'); assert.equal(await pg.locator('.aviso-ok').count(), 0, 'o pacote entra uma única vez');
  await pg.goto(BASE + '#/kanban?tipo=planilha&tudo=1'); await pg.waitForSelector('.cartao'); assert.equal(await pg.locator('.cartao').count(), 19);
  assert.match(await pg.locator('#conteudo > .prog-faixa').innerText(), /0% Planilha geral da visita/);
  // quem preenche vê a atividade em Hoje, envia a referência, marca os blocos e a aba vai sozinha para aprovação
  await pg.selectOption('select[data-ac="trocar-perfil"]', 'cpa'); await pg.goto(BASE + '#/hoje?todos=1'); await pg.waitForSelector('.hoje-item');
  await pg.locator('.hoje-item:has-text("PLN-17") button[data-a="nova-ev-cartao"]').click();
  const f = pg.locator('dialog[open] form.formulario'); assert.match(await pg.locator('dialog[open] .intro').innerText(), /PLN-17[\s\S]*Aba "CPA" preenchida/);
  await f.locator('[name=titulo]').fill('Planilha geral – aba CPA preenchida (fictício)'); await f.locator('[name=concluir]').uncheck(); await f.locator('[name=referencia]').fill('repositorio/visita/planilha-geral.xlsx#CPA'); await enviarForm(pg);
  await pg.waitForFunction(() => globalThis.__app.store.get('cartoes', 'PLN-17').fase === 'execucao');
  await pg.waitForSelector('dialog[open] input[data-ak="sub"]'); assert.match(await pg.locator('dialog[open]').innerText(), /dados pessoais[\s\S]*repositório institucional privado/);
  for (let i = 0; i < 4; i++) { await pg.locator(`dialog[open] input[data-ak="sub"][data-i="${i}"]`).check(); await pg.waitForFunction(k => globalThis.__app.store.get('cartoes', 'PLN-17').subtarefas[k].ok, i); await pg.waitForSelector('dialog[open]'); }
  await pg.waitForFunction(() => globalThis.__app.store.get('cartoes', 'PLN-17').fase === 'validacao'); await pg.waitForSelector('dialog[open] .chip.fase-validacao'); await fecharDialogos(pg);
  await pg.goto(BASE + '#/checklist?g=planilha'); await pg.waitForSelector('#g-planilha details[open]');
  assert.match(await pg.locator('#g-planilha .check-g-pct').innerText(), /^3%/); assert.match(await pg.locator('#g-planilha li', { hasText: 'aba "CPA"' }).innerText(), /em andamento[\s\S]*Aguardando aprovação/);
  await pg.goto(BASE + '#/agenda'); await pg.waitForSelector('#planilha-visita'); assert.match(await pg.locator('#planilha-visita').innerText(), /19 atividades[\s\S]*1 aguardando aprovação/);
  await c5.close();
});

await caso('entrega em um passo: título + arquivo anexado → tarefa vai para aprovação; aprovar aceita a evidência junto', async () => {
  const c6 = await nav.newContext({ viewport: { width: 390, height: 800 } }); const pg = vigiar(await c6.newPage());
  await pg.setViewportSize({ width: 1280, height: 900 }); await pg.goto(BASE + '#/hoje'); await pg.waitForSelector('.hoje-topo');
  await pg.selectOption('select[data-ac="trocar-perfil"]', 'cpa'); await pg.setViewportSize({ width: 390, height: 800 }); await pg.goto(BASE + '#/hoje?todos=1'); await pg.waitForSelector('.hoje-item');
  await pg.locator('.hoje-item:has-text("PLN-17") button[data-a="nova-ev-cartao"]').click();
  const f = pg.locator('dialog[open] form.formulario');
  // só o essencial fica à vista: o que é, arquivo, link e a caixa de conclusão
  assert.deepEqual(await f.locator(':scope > .f-campo > label, :scope > label.f-check').allInnerTexts().then(l => l.map(x => x.replace(/\s*\*$/, '').trim())), ['O que é?', 'Anexar arquivo (foto, PDF, planilha…)', 'Ou informe o link / a pasta onde está', 'Com este envio, minha parte está concluída: mandar para aprovação']);
  assert.equal(await f.locator('[name=concluir]').isChecked(), true);
  await f.locator('[name=titulo]').fill('Composição da CPA – portaria e planilha (fictício)'); await enviarForm(pg);
  assert.match(await pg.locator('dialog[open] .f-erro').innerText(), /Anexe o arquivo ou informe o link/);
  await f.locator('[name=arquivos]').setInputFiles([{ name: 'portaria-cpa.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 ficticio') }, { name: 'planilha aba CPA.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from('ficticio') }]);
  await enviarForm(pg); await pg.waitForFunction(() => globalThis.__app.store.get('cartoes', 'PLN-17').fase === 'validacao');
  const r = await pg.evaluate(() => { const s = globalThis.__app.store, c = s.get('cartoes', 'PLN-17'), e = s.get('evidencias', c.evidencias.at(-1)); return { sub: c.subtarefas.every(t => t.ok), env: !!c.enviadoEm, sit: e.situacao, per: e.periodo, anexos: e.anexos.map(a => a.nome), ref: e.referencia, id: e.id }; });
  assert.deepEqual([r.sub, r.env, r.sit, r.anexos, r.ref], [true, true, 'enviada', ['portaria-cpa.pdf', 'planilha aba CPA.xlsx'], '']); assert.match(r.per, /^\d{4}\/[12]$/);
  assert.equal(await pg.locator('dialog[open]').count(), 0, 'nada mais a fazer: o formulário fecha');
  await pg.waitForSelector('.aviso-ok:has-text("enviada para")').catch(() => {});
  // a evidência mostra os anexos e aceita mais arquivos
  await pg.evaluate(id => globalThis.__app.abrirEvidencia(id), r.id); await pg.waitForSelector('dialog[open] dl.ficha'); assert.match(await pg.locator('dialog[open] dl.ficha').innerText(), /portaria-cpa\.pdf[\s\S]*planilha aba CPA\.xlsx/);
  await pg.locator('dialog[open] input[data-ae="arquivo"]').setInputFiles([{ name: 'ata.pdf', mimeType: 'application/pdf', buffer: Buffer.from('x') }]);
  await pg.waitForFunction(id => globalThis.__app.store.get('evidencias', id).anexos.length === 3, r.id); await fecharDialogos(pg);
  // arquivo grande demais é recusado com mensagem clara
  await pg.goto(BASE + '#/evidencias'); await pg.locator('button[data-a="nova-evidencia"]').click(); const g = pg.locator('dialog[open] form.formulario');
  await g.locator('[name=titulo]').fill('Arquivo grande (fictício)'); await g.locator('[name=arquivos]').setInputFiles([{ name: 'enorme.bin', mimeType: 'application/octet-stream', buffer: Buffer.alloc(21 * 1024 * 1024) }]); await enviarForm(pg);
  assert.match(await pg.locator('dialog[open] .f-erro').innerText(), /passa de 20 MB/); await fecharDialogos(pg);
  // quem aprova: uma decisão conclui a tarefa e aceita a evidência
  await pg.setViewportSize({ width: 1280, height: 900 }); await pg.goto(BASE + '#/hoje'); await pg.waitForSelector('select[data-ac="trocar-perfil"]'); await pg.selectOption('select[data-ac="trocar-perfil"]', 'dir_acad');
  await pg.evaluate(() => globalThis.__app.abrirCartao('PLN-17')); await pg.waitForSelector('dialog[open] button[data-ak="mover"][data-d="concluido"]'); await pg.locator('dialog[open] button[data-ak="mover"][data-d="concluido"]').click();
  await pg.waitForSelector('dialog[open] [name=aceiteVerificado]'); assert.match(await pg.locator('dialog[open] .intro').last().innerText(), /evidências desta tarefa são aceitas junto/);
  await pg.locator('dialog[open] [name=aceiteVerificado]').check(); await enviarForm(pg);
  await pg.waitForFunction(id => globalThis.__app.store.get('cartoes', 'PLN-17').fase === 'concluido' && globalThis.__app.store.get('evidencias', id).situacao === 'aceita', r.id);
  await c6.close();
});

await caso('modo de equipe sem configuração é exibido explicitamente e preserva o trabalho local', async () => {
  const c2 = await nav.newContext(); const pg = vigiar(await c2.newPage());
  await pg.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: "export const CONFIG = { modo: 'equipe', supabaseUrl: '', supabaseAnonKey: '', projeto: 'integra-cu' };" }));
  await pg.goto(BASE + '#/admin'); await pg.waitForSelector('#config');
  assert.match(await pg.locator('#topo-info').innerText(), /Modo de equipe não configurado — trabalhando localmente, sem sincronização/);
  assert.match(await pg.locator('#config').innerText(), /NÃO configurado/); await c2.close();
});

await caso('modo de equipe: criar conta por convite ou aguardar aprovação; entrar com e-mail e senha', async () => {
  const c3 = await nav.newContext({ viewport: { width: 390, height: 800 } }); const pg = vigiar(await c3.newPage());
  await pg.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: "export const CONFIG = { modo: 'equipe', supabaseUrl: 'https://exemplo.supabase.co', supabaseAnonKey: 'chave-publicavel-de-teste', projeto: 'integra-cu' };" }));
  // Serviço de mentira (massa de teste): contas e pedidos ficam na sessão do navegador. Convite válido: BOMCONVITE1.
  await pg.route('**/js/vendor/supabase-js-*.mjs', r => r.fulfill({ contentType: 'text/javascript', body: `
    const K='sdk-teste', ler=()=>JSON.parse(sessionStorage.getItem(K)||'{"contas":{},"eu":null,"chamadas":[]}'), gravar=e=>sessionStorage.setItem(K,JSON.stringify(e));
    const sessao=e=>e.eu?{user:{id:'u-'+e.eu,email:e.eu,user_metadata:{nome:e.contas[e.eu].nome}}}:null;
    const cadeia=t=>{const q={select:()=>q,eq:()=>q,order:()=>q,limit:()=>q,range:()=>q,maybeSingle:async()=>{const e=ler();return{data:t==='membros'&&e.eu&&e.contas[e.eu].cargo?{perfil_id:e.contas[e.eu].cargo,papel:'executor',cursos:[],ativo:true}:null,error:null}},then:(ok)=>ok({data:[],error:null})};return q;};
    export const createClient=()=>({from:cadeia,channel:()=>({on(){return this},subscribe(){return this}}),
      rpc:async(fn,a)=>{const e=ler();e.chamadas.push([fn,a]);let r={data:null,error:null};
        if(fn==='solicitar_acesso'){const c=e.contas[e.eu];if(c.cargo)r.data='membro';else if(a.p_codigo){if(a.p_codigo.toUpperCase().replace(/[^A-Z0-9]/g,'')==='BOMCONVITE1'){c.cargo='biblioteca';r.data='aprovado'}else r={data:null,error:{message:'NEGADO:Código de convite não encontrado. Confira com quem enviou.'}}}else{c.pedido={nome:a.p_nome,cargo:a.p_cargo||c.pedido?.cargo};r.data='pendente'}}
        gravar(e);return r},
      auth:{getSession:async()=>({data:{session:sessao(ler())}}),
      signUp:async({email,password,options})=>{const e=ler();if(e.contas[email])return{data:{},error:{message:'User already registered'}};e.contas[email]={senha:password,nome:options.data.nome};e.eu=email;gravar(e);return{data:{session:sessao(e)},error:null}},
      signInWithPassword:async({email,password})=>{const e=ler();if(!e.contas[email]||e.contas[email].senha!==password)return{data:{},error:{message:'Invalid login credentials'}};e.eu=email;gravar(e);return{data:{session:sessao(e)},error:null}},
      signOut:async()=>{const e=ler();e.eu=null;gravar(e);return{}}}});` }));
  const estado = () => pg.evaluate(() => JSON.parse(sessionStorage.getItem('sdk-teste')));
  const cad = async (nome, email, cargo, s1, s2, cod) => { await pg.fill('#cn', nome); await pg.fill('#ce', email); await pg.fill('#cc', cargo); await pg.fill('#s1', s1); await pg.fill('#s2', s2); if (cod != null) await pg.fill('#ck', cod); await pg.click('#f-cad button.primario'); };
  // (a) sem convite: cria a conta e fica aguardando aprovação
  await pg.goto(BASE); await pg.waitForSelector('#f-login'); assert.match(await pg.locator('#conteudo').innerText(), /Entre com o seu e-mail e a sua senha/);
  assert.equal(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'sem rolagem lateral no celular');
  await pg.fill('#lg', 'ninguem@exemplo.invalid'); await pg.fill('#ls', 'qualquer1'); await pg.click('#f-login button.primario'); await pg.waitForSelector('.f-erro:not([hidden])'); assert.match(await pg.locator('.f-erro').innerText(), /E-mail ou senha incorretos/);
  await pg.click('[data-aba="criar"]'); await pg.waitForSelector('#f-cad'); assert.match(await pg.locator('#conteudo').innerText(), /sem código, o administrador aprova/);
  await cad('Pessoa Fictícia Um', ' Um@Exemplo.invalid ', 'Coordenação de teste', 'minhasenha9', 'outrasenha9'); await pg.waitForSelector('.f-erro:not([hidden])'); assert.match(await pg.locator('.f-erro').innerText(), /não são iguais/);
  await cad('Pessoa Fictícia Um', ' Um@Exemplo.invalid ', 'Coordenação de teste', 'somenteletras', 'somenteletras'); assert.match(await pg.locator('.f-erro').innerText(), /letras e números/);
  await cad('Pessoa Fictícia Um', ' Um@Exemplo.invalid ', 'Coordenação de teste', 'minhasenha9', 'minhasenha9');
  await pg.waitForSelector('text=Cadastro aguardando aprovação'); assert.match(await pg.locator('#conteudo').innerText(), /um@exemplo\.invalid[\s\S]*administrador[\s\S]*aprovar/);
  let e = await estado(); assert.deepEqual(e.contas['um@exemplo.invalid'].pedido, { nome: 'Pessoa Fictícia Um', cargo: 'Coordenação de teste' });
  await pg.reload(); await pg.waitForSelector('text=Cadastro aguardando aprovação'); e = await estado(); assert.equal(e.contas['um@exemplo.invalid'].pedido.cargo, 'Coordenação de teste', 'reabrir não apaga o cargo informado');
  // código errado mantém pendente e explica; código certo libera
  await pg.fill('#pk', 'ERRADO123'); await pg.click('#f-conv button'); await pg.waitForSelector('#pk-erro:not([hidden])'); assert.match(await pg.locator('#pk-erro').innerText(), /não encontrado/);
  await pg.fill('#pk', 'bomconvite1'); await pg.click('#f-conv button'); await pg.waitForSelector('text=Projeto ainda sem dados'); // passou do acesso: conta com cargo, base vazia
  await pg.click('[data-a="sair"]').catch(() => {}); await pg.evaluate(() => { const s = JSON.parse(sessionStorage.getItem('sdk-teste')); s.eu = null; sessionStorage.setItem('sdk-teste', JSON.stringify(s)); });
  // (b) link de convite: abre direto em "Criar conta", com o código preenchido, e libera na hora
  await pg.goto(BASE.replace(/\/$/, '/') + '?convite=bomconvite1'); await pg.waitForSelector('#f-cad'); assert.equal(await pg.inputValue('#ck'), 'BOMCONVITE1'); assert.match(await pg.locator('#conteudo').innerText(), /Você recebeu um convite/);
  await cad('Pessoa Fictícia Dois', 'dois@exemplo.invalid', 'Biblioteca', 'outrasenha7', 'outrasenha7'); await pg.waitForSelector('text=Projeto ainda sem dados');
  assert.ok(!pg.url().includes('convite='), 'o código sai do endereço depois do cadastro');
  // (c) e-mail repetido e login normal
  await pg.evaluate(() => { const s = JSON.parse(sessionStorage.getItem('sdk-teste')); s.eu = null; sessionStorage.setItem('sdk-teste', JSON.stringify(s)); }); await pg.goto(BASE); await pg.reload(); await pg.waitForSelector('#f-login');
  await pg.click('[data-aba="criar"]'); await cad('Outra Pessoa', 'dois@exemplo.invalid', 'X', 'outrasenha7', 'outrasenha7', ''); await pg.waitForSelector('.f-erro:not([hidden])'); assert.match(await pg.locator('.f-erro').innerText(), /já tem conta/);
  await pg.click('[data-aba="entrar"]'); await pg.fill('#lg', 'Dois@exemplo.invalid'); await pg.fill('#ls', 'outrasenha7'); await pg.check('#ver-senha'); assert.equal(await pg.getAttribute('#ls', 'type'), 'text');
  await pg.click('#f-login button.primario'); await pg.waitForSelector('text=Projeto ainda sem dados');
  await c3.close();
});

await caso('modo de equipe (serviço simulado): painel do administrador, anexo no Storage e senha provisória', async () => {
  const { baseInicial } = await import('../data/seed.js');
  const base = baseInicial(), linhas = Object.keys(base).filter(c => c !== 'historico').flatMap(col => base[col].map(({ id, v, ...dados }) => ({ col, id, dados: { ...dados, id }, versao: 1 })));
  const c7 = await nav.newContext({ viewport: { width: 390, height: 800 }, permissions: ['clipboard-read', 'clipboard-write'] }); const pg = vigiar(await c7.newPage());
  await c7.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: "export const CONFIG = { modo: 'equipe', supabaseUrl: 'https://exemplo.supabase.co', supabaseAnonKey: 'chave-publicavel-de-teste', projeto: 'integra-cu' };" }));
  await c7.route('https://wa.me/**', r => r.fulfill({ contentType: 'text/html', body: 'ok' }));
  await c7.route('https://exemplo.supabase.co/**', r => r.fulfill({ contentType: 'text/plain', body: 'arquivo fictício' }));
  await c7.route('**/js/vendor/supabase-js-*.mjs', r => r.fulfill({ contentType: 'text/javascript', body: `
    const LINHAS=${JSON.stringify(linhas)}, K='sdk-adm';
    const ler=()=>JSON.parse(sessionStorage.getItem(K)||'{"chamadas":[],"pend":[{"user_id":"u9","email":"nova@exemplo.invalid","nome":"Pessoa Fictícia","cargo":"Biblioteca","criado_em":"2026-12-08"}],"conv":[],"envios":[],"provisoria":false,"gravados":[]}'), gravar=e=>sessionStorage.setItem(K,JSON.stringify(e));
    const sessao=()=>({user:{id:'u-adm',email:'adm@exemplo.invalid',user_metadata:{senha_provisoria:ler().provisoria}}});
    const dados=t=>t==='registros'?LINHAS.concat(ler().gravados):[];
    const cadeia=t=>{const q={select:()=>q,eq:()=>q,order:()=>q,limit:()=>q,range:()=>q,maybeSingle:async()=>({data:t==='membros'?{perfil_id:'admin_inst',papel:'admin',cursos:['*'],ativo:true}:null,error:null}),then:ok=>ok({data:dados(t),error:null})};return q;};
    export const createClient=()=>({from:cadeia,channel:()=>({on(){return this},subscribe(){return this}}),
      rpc:async(fn,a)=>{const e=ler();e.chamadas.push([fn,a]);let data=null;
        if(fn==='listar_solicitacoes')data=e.pend;
        if(fn==='aprovar_solicitacao')e.pend=[];
        if(fn==='criar_convite'){data='ABCDE12345';e.conv=[{codigo:data,perfil_id:a.p_perfil,nota:a.p_nota,criado_em:'2026-12-08',expira_em:'2099-01-01',usado_em:null}]}
        if(fn==='listar_convites')data=e.conv;
        if(fn==='revogar_convite')e.conv=[];
        if(fn==='gravar_lote')for(const o of a.p_ops)e.gravados.push({col:o.col,id:o.id,dados:{...o.dados},versao:(o.v_esperada||0)+1});
        gravar(e);return{data,error:null}},
      storage:{from:()=>({upload:async caminho=>{const e=ler();e.envios.push(caminho);gravar(e);return{error:null}},createSignedUrl:async c=>({data:{signedUrl:'https://exemplo.supabase.co/assinada/'+c},error:null})})},
      auth:{getSession:async()=>({data:{session:sessao()}}),updateUser:async()=>{const e=ler();e.provisoria=false;e.chamadas.push(['updateUser']);gravar(e);return{data:{user:sessao().user},error:null}},signOut:async()=>({})}});` }));
  const estado = () => pg.evaluate(() => JSON.parse(sessionStorage.getItem('sdk-adm')));
  // painel do administrador
  await pg.goto(BASE + '#/admin?sec=perfis'); await pg.waitForSelector('#ac-pend li');
  await pg.click('#ac-pend [data-k="aprovar"]'); await pg.waitForSelector('.aviso-erro:has-text("Escolha o cargo")');
  await pg.selectOption('#ac-pend select', 'biblioteca'); await pg.click('#ac-pend [data-k="aprovar"]'); await pg.waitForSelector('#ac-pend :text("Nenhum cadastro aguardando")');
  await pg.selectOption('#cv-p', 'biblioteca'); await pg.fill('#cv-n', 'teste'); await pg.click('#f-convite button'); await pg.waitForSelector('#ac-conv li');
  assert.match(await pg.locator('#ac-novo').innerText(), /\?convite=ABCDE12345/);
  await pg.click('#ac-conv [data-k="copiar"]'); await pg.waitForSelector('.aviso-ok:has-text("Mensagem copiada")');
  assert.match(await pg.evaluate(() => navigator.clipboard.readText()), /convite=ABCDE12345[\s\S]*Código do convite/);
  const zap = c7.waitForEvent('page'); await pg.click('#ac-conv [data-k="zap"]'); const z = await zap; await z.waitForURL(/wa\.me\/\?text=/); await z.close();
  await pg.click('#ac-conv [data-k="revogar"]'); await pg.waitForSelector('#ac-conv :text("Nenhum convite gerado")');
  await pg.fill('#rs-e', ' Nova@Exemplo.invalid '); await pg.fill('#rs-s', 'provisoria1'); await pg.click('#f-senha-adm button'); await pg.waitForSelector('.aviso-ok:has-text("Senha provisória definida")');
  let e = await estado(); assert.deepEqual(e.chamadas.find(c => c[0] === 'redefinir_senha')[1], { p_projeto: 'integra-cu', p_email: 'nova@exemplo.invalid', p_senha: 'provisoria1' });
  assert.equal(e.chamadas.find(c => c[0] === 'aprovar_solicitacao')[1].p_perfil, 'biblioteca');
  // anexo: identificador único (não sequencial), caminho dentro da pasta da evidência e abertura em nova aba
  await pg.goto(BASE + '#/evidencias'); await pg.locator('button[data-a="nova-evidencia"]').click(); const f = pg.locator('dialog[open] form.formulario');
  await f.locator('[name=titulo]').fill('Anexo fictício'); await f.locator('[name=arquivos]').setInputFiles([{ name: 'ata da reunião.pdf', mimeType: 'application/pdf', buffer: Buffer.from('x') }]); await enviarForm(pg);
  await pg.waitForFunction(() => globalThis.__app.store.lista('evidencias').length === 1);
  const id = await pg.evaluate(() => globalThis.__app.store.lista('evidencias')[0].id); assert.match(id, /^EV-[A-Z0-9]+-[A-Z0-9]{4}$/);
  e = await estado(); assert.match(e.envios[0], new RegExp(`^integra-cu/${id}/\\d+-ata_da_reuni_o\\.pdf$`));
  await fecharDialogos(pg); await pg.evaluate(i => globalThis.__app.abrirEvidencia(i), id);
  const aba = c7.waitForEvent('page'); await pg.locator('dialog[open] [data-ae="abrir-anexo"]').click(); const nova = await aba; await nova.waitForURL(/assinada\/integra-cu\//); await nova.close();
  // senha provisória: obriga a trocar antes de ver qualquer tela
  await pg.evaluate(() => { const s = JSON.parse(sessionStorage.getItem('sdk-adm')); s.provisoria = true; sessionStorage.setItem('sdk-adm', JSON.stringify(s)); });
  await pg.goto(BASE + '#/hoje'); await pg.reload(); await pg.waitForSelector('#f-senha'); assert.match(await pg.locator('#conteudo').innerText(), /senha provisória/);
  assert.equal(await pg.locator('.hoje-topo').count(), 0);
  await pg.fill('#s1', 'minhasenha9'); await pg.fill('#s2', 'minhasenha9'); await pg.click('#f-senha button.primario'); await pg.waitForSelector('.hoje-topo');
  await c7.close();
});

await caso('assistente de IA: aparece só se ligado e fora do perfil leitor; resposta escapada, com aviso; erro do servidor é mostrado', async () => {
  const { baseInicial } = await import('../data/seed.js');
  const base = baseInicial(), linhas = Object.keys(base).filter(c => c !== 'historico').flatMap(col => base[col].map(({ id, v, ...dados }) => ({ col, id, dados: { ...dados, id }, versao: 1 })));
  const abrir = async (ligado, papel) => {
    const cx = await nav.newContext({ viewport: { width: 390, height: 800 } }); const pg = vigiar(await cx.newPage());
    // a CSP libera só o projeto real: o servidor de teste (exemplo.supabase.co) entra na lista só dentro deste teste
    await cx.route(u => /\/(index\.html)?$/.test(u.pathname) && u.origin === new URL(BASE).origin, async r => { const resp = await r.fetch(); await r.fulfill({ response: resp, body: (await resp.text()).replaceAll('wtogysiswstcvvnfkqzx', 'exemplo') }); });
    await cx.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: `export const CONFIG = { modo: 'equipe', supabaseUrl: 'https://exemplo.supabase.co', supabaseAnonKey: 'chave-publicavel-de-teste', projeto: 'integra-cu', assistente: ${ligado} };` }));
    await cx.route('**/js/vendor/supabase-js-*.mjs', r => r.fulfill({ contentType: 'text/javascript', body: `
      const LINHAS=${JSON.stringify(linhas)};
      const cadeia=t=>{const q={select:()=>q,eq:()=>q,order:()=>q,limit:()=>q,range:()=>q,maybeSingle:async()=>({data:t==='membros'?{perfil_id:'admin_inst',papel:'${papel}',cursos:['*'],ativo:true}:null,error:null}),then:ok=>ok({data:t==='registros'?LINHAS:[],error:null})};return q;};
      export const createClient=()=>({from:cadeia,channel:()=>({on(){return this},subscribe(){return this}}),rpc:async()=>({data:null,error:null}),
        auth:{getSession:async()=>({data:{session:{access_token:'token-de-teste',user:{id:'u-adm',email:'adm@exemplo.invalid',user_metadata:{}}}}}),signOut:async()=>({})}});` }));
    await pg.goto(BASE + '#/hoje'); await pg.waitForSelector('.hoje-topo'); await pg.evaluate(() => globalThis.__app.abrirCartao('PLN-05')); await pg.waitForSelector('dialog[open]');
    return { cx, pg };
  };
  let { cx, pg } = await abrir(false, 'admin'); assert.equal(await pg.locator('.assistente').count(), 0, 'desligado: sem botões'); await cx.close();
  ({ cx, pg } = await abrir(true, 'leitor')); assert.equal(await pg.locator('.assistente').count(), 0, 'leitor: sem botões'); await cx.close();
  ({ cx, pg } = await abrir(true, 'admin')); const chamadas = [];
  await cx.route('https://exemplo.supabase.co/functions/v1/assistente', async r => { const rq = r.request(); chamadas.push({ auth: rq.headers().authorization, apikey: rq.headers().apikey, corpo: rq.postDataJSON() });
    if (chamadas.length === 1) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ texto: 'Passo 1\n<img src=x onerror=window.__xss=1>', aviso: 'Rascunho gerado por IA: confira antes de usar.' }) });
    return r.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ erro: 'Você chegou ao limite de 20 pedidos por dia. Tente amanhã.' }) }); });
  await pg.getByRole('button', { name: 'Explicar o que entregar' }).click(); await pg.waitForSelector('.ia-texto');
  assert.match(await pg.locator('.ia-saida').innerText(), /Passo 1[\s\S]*<img src=x[\s\S]*Rascunho gerado por IA/); assert.equal(await pg.locator('.ia-saida img').count(), 0); assert.equal(await pg.evaluate(() => window.__xss), undefined);
  assert.deepEqual(chamadas[0], { auth: 'Bearer token-de-teste', apikey: 'chave-publicavel-de-teste', corpo: { acao: 'explicar', alvoId: 'PLN-05' } });
  await pg.getByRole('button', { name: 'Rascunhar o documento' }).click(); await pg.waitForFunction(() => /limite de 20/.test(document.querySelector('.ia-saida').textContent));
  for (let i = errosJS.length - 1; i >= 0; i--) if (/status of 429/.test(errosJS[i])) errosJS.splice(i, 1); // o 429 é o caso simulado
  assert.equal(await pg.locator('[data-ak="ia"]').first().isDisabled(), false, 'botões voltam a funcionar'); assert.equal(chamadas[1].corpo.acao, 'rascunhar');
  assert.equal(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'sem rolagem lateral'); await cx.close();
});

await caso('aplicativo instalável (PWA): manifesto e ícones válidos; service worker abre o sistema sem rede e não guarda outros endereços', async () => {
  const cx = await nav.newContext({ viewport: { width: 390, height: 800 }, serviceWorkers: 'allow' }); const pg = vigiar(await cx.newPage());
  await pg.goto(BASE + '#/hoje'); await pg.waitForSelector('.hoje-topo');
  const href = await pg.getAttribute('link[rel=manifest]', 'href'); const m = await (await cx.request.get(new URL(href, pg.url()).href)).json();
  assert.equal(m.display, 'standalone'); assert.equal(m.lang, 'pt-BR'); assert.equal(m.theme_color, '#011753'); assert.ok(m.icons.some(i => i.sizes === '192x192') && m.icons.some(i => i.sizes === '512x512' && i.purpose === 'maskable'));
  for (const i of m.icons) assert.equal((await cx.request.get(new URL(i.src, new URL(href, pg.url())).href)).status(), 200, i.src);
  await pg.evaluate(() => navigator.serviceWorker.ready); await pg.reload(); await pg.waitForFunction(() => !!navigator.serviceWorker.controller); await pg.waitForSelector('.hoje-topo');
  const guardados = await pg.evaluate(async () => (await (await caches.open('integra-cu-v6')).keys()).map(r => new URL(r.url).pathname));
  assert.ok(guardados.some(p => p.endsWith('/index.html') || p.endsWith('/')) && guardados.some(p => p.endsWith('js/main.js')) && guardados.some(p => p.endsWith('offline.html')), 'o básico foi guardado');
  await cx.setOffline(true); await pg.reload(); await pg.waitForSelector('.hoje-topo'); assert.match(await pg.locator('#conteudo').innerText(), /Hoje|hoje|Próxim|Aguard|Nada/i, 'abre sem rede');
  await cx.setOffline(false);
  const fora = await pg.evaluate(async () => (await (await caches.open('integra-cu-v6')).keys()).filter(r => new URL(r.url).origin !== location.origin).length); assert.equal(fora, 0, 'nada de outros endereços no cache');
  await cx.close();
});

await caso('modelos de documento: o botão baixa .docx de verdade (relatório, ata e parecer) com o código da tarefa', async () => {
  const cx = await nav.newContext({ viewport: { width: 390, height: 800 }, acceptDownloads: true }); const pg = vigiar(await cx.newPage());
  await pg.goto(BASE + '#/hoje'); await pg.waitForSelector('.hoje-topo'); await pg.evaluate(() => globalThis.__app.abrirCartao('PLN-05')); await pg.waitForSelector('dialog[open] .exemplos');
  const baixa = async seletor => { const [d] = await Promise.all([pg.waitForEvent('download'), pg.locator(seletor).click()]); const bytes = await readFile(await d.path()); return { nome: d.suggestedFilename(), magia: bytes.subarray(0, 2).toString('latin1') }; };
  assert.deepEqual(await baixa('dialog[open] [data-a="modelo-doc"][data-tipo="relatorio"]'), { nome: 'Relatorio-de-evidencia-PLN-05.docx', magia: 'PK' });
  assert.equal((await baixa('dialog[open] [data-a="modelo-doc"][data-tipo="ata"]')).nome, 'Ata-de-reuniao-PLN-05.docx');
  assert.equal((await baixa('dialog[open] [data-a="modelo-doc"][data-tipo="parecer"]')).nome, 'Parecer-do-setor-PLN-05.docx');
  await cx.close();
});

await caso('menu da gestão: cinco destinos; as demais telas ficam em "Mais" e continuam a um toque', async () => {
  const cx = await nav.newContext({ viewport: { width: 1280, height: 900 } }); const pg = vigiar(await cx.newPage());
  await pg.goto(BASE + '#/hoje'); await pg.waitForSelector('.hoje-topo'); await como(pg, 'pi'); await pg.waitForFunction(() => globalThis.__app.perfil().id === 'pi');
  const rotulos = async seletor => (await pg.locator(seletor).allInnerTexts()).map(t => t.replace(/\s*\d+$/, '').trim());
  assert.deepEqual(await rotulos('.abas > *'), ['Hoje', 'Painel', 'Tarefas', 'Evidências', 'Mais']);
  await pg.locator('.abas button[data-a="mais"]').click(); const dl = pg.locator('dialog[open]');
  assert.deepEqual((await dl.locator('.menu-mais strong').allInnerTexts()), ['Indicadores', 'Regulatório', 'Agenda e visita', 'Administração']);
  await dl.getByRole('link', { name: /Regulatório/ }).click(); await pg.waitForFunction(() => location.hash.startsWith('#/elegibilidade'));
  await pg.waitForSelector('.abas button[data-a="mais"].ativa', { timeout: 5000 }); // Mais fica marcado dentro de uma tela de apoio
  assert.deepEqual(await pg.locator('.subabas .subaba').allInnerTexts(), ['Requisitos e docentes', 'Cursos'], 'o regulatório reúne requisitos e cursos');
  await pg.goto(BASE + '#/relatorios'); await pg.waitForSelector('.subabas');
  assert.deepEqual(await pg.locator('.subabas .subaba').allInnerTexts(), ['Resumo', 'Evolução', 'Checklist', 'Relatórios'], 'o painel reúne resumo, evolução, checklist e relatórios');
  assert.ok(await pg.locator('.abas a.ativa', { hasText: 'Painel' }).count(), 'Painel fica marcado dentro do checklist e dos relatórios');
  assert.equal(await pg.locator('.topo-botoes a[href="#/ajuda"]').count(), 1, 'a ajuda é o "?" do topo');
  await pg.setViewportSize({ width: 390, height: 800 }); assert.deepEqual(await rotulos('.barra-inferior .bi'), ['Hoje', 'Painel', 'Tarefas', 'Evidências', 'Mais']);
  await pg.screenshot({ path: join(SAIDA, 'celular-menu-gestao.png') }); await cx.close();
});

await caso('evolução: gráficos e tabelas leem o que o sistema gravou; a curva só aparece com datas, e no celular nada transborda', async () => {
  const cx = await nav.newContext({ viewport: { width: 1280, height: 900 } }); const pg = vigiar(await cx.newPage());
  await pg.goto(BASE + '#/hoje'); await pg.waitForSelector('.hoje-topo'); await como(pg, 'pi'); await pg.waitForFunction(() => globalThis.__app.perfil().id === 'pi'); await pg.setViewportSize({ width: 390, height: 800 });
  await pg.goto(BASE + '#/evolucao'); await pg.waitForSelector('.tiles .tile');
  assert.equal(await pg.locator('.g-svg').count(), 0, 'sem registros datados, sem curva (nada é inventado)');
  assert.match(await pg.locator('#conteudo').innerText(), /A curva aparece quando houver registros em duas semanas/);
  assert.equal(await pg.locator('.tiles .tile').count(), 4); assert.ok(await pg.locator('.grafico-linha').count() >= 14, 'barras de etapa, checklist e eixos');
  assert.deepEqual(await pg.locator('.grafico').first().locator('.gl-rotulo').allInnerTexts(), ['A fazer', 'Em execução', 'Em validação', 'Concluído'], 'quatro etapas');
  await pg.evaluate(() => { const a = globalThis.__app, d = n => new Date(Date.now() - n * 864e5).toISOString(), [c1, c2] = a.store.lista('cartoes'); a.store.dados.cartoes.set(c1.id, { ...c1, fase: 'concluido', concluidoEm: d(15) }); a.store.dados.cartoes.set(c2.id, { ...c2, fase: 'concluido', concluidoEm: d(2) }); a.render(); });
  await pg.waitForSelector('.g-svg');
  assert.equal(await pg.locator('.g-legenda li').count(), 3); assert.match(await pg.locator('.g-legenda li').first().innerText(), /Tarefas concluídas: 2/);
  assert.match(await pg.locator('.g-svg').getAttribute('aria-label'), /Tarefas concluídas 2/, 'o gráfico tem descrição em texto');
  assert.ok(await pg.locator('#conteudo .tabela').count() >= 4, 'eixos, cursos, cargos e semanas em tabela');
  assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'sem rolagem horizontal da página no celular');
  await pg.screenshot({ path: join(SAIDA, 'celular-evolucao.png'), fullPage: true }); await cx.close();
});

await caso('avaliador: o administrador vê "Aceitar" e "Devolver", o que conferir, a visualização do anexo e o rascunho da IA; o executor não vê os botões', async () => {
  const cx = await nav.newContext({ viewport: { width: 1280, height: 900 } }); const pg = vigiar(await cx.newPage());
  await pg.goto(BASE + '#/hoje'); await pg.waitForSelector('.hoje-topo'); await como(pg, 'admin_inst'); await pg.waitForFunction(() => globalThis.__app.perfil().id === 'admin_inst');
  const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==';
  await pg.evaluate(png => { const a = globalThis.__app, c = a.store.lista('cartoes').find(x => x.aceite);
    a.store.dados.evidencias.set('EV-AV', { id: 'EV-AV', v: 1, titulo: 'Relatório de teste', periodo: '2026/2', versao: '1', origem: 'Odontologia', classificacao: 'interno', responsavel: 'coord_odo', situacao: 'enviada', parecer: null, autorizados: [], versoes: [], indicadores: ['3.5'], requisitos: [], cursos: ['odo'], anexos: [{ caminho: 'integra-cu/EV-AV/foto.png', nome: 'foto.png', tamanho: 1 }, { caminho: 'integra-cu/EV-AV/planilha.xlsx', nome: 'planilha.xlsx', tamanho: 1 }] });
    a.store.dados.cartoes.set(c.id, { ...c, evidencias: [...c.evidencias, 'EV-AV'] });
    a.backend.urlAnexo = async () => png; a.backend.modo = 'equipe'; a.backend.cfg = { assistente: true };
    a.backend.assistente = async (acao, alvo) => ({ texto: `Rascunho para ${acao} ${alvo}`, aviso: 'Rascunho gerado por IA: confira antes de usar.' });
    a.abrirEvidencia('EV-AV'); }, PNG);
  const dl = pg.locator('dialog[open]'); await dl.waitFor();
  assert.equal(await dl.locator('button[data-ae="aceitar"]').count(), 1, 'o administrador aceita'); assert.equal(await dl.locator('button[data-ae="devolver"]').count(), 1, 'o administrador devolve');
  assert.match(await dl.locator('.conferir').innerText(), /critério de aceite[\s\S]*Tem 2 anexo/);
  await dl.locator('button[data-ae="ver-anexo"]').first().click(); await dl.locator('#previa-anexo img').waitFor(); assert.equal(await dl.locator('#previa-anexo[hidden]').count(), 0, 'a imagem aparece no próprio diálogo');
  await dl.locator('button[data-ae="ver-anexo"]').nth(1).click(); await pg.waitForFunction(() => /não abre aqui/.test(document.querySelector('#previa-anexo')?.textContent || ''));
  await dl.locator('button[data-ae="devolver"]').click(); const form = pg.locator('dialog[open]').last();
  await form.locator('[data-ia-rascunho]').click(); await pg.waitForFunction(() => /Rascunho para parecer_devolver EV-AV/.test(document.querySelector('dialog[open]:last-of-type textarea')?.value || document.querySelectorAll('dialog[open] textarea')[document.querySelectorAll('dialog[open] textarea').length - 1]?.value || ''));
  assert.match(await form.locator('.ia-nota').innerText(), /Rascunho gerado por IA/); assert.equal(await form.locator('button[type=submit]').isEnabled(), true, 'a IA só preenche: quem envia é a pessoa');
  await pg.evaluate(() => { const a = globalThis.__app; a.backend.modo = 'local'; delete a.backend.cfg; });
  await fecharDialogos(pg); await pg.evaluate(() => { globalThis.__app.render(); });
  await pg.selectOption('select[data-ac="trocar-perfil"]', 'coord_odo'); await pg.waitForFunction(() => globalThis.__app.perfil().id === 'coord_odo');
  await pg.evaluate(() => globalThis.__app.abrirEvidencia('EV-AV')); await pg.locator('dialog[open]').waitFor();
  assert.equal(await pg.locator('dialog[open] button[data-ae="aceitar"]').count() + await pg.locator('dialog[open] [data-ae="devolver"]').count(), 0, 'quem executa não avalia');
  await cx.close();
});

await caso('tarefas em foco: começa só com o que pede atenção; "Ver todas" e qualquer filtro mostram o plano inteiro', async () => {
  const cx = await nav.newContext({ viewport: { width: 1280, height: 900 } }); const pg = vigiar(await cx.newPage());
  await pg.goto(BASE + '#/hoje'); await pg.waitForSelector('.hoje-topo'); await como(pg, 'dir_acad'); await pg.waitForFunction(() => globalThis.__app.perfil().id === 'dir_acad');
  const total = await pg.evaluate(() => globalThis.__app.store.lista('cartoes').filter(c => !c.arquivado).length);
  const foco = await pg.evaluate(() => globalThis.__app.store.lista('cartoes').filter(c => !c.arquivado && (c.critico || c.fase !== 'fazer' || c.bloqueio || c.evidencias.length)).length);
  assert.ok(foco > 0 && foco < total, `foco ${foco} de ${total}`);
  await pg.goto(BASE + '#/kanban'); await pg.waitForSelector('.quadro');
  assert.match(await pg.locator('h2:has-text("Tarefas em foco")').innerText(), new RegExp(`${foco} de ${total}`));
  assert.equal(await pg.locator('.coluna[data-fase="fazer"] .cont').first().innerText(), String(foco - await pg.evaluate(() => globalThis.__app.store.lista('cartoes').filter(c => !c.arquivado && c.fase !== 'fazer').length)));
  await pg.getByRole('link', { name: /Ver todas/ }).click(); await pg.waitForSelector('h2:has-text("Tarefas") small:has-text("cartões")');
  assert.equal(await pg.locator('.coluna[data-fase="fazer"] .cont').first().innerText(), String(total));
  await pg.getByRole('link', { name: 'Voltar ao foco' }).click(); await pg.waitForSelector('h2:has-text("Tarefas em foco")');
  await pg.goto(BASE + '#/kanban?q=PLN-1'); await pg.waitForSelector('.quadro'); assert.equal(await pg.locator('h2:has-text("em foco")').count(), 0, 'com filtro, sem foco');
  await cx.close();
});

await caso('lembretes por e-mail: a caixa em Conta só existe com a função ligada; liga e desliga a preferência da própria pessoa', async () => {
  const { baseInicial } = await import('../data/seed.js');
  const base = baseInicial(), linhas = Object.keys(base).filter(c => c !== 'historico').flatMap(col => base[col].map(({ id, v, ...dados }) => ({ col, id, dados: { ...dados, id }, versao: 1 })));
  const abrir = async ligado => {
    const cx = await nav.newContext({ viewport: { width: 390, height: 800 } }); const pg = vigiar(await cx.newPage());
    await cx.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: `export const CONFIG = { modo: 'equipe', supabaseUrl: 'https://exemplo.supabase.co', supabaseAnonKey: 'chave-publicavel-de-teste', projeto: 'integra-cu', lembretes: ${ligado} };` }));
    await cx.route('**/js/vendor/supabase-js-*.mjs', r => r.fulfill({ contentType: 'text/javascript', body: `
      const LINHAS=${JSON.stringify(linhas)}, K='sdk-lem', ler=()=>JSON.parse(sessionStorage.getItem(K)||'{"pref":true,"chamadas":[]}');
      const cadeia=t=>{const q={select:()=>q,eq:()=>q,order:()=>q,limit:()=>q,range:()=>q,maybeSingle:async()=>({data:t==='membros'?{perfil_id:'admin_inst',papel:'admin',cursos:['*'],ativo:true}:null,error:null}),then:ok=>ok({data:t==='registros'?LINHAS:[],error:null})};return q;};
      export const createClient=()=>({from:cadeia,channel:()=>({on(){return this},subscribe(){return this}}),
        rpc:async(fn,a)=>{const e=ler();e.chamadas.push([fn,a]);let data=null;if(fn==='lembretes_minha_pref')data=e.pref;if(fn==='lembretes_definir')e.pref=a.p_ativo;sessionStorage.setItem(K,JSON.stringify(e));return{data,error:null}},
        auth:{getSession:async()=>({data:{session:{access_token:'t',user:{id:'u',email:'a@exemplo.invalid',user_metadata:{}}}}}),signOut:async()=>({})}});` }));
    await pg.goto(BASE + '#/hoje'); await pg.waitForSelector('.hoje-topo'); await pg.evaluate(() => document.querySelector('[data-a="conta"]').click()); await pg.waitForSelector('dialog[open]');
    return { cx, pg };
  };
  let { cx, pg } = await abrir(false); assert.equal(await pg.locator('[data-ac="lembretes"]').count(), 0, 'desligado: sem caixa'); await cx.close();
  ({ cx, pg } = await abrir(true)); const caixa = pg.locator('dialog[open] [data-ac="lembretes"]');
  await pg.waitForFunction(() => document.querySelector('dialog[open] [data-ac="lembretes"]') && !document.querySelector('dialog[open] [data-ac="lembretes"]').disabled);
  assert.equal(await caixa.isChecked(), true, 'padrão: ligado');
  await caixa.uncheck(); await pg.waitForFunction(() => JSON.parse(sessionStorage.getItem('sdk-lem')).pref === false);
  await pg.waitForFunction(() => !document.querySelector('dialog[open] [data-ac="lembretes"]').disabled); assert.equal(await caixa.isChecked(), false);
  await caixa.check(); await pg.waitForFunction(() => JSON.parse(sessionStorage.getItem('sdk-lem')).pref === true);
  assert.deepEqual((await pg.evaluate(() => JSON.parse(sessionStorage.getItem('sdk-lem')).chamadas)).filter(c => c[0] === 'lembretes_definir').map(c => c[1]), [{ p_projeto: 'integra-cu', p_ativo: false }, { p_projeto: 'integra-cu', p_ativo: true }]);
  await cx.close();
});

await caso('aprovar e devolver direto da tela Hoje, no celular; o cartão aberto mostra o essencial e guarda o resto', async () => {
  const c8 = await nav.newContext({ viewport: { width: 1280, height: 900 } }); const pg = vigiar(await c8.newPage());
  await pg.goto(BASE + '#/hoje'); await pg.waitForSelector('.hoje-topo'); await como(pg, 'dir_acad'); await pg.waitForFunction(() => globalThis.__app.perfil().id === 'dir_acad');
  await pg.evaluate(async () => { const s = globalThis.__app.store;
    for (const id of ['PLN-05', 'PLN-06']) await s.gravar([{ col: 'cartoes', rec: { ...s.get('cartoes', id), fase: 'validacao', aprovador: 'dir_acad', evidencias: ['EV-T' + id] }, acao: 'envio à validação' },
      { col: 'evidencias', rec: { id: 'EV-T' + id, v: 0, titulo: 'Evidência fictícia ' + id, classificacao: 'restrito', responsavel: 'cpa', situacao: 'enviada', anexos: [], requisitos: [], indicadores: [], cursos: [], versoes: [] }, acao: 'envio de evidência' }]); });
  await pg.setViewportSize({ width: 390, height: 800 }); await pg.goto(BASE + '#/hoje?todos=1'); const item = id => pg.locator('.hoje-item', { hasText: id });
  await item('PLN-05').scrollIntoViewIfNeeded(); await pg.screenshot({ path: join(SAIDA, 'celular-hoje-aprovar.png') });
  await item('PLN-05').getByRole('button', { name: /Aprovar/ }).click();
  const dl = pg.locator('dialog[open]'); await dl.locator('[name=aceiteVerificado]').waitFor();
  await dl.getByRole('button', { name: 'Evidência fictícia PLN-05' }).click(); await pg.waitForSelector('dialog[open] dl.ficha'); await pg.locator('dialog[open] .dlg-cab [data-fechar]').last().click();
  await enviarForm(pg); await pg.waitForSelector('dialog[open] .f-erro:not([hidden])'); assert.equal(await fase(pg, 'PLN-05'), 'validacao', 'sem conferir o critério não aprova');
  await pg.locator('dialog[open] [name=aceiteVerificado]').check(); await enviarForm(pg);
  await pg.waitForFunction(() => globalThis.__app.store.get('cartoes', 'PLN-05').fase === 'concluido' && globalThis.__app.store.get('evidencias', 'EV-TPLN-05').situacao === 'aceita');
  await item('PLN-06').getByRole('button', { name: /Devolver/ }).click(); await pg.locator('dialog[open] [name=justificativa]').fill('Falta o período (fictício).'); await enviarForm(pg);
  await pg.waitForFunction(() => globalThis.__app.store.get('cartoes', 'PLN-06').fase === 'execucao');
  await pg.evaluate(() => globalThis.__app.abrirCartao('PLN-06')); await pg.waitForSelector('dialog[open] .resumo');
  assert.match(await pg.locator('dialog[open] .bloqueio').innerText(), /Devolvido: Falta o período/);
  assert.equal(await pg.locator('dialog[open] details.mais dl.ficha').isVisible(), false);
  await pg.locator('dialog[open] details.mais > summary').click(); assert.equal(await pg.locator('dialog[open] details.mais dl.ficha').isVisible(), true);
  assert.equal(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'sem rolagem lateral');
  await pg.screenshot({ path: join(SAIDA, 'celular-cartao.png') }); await fecharDialogos(pg);
  await c8.close();
});

assert.deepEqual(errosJS, [], 'sem erros de script durante os testes');
await nav.close(); srv.close();
const falhas = resultados.filter(r => r[0] !== 'ok');
console.log(`\n${resultados.length - falhas.length} de ${resultados.length} casos de interface aprovados.`);
process.exit(falhas.length ? 1 : 0);
