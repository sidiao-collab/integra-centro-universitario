// Edge Function "drive" (Deno). Chamada só pelo agendador do banco (pg_cron + pg_net), com o cabeçalho x-cron-segredo.
// Publicar com --no-verify-jwt. Segredos (nunca no repositório): DRIVE_CLIENT_ID, DRIVE_CLIENT_SECRET, DRIVE_REFRESH_TOKEN,
// DRIVE_PASTA_RAIZ (id da pasta do recredenciamento) e CRON_SEGREDO. O Supabase injeta SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY.
// Copia anexos de evidências ACEITAS (nunca sigilosas) para a pasta do indicador, com nome padronizado. Não apaga nada no Drive.
import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { executar } from './nucleo.js';

const env = (n: string) => Deno.env.get(n) || '';
const sb = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false } });
const RAIZ = env('DRIVE_PASTA_RAIZ');
const MAX_BYTES = 25 * 1024 * 1024;
const erro = (nome: string, status?: number) => { const e = new Error(nome) as Error & { status?: number }; e.name = nome; e.status = status; return e; };

let token = '';
async function acesso(): Promise<string> {
  if (token) return token;
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env('DRIVE_CLIENT_ID'), client_secret: env('DRIVE_CLIENT_SECRET'), refresh_token: env('DRIVE_REFRESH_TOKEN'), grant_type: 'refresh_token' }) });
  if (!r.ok) throw erro('ErroAutorizacaoGoogle', r.status);
  token = (await r.json()).access_token; return token;
}
async function listar(q: string): Promise<{ id: string; name: string }[]> {
  const u = new URL('https://www.googleapis.com/drive/v3/files');
  u.searchParams.set('q', q); u.searchParams.set('fields', 'files(id,name)'); u.searchParams.set('pageSize', '200'); u.searchParams.set('supportsAllDrives', 'true'); u.searchParams.set('includeItemsFromAllDrives', 'true');
  const r = await fetch(u, { headers: { authorization: 'Bearer ' + await acesso() } });
  if (!r.ok) throw erro('ErroListarDrive', r.status);
  return (await r.json()).files || [];
}
const pastas = new Map<string, string>();
const dentro = (pai: string) => `'${pai}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;

const drive = {
  // raiz → "Eixo N - …" → "<código> - …". Procura pelo prefixo, então o resto do nome da pasta pode mudar.
  async pasta(indicador: string) {
    if (pastas.has(indicador)) return pastas.get(indicador)!;
    const eixo = indicador.split('.')[0];
    const e = (await listar(dentro(RAIZ))).find(f => f.name.startsWith(`Eixo ${eixo} `) || f.name.startsWith(`Eixo ${eixo} -`));
    if (!e) throw erro('PastaDoEixoNaoEncontrada');
    const p = (await listar(dentro(e.id))).find(f => f.name.startsWith(indicador + ' - '));
    if (!p) throw erro('PastaDoIndicadorNaoEncontrada');
    pastas.set(indicador, p.id); return p.id;
  },
  async copiar({ caminho, nome, pasta }: { caminho: string; nome: string; pasta: string }) {
    const { data, error } = await sb.storage.from('evidencias').download(caminho);
    if (error || !data) throw erro('ErroLerAnexo');
    if (data.size > MAX_BYTES) throw erro('AnexoGrandeDemais');
    const lim = 'integra' + crypto.randomUUID().replace(/-/g, '');
    const meta = JSON.stringify({ name: nome, parents: [pasta] });
    const corpo = new Blob([`--${lim}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${lim}\r\nContent-Type: ${data.type || 'application/octet-stream'}\r\n\r\n`, data, `\r\n--${lim}--`]);
    const r = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id', { method: 'POST',
      headers: { authorization: 'Bearer ' + await acesso(), 'content-type': `multipart/related; boundary=${lim}` }, body: corpo });
    if (!r.ok) throw erro('ErroGravarDrive', r.status);
    return (await r.json()).id as string;
  },
};

const rpc = async (nome: string, args: Record<string, unknown>) => { const { data, error } = await sb.rpc(nome, args); if (error) throw error; return data; };
const db = {
  pendentes: () => rpc('drive_pendentes', { p_limite: 10 }),
  planejar: (id: number) => rpc('drive_planejar', { p_fila: id }),
  arquivoConcluir: (id: number, driveId: string | null, nome: string | null, e: string | null) => rpc('drive_arquivo_concluir', { p_id: id, p_drive_id: driveId, p_nome: nome, p_erro: e }),
  filaConcluir: (id: number, ok: boolean, e: string | null) => rpc('drive_fila_concluir', { p_id: id, p_ok: ok, p_erro: e }),
};

Deno.serve((req: Request) => executar(req, { segredo: env('CRON_SEGREDO'), configurado: !!(RAIZ && env('DRIVE_CLIENT_ID') && env('DRIVE_CLIENT_SECRET') && env('DRIVE_REFRESH_TOKEN')), db, drive }));
