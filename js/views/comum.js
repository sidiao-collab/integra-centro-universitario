// Peças comuns às telas: faixa de recomendação, botão de ação recomendada e glossário.
import { esc, hojeISO, dialogo, dialogoForm, fmtData, toast } from '../ui.js';
import { recomendacaoDaTela, estadoDe } from '../logic/recomendacoes.js';
import { exemplosDe, NAO_SERVE } from '../logic/exemplos.js';
import { MODELOS, documentoDe } from '../logic/modelos.js';
import { montarDocx } from '../logic/docx.js';
import { baixar } from '../ui.js';

/** O assistente de IA para quem avalia (rascunho de parecer): só com a função ligada e para admin, gestor e validador. */
export const iaDoAvaliador = app => app.backend?.modo === 'equipe' && app.backend.cfg?.assistente === true && ['admin', 'gestor', 'validador'].includes(app.perfil()?.papel);
const INTRO_IA = '<p><button type="button" class="btn" data-ia-rascunho>✨ Rascunhar com IA</button></p><p class="nota ia-nota">O rascunho usa só os dados cadastrais (não lê o arquivo). Confira e edite antes de enviar: quem decide é você.</p>';
/** Formulário de parecer ou justificativa com o botão de rascunho da IA. O texto vai para o campo `campo`, que a pessoa edita; nada é enviado sozinho. */
export function dialogoFormIA(app, cfg, { acao, alvo, campo, ativo = true }) {
  const ia = ativo && iaDoAvaliador(app), dl = dialogoForm({ ...cfg, intro: (cfg.intro || '') + (ia ? INTRO_IA : '') });
  const b = ia && dl.el.querySelector('[data-ia-rascunho]'), nota = ia && dl.el.querySelector('.ia-nota');
  if (b) b.addEventListener('click', () => {
    b.disabled = true; nota.textContent = 'Preparando o rascunho…';
    app.backend.assistente(acao, alvo).then(r => {
      const t = dl.el.querySelector(`[name="${campo}"]`);
      if (t) { t.value = t.value.trim() ? t.value.trim() + '\n\n' + r.texto : r.texto; t.focus(); }
      nota.textContent = r.aviso || 'Rascunho gerado por IA: confira e edite antes de enviar.';
    }).catch(err => { nota.textContent = err.message; }).finally(() => { b.disabled = false; });
  });
  return dl;
}

/** Troca {id_do_cargo} pelo nome do cargo. */
export const comCargos = (app, texto) => esc(texto).replace(/\{([a-z_0-9]+)\}/g, (_, id) => esc(app.cargo(id)));

/** Botão (ou link) que executa a ação recomendada de um item. */
export function botaoAcao(app, acao, cls = 'btn primario') {
  if (!acao) return '';
  if (acao.tipo === 'link') return `<a class="${cls}" href="${app.link(acao.aba, acao.params)}">${esc(acao.rotulo)}</a>`;
  const a = { cartao: 'cartao', evidencia: 'evidencia', 'nova-ev': 'nova-ev-cartao', mover: 'mover-para' }[acao.tipo];
  return `<button class="${cls}" data-a="${a}" data-id="${esc(acao.alvo)}"${acao.destino ? ` data-d="${acao.destino}"` : ''}>${esc(acao.rotulo)}</button>`;
}

/** Faixa "Recomendação" no topo de cada tela: o que fazer agora, por quê e o botão para fazer. */
export function faixaRecomendacao(app) {
  const r = recomendacaoDaTela(app.aba, estadoDe(app.store), app.perfil(), hojeISO(), app.cat, app.versao);
  if (!r) return '';
  let botao = '';
  if (r.item) botao = botaoAcao(app, r.item.acao);
  else if (r.link) botao = `<a class="btn primario" href="${app.link(r.link.aba, r.link.params)}">${esc(r.rotulo)}</a>`;
  else if (r.cartao) botao = `<button class="btn primario" data-a="cartao" data-id="${esc(r.cartao)}">${esc(r.rotulo)}</button>`;
  else if (r.indicador) botao = `<button class="btn primario" data-a="indicador" data-id="${esc(r.indicador)}">${esc(r.rotulo)}</button>`;
  else if (r.acao) botao = `<button class="btn primario" data-a="${esc(r.acao)}">${esc(r.rotulo)}</button>`;
  return `<aside class="recomendacao" aria-label="Recomendação"><div><p class="rec-rotulo">Recomendação</p><p class="rec-texto">${comCargos(app, r.texto)}</p><p class="rec-motivo">${comCargos(app, r.motivo || '')}</p></div>${botao}</aside>`;
}

