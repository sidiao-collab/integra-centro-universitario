// Edge Function "assistente" (Deno). Publicar com --no-verify-jwt: a verificação é feita no núcleo, com getUser,
// porque a chave publicável nova não é um JWT. A chave ANTHROPIC_API_KEY é um segredo do projeto, nunca do repositório.
import Anthropic from 'npm:@anthropic-ai/sdk';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { tratar } from './nucleo.js';

const chave = Deno.env.get('ANTHROPIC_API_KEY') || '';

Deno.serve((req: Request) => tratar(req, {
  projeto: 'integra-cu',
  origens: ['https://sidiao-collab.github.io', 'http://localhost:8080'],
  chave: !!chave,
  supabaseDeUsuario: (token: string) => createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  }),
  modelo: async ({ system, pedido }: { system: string; pedido: string }) => {
    const client = new Anthropic({ apiKey: chave });
    const r = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 4000,
      output_config: { effort: 'low' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: [{ model: 'claude-opus-4-8' }],
      system,
      messages: [{ role: 'user', content: pedido }],
    });
    return {
      texto: r.content.filter((b: { type: string }) => b.type === 'text').map((b: { text: string }) => b.text).join('\n'),
      parada: r.stop_reason, entrada: r.usage?.input_tokens ?? 0, saida: r.usage?.output_tokens ?? 0,
    };
  },
}));
