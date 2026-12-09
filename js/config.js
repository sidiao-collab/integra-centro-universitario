// Configuração PÚBLICA do site (GitHub Pages). Contém apenas a URL do projeto e a chave publicável do Supabase.
// NUNCA coloque aqui a chave secreta (service_role / sb_secret_...), senhas ou tokens.
export const CONFIG = {
  modo: 'equipe',           // 'local' = demonstração, dados só no navegador · 'equipe' = login e dados compartilhados
  supabaseUrl: 'https://wtogysiswstcvvnfkqzx.supabase.co',
  supabaseAnonKey: 'sb_publishable_WskyRF7DcDOqjv_c3aXNMw_cKPd0Mgs', // chave publicável: sem login e sem designação não lê nem grava nada (RLS)
  projeto: 'integra-cu',
  lembretes: true,          // lembretes por e-mail: ligado em 09/12/2026 (chave do Brevo e LEMBRETES_ATIVOS=sim gravados no servidor
  assistente: false,        // assistente de IA: ligar (true) só depois de a chave estar gravada no servidor (Supabase › Edge Functions › Secrets)
  urlRetorno: 'https://sidiao-collab.github.io/integra-centro-universitario/',
};
