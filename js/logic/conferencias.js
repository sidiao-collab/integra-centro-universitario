// Conferências automáticas para quem avalia uma evidência: só olham os DADOS CADASTRAIS (anexo ou link, período, validade,
// vínculos, quem enviou). Não leem o conteúdo do arquivo: o conteúdo quem confere é a pessoa avaliadora.
// ok: true = confere; false = problema; null = só aviso.
export function conferenciasEvidencia(e, cartoes, hoje, perfilId = '') {
  const anexos = e.anexos?.length ? e.anexos : e.anexo ? [e.anexo] : [], itens = [];
  const add = (ok, texto) => itens.push({ ok, texto });
  add(anexos.length > 0 || !!e.referencia, anexos.length || e.referencia ? `Tem ${anexos.length ? anexos.length + ' anexo(s)' : 'link ou pasta informado'}.` : 'Não tem anexo nem link: não há o que conferir.');
  add(!!String(e.periodo || '').trim(), e.periodo ? `Período informado: ${e.periodo}.` : 'Período não informado.');
  if (e.validade) add(e.validade >= hoje, e.validade >= hoje ? 'Dentro da validade.' : `Vencida em ${e.validade.slice(8, 10)}/${e.validade.slice(5, 7)}/${e.validade.slice(0, 4)}.`);
  const vinculos = (e.indicadores || []).length + (e.requisitos || []).length + (e.cursos || []).length + cartoes.length;
  add(vinculos > 0, vinculos ? 'Está vinculada a tarefa, indicador, requisito ou curso.' : 'Sem nenhum vínculo: não se sabe a que ela serve.');
  if (perfilId && e.responsavel === perfilId) add(false, 'Foi enviada por você: outra pessoa deve avaliar.');
  if (e.classificacao === 'sigiloso') add(null, 'Sigilosa: o assistente de IA não é usado com ela.');
  return itens;
}
/** Critérios de aceite das tarefas a que a evidência serve (o que a pessoa avaliadora deve ter à vista). */
export const criteriosDe = cartoes => cartoes.filter(c => c.aceite).map(c => ({ id: c.id, titulo: c.titulo, aceite: c.aceite, produto: c.produto || '' }));
