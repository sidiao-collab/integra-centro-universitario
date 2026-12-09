// Base inicial do projeto "Faculdade Integra | Preparação para Centro Universitário".
// Contém apenas catálogo de planejamento: nenhum nome de pessoa, documento restrito ou dado pessoal.
// Data de corte da consulta às fontes: 02/12/2026.
import { INDICADORES_2017, VERSAO_IAIE } from './iaie-2017.js';

export const DATA_BASE = '2026-12-02';
const C = DATA_BASE;

// ---------------------------------------------------------------- Perfis por cargo
// papel: admin | gestor | validador | executor | leitor. cursos: ['*'] = todos.
const P = (id, cargo, papel, cursos = []) => ({ id, cargo, nome: '', portaria: '', papel, cursos, ativo: true });
const CURSOS_BASE = [
  ['med', 'Medicina'], ['enf', 'Enfermagem'], ['odo', 'Odontologia'], ['far', 'Farmácia'], ['nut', 'Nutrição'],
  ['psi', 'Psicologia'], ['vet', 'Medicina Veterinária'], ['agr', 'Agronomia'], ['arq', 'Arquitetura e Urbanismo'],
  ['civ', 'Engenharia Civil'], ['dir', 'Direito'], ['ped', 'Pedagogia'], ['grh', 'Gestão de Recursos Humanos'], ['ia', 'Inteligência Artificial'],
];
export const PERFIS = [
  P('admin_inst', 'Administrador institucional do sistema', 'admin', ['*']),
  P('pi', 'Procurador(a) Institucional (PI)', 'gestor', ['*']),
  P('dir_geral', 'Direção Geral', 'validador', ['*']),
  P('dir_acad', 'Direção Acadêmica', 'validador', ['*']),
  P('dir_adm', 'Direção Administrativo-Financeira', 'validador', ['*']),
  P('dir_op', 'Direção de Operações', 'validador', ['*']),
  P('cpa', 'Presidência da CPA', 'validador', ['*']),
  P('juridico', 'Jurídico', 'validador', ['*']),
  P('consup', 'Secretaria do CONSUP', 'executor'),
  P('secretaria', 'Secretaria Acadêmica', 'executor', ['*']),
  P('nupeex', 'NUPEEX (pesquisa, estágio e extensão)', 'executor', ['*']),
  P('nad', 'Núcleo de Apoio ao Discente (NAD)', 'executor'),
  P('pessoas', 'Gestão de Pessoas', 'executor'),
  P('biblioteca', 'Biblioteca', 'executor'),
  P('ti', 'Tecnologia da Informação', 'executor'),
  P('infra', 'Infraestrutura e acessibilidade', 'executor'),
  P('comunicacao', 'Comunicação', 'executor'),
  P('ouvidoria', 'Ouvidoria', 'executor'),
  P('ead', 'Equipe multidisciplinar', 'executor', ['grh', 'ia']),
  P('financeiro', 'Mantenedora / Financeiro', 'executor'),
  P('estagios', 'Coordenação de Estágios', 'executor', ['*']),
  ...CURSOS_BASE.map(([id, nome]) => P('coord_' + id, 'Coordenação de ' + nome, 'executor', [id])),
  P('rep_discente', 'Representação discente', 'leitor'),
  P('rep_tecnico', 'Representação técnico-administrativa', 'leitor'),
  P('rep_sociedade', 'Representação da sociedade civil', 'leitor'),
];

