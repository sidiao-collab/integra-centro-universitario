// Gera o REFRESH TOKEN do Google Drive para a função "drive". Rodar uma vez, na máquina do responsável, com a conta que enxerga a pasta.
// Uso:  node tools/drive-autorizar.mjs <CLIENT_ID> <CLIENT_SECRET>
// Abra o endereço mostrado, autorize, e o refresh token aparece aqui. Grave-o SÓ nos Secrets do Supabase (DRIVE_REFRESH_TOKEN);
// nunca no repositório nem em conversa. Escopo "drive" (a pasta foi criada por outra conta, então o escopo restrito não a enxerga).
import http from 'node:http';
const [id, segredo] = process.argv.slice(2);
if (!id || !segredo) { console.error('Uso: node tools/drive-autorizar.mjs <CLIENT_ID> <CLIENT_SECRET>'); process.exit(1); }
const PORTA = 53682, volta = `http://127.0.0.1:${PORTA}/`;
const url = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: id, redirect_uri: volta, response_type: 'code', scope: 'https://www.googleapis.com/auth/drive', access_type: 'offline', prompt: 'consent' });
console.log('\nAbra este endereço no navegador e autorize:\n\n' + url + '\n');
const srv = http.createServer(async (rq, rs) => {
  const code = new URL(rq.url, volta).searchParams.get('code');
  if (!code) { rs.end('Aguardando…'); return; }
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, client_id: id, client_secret: segredo, redirect_uri: volta, grant_type: 'authorization_code' }) });
  const j = await r.json();
  rs.setHeader('content-type', 'text/plain; charset=utf-8'); rs.end(j.refresh_token ? 'Pronto. Volte ao terminal e pode fechar esta aba.' : 'Falhou. Veja o terminal.');
  console.log(j.refresh_token ? '\nDRIVE_REFRESH_TOKEN (grave nos Secrets do Supabase):\n' + j.refresh_token + '\n' : '\nSem refresh token: ' + (j.error || r.status) + '. Revogue o acesso do app em myaccount.google.com/permissions e repita.\n');
  srv.close();
}).listen(PORTA, '127.0.0.1');
