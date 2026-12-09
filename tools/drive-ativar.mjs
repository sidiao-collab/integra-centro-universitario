// Ativa a cópia para o Drive em um passo: autoriza a conta Google e grava os três secrets no Supabase, sem mostrar nenhum valor.
// Uso:  node tools/drive-ativar.mjs "C:\caminho\client_secret_....json"   (o JSON que o Google Cloud deixa baixar da credencial)
// Requer o Supabase CLI já logado (supabase login). O refresh token nunca aparece na tela nem vai para arquivo.
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const REF = 'wtogysiswstcvvnfkqzx', PORTA = 53682, volta = `http://127.0.0.1:${PORTA}/`;
const arq = process.argv[2];
if (!arq) { console.error('Uso: node tools/drive-ativar.mjs "C:\\caminho\\client_secret_....json"'); process.exit(1); }
const j0 = JSON.parse(readFileSync(arq, 'utf8')), cred = j0.installed || j0.web;
if (!cred?.client_id || !cred?.client_secret) { console.error('Arquivo inesperado: não tem client_id e client_secret.'); process.exit(1); }
const url = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: cred.client_id, redirect_uri: volta, response_type: 'code', scope: 'https://www.googleapis.com/auth/drive', access_type: 'offline', prompt: 'consent' });
console.log('\nAbra este endereço, entre com a conta que enxerga a pasta e autorize:\n\n' + url + '\n');
spawnSync('cmd', ['/c', 'start', '', url.replace(/&/g, '^&')], { stdio: 'ignore' });
const srv = http.createServer(async (rq, rs) => {
  const code = new URL(rq.url, volta).searchParams.get('code');
  if (!code) { rs.end('Aguardando...'); return; }
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ code, client_id: cred.client_id, client_secret: cred.client_secret, redirect_uri: volta, grant_type: 'authorization_code' }) });
  const t = await r.json(); rs.setHeader('content-type', 'text/plain; charset=utf-8');
  if (!t.refresh_token) { rs.end('Falhou. Veja o terminal.'); console.error('\nSem refresh token: ' + (t.error || r.status) + '. Revogue o acesso do app em myaccount.google.com/permissions e rode de novo.'); srv.close(); process.exit(1); }
  const g = spawnSync('supabase', ['secrets', 'set', `DRIVE_CLIENT_ID=${cred.client_id}`, `DRIVE_CLIENT_SECRET=${cred.client_secret}`, `DRIVE_REFRESH_TOKEN=${t.refresh_token}`, '--project-ref', REF], { encoding: 'utf8', shell: true });
  const ok = g.status === 0;
  rs.end(ok ? 'Pronto. Volte ao terminal e pode fechar esta aba.' : 'Autorizado, mas não consegui gravar no Supabase. Veja o terminal.');
  console.log(ok ? '\nPronto: os três secrets foram gravados no Supabase. Em até 5 minutos a fila de evidências aceitas começa a ser copiada.' : '\nNão gravou os secrets (' + (g.stderr || g.stdout || g.status) + '). Rode "supabase login" e tente de novo.');
  srv.close(); process.exit(ok ? 0 : 1);
}).listen(PORTA, '127.0.0.1');
