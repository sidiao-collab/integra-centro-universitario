// Agenda e visita: dois marcos independentes (protocolo e visita), inicialmente vazios; plano interno ajustável.
import { esc, chip, fmtData, dialogoForm, toast, diasAte, hojeISO, ordNat } from '../ui.js';
import { ehGestor } from '../logic/fluxo.js';

const SITUACAO = { em_verificacao: 'Situação em verificação', protocolado: 'Processo já protocolado', novo_pedido: 'Preparação de novo pedido' };
const DIAS = { 1: 14, 2: 42, 3: 70 };
const somar = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

export function render(app) {
  const s = app.store, ag = s.cfg('agenda'), meta = s.cfg('meta'), pode = ehGestor(app.perfil());
  const marco = (k, rot) => { const m = ag.marcos[k]; return `<div class="tile ${m.data ? '' : 'vazio'}"><strong>${m.data ? fmtData(m.data) : 'sem data'}</strong><span>${rot}</span><small>${m.data ? 'Origem: ' + esc(m.origem || 'não informada') : esc(m.nota)}</small></div>`; };
  const tipoVisita = ag.marcos.visita.tipo;
  const check = (grupo, itens) => `<ul class="subtarefas">${itens.map((t, i) => { const k = `${grupo}:${i}`; return `<li><label><input type="checkbox" data-ac="agenda-check" data-k="${k}"${ag.feitos[k] ? ' checked' : ''}${pode ? '' : ' disabled'}> ${esc(t)}</label></li>`; }).join('')}</ul>`;
  const oficiais = s.lista('cartoes').filter(c => c.prazoOficial && !c.arquivado).sort((a, b) => a.prazoOficial.localeCompare(b.prazoOficial));
  const venc = s.lista('evidencias').filter(e => e.validade).sort((a, b) => a.validade.localeCompare(b.validade));
  return `<section class="painel"><div class="linha-titulo"><h2>Agenda e visita</h2>${pode ? '<button class="btn" data-a="editar-processo">Situação do processo e marcos</button>' : ''}</div>
    <p><strong>${esc(SITUACAO[meta.situacaoProcesso])}</strong>${meta.situacaoProcesso === 'protocolado' ? ` — processo ${esc(meta.processo.numero || 'sem número')} · fase: ${esc(meta.processo.fase || '—')} · formulário: ${esc(meta.processo.formulario || '—')} · prazos: ${esc(meta.processo.prazos || '—')}` : ''}</p>
    ${meta.situacaoProcesso === 'em_verificacao' ? '<p class="destaque">O PI deve indicar se já existe processo protocolado (número, fase, formulário e prazos reais) ou se a Faculdade prepara novo pedido (janela aplicável e próximos atos publicados).</p>' : ''}
    ${meta.situacaoProcesso === 'novo_pedido' ? '<p class="destaque">Verifique a janela aplicável e os próximos atos publicados. A janela de 2026 informada para o recredenciamento institucional único (25/05 a 25/09/2026) está encerrada; nenhuma data de 2027 é presumida aqui.</p>' : ''}
    <div class="tiles compacto">${marco('protocolo', 'Data de protocolo')}${marco('visita', 'Data da visita' + (tipoVisita ? ` (${esc(tipoVisita)})` : ''))}</div>
    <p class="nota">Os dois marcos são independentes e só recebem data com origem identificada (e-MEC, DOU, ofício da comissão). Ver fonte <a href="${app.link('admin', { f: 'F11' })}">F11</a> para o calendário regulatório.</p>
  </section>
  <section class="painel"><div class="linha-titulo"><h3>Plano interno sugerido</h3>${pode ? '<button class="btn mini" data-a="reaplicar-prazos">Redefinir início e reaplicar prazos sugeridos</button>' : ''}</div>
    <p>Início do plano: ${fmtData(ag.inicioPlano)}. Tudo ajustável conforme a fase real do processo.</p>
    <ol class="plano">${ag.plano.map(e => { const cs = s.lista('cartoes').filter(c => c.etapa === e.etapa && !c.arquivado); return `<li><strong>Semanas ${esc(e.semanas)}</strong> — ${esc(e.titulo)}${DIAS[e.etapa] ? ` <small>(até ${fmtData(somar(ag.inicioPlano, DIAS[e.etapa]))})</small>` : ''}<br><small>${cs.filter(c => c.fase === 'concluido').length}/${cs.length} cartões concluídos</small></li>`; }).join('')}</ol>
  </section>
  ${(() => { const ab = s.lista('cartoes').filter(c => c.tipo === 'planilha' && !c.arquivado); if (!ab.length) return ''; const n = f => ab.filter(c => c.fase === f).length;
    return `<section class="painel" id="planilha-visita"><div class="linha-titulo"><h3>Planilha geral da visita in loco</h3><a class="btn" href="${app.link('kanban', { tipo: 'planilha', tudo: 1 })}">Abrir as atividades</a></div>
      <p>${ab.length} atividades (uma por aba, mais a consolidação): ${n('concluido')} aprovadas · ${n('validacao')} aguardando aprovação · ${n('execucao')} em preenchimento · ${n('planejar') + n('fazer')} a iniciar. <a href="${app.link('checklist', { g: 'planilha' })}">Ver no checklist</a></p>
      <p class="nota">A planilha preenchida traz nomes e CPF: fica no repositório institucional privado. No sistema registra-se a referência, a situação de cada aba e, quando útil, os totais.</p></section>`; })()}
  <section class="painel"><h3>Lista de preparação para a visita</h3>
    <h4>Sempre</h4>${check('comum', ag.checklists.comum)}
    <h4>Visita presencial ${tipoVisita === 'presencial' ? chip('designada', 'st-atende') : ''}</h4>${check('presencial', ag.checklists.presencial)}
    <h4>Visita virtual ${tipoVisita === 'virtual' ? chip('designada', 'st-atende') : ''}</h4>${check('virtual', ag.checklists.virtual)}
  </section>
  <section class="painel"><h3>Prazos oficiais e vencimentos de documentos</h3>
    ${oficiais.length ? `<ul class="lista">${oficiais.map(c => `<li>${fmtData(c.prazoOficial)} — <button class="link" data-a="cartao" data-id="${esc(c.id)}">${esc(c.id)}</button> ${esc(c.titulo.slice(0, 80))} <span class="meta">${app.pessoa(c.executor)}</span></li>`).join('')}</ul>` : '<p>Nenhum prazo oficial registrado. Registre-os nos cartões apenas com origem em ato ou sistema oficial.</p>'}
    ${venc.length ? `<h4>Documentos com validade</h4><ul class="lista">${venc.map(e => `<li>${fmtData(e.validade)} ${diasAte(e.validade) < 60 ? chip(diasAte(e.validade) < 0 ? '⚠ vencido' : '⚠ ' + diasAte(e.validade) + ' dias', 'alerta') : ''} — <button class="link" data-a="evidencia" data-id="${esc(e.id)}">${esc(e.id)}</button> <span class="meta">renovação: ${app.pessoa(e.responsavel)}</span></li>`).join('')}</ul>` : '<p>Nenhum documento com validade registrado (certidões, laudos, licenças entram como evidências com data de vencimento).</p>'}
  </section>`;
}