// ---------------------------------------------------------------- Cadastro de fontes
const F = (id, orgao, ato, dispositivo, url, situacao, natureza, notas, extra = {}) => ({
  id, orgao, ato, dispositivo, url, situacao, natureza, notas,
  consulta: situacao === 'nao_aberta' ? null : C, tentativa: C, vigencia: extra.vigencia || 'a confirmar', revisor: 'pi',
  divergencias: extra.divergencias || [], historico: [],
});
export const FONTES = [
  F('F01', 'Presidência da República', 'Lei nº 9.394/1996 (LDB)', 'arts. 45, 46 e 52 (a conferir)', 'https://www.planalto.gov.br/ccivil_03/leis/l9394.htm', 'nao_aberta', 'obrigacao_legal',
    'Não aberta nesta consulta. Citada pela Res. CNE/CES nº 2/2017 (penalidades do § 1º do art. 46).'),
  F('F02', 'Presidência da República', 'Lei nº 10.861/2004 (Sinaes)', 'art. 3º (dez dimensões) e art. 11 (CPA)', 'https://www.planalto.gov.br/ccivil_03/_ato2004-2006/2004/lei/l10.861.htm', 'nao_aberta', 'obrigacao_legal',
    'Não aberta nesta consulta. O art. 16, VI, do Decreto nº 9.235/2017 remete ao § 2º do art. 3º desta lei.'),
  F('F03', 'Presidência da República', 'Decreto nº 9.235/2017 (texto consolidado)', 'arts. 15, 16, 20, 21 e 25', 'https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2017/decreto/d9235.htm', 'aberta', 'obrigacao_legal',
    'Aberta em planalto.gov.br. Art. 16, I a VII, sem alteração marcada. Decreto nº 12.456/2025 incluiu o § 6º do art. 20 (vedação de compartilhar a sede com outra IES) e reescreveu incisos do art. 21 e os §§ 1º e 2º do art. 25 (mudança de organização acadêmica analisada em recredenciamento).', { vigencia: 'vigente na consulta' }),
  F('F04', 'CNE/CES', 'Resolução CNE/CES nº 1/2010', 'arts. 2º a 5º', 'https://portal.mec.gov.br/dmdocuments/rces001_10.pdf', 'nao_aberta', 'obrigacao_legal',
    'LACUNA: o endereço do portal MEC não respondeu e a cópia em gov.br/mec exigiu verificação humana. Só foi visto, em resultado de busca, o trecho do art. 2º (faculdades em funcionamento regular há no mínimo seis anos). Incisos do art. 3º (carreira, biblioteca, CI) NÃO foram conferidos: importar o texto confirmado pelo PI.'),
  F('F05', 'CNE/CES', 'Resolução CNE/CES nº 2/2017 (altera a nº 1/2010)', 'arts. 1º a 3º', 'https://abmes.org.br/public/arquivos/legislacoes/Res-CES-CNE-002-2017-06-23.pdf', 'reproducao', 'obrigacao_legal',
    'Lida em reprodução da ABMES (o endereço mdlegis.defesa.gov.br e a cópia em gov.br/mec não abriram). Inciso IX do art. 3º: sem penalidades do § 1º do art. 46 da LDB nos últimos 5 anos, para a IES ou qualquer curso; art. 5º, § 1º: histórico de supervisão não superior a 20% dos cursos nem sobre cursos com mais de 30% dos alunos, com ênfase nos últimos 3 anos; revoga o inciso X do art. 3º. DOU de 26/06/2017.',
    { divergencias: ['Prazo de 5 anos (Res. nº 2/2017, art. 3º, IX) × 2 anos (Decreto nº 9.235/2017, art. 16, VII, posterior): compatibilidade a ser analisada pelo Jurídico. O sistema mantém as duas verificações separadas.'] }),
  F('F06', 'MEC', 'Portaria Normativa nº 20/2017 (padrão decisório) e alterações', 'a mapear', 'https://mecnormas.mec.gov.br/', 'nao_aberta', 'obrigacao_legal',
    'Não aberta. Citada como base legal na página do serviço federal (F12), junto com as PN nº 21/2017, nº 23/2017 e nº 840/2018.'),
  F('F07', 'MEC', 'Portaria Normativa nº 23/2017 (fluxo dos processos) e alterações', 'art. 38 e demais (a mapear)', 'https://mecnormas.mec.gov.br/', 'nao_aberta', 'obrigacao_legal',
    'Não aberta. A Portaria MEC nº 224 (F11) remete ao seu art. 38 para renovação de reconhecimento.'),
  F('F08', 'Inep/Daes', 'IAIE — Recredenciamento / Transformação de Organização Acadêmica (out/2017)', 'Eixos 1 a 5, 50 indicadores, pp. 9–32', 'https://download.inep.gov.br/educacao_superior/avaliacao_institucional/instrumentos/2017/IES_recredenciamento.pdf', 'reproducao', 'descritor',
    'O endereço do Inep recusou o acesso automatizado. Catálogo montado a partir de cópia integral hospedada pelo IFSULDEMINAS (https://portal.ifsuldeminas.edu.br/images/PDI/pdfs/IES_recredenciamento.pdf). Pesos 10/30/10/20/30. Conferir com o PDF oficial antes de avaliar.',
    { divergencias: ['Indicadores 5.11 e 5.14: escada de níveis atípica na leitura obtida; conferir.', 'Indicador 5.6: nível 4 não repete "limpeza e segurança"; conferir.'] }),
  F('F09', 'Inep', 'Nota Técnica nº 16/2017 (SEI 0126132) — cálculo do conceito', 'pesos por ato; CI contínuo e CI faixa', 'https://download.inep.gov.br/educacao_superior/avaliacao_cursos_graduacao/legislacao_normas/2017/nota_tecnica_sei_inep_0126132.pdf', 'aberta', 'descritor',
    'Aberta. Confirma pesos 10/30/10/20/30 para recredenciamento e transformação e CI contínuo com duas casas decimais. O CI faixa resulta de "arredondamento" sem regra detalhada; não trata de NSA nem da agregação dentro do eixo. Pendência metodológica registrada: o sistema exibe só o contínuo.'),
  F('F10', 'MEC', 'Portaria MEC nº 1.382, de 31/10/2017', 'arts. 1º a 6º; Anexo II', 'https://sites.unipampa.edu.br/pdi/files/2018/04/portaria-mec-1382-2017.pdf', 'reproducao', 'descritor',
    'Lida em cópia da página do DOU de 01/11/2017 hospedada pela Unipampa. Art. 3º admite exclusão, alteração ou inclusão de indicadores com justificativa técnica; art. 5º revoga a Portaria nº 92/2014.',
    { divergencias: ['Na leitura automatizada do Anexo II, o título do 1.3 saiu como "Perfil profissional do egresso", diferente do instrumento integral ("Autoavaliação institucional: participação da comunidade acadêmica"). Provável erro de leitura: conferir no DOU.', 'Extrato grafa "5.4 Salas de professores"; instrumento integral, "Sala de professores".'] }),
  F('F11', 'MEC', 'Portaria MEC nº 224 (DOU de 02/03/2026) — Calendário regulatório 2026', 'art. 4º; art. 10; anexo', 'https://www.in.gov.br/consulta', 'reproducao', 'obrigacao_legal',
    'Artigos lidos em reprodução do CRUB (https://www.crub.org.br/portaria-mec-no-224-de-27-02-2025/). Art. 4º: a alteração de organização acadêmica deve ocorrer no processo de recredenciamento institucional. Art. 10: a SERES pode alterar ou prorrogar prazos do anexo. O ANEXO NÃO FOI LIDO na íntegra; a página do MEC com o calendário exigiu verificação humana. A janela "recredenciamento institucional único: 25/05 a 25/09/2026" foi vista apenas em resultados de busca (página do MEC e notícia da AMIES). DOU e retificações não consultados.',
    { divergencias: ['Data do ato: CRUB e a página do MEC grafam "27 de fevereiro de 2025"; ABMES registra "27 de fevereiro de 2026". Conferir no DOU.', 'Calendário de 2027: nenhum ato localizado nesta consulta. Não há datas de 2027 no sistema.'] }),
  F('F12', 'Governo Federal', 'Serviço "Solicitar credenciamento como centro universitário"', 'requisitos, documentos e etapas', 'https://www.gov.br/pt-br/servicos/solicitar-credenciamento-como-centro-universitario', 'aberta', 'gerencial',
    'Aberta; última modificação informada: 15/12/2025. Exige funcionamento regular há seis anos e oito cursos reconhecidos; protocolo pelo PI apenas nas janelas do calendário. Página de serviço orienta, mas não substitui a norma do ano.'),
  F('F13', 'Presidência da República', 'Decreto nº 12.456/2025', 'formatos de oferta e transição', 'https://www.planalto.gov.br/', 'parcial', 'obrigacao_legal',
    'Texto próprio não aberto. Efeitos conhecidos apenas pelas alterações marcadas no Decreto nº 9.235/2017 consolidado (F03).'),
  F('F14', 'MEC', 'Portarias MEC nº 378 e nº 381/2025 e alterações', 'formatos e transição', 'https://mecnormas.mec.gov.br/', 'nao_aberta', 'obrigacao_legal', 'Não abertas. Necessárias ao mapa curso × formato × coorte × polo.'),
  F('F15', 'CNE/CES', 'Resolução CNE/CES nº 7/2018 (extensão)', 'a mapear', 'https://www.gov.br/mec/pt-br/cne', 'nao_aberta', 'obrigacao_legal', 'Não aberta. O PDI adota o mínimo de 10% de extensão curricular com base nela.'),
  F('F16', 'Inep', 'Catálogo de instrumentos de avaliação in loco', 'abas por ano', 'https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/avaliacao-in-loco/instrumentos-de-avaliacao', 'parcial', 'descritor',
    'Página aberta (atualização informada: 07/05/2024), mas o conteúdo das abas não carregou na leitura. Não foi possível confirmar por ela a versão vigente do IAIE.'),
  F('F17', 'Inep', 'Consulta pública — proposta de novo IAIE (2026)', 'em monitoramento', 'https://brasilparticipativo.presidencia.gov.br/processes/institucionalsinaes', 'nao_aberta', 'descritor',
    'A página da consulta não abriu. Segundo comunicados de entidades vistos em resultados de busca (CRUB, Semesp, ANACEU, SEMERJ), a consulta ocorreu de 16 a 28/06/2026, com notícia de prorrogação até 05/07/2026. Nenhum ato de adoção, vigência ou regra de enquadramento foi localizado. Manter em monitoramento; não usar como instrumento.'),
  F('F18', 'MEC', 'Cadastro e-MEC — IES 22592 e cursos', 'extrato da mantida e dos cursos', 'https://emec.mec.gov.br/', 'nao_aberta', 'obrigacao_legal',
    'Não consultado (consulta interativa). O extrato atualizado deve ser importado pelo PI: governa atos, códigos, CI, situação e polos.'),
  F('F19', 'Faculdade Integra', 'Portal institucional — página inicial', 'serviços e núcleos', 'https://faculdadeintegra.edu.br/', 'aberta', 'gerencial',
    'Aberta. Lista Clínica Odontológica, NPJ, CEJUSC, Atendimento Psicológico, Biblioteca, NUPEEX, CPA, Repositório Acadêmico, Protocolo de Biossegurança. Arquivo de logotipo referenciado: "Logo-PNG-Branca.png" (não copiado: depende de autorização). Nenhuma cor em hexadecimal pôde ser extraída.'),
  F('F20', 'Faculdade Integra', 'Portal institucional — graduação', 'lista de cursos', 'https://faculdadeintegra.edu.br/graduacao/', 'aberta', 'gerencial',
    'Aberta. Divulga 12 cursos (Agronomia, Arquitetura e Urbanismo, Direito, Enfermagem, Engenharia Civil, Farmácia, Medicina, Medicina Veterinária, Nutrição, Odontologia, Pedagogia, Psicologia) e, em "Cursos EAD", Inteligência Artificial e Recursos Humanos. Informa que a faculdade é polo de cursos EaD da UNIFASAM. Não informa grau nem ato.',
    { divergencias: ['A FAQ da mesma página fala em "seis cursos de graduação" e cita Gestão da Qualidade (EaD), que não está na lista divulgada.'] }),
  F('F21', 'Faculdade Integra', 'PDI Integra 2026–2030, versão 1.0 (Res. CONSUP nº 001/2026, de 1º/06/2026)', 'identificação; item 13.16 e Quadro 61; cap. 14', '(documento restrito — repositório institucional privado)', 'aberta', 'meta_pdi',
    'Lido o arquivo DOCX fornecido. Não incluído no repositório. A extração de texto não preserva paginação: as páginas citadas vêm do sumário do documento (Quadro 61 na p. 224 pelo índice de quadros; o briefing indica p. 225) — conferir na versão PDF autenticada.',
    { vigencia: '2026–2030', divergencias: ['Corpo docente: o PDI cita "130 docentes, 60% mestres e doutores" e, em outro trecho, "101 professores, 62%". Nenhum dos dois é dado validado.', 'O documento traz aviso de campos a validar com fontes oficiais ("validar com a Procuradoria Institucional").', 'A lista de graduação presencial do texto (11 cursos) não inclui Medicina, que aparece no quadro de coordenações.'] }),
  F('F22', 'Faculdade Integra', 'Regimento Geral vigente', 'competências e colegiados', '(a anexar como referência privada)', 'nao_aberta', 'obrigacao_legal', 'Não disponibilizado para esta consulta. Necessário para RACI, competências do CONSUP, NDE e colegiados.'),
  F('F23', 'Faculdade Integra', 'Vestibular 2027 e Medicina', 'editais e resultados', 'https://vestibular.faculdadeintegra.com.br/', 'nao_aberta', 'gerencial', 'Não abertos nesta consulta.'),
  F('F24', 'MEC / Presidência', 'Portaria MEC nº 71/2026 e Decreto nº 12.817/2026', 'citados na Portaria nº 224', 'https://www.in.gov.br/consulta', 'nao_aberta', 'obrigacao_legal', 'Citados no texto da Portaria nº 224 (F11). Não abertos; verificar pertinência ao processo.'),
  F('F25', 'Diversos', 'Normas temáticas: DCN por curso, acervo acadêmico, acessibilidade, inclusão, educação ambiental, direitos humanos, relações étnico-raciais, Libras, LGPD, licenças de clínicas e laboratórios', 'a cadastrar por dispositivo', '', 'nao_aberta', 'obrigacao_legal',
    'Não abertas. Cadastrar cada norma em registro próprio, com dispositivo, escopo, tarefa e evidência, à medida que o PI e as coordenações confirmarem a versão aplicável por curso e coorte.'),
];

