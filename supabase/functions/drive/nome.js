// Nome padronizado dos arquivos no Drive: IND-1.01_03_Titulo-sem-acento_2026-12-09.pdf
// IND-<eixo>.<indicador com 2 dígitos>_<ordem com 2 dígitos>_<título>_<data>.<extensão>. Ordena sozinho dentro da pasta do indicador.
const SEM_MARCA = /[̀-ͯ]/g;
export function slug(texto, max = 60) {
  const s = String(texto || '').normalize('NFD').replace(SEM_MARCA, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return s.slice(0, max).replace(/-+$/, '');
}
export function extensao(nome) {
  const m = String(nome || '').match(/\.([A-Za-z0-9]{1,8})$/);
  return m ? m[1].toLowerCase() : '';
}
export function codigoPadrao(codigo) {
  const [e, i] = String(codigo).split('.');
  return `${e}.${String(i).padStart(2, '0')}`;
}
export function nomePadrao({ indicador, ordem, titulo, data, nome_original }) {
  const ext = extensao(nome_original);
  const corpo = slug(titulo) || slug(String(nome_original || '').replace(/\.[^.]*$/, '')) || 'arquivo';
  const dia = /^\d{4}-\d{2}-\d{2}/.test(data || '') ? data.slice(0, 10) : '';
  return `IND-${codigoPadrao(indicador)}_${String(ordem).padStart(2, '0')}_${corpo}${dia ? '_' + dia : ''}${ext ? '.' + ext : ''}`;
}