export const acoes = {
  'editar-processo'(app) {
    const s = app.store, meta = s.cfg('meta'), ag = s.cfg('agenda');
    const campos = [
      { n: 'situacaoProcesso', r: 'Situação', t: 'select', o: Object.entries(SITUACAO) },
      { n: 'numero', r: 'Número do processo e-MEC', t: 'text', max: 40 }, { n: 'fase', r: 'Fase atual', t: 'text' }, { n: 'formulario', r: 'Formulário eletrônico (situação)', t: 'text' }, { n: 'prazos', r: 'Prazos reais em curso', t: 'area' },
      { t: 'titulo', r: 'Marcos (deixe vazio enquanto não houver origem oficial)' },
      { n: 'protData', r: 'Data de protocolo', t: 'date' }, { n: 'protOrigem', r: 'Origem da data de protocolo', t: 'text' },
      { n: 'visData', r: 'Data da visita', t: 'date' }, { n: 'visOrigem', r: 'Origem da data da visita', t: 'text' }, { n: 'visTipo', r: 'Tipo de visita designado', t: 'select', o: [['', 'não designada'], ['presencial', 'presencial'], ['virtual', 'virtual']] },
    ];
    dialogoForm({ titulo: 'Situação do processo e marcos', campos, largo: true, valores: { situacaoProcesso: meta.situacaoProcesso, ...meta.processo, protData: ag.marcos.protocolo.data, protOrigem: ag.marcos.protocolo.origem, visData: ag.marcos.visita.data, visOrigem: ag.marcos.visita.origem, visTipo: ag.marcos.visita.tipo }, enviar: 'Gravar', async aoEnviar(v) {
      if (v.protData && !v.protOrigem) throw new Error('Informe a origem da data de protocolo.');
      if (v.visData && !v.visOrigem) throw new Error('Informe a origem da data da visita.');
      if (v.situacaoProcesso === 'protocolado' && !v.numero) throw new Error('Processo protocolado exige o número.');
      await s.gravar([
        { col: 'config', rec: { ...meta, situacaoProcesso: v.situacaoProcesso, processo: { numero: v.numero, fase: v.fase, formulario: v.formulario, prazos: v.prazos } }, acao: 'situação do processo', detalhe: SITUACAO[v.situacaoProcesso] },
        { col: 'config', rec: { ...ag, marcos: { protocolo: { ...ag.marcos.protocolo, data: v.protData, origem: v.protOrigem }, visita: { ...ag.marcos.visita, data: v.visData, origem: v.visOrigem, tipo: v.visTipo } } }, acao: 'marcos', detalhe: `protocolo ${v.protData || '—'}; visita ${v.visData || '—'}` },
      ]);
    } });
  },
  'reaplicar-prazos'(app) {
    const s = app.store, ag = s.cfg('agenda');
    dialogoForm({ titulo: 'Reaplicar prazos sugeridos', intro: 'Altera apenas cartões cujo prazo ainda tem origem "plano interno sugerido" e que não estão concluídos. Prazos ajustados manualmente são preservados.', campos: [{ n: 'inicio', r: 'Início do plano', t: 'date', req: true }], valores: { inicio: ag.inicioPlano }, enviar: 'Reaplicar', async aoEnviar(v) {
      const mud = [{ col: 'config', rec: { ...ag, inicioPlano: v.inicio }, acao: 'início do plano', detalhe: v.inicio }];
      s.lista('cartoes').filter(c => String(c.origemPrazo).startsWith('plano interno sugerido') && c.fase !== 'concluido' && DIAS[c.etapa]).forEach(c => { const n = somar(v.inicio, DIAS[c.etapa]); if (n !== c.prazoInterno) mud.push({ col: 'cartoes', rec: { ...c, prazoInterno: n }, acao: 'prazo sugerido', detalhe: `${c.prazoInterno || '—'} → ${n}` }); });
      await s.gravar(mud); toast(`${mud.length - 1} cartões com prazo atualizado.`, 'ok');
    } });
  },
};
export const mudancas = {
  'agenda-check'(app, el) { const ag = app.store.cfg('agenda'); app.gravar([{ col: 'config', rec: { ...ag, feitos: { ...ag.feitos, [el.dataset.k]: el.checked ? { por: app.perfil().id, em: hojeISO() } : null } }, acao: 'lista da visita', detalhe: el.dataset.k + (el.checked ? ' feito' : ' reaberto') }]); },
};