// ---------------------------------------------------------------- Requisitos de elegibilidade
// status inicial: a_verificar. calc: cálculo automático associado (não substitui a validação).
const R = (id, titulo, fontes, dispositivo, fato, responsaveis, extra = {}) => ({
  id, titulo, fontes, dispositivo, fato, responsaveis, status: 'a_verificar', impeditivo: extra.impeditivo !== false,
  natureza: extra.natureza || 'obrigacao_legal', calc: extra.calc || null, dataBase: C,
  evidencias: [], validacao: null, notas: extra.notas || '',
});
export const REQUISITOS = [
  R('R01', 'Seis anos de funcionamento regular como faculdade', ['F04', 'F12', 'F18'], 'Res. CNE/CES nº 1/2010, art. 2º (texto oficial a importar); serviço federal', 'Ato de credenciamento e funcionamento regular há, no mínimo, seis anos na data do protocolo.', ['pi', 'secretaria']),
  R('R02', 'CI ≥ 4 na avaliação in loco do ciclo imediatamente anterior', ['F03', 'F04', 'F18'], 'Decreto nº 9.235/2017, art. 16, VI', 'Conceito Institucional igual ou superior a 4, com relatório externo identificado. Manter separados CI, CI-EaD histórico, IGC, CC, CPC e Enade.', ['pi', 'secretaria'],
    { notas: 'A meta de gestão é CI 5; o requisito legal é CI ≥ 4.' }),
  R('R03', 'Um quinto do corpo docente em tempo integral', ['F03'], 'Decreto nº 9.235/2017, art. 16, I', 'Docentes em regime de tempo integral ≥ 1/5 dos docentes únicos vinculados à mantida na data-base.', ['pessoas', 'dir_acad'], { calc: 'ti' }),
  R('R04', 'Um terço do corpo docente com mestrado ou doutorado', ['F03'], 'Decreto nº 9.235/2017, art. 16, II', 'Mestres e doutores ≥ 1/3 dos docentes únicos vinculados à mantida na data-base.', ['pessoas', 'dir_acad'], { calc: 'titulados' }),
  R('R05', 'Oito graduações próprias reconhecidas, com conceito satisfatório in loco', ['F03', 'F18'], 'Decreto nº 9.235/2017, art. 16, III', 'No mínimo oito cursos de graduação da Integra reconhecidos e com conceito satisfatório na avaliação externa in loco do Inep.', ['pi'], { calc: 'oito' }),
  R('R06', 'Programa de extensão institucionalizado nas áreas dos cursos', ['F03'], 'Decreto nº 9.235/2017, art. 16, IV', 'Programa institucional de extensão cobrindo as áreas de conhecimento dos cursos de graduação (verificação distinta da extensão curricular).', ['nupeex', 'dir_acad']),
  R('R07', 'Programa de iniciação científica orientado por mestres ou doutores', ['F03'], 'Decreto nº 9.235/2017, art. 16, V', 'Programa com projetos orientados por docentes doutores ou mestres (pode incluir iniciação profissional, tecnológica e à docência): seleção, execução, participação discente e produtos.', ['nupeex', 'dir_acad']),
  R('R08', 'Sem penalidade em processo de supervisão nos últimos dois anos', ['F03'], 'Decreto nº 9.235/2017, art. 16, VII', 'Nenhuma penalidade em processo administrativo de supervisão nos dois anos anteriores, contados da publicação do ato que penalizou a IES.', ['juridico', 'pi']),
  R('R09', 'Histórico de penalidades e de supervisão na Res. CNE/CES nº 1/2010 (redação de 2017)', ['F05', 'F04'], 'Res. CNE/CES nº 1/2010, art. 3º, IX, e art. 5º, § 1º (redação da Res. nº 2/2017)', 'Registros próprios: (a) penalidades do § 1º do art. 46 da LDB nos últimos 5 anos, para a IES ou qualquer curso; (b) medidas de supervisão (termos de saneamento, despachos, protocolos de compromisso) com ênfase nos últimos 3 anos, sem ultrapassar 20% dos cursos nem alcançar cursos com mais de 30% dos alunos.', ['juridico', 'pi'],
    { notas: 'Anotar termo inicial e consequência de cada regra. Compatibilidade com o art. 16, VII, do Decreto (posterior) a ser analisada pelo Jurídico. Não aplicar redação revogada.' }),
  R('R10', 'Plano de carreira e política de capacitação docente implantados', ['F04'], 'Res. CNE/CES nº 1/2010, art. 3º (inciso a confirmar no texto oficial)', 'Plano de carreira e política de capacitação implantados, comprovados por amostras de enquadramento e execução orçamentária.', ['pessoas'], { notas: 'Dispositivo não conferido nesta consulta (F04 não abriu).' }),
  R('R11', 'Biblioteca integrada à vida acadêmica e planos de expansão física e de acervo', ['F04'], 'Res. CNE/CES nº 1/2010, art. 3º (inciso a confirmar no texto oficial)', 'Biblioteca com integração efetiva na vida acadêmica e planos fundamentados de expansão física e de acervo, validados por amostras de uso e execução.', ['biblioteca', 'dir_adm'], { notas: 'Dispositivo não conferido nesta consulta (F04 não abriu).' }),
  R('R12', 'PDI compatível com a transformação e proposta de estatuto', ['F03', 'F21', 'F22'], 'Decreto nº 9.235/2017, art. 20, II, "b" e "c"; art. 21, parágrafo único', 'PDI prevê os programas dos arts. 16 e 17 conforme a organização pleiteada; proposta de estatuto coerente com o Regimento e as instâncias de decisão, com atos de aprovação próprios para versões vigentes e propostas.', ['dir_geral', 'juridico', 'consup']),
  R('R13', 'Dossiê da mantenedora', ['F03', 'F12'], 'Decreto nº 9.235/2017, art. 20, I, "a" a "g", e § 1º', 'Atos constitutivos, CNPJ, regularidade fiscal federal, Seguridade Social e FGTS, patrimônio e demonstrações financeiras (ou parecer de auditoria independente) e termo de responsabilidade.', ['financeiro', 'dir_adm', 'pi']),
  R('R14', 'Dossiê da mantida', ['F03', 'F12'], 'Decreto nº 9.235/2017, art. 20, II, "a" a "g"', 'Taxa de avaliação in loco quando aplicável, PDI, regimento/estatuto, corpo dirigente, disponibilidade e regularidade do imóvel, plano de acessibilidade com laudo, laudo de segurança predial com plano de fuga. Exibir vencimentos.', ['dir_geral', 'infra', 'pi']),
  R('R15', 'Regularidade fiscal, previdenciária e de FGTS durante a tramitação', ['F03'], 'Decreto nº 9.235/2017, art. 25, § 5º', 'Irregularidade perante Fazenda federal, Seguridade Social ou FGTS leva ao sobrestamento dos processos regulatórios.', ['financeiro']),
  R('R16', 'Enquadramento: transformação dentro do recredenciamento e na janela do calendário', ['F03', 'F11'], 'Decreto nº 9.235/2017, art. 25, caput e § 1º; Portaria MEC nº 224 (DOU 02/03/2026), art. 4º', 'Situação concreta no e-MEC: processo já protocolado (número, fase, formulário, prazos reais) ou preparação de novo pedido (janela aplicável e próximos atos).', ['pi', 'dir_geral'],
    { notas: 'A janela de 2026 informada (25/05 a 25/09/2026) está encerrada na data-base; confirmar retificações e o calendário seguinte quando publicado.' }),
  R('R17', 'Sede não compartilhada com outra IES', ['F03', 'F20'], 'Decreto nº 9.235/2017, art. 20, § 6º (incluído pelo Decreto nº 12.456/2025)', 'A sede da Integra não é compartilhada com outra IES. Examinar o alcance da regra frente à atuação como polo de cursos de outra instituição no mesmo endereço.', ['juridico', 'pi'],
    { notas: 'Ponto que pede interpretação jurídica expressa: polo de outra IES no endereço da sede.' }),
];

