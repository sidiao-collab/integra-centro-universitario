// Ajuda: passo a passo por perfil, o que o sistema faz sozinho e glossário em linguagem simples.
import { esc } from '../ui.js';
import { GLOSSARIO } from './comum.js';

export const semFaixa = true;

export function render(app) {
  const p = app.perfil();
  return `<section class="painel"><h2>Passo a passo</h2>
    <h3>Se você entrega (coordenações e setores)</h3>
    <ol class="como"><li>Abra <a href="${app.link('hoje')}">Hoje</a>. O primeiro item é o mais urgente.</li><li>Toque em <strong>Enviar evidência</strong> e responda: o que é, de que período, onde está guardado.</li><li>Marque as subtarefas conforme concluir. Na última, a tarefa vai sozinha para quem aprova.</li><li>Se for devolvida, o motivo aparece em Hoje. Corrija e reenvie.</li></ol>
    <h3>Se você aprova (Direção, CPA, Jurídico, Coordenação Acadêmica)</h3>
    <ol class="como"><li>Em <a href="${app.link('hoje')}">Hoje</a>, os itens "Aguardando sua validação" vêm no topo.</li><li>Confira o critério de aceite e as evidências.</li><li>Aprove ou devolva com justificativa. Devolver sem dizer o que falta não é permitido.</li></ol>
    <h3>Se você coordena o projeto (Coordenação Acadêmica e PI)</h3>
    <ol class="como"><li>Hoje mostra os próximos passos do projeto, calculados por regra.</li><li>Quando um requisito tem evidência aceita, o sistema propõe "Atende" e você confirma.</li><li>A pauta da semana e o relatório executivo ficam sempre prontos em Relatórios.</li></ol>
  </section>
  <section class="painel"><h2>O que o sistema faz sozinho</h2>
    <ul class="lista"><li>Inicia a tarefa quando a primeira evidência é enviada.</li><li>Envia para aprovação quando todas as subtarefas estão marcadas e há evidência.</li><li>Preenche os vínculos da evidência com os indicadores, requisitos e cursos da tarefa.</li><li>Avisa em Hoje: prazo em até 7 dias, prazo vencido, devolução, documento a 60 dias do vencimento.</li><li>Propõe ao PI confirmar requisito com evidência aceita e homologar curso já conferido.</li><li>Calcula frações do corpo docente, a contagem dos oito cursos e a simulação do CI.</li><li>Monta a pauta semanal e o relatório executivo.</li></ul>
    <h3>O que o sistema nunca faz sozinho</h3>
    <ul class="lista"><li>Atribuir nota a indicador.</li><li>Aprovar ou concluir uma entrega.</li><li>Marcar requisito como atendido ou homologar curso.</li></ul>
    <p class="nota">Lembretes por e-mail ou WhatsApp dependem do modo de equipe e de um serviço de envio; no modo atual os avisos aparecem ao abrir o sistema.</p>
  </section>
  <section class="painel"><h2>Instalar no celular</h2>
    <ul class="lista"><li><strong>Android (Chrome):</strong> menu ⋮ › <em>Instalar aplicativo</em> (ou <em>Adicionar à tela inicial</em>).</li><li><strong>iPhone (Safari):</strong> botão de compartilhar › <em>Adicionar à Tela de Início</em>.</li></ul>
    <p class="nota">O ícone abre o sistema em tela cheia, como um aplicativo. É preciso estar conectado para ver e gravar os dados da equipe.</p>
  </section>
  <section class="painel"><h2>Glossário</h2><dl class="glossario">${Object.entries(GLOSSARIO).map(([k, [t, d]]) => `<dt id="g-${k}">${esc(t)}</dt><dd>${esc(d)}</dd>`).join('')}</dl></section>
  <section class="painel"><h2>Seu perfil</h2><p>Você está como <strong>${esc(p.cargo)}</strong>. ${app.completa() ? 'A visão completa está ligada.' : 'Você vê a visão simplificada.'} Para trocar, use <button class="link" data-a="conta">Conta</button>.</p></section>`;
}
