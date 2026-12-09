// Copie para js/config.js e ajuste. Este arquivo é PÚBLICO (GitHub Pages).
// Use apenas a URL do projeto e a chave pública ("anon" / publishable) do Supabase.
// NUNCA coloque aqui a chave service_role, senhas ou tokens.
export const CONFIG = {
  // 'local'  → modo demonstrativo: dados só neste navegador.
  // 'equipe' → modo de equipe: exige supabaseUrl e supabaseAnonKey abaixo.
  modo: 'local',
  supabaseUrl: '',        // ex.: 'https://xxxxxxxx.supabase.co'
  supabaseAnonKey: '',    // chave pública (anon/publishable)
  projeto: 'integra-cu',  // identificador do projeto na tabela "projetos"
  lembretes: false,       // lembretes por e-mail (só no modo de equipe): ligar só depois de gravar a chave do Brevo no servidor
  assistente: false,      // assistente de IA (só no modo de equipe): ligar só depois de gravar a chave no servidor
  urlRetorno: '',         // opcional; padrão: endereço atual (ex.: https://USUARIO.github.io/REPOSITORIO/)
};