// ---------------------------------------------------------------- Cursos e ofertas
const curso = (id, nome, extra = {}) => ({
  id, nome, nivel: 'graduacao', grau: extra.grau || 'a confirmar', formato: extra.formato || 'a confirmar',
  divulgado: extra.divulgado || { fonte: 'F20', onde: 'bloco de graduação do portal' },
  ofertante: 'em_verificacao', codigoEmec: '', denominacaoEmec: '',
  ato: { tipo: null, numero: '', data: '', verificado: false },
  avaliacao: { tipo: null, conceito: null, data: '', relatorio: '', verificada: false },
  conceitoRelatadoPdi: extra.pdi || null, analiseExpressa: null, mesmoCursoQue: null, homologado: false,
  coordenacao: extra.coord || 'coord_' + id, notas: extra.notas || '', ...(extra.over || {}),
});
const PDI5 = 'PDI relata conceito 5 na avaliação externa (não conferido).';
const PDI4 = 'PDI relata conceito 4 na avaliação externa (não conferido).';
export const CURSOS = [
  curso('med', 'Medicina', { notas: 'Primeira turma em implantação: tende a estar apenas autorizado. Etapas futuras (internato) não são prática executada.' }),
  curso('enf', 'Enfermagem', { pdi: 5, notas: PDI5 + ' O PDI cita 2024.' }),
  curso('odo', 'Odontologia', { pdi: 5, notas: PDI5 }),
  curso('far', 'Farmácia', { notas: 'Coordenação sem designação no quadro do PDI.' }),
  curso('nut', 'Nutrição'),
  curso('psi', 'Psicologia', { pdi: 5, notas: PDI5 }),
  curso('vet', 'Medicina Veterinária', { pdi: 4, notas: PDI4 }),
  curso('agr', 'Agronomia', { pdi: 4, notas: PDI4 }),
  curso('arq', 'Arquitetura e Urbanismo'),
  curso('civ', 'Engenharia Civil', { pdi: 4, notas: PDI4 }),
  curso('dir', 'Direito', { pdi: 5, notas: PDI5 }),
  curso('ped', 'Pedagogia', { pdi: 4, notas: PDI4 }),
  curso('grh', 'Gestão de Recursos Humanos', { grau: 'tecnológico (a confirmar)', formato: 'EaD (divulgado)', divulgado: { fonte: 'F20', onde: '"Cursos EAD" do portal, como "Recursos Humanos"' }, notas: 'Confirmar titularidade, formato e código do CST.' }),
  curso('ia', 'Inteligência Artificial', { grau: 'tecnológico (a confirmar)', formato: 'EaD (divulgado)', divulgado: { fonte: 'F20', onde: '"Cursos EAD" do portal' }, notas: 'Confirmar titularidade, denominação e código do CST.' }),
  // Ofertas em verificação: não entram na pauta dos 14 e não contam para os oito sem conferência.
  curso('bio', 'Biomedicina', { coord: 'pi', divulgado: { fonte: 'F21', onde: 'menção no PDI' }, notas: 'Conferir vínculo (oferta própria, polo da UNIFASAM ou parceria), formato, coortes, campos locais e equipe.' }),
  curso('fis', 'Fisioterapia', { coord: 'pi', divulgado: { fonte: 'F21', onde: 'menção no PDI' }, notas: 'Conferir vínculo, formato, coortes, campos locais e equipe.' }),
  curso('gq', 'Gestão da Qualidade', { coord: 'pi', grau: 'tecnológico (a confirmar)', divulgado: { fonte: 'F20', onde: 'FAQ da página de graduação' }, notas: 'Citado apenas na FAQ do portal. Conferir no relatório atualizado da Secretaria.' }),
  curso('tsb', 'Técnico em Saúde Bucal', { coord: 'pi', over: { nivel: 'tecnico' }, divulgado: { fonte: 'F21', onde: 'a documentar' }, notas: 'Educação profissional técnica: nunca conta para os oito. Registrar uso compartilhado de ambientes (agenda, capacidade, instrumento de cooperação, usuários).' }),
];
export const CANDIDATOS_CONFERENCIA = ['dir', 'psi', 'odo', 'enf', 'ped', 'agr', 'vet', 'civ'];

// ---------------------------------------------------------------- Metas do PDI (Quadro 61)
const M = (id, perspectiva, objetivo, meta, responsavel, metodo = '') => ({ id, perspectiva, objetivo, meta, responsavel, linhaBase: null, resultado: null, periodo: '', metodo, fonte: 'F21', quadro: 'Quadro 61 — Objetivos estratégicos e metas 2026–2030 (item 13.16)' });
export const METAS_PDI = [
  M('M01', 'Sociedade/Estudantes', 'Excelência da formação', 'Conceito 5 em 100% dos cursos avaliados', 'dir_acad', 'Meta de conceito de CURSO; distinta da meta de CI 5 deste projeto.'),
  M('M02', 'Sociedade/Estudantes', 'Permanência com êxito', 'Evasão −3 pp; retenção +5 pp', 'nad'),
  M('M03', 'Sociedade/Estudantes', 'Ampliação do acesso', '1.200 bolsas; crescimento da EaD', 'dir_adm'),
  M('M04', 'Sociedade/Estudantes', 'Impacto social', '7.000 pessoas atendidas/ano', 'nupeex', 'Distinguir pessoas únicas de atendimentos repetidos.'),
  M('M05', 'Processos internos', 'Curricularização da extensão', '100% dos cursos', 'nupeex'),
  M('M06', 'Processos internos', 'Metodologias ativas', '≥ 90% dos planos de ensino', 'dir_acad'),
  M('M07', 'Processos internos', 'Cultura de avaliação', 'Ciclo CPA/ano; adesão ≥ 70%', 'cpa', 'Definir denominador por segmento.'),
  M('M08', 'Aprendizado/Crescimento', 'Titulação docente', '70% de mestres e doutores', 'pessoas', 'Sobre docentes únicos na data-base. Nível 5 do indicador 4.1 (IAIE 2017) pede ≥ 80%.'),
  M('M09', 'Aprendizado/Crescimento', 'Produção e formação continuada', '≥ 80% do corpo docente em formação/ano', 'dir_acad'),
  M('M10', 'Sustentabilidade financeira', 'Equilíbrio econômico', 'Superávit operacional ≥ 5%', 'dir_adm'),
  M('M11', 'Sustentabilidade financeira', 'Diversificação de receitas', 'Ampliar a participação da EaD e da pós', 'dir_adm'),
];

