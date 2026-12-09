// Service worker do Integra CU. Objetivo: instalar no celular e abrir o aplicativo mesmo com sinal ruim.
// Regras: (1) só trata GET do próprio site; Supabase, esm.sh e qualquer outro endereço passam direto, sem cache;
// (2) rede primeiro, cache só se a rede falhar, para uma publicação nova valer na hora e nunca se servir código velho com internet;
// (3) dados da equipe nunca são guardados aqui: sem conexão o sistema avisa em vez de mostrar informação desatualizada.
const VERSAO = 'integra-cu-v6';
const BASICO = ['./', 'index.html', 'offline.html', 'manifest.webmanifest', 'css/marca.css', 'css/app.css', 'js/main.js', 'js/antiframe.js', 'js/config.js', 'assets/icone-192.png', 'assets/logo-integra.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSAO).then(c => Promise.all(BASICO.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {})))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSAO).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== self.location.origin) return;
  e.respondWith((async () => {
    try {
      const resp = await fetch(r);
      if (resp.ok && resp.type === 'basic' && !new URL(r.url).search) { const c = await caches.open(VERSAO); c.put(r, resp.clone()); }
      return resp;
    } catch {
      const c = await caches.open(VERSAO);
      return (await c.match(r, { ignoreSearch: true })) || (r.mode === 'navigate' ? ((await c.match('index.html')) || (await c.match('offline.html'))) : Response.error());
    }
  })());
});