/** Bloco "O que serve como evidência", com exemplos e o modelo de documento da tarefa. */
export function blocoExemplos(app, c, { aberto = true } = {}) {
  const ex = exemplosDe(c, app.cat);
  return `<details class="exemplos"${aberto ? ' open' : ''}><summary>O que serve como evidência</summary>
    <ul>${ex.itens.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
    <p class="nota">Exemplos de apoio${ex.doCatalogo ? ', a partir do que o indicador pede' : ''}. Um ou dois documentos bem escolhidos bastam; vale o critério de aceite. ${esc(NAO_SERVE)}</p>
    <p><button type="button" class="btn mini" data-a="modelo-doc" data-id="${esc(c.id)}" data-tipo="relatorio">⬇ Baixar modelo de documento</button> <small>Word, com o padrão e o logotipo da Faculdade, já com os dados da tarefa.</small></p>
    <p class="nota">Outros modelos: ${['ata', 'parecer'].map(t => `<button type="button" class="link" data-a="modelo-doc" data-id="${esc(c.id)}" data-tipo="${t}">${esc(MODELOS[t].rotulo)}</button>`).join(' · ')}</p></details>`;
}
export async function baixarModelo(app, id, tipo = 'relatorio') {
  const c = app.store.get('cartoes', id); if (!c || !MODELOS[tipo]) return;
  try {
    const logo = new Uint8Array(await (await fetch('assets/logo-integra.png')).arrayBuffer());
    const doc = documentoDe(tipo, c, { cargoExecutor: app.cargo(c.executor), cargoAprovador: app.cargo(c.aprovador), catalogo: app.cat, emitido: fmtData(hojeISO()) });
    baixar(`${MODELOS[tipo].arquivo}-${c.id}.docx`, montarDocx(doc, logo), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  } catch { toast('Não foi possível gerar o modelo. Verifique a conexão e tente de novo.', 'erro'); }
}

export const GLOSSARIO = {
  CI: ['Conceito Institucional (CI)', 'Nota de 1 a 5 que a comissão do Inep atribui à instituição na visita. Para virar centro universitário a lei pede CI 4 ou mais; a meta interna da Integra é 5.'],
  IAIE: ['Instrumento de avaliação (IAIE)', 'O roteiro que a comissão do Inep usa na visita: 50 indicadores em 5 eixos. Cada indicador recebe nota de 1 a 5.'],
  indicador: ['Indicador', 'Cada item avaliado pela comissão (ex.: 4.1 Titulação do corpo docente). O sistema mostra o que cada nota exige.'],
  eixo: ['Eixo', 'Grupo de indicadores com peso próprio na nota final: planejamento e avaliação (10%), desenvolvimento institucional (30%), políticas acadêmicas (10%), políticas de gestão (20%) e infraestrutura (30%).'],
  NSA: ['Não se aplica (NSA)', 'Indicador que a própria regra do instrumento dispensa para a instituição (por exemplo, polos EaD quando não há polos). Só sai do cálculo com justificativa validada pelo PI.'],
  requisito: ['Requisito de elegibilidade', 'Condição legal para pedir a transformação (ex.: oito cursos reconhecidos). Diferente dos indicadores: não dá nota, mas pode impedir o pedido.'],
  evidencia: ['Evidência', 'Documento ou dado que prova o que foi feito: relatório, ata, convênio, registro agregado. Fica guardado no repositório da Faculdade; aqui registramos onde está.'],
  aceite: ['Critério de aceite', 'O que precisa estar pronto para a entrega ser aprovada. Quem aprova confere esse critério antes de concluir.'],
  PI: ['Procurador(a) Institucional (PI)', 'Pessoa que representa a Faculdade no e-MEC e responde pela validação regulatória.'],
  CPA: ['CPA', 'Comissão Própria de Avaliação: conduz a autoavaliação institucional com autonomia.'],
  NDE: ['NDE', 'Núcleo Docente Estruturante: grupo de professores que acompanha e propõe revisões do projeto do curso.'],
  PDI: ['PDI', 'Plano de Desenvolvimento Institucional 2026–2030: metas e políticas da Faculdade.'],
  'data-base': ['Data-base', 'Dia de referência dos números (por exemplo, quantos docentes havia naquela data).'],
  quem: ['Quem faz e quem aprova', 'Toda entrega tem uma pessoa que faz e outra que aprova. Nas entregas críticas, não pode ser a mesma pessoa.'],
};
/** Botão "?" que abre a explicação de um termo. */
export const termo = (chave, rotulo) => `${rotulo ? esc(rotulo) + ' ' : ''}<button class="gloss" data-a="glossario" data-id="${esc(chave)}" aria-label="O que é ${esc(GLOSSARIO[chave]?.[0] || chave)}?">?</button>`;
export function abrirGlossario(chave) { const g = GLOSSARIO[chave]; if (g) dialogo({ titulo: g[0], corpo: `<p>${esc(g[1])}</p><p><a href="#/ajuda" data-fechar>Ver todos os termos e o passo a passo</a></p>` }); }