// ---------------------------------------------------------------- Cartões
const dias = n => { const d = new Date(C + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const PRAZO = { 1: dias(14), 2: dias(42), 3: dias(70), 4: '' }; // semanas 1–2, 3–6, 7–10, depois
const ORIGEM = 'plano interno sugerido (ajustável)';
// Executor e aprovador são pessoas (cargos) distintas; consultados e informados não repetem quem já tem papel no cartão.
const semRepetir = (l, ...fora) => [...new Set(l)].filter(x => !fora.includes(x));
// Toda aprovação é da Direção Acadêmica. Exceção: cartão executado por ela mesma (executor e aprovador não são a mesma pessoa).
const aprovadorDe = executor => (executor === 'dir_acad' ? 'dir_op' : 'dir_acad');
const cartao = (id, titulo, o = {}) => ((c) => ({ ...c, aprovador: aprovadorDe(c.executor), consultados: semRepetir(c.consultados, c.executor, aprovadorDe(c.executor)), informados: semRepetir(c.informados, c.executor, aprovadorDe(c.executor)) }))({
  id, titulo, fase: o.fase || 'planejar', arquivado: false, bloqueio: o.bloqueio || null,
  tipo: o.tipo || 'acao', frente: o.frente || '', requisitos: o.requisitos || [], indicadores: o.indicadores || [], cursos: o.cursos || [],
  ambiente: o.ambiente || '', risco: o.risco || 'medio', prioridade: o.prioridade || 'media', critico: !!o.critico,
  executor: o.executor || 'dir_acad', aprovador: o.aprovador || 'dir_geral', consultados: o.consultados || [], informados: o.informados || [],
  prazoInterno: PRAZO[o.etapa || 2], prazoOficial: '', origemPrazo: ORIGEM, etapa: o.etapa || 2,
  dependencias: o.dependencias || [], subtarefas: (o.subtarefas || []).map(t => ({ t, ok: false })), comentarios: [], decisoes: [],
  evidencias: [], produto: o.produto || '', aceite: o.aceite || '', recurso: o.recurso || '', decisaoDirecao: !!o.decisaoDirecao, descricao: o.descricao || '',
});

const APROV_EIXO = { 1: 'dir_geral', 2: 'dir_acad', 3: 'dir_acad', 4: 'dir_adm', 5: 'dir_adm' };
const aprovDistinto = (exec, pref) => (exec === pref ? (pref === 'dir_acad' ? 'dir_geral' : 'dir_acad') : pref);

// (a) uma ação por indicador
const cartoesIndicadores = INDICADORES_2017.map(i => cartao('IND-' + i.codigo, i.acao, {
  tipo: 'indicador', indicadores: [i.codigo], executor: i.responsavel, aprovador: aprovDistinto(i.responsavel, APROV_EIXO[i.eixo]),
  consultados: i.responsavel === 'cpa' ? [] : ['cpa'], informados: ['pi'], etapa: 2, produto: i.produto, aceite: i.aceite,
  risco: i.conferir || i.sugestaoAplicabilidade === 'a_confirmar' ? 'alto' : 'medio',
  frente: VERSAO_IAIE.eixos[i.eixo],
}));

// (b) dois cartões por curso da pauta inicial
const PAUTA = {
  med: ['Confrontar PPC e implantação por semestre com cenários disponíveis, capacidade de preceptoria e pactuações com a rede de saúde; separar etapas previstas (inclusive internato futuro) das já executadas.', ['estagios', 'pi'], 'Mapa de campos, capacidade por turma, convênios, registros de práticas já realizadas e plano de expansão', 'cenários de prática e rede SUS'],
  enf: ['Verificar práticas nos laboratórios e integração dos estágios com a rede, identificando decisões tomadas após avaliação dos campos.', ['estagios'], 'Escalas, capacidade, instrumento de supervisão, devolutiva dos serviços e providência documentada', 'laboratórios e campos de estágio'],
  odo: ['Reconciliar uso da clínica-escola, supervisão, biossegurança e impacto assistencial regional.', ['nupeex', 'infra'], 'Indicadores agregados de atendimento, supervisão, manutenção e melhoria implementada', 'Clínica Odontológica'],
  far: ['Mapear práticas de cuidado farmacêutico, laboratórios e campos de estágio por componente do PPC.', ['estagios'], 'Matriz prática–competência–campo, registro de execução, avaliação dos parceiros', 'laboratórios e campos de estágio'],
  nut: ['Confrontar práticas de avaliação nutricional, alimentação coletiva e educação alimentar com campos, equipamentos e públicos atendidos.', ['nupeex'], 'Inventário, escala de uso, relatório de campo e resultado agregado', 'laboratórios e campos'],
  psi: ['Verificar serviço de atendimento psicológico, estágios, supervisão e acesso da comunidade.', ['nad'], 'Capacidade e cobertura, registros agregados de supervisão e avaliação do serviço', 'serviço-escola de Psicologia'],
  vet: ['Confrontar cenários clínicos e de campo com vagas, bem-estar animal e supervisão; avaliar exigências éticas conforme a atividade.', ['infra'], 'Mapa de práticas e responsáveis, capacidade por turma e documentos pertinentes', 'cenários clínicos e de campo'],
  agr: ['Mapear áreas experimentais, práticas de campo e ações com produtores, com ênfase no Cerrado e nas demandas locais documentadas.', ['nupeex'], 'Plano de uso, registros de execução e devolutiva sobre a aplicação regional', 'áreas experimentais'],
  arq: ['Auditar ateliês, recursos digitais e projetos de intervenção urbana ou acessibilidade.', ['ti'], 'Inventário e uso dos ateliês, amostra autorizada de projetos e devolutiva', 'ateliês e laboratórios digitais'],
  civ: ['Verificar práticas de ensaio, capacidade de laboratórios e projetos aplicados à infraestrutura regional.', ['infra'], 'Inventário, manutenção/calibração quando pertinente e amostra de trabalho avaliado', 'laboratórios de ensaio'],
  dir: ['Demonstrar a relação entre PPC, NPJ, CEJUSC, extensão e acesso à justiça em Caldas Novas.', ['nupeex'], 'Convênio vigente, produção agregada, supervisão e decisão baseada em resultados', 'NPJ e CEJUSC'],
  ped: ['Mapear escolas conveniadas, estágios e retorno das redes de ensino sobre os licenciandos.', ['estagios'], 'Mapa de escolas, instrumentos de avaliação e mudança pedagógica documentada', 'escolas conveniadas'],
  grh: ['Verificar mediação no AVA e projetos com organizações locais (inclusive do turismo, se documentados).', ['ead', 'pi'], 'Trilha de aprendizagem, dados de participação e avaliação do projeto', 'AVA'],
  ia: ['Verificar ambiente computacional, projetos aplicados e acesso dos estudantes.', ['ead', 'ti', 'pi'], 'Ficha do ambiente, repositório autorizado e rubrica de projeto', 'ambiente computacional e AVA'],
};
const IND_CURSO = { med: ['5.7', '3.1'], enf: ['5.7', '3.5'], odo: ['5.7', '3.5', '2.5'], far: ['5.7', '3.1'], nut: ['5.7', '3.5'], psi: ['3.11', '3.5', '5.7'], vet: ['5.7'], agr: ['5.7', '2.3', '3.5'], arq: ['5.7', '5.11'], civ: ['5.7'], dir: ['3.5', '2.5', '2.4'], ped: ['3.1', '3.5'], grh: ['5.18', '2.6'], ia: ['5.18', '5.11', '2.6'] };
const cartoesCursos = CURSOS_BASE.flatMap(([id, nome]) => {
  const cand = CANDIDATOS_CONFERENCIA.includes(id);
  const reg = cartao('CUR-' + id.toUpperCase() + '-REG', `${nome}: comprovar situação regulatória no e-MEC`, {
    tipo: 'curso_regulatorio', cursos: [id], requisitos: ['R05'], executor: 'pi', aprovador: 'dir_geral', consultados: ['secretaria', 'coord_' + id], critico: true,
    prioridade: cand ? 'alta' : 'media', risco: cand ? 'alto' : 'medio', etapa: 1, frente: 'Elegibilidade',
    subtarefas: ['Conferir código do curso e da IES', 'Identificar tipo e data da visita e o relatório correspondente', 'Localizar ato de reconhecimento/renovação e publicação', 'Registrar situação atual e ofertante', 'Homologar (ou registrar o motivo de não contar para os oito)'],
    produto: 'Ficha regulatória do curso com extrato e-MEC, ato e relatório',
    aceite: 'Campos "ofertante", "ato verificado" e "avaliação verificada" preenchidos com documento; homologação do PI registrada.',
    descricao: cand ? 'Fila prioritária: candidato à conferência dos oito (resultado relatado no PDI, ainda não homologado).' : (['grh', 'ia'].includes(id) ? 'Confirmar titularidade, formato, denominação e código do CST.' : ''),
  });
  const p = PAUTA[id];
  const aca = cartao('CUR-' + id.toUpperCase() + '-ACA', `${nome}: ${p[0]}`, {
    tipo: 'curso_academico', cursos: [id], indicadores: IND_CURSO[id], executor: 'coord_' + id, aprovador: 'dir_acad', consultados: p[1], informados: ['cpa'],
    etapa: 2, ambiente: p[3], produto: p[2], frente: 'Contribuição do curso',
    aceite: 'Entrega com período, origem e autoria; dados de pessoas apenas agregados; decisão decorrente da avaliação identificada.',
    subtarefas: ['Reunir registros com o NDE', 'Conferir capacidade e supervisão', 'Enviar evidência agregada', 'Registrar a decisão tomada após a avaliação'],
  });
  return [reg, aca];
});

// (c) frentes do instrumento
const FRT = (id, eixo, titulo, exec, aprov, produto, extra = {}) => cartao(id, titulo, { tipo: 'frente', frente: VERSAO_IAIE.eixos[eixo], executor: exec, aprovador: aprov, produto, etapa: extra.etapa || 2, indicadores: extra.ind || [], aceite: extra.aceite || 'Produto entregue com origem, período, cobertura e devolutiva.', consultados: extra.cons || [], prioridade: extra.pri || 'media', decisaoDirecao: !!extra.dd, critico: !!extra.critico });
const cartoesFrentes = [
  FRT('FRT-1A', 1, 'Montar série comparável das avaliações internas e externas (linha do tempo, decisões e impactos)', 'cpa', 'dir_geral', 'Série comparável + linha do tempo', { ind: ['1.1', '1.4'], pri: 'alta' }),
  FRT('FRT-1B', 1, 'Direção e Coordenação Acadêmica: comprovar as ações de gestão decorrentes da autoavaliação', 'dir_acad', 'dir_geral', 'Quadro recomendação da CPA → ação → resultado', { ind: ['1.1', '1.5'], cons: ['cpa'] }),
  FRT('FRT-2A', 2, 'Verificar previsão de polos, formatos de oferta e coerência do PDI com a organização pleiteada', 'pi', 'dir_acad', 'Nota de enquadramento do PDI', { ind: ['2.6', '2.7'], etapa: 1, pri: 'alta', critico: true }),
  FRT('FRT-2B', 2, 'Articular NDEs e parceiros para comprovar relevância regional, pesquisa e extensão', 'nupeex', 'dir_acad', 'Matriz meta–execução–resultado por iniciativa', { ind: ['2.3', '2.5'], cons: ['dir_acad'] }),
  FRT('FRT-3A', 3, 'Amostrar graduação, pós, IC, extensão, egressos, comunicação, atendimento e permanência', 'dir_acad', 'dir_acad', 'Amostras com origem, cobertura e devolutiva', { ind: ['3.1', '3.5', '3.7', '3.11'], cons: ['nupeex', 'nad', 'comunicacao', 'ouvidoria'] }),
  FRT('FRT-3B', 3, 'Conferir registros de monitoria, ouvidoria e providências', 'ouvidoria', 'dir_acad', 'Amostra anonimizada manifestação → providência', { ind: ['3.10', '3.11'] }),
  FRT('FRT-4A', 4, 'Auditar titulação, regime, carreira e formação de docentes, técnicos e equipe digital', 'pessoas', 'dir_adm', 'Censo conciliado', { ind: ['4.1', '4.2', '4.3', '4.4'], pri: 'alta', etapa: 1, critico: true }),
  FRT('FRT-4B', 4, 'Auditar representatividade, atas e participação na definição de prioridades orçamentárias', 'consup', 'dir_geral', 'Estudo de uma decisão orçamentária originada na avaliação', { ind: ['4.5', '4.8'], cons: ['dir_adm'] }),
  FRT('FRT-5A', 5, 'Vistoriar salas, auditórios, espaços docentes e discentes, convivência, sanitários, CPA, biblioteca, laboratórios, clínicas e cenários externos', 'infra', 'dir_adm', 'Inventário, registro do teste, correção, reteste e capacidade por turno', { ind: ['5.1', '5.2', '5.3', '5.4', '5.5', '5.6', '5.7', '5.9', '5.12'], pri: 'alta' }),
  FRT('FRT-5B', 5, 'Testar AVA, TI, suporte, contingência, manutenção e acessibilidade do percurso real em horário de uso', 'ti', 'dir_adm', 'Registro do teste, correção e reteste', { ind: ['5.14', '5.15', '5.17', '5.18'], cons: ['ead', 'infra'] }),
];

// (d) um cartão por requisito de elegibilidade
const cartoesRequisitos = REQUISITOS.map(r => cartao('REQ-' + r.id, `${r.id} · Comprovar: ${r.titulo}`, {
  tipo: 'requisito', requisitos: [r.id], executor: r.responsaveis[0], aprovador: aprovDistinto(r.responsaveis[0], 'pi') === r.responsaveis[0] ? 'dir_geral' : (r.responsaveis[0] === 'pi' ? 'dir_geral' : 'pi'),
  consultados: r.responsaveis.slice(1), etapa: 1, prioridade: 'alta', risco: 'alto', critico: true, frente: 'Elegibilidade',
  produto: 'Evidência do fato exigido, com data-base', aceite: `Fato comprovado por documento autenticado ou extrato oficial: ${r.fato}`,
}));

// (e) prioritários e pendências institucionais
const cartoesEspeciais = [
  cartao('PRI-TITULACAO', 'Titulação: conciliar mínimo legal, meta do PDI e descritor 4.1', {
    tipo: 'prioritario', prioridade: 'alta', risco: 'alto', critico: true, requisitos: ['R04'], indicadores: ['4.1'], executor: 'pessoas', aprovador: 'pi', consultados: ['dir_acad', 'secretaria'], informados: ['dir_geral'], etapa: 1, frente: 'Políticas de Gestão',
    descricao: 'Três réguas distintas: mínimo legal de 1/3 (art. 16, II); meta do PDI de 70% até 2030 (Quadro 61); nível 5 do indicador 4.1 no IAIE 2017, ≥ 80%. Entre a meta do PDI e o nível 5 há dez pontos percentuais. O déficit em pessoas só é exibido após validar o denominador. O 4.1 isolado não é condição obrigatória para CI global 5.',
    subtarefas: ['Conciliar contrato, regime, titulação e Censo', 'Validar o número de docentes únicos na data-base', 'Conferir diplomas stricto sensu', 'Registrar o censo validado em Elegibilidade › Corpo docente', 'Apresentar à Direção o plano de titulação com custo'],
    produto: 'Censo docente conciliado e plano de titulação', aceite: 'Denominador validado por Gestão de Pessoas e PI; três réguas calculadas sobre o mesmo censo.', recurso: 'Custo do plano de titulação a estimar por Gestão de Pessoas.', decisaoDirecao: true,
  }),
  cartao('PRI-ENQUADRAMENTO', 'Confirmar a situação do processo no e-MEC e a versão normativa aplicável', {
    tipo: 'prioritario', prioridade: 'alta', risco: 'alto', critico: true, requisitos: ['R16'], executor: 'pi', aprovador: 'dir_geral', etapa: 1, frente: 'Elegibilidade',
    descricao: 'Indicar em Agenda e visita: "processo já protocolado" (número, fase, formulário, prazos reais), "preparação de novo pedido" (janela e próximos atos) ou "situação em verificação". Confirmar se o IAIE 2017 é a versão aplicável e acompanhar a proposta de novo instrumento.',
    subtarefas: ['Extrair situação do recredenciamento no e-MEC', 'Conferir a Portaria nº 224 e retificações no DOU', 'Verificar publicação do calendário seguinte', 'Registrar a versão do instrumento aplicável ao processo'],
    produto: 'Nota de enquadramento assinada pelo PI', aceite: 'Situação e versão registradas no sistema com fonte e data.', decisaoDirecao: true,
  }),
  cartao('PEN-EMEC', 'Importar extrato atualizado do e-MEC (mantida, cursos, polos, CI)', { tipo: 'pendencia', prioridade: 'alta', risco: 'alto', executor: 'pi', aprovador: 'dir_geral', consultados: ['secretaria'], etapa: 1, requisitos: ['R01', 'R02', 'R05'], frente: 'Dependências institucionais', produto: 'Extrato e-MEC datado, anexado como referência privada', aceite: 'Extrato com data de emissão; dados lançados em Cursos e Elegibilidade.', critico: true }),
  cartao('PEN-UNIFASAM', 'Conferir ofertas da UNIFASAM no polo e ofertas em verificação (Biomedicina, Fisioterapia, Gestão da Qualidade)', { tipo: 'pendencia', prioridade: 'alta', executor: 'pi', aprovador: 'dir_acad', consultados: ['secretaria', 'ead'], cursos: ['bio', 'fis', 'gq'], requisitos: ['R05', 'R17'], etapa: 1, frente: 'Dependências institucionais', produto: 'Quadro de ofertas: própria, polo de outra IES, parceria ou em verificação', aceite: 'Cada oferta com vínculo, formato, coortes, campos locais e equipe documentados.', subtarefas: ['Obter relatório atualizado da Secretaria', 'Conferir instrumento de cooperação do polo', 'Classificar cada oferta', 'Registrar uso compartilhado de ambientes'] }),
  cartao('PEN-TSB', 'Documentar Técnico em Saúde Bucal e o uso compartilhado da infraestrutura', { tipo: 'pendencia', executor: 'secretaria', aprovador: 'pi', cursos: ['tsb', 'odo'], indicadores: ['5.7'], etapa: 2, frente: 'Dependências institucionais', produto: 'Agenda, capacidade, instrumento de cooperação e usuários por ambiente', aceite: 'Uso compartilhado demonstrado sem somar a oferta à contagem dos oito.' }),
  cartao('PEN-MESTRADO', 'Verificar o Mestrado em Educação: convênio, instituição tituladora e registros CAPES/Sucupira', { tipo: 'pendencia', executor: 'pi', aprovador: 'dir_acad', indicadores: ['3.3'], etapa: 1, frente: 'Dependências institucionais', produto: 'Parecer de aplicabilidade do indicador 3.3', aceite: 'Autoria acadêmica da oferta e da produção preservada; parecer validado.' }),
  cartao('PEN-MARCA', 'Confirmar no manual de marca o azul institucional e a tipografia (logotipo do PDI já aplicado)', { tipo: 'pendencia', prioridade: 'baixa', risco: 'baixo', executor: 'comunicacao', aprovador: 'dir_geral', etapa: 2, frente: 'Dependências institucionais', produto: 'Códigos oficiais de cor e fonte em css/marca.css; arquivo vetorial do logotipo em assets/', aceite: 'Azul medido no logotipo (#011753) confirmado ou substituído pelo código do manual; proporção e área de proteção respeitadas.' }),
  cartao('PEN-DESIGNACOES', 'Registrar designações por cargo (portarias) e convidar a equipe ao modo de equipe', { tipo: 'pendencia', executor: 'dir_acad', aprovador: 'dir_geral', etapa: 1, frente: 'Dependências institucionais', produto: 'Perfis com portaria de designação e contas convidadas', aceite: 'Cada cargo com pessoa designada e papel conferido; um aprovador por entrega.' }),
  cartao('PEN-SERVICO', 'Contratar/configurar o serviço multiusuário (Supabase) e publicar no GitHub Pages', { tipo: 'pendencia', executor: 'ti', aprovador: 'dir_adm', etapa: 1, frente: 'Dependências institucionais', produto: 'Projeto criado, migrações aplicadas, primeiro administrador designado', aceite: 'Teste com duas contas executado conforme o README.', recurso: 'Plano do serviço e domínio, se houver.', decisaoDirecao: true }),
  cartao('PEN-FONTES', 'Importar textos oficiais não abertos na consulta (Res. CNE/CES nº 1/2010, PN nº 20 e nº 23/2017, anexo da Portaria nº 224, IAIE oficial)', { tipo: 'pendencia', prioridade: 'alta', executor: 'pi', aprovador: 'juridico', etapa: 1, requisitos: ['R01', 'R09', 'R10', 'R11'], frente: 'Dependências institucionais', produto: 'Fontes com situação "aberta", dispositivo e data de consulta', aceite: 'Cada lacuna do cadastro de fontes resolvida ou justificada.' }),
  cartao('PEN-NUMEROS', 'Registrar números de processo, fase, formulário e prazos reais (se já houver protocolo)', { tipo: 'pendencia', executor: 'pi', aprovador: 'dir_geral', etapa: 1, requisitos: ['R16'], frente: 'Dependências institucionais', produto: 'Dados do processo em Agenda e visita', aceite: 'Número e fase conferidos no e-MEC.' }),
  cartao('SIM-INTERNO', 'Realizar simulado interno da visita e reavaliar os indicadores', { tipo: 'acao', executor: 'dir_acad', aprovador: 'dir_geral', consultados: ['cpa', 'pi'], etapa: 4, frente: 'Simulado e decisão', produto: 'Relatório do simulado com notas justificadas', aceite: 'Todos os indicadores aplicáveis com nota e justificativa de avaliador interno distinto do executor.', decisaoDirecao: true }),
];

// (f) Planilha geral da visita in loco de recredenciamento (modelo recebido em 02/12/2026, em branco).
// Cada aba vira uma atividade de preenchimento. A planilha preenchida contém nomes e CPF: ela fica no
// repositório institucional privado; aqui entram só a referência, os totais e a situação de cada aba.
export const PACOTE_PLANILHA = 'planilha-recredenciamento-2026-12-02';
const LGPD = 'A aba preenchida contém dados pessoais (nomes, CPF): guarde a planilha apenas no repositório institucional privado. No sistema, registre a referência e, se útil, os totais — nunca cole a lista.';
const ABA = (n, aba, o) => cartao('PLN-' + String(n).padStart(2, '0'), `Planilha da visita · preencher a aba "${aba}"`, {
  tipo: 'planilha', frente: 'Planilha geral da visita', ambiente: `Planilha geral de recredenciamento › aba ${aba}`, etapa: o.etapa || 2, prioridade: o.pri || 'media', risco: o.risco || 'medio', critico: !!o.critico,
  executor: o.exec, aprovador: o.aprov, consultados: o.cons || [], informados: ['dir_acad'].filter(x => x !== o.exec && x !== o.aprov), requisitos: o.req || [], indicadores: o.ind || [],
  subtarefas: [...o.blocos, 'Conferir com o documento ou sistema de origem', 'Salvar a planilha no repositório privado e enviar a referência como evidência'],
  produto: `Aba "${aba}" preenchida e conferida na planilha geral (repositório privado)`,
  aceite: o.aceite || 'Todos os campos em amarelo preenchidos ou justificados; listas padronizadas respeitadas; fórmulas e quadros-resumo sem erro; dados conferidos com a origem e com a data-base.',
  descricao: `${o.desc} ${o.pessoal === false ? '' : LGPD}${o.nota ? ' Atenção: ' + o.nota : ''}`.trim(),
});
const cartoesPlanilha = [
  ABA(1, 'IDENTIFICAÇÃO', { exec: 'pi', aprov: 'dir_geral', req: ['R16'], pri: 'alta', etapa: 1, critico: true, pessoal: false,
    desc: 'Dados que alimentam os títulos de todas as outras abas: comece por esta.',
    blocos: ['Mantenedora, CNPJ, IES, código e-MEC, sigla e endereço', 'Organização acadêmica, modalidades e ato institucional em avaliação', 'Nº do processo e-MEC, código da avaliação e vigência do PDI', 'Datas da visita e avaliadores (só após a designação da comissão)', 'Semestres de referência atual e anterior', 'PI, responsável pelo preenchimento e data da última atualização'],
    nota: 'o índice desta aba cita "CHECKLIST POR EIXO", que não existe no arquivo recebido; no sistema, esse papel é do Checklist geral.' }),
  ABA(2, 'MANTENEDORA E IES', { exec: 'financeiro', aprov: 'pi', cons: ['dir_adm', 'dir_geral'], req: ['R13', 'R14', 'R15'], critico: true,
    desc: 'Dados complementares da mantenedora e quadro de dirigentes e responsáveis institucionais.',
    blocos: ['Dados complementares da mantenedora (7 campos, inclusive situação fiscal e parafiscal)', 'Dirigentes e responsáveis institucionais (10 cargos: titulação, formação, regime)', 'Ato de nomeação de cada dirigente'] }),
  ABA(3, 'ATOS E INDICADORES', { exec: 'pi', aprov: 'dir_geral', cons: ['secretaria', 'juridico'], req: ['R01', 'R02', 'R08', 'R09'], pri: 'alta', etapa: 1, critico: true, pessoal: false,
    desc: 'Atos institucionais, CI/CI-EaD/IGC dos últimos ciclos e pendências regulatórias.',
    blocos: ['Atos institucionais: portaria, D.O.U. e prazo de validade', 'Indicadores institucionais dos últimos ciclos (CI, CI-EaD, IGC faixa e contínuo)', 'Pendências regulatórias (supervisão, protocolo de compromisso): processo, data, situação e providência'] }),
  ABA(4, 'CURSOS OFERTADOS', { exec: 'secretaria', aprov: 'pi', cons: ['dir_acad'], req: ['R05'], pri: 'alta', etapa: 1, critico: true, pessoal: false,
    desc: 'Todos os cursos de graduação: grau, modalidade, situação, atos, vagas, matriculados e conceitos.',
    blocos: ['Lista dos cursos com grau, modalidade e situação', 'Ato de autorização e último ato de reconhecimento/renovação de cada curso', 'Vagas anuais autorizadas e matriculados no semestre atual', 'CC, CPC, Enade e ano de referência', 'Ler os "Pontos de atenção" (cursos sem reconhecimento; CC ou CPC abaixo de 3)'],
    nota: 'os mesmos dados devem ser lançados na conferência regulatória de cada curso (tela Cursos), que alimenta a contagem dos oito.' }),
  ABA(5, 'HISTÓRICO DE MATRÍCULAS', { exec: 'secretaria', aprov: 'dir_acad', ind: ['3.11'], pessoal: false,
    desc: 'Ingressantes, matriculados, concluintes, estrangeiros, bolsistas e vagas ociosas, de 2024/1 a 2026/2.',
    blocos: ['2024/1 e 2024/2', '2025/1 e 2025/2', '2026/1 e 2026/2', 'Conferir os totais com o Censo da Educação Superior'] }),
  ABA(6, 'RELAÇÃO DE BOLSAS', { exec: 'nad', aprov: 'dir_adm', cons: ['financeiro'], ind: ['3.11', '3.4', '3.5'],
    desc: 'Bolsas e incentivos discentes ativos no semestre de referência.',
    blocos: ['Bolsas ativas: tipo de incentivo e vigência', 'Registrar no sistema apenas o total por tipo de incentivo'] }),
  ABA(7, 'INICIAÇÃO CIENTÍFICA', { exec: 'nupeex', aprov: 'dir_acad', req: ['R07'], ind: ['3.4', '2.3'], pri: 'alta',
    desc: 'Projetos de IC por semestre: aluno, forma de incentivo, curso, projeto, orientador com titulação, início e término.',
    blocos: ['Projetos do semestre atual', 'Projetos do semestre anterior', 'Terceiro quadro da aba (período a confirmar no modelo)', 'Titulação de cada orientador (mestre ou doutor) conferida'] }),
  ABA(8, 'EXTENSÃO', { exec: 'nupeex', aprov: 'dir_acad', req: ['R06'], ind: ['3.5'], pri: 'alta',
    desc: 'Projetos de extensão por semestre: aluno, projeto, disciplina e orientador.',
    blocos: ['Projetos do semestre atual', 'Projetos do semestre anterior', 'Conferir a cobertura das áreas de todos os cursos'] }),
  ABA(9, 'MONITORIA', { exec: 'dir_acad', aprov: 'dir_acad', cons: ['secretaria'], ind: ['3.1', '3.11'],
    desc: 'Monitores por semestre: disciplina, professor e tipo de incentivo.',
    blocos: ['Monitores do semestre atual', 'Monitores do semestre anterior'] }),
  ABA(10, 'CORPO DOCENTE', { exec: 'pessoas', aprov: 'pi', cons: ['dir_acad', 'secretaria'], req: ['R03', 'R04', 'R10'], ind: ['4.1', '4.2'], pri: 'alta', etapa: 1, critico: true, risco: 'alto',
    desc: 'Todos os docentes da IES, cada um uma única vez: titulação, regime, vínculo, carga horária, cursos, admissão, plano de carreira e Lattes.',
    blocos: ['Lista de docentes (cada pessoa uma única vez)', 'Maior titulação e regime de trabalho, pelas listas padronizadas', 'Vínculo, carga horária semanal, cursos em que atua e data de admissão', 'Enquadramento no plano de carreira e link do Lattes', 'Conferir os quadros-resumo de titulação e regime', 'Lançar os totais no censo docente do sistema (Elegibilidade › Corpo docente)'],
    nota: 'o quadro "Requisitos legais" da aba só calcula para universidade ou centro universitário informados na IDENTIFICAÇÃO; para a transformação pleiteada, valem as frações do sistema (1/5 em tempo integral e 1/3 de mestres e doutores).' }),
  ABA(11, 'COORDENADORES DE CURSO', { exec: 'dir_acad', aprov: 'dir_acad', cons: ['pessoas'], ind: ['4.5'],
    desc: 'Coordenadores de todos os cursos: titulação, regime, carga horária, tempo na coordenação e portaria de nomeação.',
    blocos: ['Coordenador(a) de cada curso, com modalidade', 'Titulação, regime e carga horária semanal', 'Tempo na coordenação e portaria de nomeação'] }),
  ABA(12, 'TUTORES', { exec: 'ead', aprov: 'dir_acad', cons: ['pessoas'], ind: ['4.4'],
    desc: 'Corpo de tutores da EaD: titulação, graduação, carga horária, modalidade, regime, vínculo e experiência.',
    blocos: ['Lista de tutores com titulação e graduação', 'Carga horária, modalidade, regime e vínculo', 'Experiência em tutoria e resumo do Lattes'] }),
  ABA(13, 'POLOS EAD', { exec: 'ead', aprov: 'pi', cons: ['secretaria'], req: ['R17'], ind: ['2.7', '5.13'], pessoal: false,
    desc: 'Polos de educação a distância: endereço, código e-MEC, situação, cursos, alunos, tutores e coordenação.',
    blocos: ['Polos próprios da Integra (ou registro expresso de que não há polos além da sede)', 'Situação, cursos ofertados e número de alunos por polo', 'Conferir o quadro-resumo'],
    nota: 'a atuação da Integra como polo de cursos de outra IES não entra aqui como polo da Integra.' }),
  ABA(14, 'EQUIPE MULTIDISCIPLINAR', { exec: 'ead', aprov: 'dir_acad', cons: ['pessoas', 'ti'], ind: ['4.6', '2.6'],
    desc: 'NEAD e equipe multidisciplinar: 16 funções pré-definidas por etapa (gestão, concepção, produção, disseminação), com as evidências do indicador.',
    blocos: ['Profissional indicado em cada uma das 16 funções (ou registro de função inexistente)', 'Formação, titulação, vínculo, regime e experiência de cada profissional', 'Conferir o quadro-resumo (pessoas distintas, áreas de formação, etapas)', 'Situação e localização das 7 evidências do indicador'] }),
  ABA(15, 'TÉCNICO-ADMINISTRATIVO', { exec: 'pessoas', aprov: 'dir_adm', ind: ['4.3'],
    desc: 'Corpo técnico-administrativo: cargo, setor, escolaridade, formação, vínculo, regime, carga horária e admissão.',
    blocos: ['Lista de técnicos com cargo e setor (lista padronizada)', 'Escolaridade, formação, vínculo, regime e data de admissão', 'Conferir a distribuição por setor, escolaridade e regime', 'Situação e localização das 7 evidências do corpo técnico-administrativo'] }),
  ABA(16, 'INFRAESTRUTURA', { exec: 'infra', aprov: 'dir_adm', cons: ['ti', 'biblioteca', 'cpa'], ind: ['5.1', '5.2', '5.3', '5.4', '5.5', '5.6', '5.7', '5.8', '5.9', '5.11', '5.12'], pri: 'alta', pessoal: false,
    desc: 'Vinte e dois tipos de espaço: quantidade, área, capacidade, equipamentos, acessibilidade e situação.',
    blocos: ['Quantidade, área por unidade e capacidade de cada espaço', 'Equipamentos e recursos por espaço', 'Acessibilidade (PcD) e situação (pronto, em adequação, previsto)', 'Conferir o quadro-resumo e a capacidade das salas frente às vagas autorizadas'] }),
  ABA(17, 'CPA', { exec: 'cpa', aprov: 'dir_geral', ind: ['1.3', '5.8'],
    desc: 'Composição atual da CPA por segmento (docente/presidência, técnico-administrativo, sociedade civil, discente e tutoria).',
    blocos: ['Representante de cada um dos cinco segmentos', 'Conferir com o ato de designação vigente'] }),
  ABA(18, 'AUTOAVALIAÇÃO (CPA)', { exec: 'cpa', aprov: 'dir_geral', cons: ['pi'], ind: ['1.2', '1.3', '1.4', '1.5'], pri: 'alta', pessoal: false,
    desc: 'Participação por segmento em três ciclos, relatórios postados no e-MEC e ações decorrentes das avaliações.',
    blocos: ['Participação por segmento: três ciclos de seis segmentos (universo e respondentes)', 'Relatórios de autoavaliação postados no e-MEC (ano-base, tipo, data, protocolo, prazo)', 'Ações decorrentes da autoavaliação e das avaliações externas (fragilidade, eixo, ação, responsável, prazo, evidência)', 'Conferir o quadro "Situação das ações"'] }),
];
cartoesPlanilha.push(cartao('PLN-00', 'Planilha da visita · consolidar, revisar e entregar a versão final', {
  tipo: 'planilha', frente: 'Planilha geral da visita', ambiente: 'Planilha geral de recredenciamento (arquivo completo)', etapa: 3, prioridade: 'alta', critico: true,
  executor: 'dir_acad', aprovador: 'pi', informados: ['dir_geral'], dependencias: cartoesPlanilha.map(c => c.id),
  subtarefas: ['Conferir se as 18 abas estão aprovadas', 'Verificar títulos automáticos e fórmulas em todas as abas', 'Conferir coerência entre abas (docentes × coordenadores × tutores; cursos × matrículas)', 'Registrar a data da última atualização na aba IDENTIFICAÇÃO', 'Salvar a versão final no repositório privado e enviar a referência como evidência'],
  produto: 'Planilha geral da visita in loco, completa e revisada, no repositório privado', aceite: 'As 18 abas aprovadas; nenhuma fórmula com erro; dados coerentes entre abas e com o e-MEC.',
  descricao: 'Atividade de fechamento: depende das 18 abas. ' + LGPD,
}));
cartoesPlanilha.forEach(c => { c.pacote = PACOTE_PLANILHA; });

export const CARTOES = [...cartoesEspeciais, ...cartoesRequisitos, ...cartoesPlanilha, ...cartoesCursos, ...cartoesFrentes, ...cartoesIndicadores];

// ---------------------------------------------------------------- Estado dos indicadores (avaliação interna)
export const INDICADORES_ESTADO = INDICADORES_2017.map(i => ({
  id: i.codigo,
  aplicabilidade: { status: i.condicao && i.sugestaoAplicabilidade === 'a_confirmar' ? 'a_confirmar' : 'aplicavel', fundamento: '', validadoPor: null, validadoEm: null },
  nota: null, justificativa: '', avaliadoPor: null, avaliadoEm: null,
  responsavel: i.responsavel, aprovador: aprovDistinto(i.responsavel, APROV_EIXO[i.eixo]),
  provaExistente: '', lacuna: 'Sem evidência aceita registrada.',
}));

// ---------------------------------------------------------------- Agenda
export const AGENDA = {
  id: 'agenda',
  marcos: { protocolo: { data: '', origem: '', nota: 'Vazio até confirmação pelo PI.' }, visita: { data: '', origem: '', tipo: '', nota: 'Vazio até designação da comissão.' } },
  inicioPlano: C,
  plano: [
    { id: 'E1', semanas: '1–2', titulo: 'PI e Direção confirmam enquadramento e elegibilidade', etapa: 1 },
    { id: 'E2', semanas: '3–6', titulo: 'Cursos e setores entregam evidências', etapa: 2 },
    { id: 'E3', semanas: '7–10', titulo: 'Gestores executam correções; CPA acompanha resultados', etapa: 3 },
    { id: 'E4', semanas: 'depois', titulo: 'Simulado, reavaliação e decisão da Direção', etapa: 4 },
  ],
  checklists: {
    comum: ['Conferir a designação da comissão e o tipo de visita no e-MEC', 'Preencher e revisar o formulário eletrônico no prazo', 'Montar a agenda da visita e as reuniões com segmentos (dirigentes, CPA, docentes, discentes, técnicos, NDEs)', 'Organizar o índice de evidências por indicador', 'Ler o relatório da comissão ao ser disponibilizado', 'Avaliar manifestação/impugnação no prazo oficial, quando cabível', 'Acompanhar parecer final, deliberação e publicação do ato', 'Cumprir as obrigações decorrentes do ato'],
    presencial: ['Preparar sala da comissão com rede, energia e privacidade', 'Definir percurso acessível entre os ambientes', 'Confirmar presença dos responsáveis técnicos por laboratório e clínica', 'Verificar sinalização, limpeza e segurança dos ambientes em horário de uso'],
    virtual: ['Testar plataforma de videoconferência, câmeras móveis e áudio em cada ambiente', 'Criar e testar acessos da comissão aos sistemas (AVA, acadêmico, biblioteca)', 'Escalar suporte técnico dedicado durante toda a agenda', 'Ensaiar o percurso virtual pelos ambientes com conexão real', 'Definir contingência de conexão e de energia'],
  },
  feitos: {},
};

export const META = {
  id: 'meta', projeto: 'Faculdade Integra | Preparação para Centro Universitário', ies: 'Faculdade Integra — Faculdades Integradas da América do Sul', municipio: 'Caldas Novas/GO', emec: '22592',
  dataBase: C, dataCorteFontes: C, metaCI: 5, versaoInstrumento: 'iaie-2017', versaoInstrumentoConfirmada: false,
  situacaoProcesso: 'em_verificacao', processo: { numero: '', fase: '', formulario: '', prazos: '' },
  regras: { segregacaoCriticos: true }, catalogoRevisadoPor: null, schema: 1,
};

// Corpo docente: nenhum número validado. Os valores do PDI ficam apenas como nota.
export const DOCENTES = {
  id: 'docentes', dataBase: C, total: null, tempoIntegral: null, titulados: null, validado: false, validadoPor: null,
  conciliacao: { contrato: false, regime: false, titulacao: false, censo: false },
  notas: 'O PDI declara "130 docentes, 60% mestres e doutores" e, em outro trecho, "101 professores, 62%". São declarações divergentes e não validadas: não foram lançadas como dado.',
};

export function baseInicial() {
  const clone = x => JSON.parse(JSON.stringify(x));
  const v = lista => clone(lista).map(r => ({ ...r, v: 1 }));
  return {
    perfis: v(PERFIS), fontes: v(FONTES), requisitos: v(REQUISITOS), cursos: v(CURSOS), metas: v(METAS_PDI),
    cartoes: v(CARTOES), indicadores: v(INDICADORES_ESTADO), evidencias: [],
    config: v([META, DOCENTES, AGENDA, { id: 'checklist', itens: [] }]), historico: [],
  };
}
