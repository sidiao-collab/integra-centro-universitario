// Edge Function "previas" (Deno). Publicar com --no-verify-jwt: a verificação é feita no núcleo (getUser + papel admin/gestor).
// Usa os mesmos segredos do Drive da função "drive" (DRIVE_CLIENT_ID, DRIVE_CLIENT_SECRET, DRIVE_REFRESH_TOKEN). Só LÊ o Drive.
import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { tratar } from './nucleo.js';

const env = (n: string) => Deno.env.get(n) || '';
const servico = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false } });
let token = '';
async function acesso(): Promise<string> {
  if (token) return token;
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env('DRIVE_CLIENT_ID'), client_secret: env('DRIVE_CLIENT_SECRET'), refresh_token: env('DRIVE_REFRESH_TOKEN'), grant_type: 'refresh_token' }) });
  if (!r.ok) throw new Error('ErroAutorizacaoGoogle');
  token = (await r.json()).access_token; return token;
}
const drive = {
  async baixar(id: string) {
    const h = { authorization: 'Bearer ' + await acesso() };
    const m = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?fields=modifiedTime&supportsAllDrives=true`, { headers: h });
    const r = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?alt=media&supportsAllDrives=true`, { headers: h });
    if (!m.ok || !r.ok) throw new Error('ErroBaixarDrive');
    return { bytes: new Uint8Array(await r.arrayBuffer()), modifiedTime: (await m.json()).modifiedTime as string };
  },
};
const formatar = (iso: string) => new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', '');

Deno.serve((req: Request) => tratar(req, {
  projeto: 'integra-cu', origens: ['https://sidiao-collab.github.io'], servico, drive, formatar,
  supabaseDeUsuario: (t: string) => createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), { global: { headers: { Authorization: `Bearer ${t}` } }, auth: { persistSession: false, autoRefreshToken: false } }),
}));
