// Modelos de documento para preencher (Word), todos no mesmo padrão institucional (identidade.js + docx.js).
// São esqueletos: nenhum dado é inventado. O que a pessoa precisa informar fica em branco, dentro de caixas.
import { exemplosDe, NAO_SERVE } from './exemplos.js';

export const MODELOS = {
  relatorio: { rotulo: 'Relatório de evidência', sigla: 'REL', arquivo: 'Relatorio-de-evidencia', ajuda: 'descreve uma prática, política ou resultado' },
  ata: { rotulo: 'Ata de reunião', sigla: 'ATA', arquivo: 'Ata-de-reuniao', ajuda: 'registra reunião de NDE, colegiado, CPA ou comissão' },
  parecer: { rotulo: 'Parecer do setor', sigla: 'PAR', arquivo: 'Parecer-do-setor', ajuda: 'resposta formal de um setor sobre o assunto' },
};

/** Documento neutro { codigo, blocos } com os dados da tarefa já preenchidos. */
export function documentoDe(tipo, cartao, { cargoExecutor = '', cargoAprovador = '', catalogo = [], emitido = '' } = {}) {
  const m = MODELOS[tipo]; if (!m) throw new Error('Modelo inválido.');
  const vinculos = [...(cartao.indicadores || []), ...(cartao.requisitos || [])].join(', ');
  const ident = [['Tarefa', `${cartao.id} · ${cartao.titulo}`], ['Entrega pedida', cartao.produto || ''], ['Critério de aceite', cartao.aceite || ''], ['Indicadores / requisitos', vinculos]];
  const quem = [['Elaborado por', cargoExecutor], ['Validado por', cargoAprovador]];
  const codigo = `${m.sigla}-${cartao.id}`, base = { codigo, emitido };
  if (tipo === 'ata') return { ...base, blocos: [
    { t: 'titulo', texto: m.rotulo, sub: 'Registre o que foi decidido, por quem e até quando. Use cargos ou funções; não inclua CPF.' },
    { t: 'quadro', linhas: [...ident, ['Reunião (órgão)', ''], ['Data e horário', ''], ['Local ou formato', '']] },
    { t: 'secao', titulo: '1. Participantes', dica: 'Cargo ou função de cada pessoa presente e de quem se ausentou com justificativa.', altura: 1400 },
    { t: 'secao', titulo: '2. Pauta', dica: 'Os assuntos tratados, na ordem em que apareceram.', altura: 1400 },
    { t: 'secao', titulo: '3. Deliberações', dica: 'O que foi decidido em cada assunto, com a base (norma, dado ou documento).', altura: 2200 },
    { t: 'tabela', titulo: '4. Encaminhamentos', colunas: ['Ação', 'Responsável (cargo)', 'Prazo'], linhas: 4 },
    { t: 'assinaturas', quem: [['Secretariou', cargoExecutor], ['Presidiu / validou', cargoAprovador]] },
    { t: 'nota', texto: NAO_SERVE },
  ] };
  if (tipo === 'parecer') return { ...base, blocos: [
    { t: 'titulo', texto: m.rotulo, sub: 'Resposta formal do setor responsável. Seja objetivo e cite a base de cada afirmação.' },
    { t: 'quadro', linhas: [...ident, ['Setor responsável', cargoExecutor], ['Data', '']] },
    { t: 'secao', titulo: '1. Assunto', dica: 'A pergunta ou o pedido a que este parecer responde.', altura: 1000 },
    { t: 'secao', titulo: '2. Análise', dica: 'Fatos, normas e documentos considerados, com data e fonte.', altura: 2600 },
    { t: 'secao', titulo: '3. Conclusão', dica: 'O que o setor conclui e recomenda, em poucas frases.', altura: 1400 },
    { t: 'assinaturas', quem: quem },
    { t: 'nota', texto: NAO_SERVE },
  ] };
  const ex = exemplosDe(cartao, catalogo);
  return { ...base, blocos: [
    { t: 'titulo', texto: m.rotulo, sub: 'Preencha cada quadro. Em dados, use totais e séries por semestre; nunca nomes nem dados individuais.' },
    { t: 'quadro', linhas: ident },
    { t: 'secao', titulo: '1. O que este documento comprova', dica: 'Em duas ou três frases: qual prática, política ou resultado fica demonstrado.', altura: 1400 },
    { t: 'secao', titulo: '2. Como funciona na prática', dica: 'Quem faz, com que frequência e com base em qual norma interna.', altura: 2000 },
    { t: 'secao', titulo: '3. Dados e resultados', dica: 'Totais, percentuais e séries por semestre, com a data-base e a fonte.', altura: 2000 },
    { t: 'secao', titulo: '4. Documentos de apoio', dica: 'Documentos anexados ou onde estão guardados (pasta ou link do repositório privado).', altura: 1200 },
    { t: 'secao', titulo: '5. Melhorias realizadas ou previstas', dica: 'O que mudou a partir da avaliação ou do acompanhamento; próximos passos, com responsável e prazo.', altura: 1400 },
    { t: 'assinaturas', quem },
    { t: 'lista', titulo: 'Exemplos do que pode acompanhar este relatório', itens: ex.itens },
    { t: 'nota', texto: NAO_SERVE },
  ] };
}
