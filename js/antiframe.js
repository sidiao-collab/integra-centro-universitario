// Contra clickjacking: o GitHub Pages não envia X-Frame-Options e a CSP por <meta> ignora frame-ancestors.
// Se a página estiver dentro de outra, esvazia o conteúdo e tenta abrir a si mesma na janela principal.
if (window.top !== window.self) {
  document.documentElement.textContent = '';
  try { window.top.location.href = window.self.location.href; } catch { /* iframe com sandbox: fica em branco */ }
}
