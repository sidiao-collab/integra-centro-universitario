// Edge Function "lembretes" (Deno). Chamada só pelo agendador do banco (pg_cron + pg_net), com o cabeçalho x-cron-segredo.
// Publicar com --no-verify-jwt. Segredos (nunca no repositório): BREVO_API_KEY, LEMBRETES_REMETENTE, CRON_SEGREDO.
// SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY o próprio Supabase injeta. A função só LÊ dados e grava no registro de envios.
import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { executar } from './nucleo.js';

const chave = Deno.env.get('BREVO_API_KEY') || '', remetente = Deno.env.get('LEMBRETES_REMETENTE') || '';
const nomeRemetente = Deno.env.get('LEMBRETES_REMETENTE_NOME') || 'Integra CU';
const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
const PROJETO = 'integra-cu';
const hojeBrasilia = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

const db = {
  async destinatarios() { const { data, error } = await sb.rpc('lembretes_destinatarios', { p_projeto: PROJETO }); if (error) throw error; return data || []; },
  async registros(col: string) { const { data, error } = await sb.rpc('lembretes_dados', { p_projeto: PROJETO, p_col: col }); if (error) throw error; return data || []; },
  async avisosPendentes() { const { data, error } = await sb.rpc('avisos_pendentes', { p_limite: 100 }); if (error) throw error; return data || []; },
  async avisoConcluir(id: number, ok: boolean, erro: string | null) { const { error } = await sb.rpc('avisos_concluir', { p_id: id, p_ok: ok, p_erro: erro }); if (error) throw error; },
  async reservar(user: string, tipo: string) { const { data, error } = await sb.rpc('lembretes_reservar', { p_projeto: PROJETO, p_user: user, p_tipo: tipo }); if (error) throw error; return data; },
  async concluir(id: number, itens: number, ok: boolean, erro: string | null) { const { error } = await sb.rpc('lembretes_concluir', { p_id: id, p_itens: itens, p_ok: ok, p_erro: erro }); if (error) throw error; },
};

// API transacional do Brevo. 201 = aceito. Se o Brevo recusar por "IP não autorizado", desligue a restrição de IPs em Brevo › Segurança.
async function enviar({ para, assunto, html, texto, tag }: { para: string; assunto: string; html: string; texto: string; tag: string }) {
  const r = await fetch('https://api.brevo.com/v3/smtp/email', { method: 'POST', headers: { 'api-key': chave, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ sender: { name: nomeRemetente, email: remetente }, to: [{ email: para }], subject: assunto, htmlContent: html, textContent: texto, tags: [tag] }) });
  if (!r.ok) { const e = new Error('Brevo recusou o envio'); e.name = 'ErroBrevo'; const x = e as Error & { status?: number; detalhe?: string }; x.status = r.status; x.detalhe = String((await r.json().catch(() => ({}))).message || ''); throw e; }
}

Deno.serve((req: Request) => executar(req, { projeto: PROJETO, segredo: Deno.env.get('CRON_SEGREDO') || '', provedor: !!(chave && remetente), ativo: Deno.env.get('LEMBRETES_ATIVOS') === 'sim', semTexto: Deno.env.get('AVISOS_SEM_TEXTO') === 'sim', hoje: hojeBrasilia(), db, enviar, pausa: (ms: number) => new Promise(r => setTimeout(r, ms)) }));
