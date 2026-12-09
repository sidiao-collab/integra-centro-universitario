// Eixos e indicadores: catálogo completo da versão adotada, avaliação interna e simulação do CI.
import { esc, chip, chipEv, dialogo, dialogoForm, fmtData, hojeISO, fmtQuando, ordNat } from '../ui.js';
import { simular, fmt2, nsaValido, relatorioCobertura, coberturaEvidencias } from '../logic/simulacao.js';
import { ROTULO_FASE } from '../logic/fluxo.js';
import { NOTA_NIVEIS } from '../../data/iaie-2017.js';
import { recomendacaoIndicador } from '../logic/recomendacoes.js';
import { termo } from './comum.js';

let hipoteses = {}; // cenário hipotético: fica só na memória desta aba e nunca altera a avaliação registrada

const podeAvaliar = p => !!p && (p.papel === 'gestor' || p.papel === 'validador');
const APL = { aplicavel: ['aplicável', ''], a_confirmar: ['? aplicabilidade a confirmar', 'st-a_verificar'], nsa: ['não se aplica (NSA)', 'st-requer_interpretacao'] };

function painelSimulacao(app) {
  const est = app.store.lista('indicadores'), reg = simular(app.cat, est, app.versao), temHip = Object.keys(hipoteses).length > 0;
  const hip = temHip ? simular(app.cat, est, app.versao, hipoteses) : null;
  const linhaEixo = e => `<tr><th scope="row"><a href="${app.link('indicadores', { eixo: e.eixo })}">Eixo ${e.eixo}</a> · ${esc(e.nome)}</th><td>${e.peso}%</td><td>${e.avaliados}/${e.aplicaveis}${e.nsa.length ? ` <small>(+${e.nsa.length} NSA)</small>` : ''}</td><td>${e.faltam ? `<a href="${app.link('indicadores', { eixo: e.eixo, lacuna: 'sem_nota' })}">${e.faltam}</a>` : '0'}</td><td>${e.media === null ? '—' : fmt2(Math.round(e.media * 100) / 100)}</td><td>${e.min === null ? '—' : fmt2(Math.round(e.min * 100) / 100) + ' a ' + fmt2(Math.round(e.max * 100) / 100)}</td></tr>`;
  return `<section class="painel"><h2>Simulação interna do Conceito Institucional ${termo('CI')}</h2>
    <p>Referência: ${esc(app.versao.titulo)}. ${app.store.cfg('meta').versaoInstrumentoConfirmada ? chip('✓ versão confirmada pelo PI', 'st-atende') : chip('? versão aplicável ao processo ainda não confirmada', 'st-a_verificar')}</p>
    <div class="tiles compacto">
      <div class="tile"><strong>${reg.ciContinuo !== null ? fmt2(reg.ciContinuo) : '—'}</strong><span>CI contínuo interno</span><small>${reg.ciContinuo !== null ? 'cobertura completa' : 'só é calculado com cobertura completa'}</small></div>
      <div class="tile"><strong>${reg.intervalo ? fmt2(reg.intervalo.conservador) + ' – ' + fmt2(reg.intervalo.otimista) : '—'}</strong><span>intervalo conservador–otimista</span><small>${reg.intervalo ? 'sem nota conta 1 no piso e 5 no teto' : reg.completo ? 'não se aplica' : 'indefinido'}</small></div>
      <div class="tile"><strong>${reg.cobertura.avaliados}/${reg.cobertura.aplicaveis}</strong><span>indicadores avaliados</span></div>
      <div class="tile"><strong>${app.store.cfg('meta').metaCI}</strong><span>meta de gestão (CI)</span></div>
    </div>
    <div class="rolagem" tabindex="0" role="group" aria-label="Tabela: role para os lados"><table class="tabela"><thead><tr><th>Eixo</th><th>Peso</th><th>Avaliados</th><th>Faltam</th><th>Média</th><th>Intervalo</th></tr></thead><tbody>${Object.values(reg.eixos).map(linhaEixo).join('')}</tbody></table></div>
    <details><summary>Memória de cálculo e premissas</summary><ul>${reg.memoria.map(m => `<li>${esc(m)}</li>`).join('')}</ul>
      <p class="nota">${esc(app.versao.premissaMediaEixo)}</p><p class="nota">${esc(reg.pendenciaFaixa || '')}</p>
      <p class="nota">Pendência, zero registros e ausência de evidência não são nota 1 nem NSA. NSA só sai do cálculo com fundamento da rubrica e validação. Tarefa concluída não gera pontos.</p></details>
    ${reg.efeitos.length ? `<details><summary>Ações com maior efeito potencial no CI</summary><ol>${reg.efeitos.slice(0, 8).map(f => `<li><button class="link" data-a="indicador" data-id="${esc(f.codigo)}">${esc(f.codigo)}</button> ${esc(f.titulo.slice(0, 80))} — até +${fmt2(f.ganhoMax)} ${f.semNota ? '(sem nota; ganho medido a partir do piso 1)' : `(nota atual ${f.nota})`}</li>`).join('')}</ol></details>` : ''}
    ${temHip ? `<div class="hipotese" role="note"><strong>CENÁRIO HIPOTÉTICO</strong> — não gravado; a avaliação registrada permanece intacta.<br>
      Notas supostas: ${Object.entries(hipoteses).sort((a, b) => ordNat(a[0], b[0])).map(([c, n]) => `${c} → ${n}`).join(' · ')}<br>
      Resultado: ${hip.ciContinuo !== null ? `CI contínuo <strong>${fmt2(hip.ciContinuo)}</strong>` : hip.intervalo ? `intervalo <strong>${fmt2(hip.intervalo.conservador)} – ${fmt2(hip.intervalo.otimista)}</strong>` : 'indefinido'}
      <button class="btn mini" data-a="limpar-hip">Descartar cenário</button></div>` : ''}
  </section>`;
}

export function render(app) {
  const s = app.store, f = app.params, est = new Map(s.lista('indicadores').map(e => [e.id, e]));
  const cart = s.lista('cartoes').filter(c => !c.arquivado), cob = coberturaEvidencias(app.cat, s.lista('indicadores'), s.lista('evidencias'));
  const lista = app.cat.filter(i => {
    const e = est.get(i.codigo);
    if (f.eixo && String(i.eixo) !== f.eixo) return false;
    if (f.resp && e.responsavel !== f.resp) return false;
    if (f.apl && e.aplicabilidade.status !== f.apl) return false;
    if (f.lacuna === 'sem_nota' && (Number.isInteger(e.nota) || nsaValido(e, i))) return false;
    if (f.lacuna === 'sem_evidencia' && !cob.sem.includes(i.codigo)) return false;
    if (f.lacuna === 'abaixo5' && !(Number.isInteger(e.nota) && e.nota < 5)) return false;
    return true;
  });
  const sel = (nome, opts, rot) => `<label>${rot} <select name="${nome}" data-ac="filtro">${opts.map(([v, l]) => `<option value="${v}"${(f[nome] || '') === String(v) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  const resp = [...new Set(s.lista('indicadores').map(e => e.responsavel))].map(id => [id, app.cargo(id)]);
  return `${painelSimulacao(app)}
  <section class="painel"><h2>Catálogo de indicadores <small>(${lista.length} de ${app.cat.length})</small></h2>
    <div class="filtros">${sel('eixo', [['', 'Todos os eixos'], ...Object.entries(app.versao.eixos).map(([k, v]) => [k, `Eixo ${k} · ${v}`])], 'Eixo')}
      ${sel('lacuna', [['', 'Todas'], ['sem_nota', 'Sem nota'], ['sem_evidencia', 'Sem evidência aceita'], ['abaixo5', 'Nota abaixo de 5']], 'Lacuna')}
      ${sel('apl', [['', 'Todas'], ['aplicavel', 'Aplicável'], ['a_confirmar', 'A confirmar'], ['nsa', 'NSA']], 'Aplicabilidade')}
      ${sel('resp', [['', 'Todos'], ...resp], 'Responsável')}
      <a class="btn mini" href="${app.link('admin', { sec: 'cobertura' })}">Relatório de cobertura</a></div>
    <p class="nota">${esc(NOTA_NIVEIS)}</p>
    <div class="rolagem" tabindex="0" role="group" aria-label="Tabela: role para os lados"><table class="tabela ind"><thead><tr><th>Código</th><th>Indicador</th><th>Aplicabilidade</th><th>Nota</th><th>Evidência aceita</th><th>Ações</th><th>Responsável</th></tr></thead><tbody>
    ${lista.map(i => { const e = est.get(i.codigo), ac = cart.filter(c => c.indicadores.includes(i.codigo)), a = APL[nsaValido(e, i) ? 'nsa' : e.aplicabilidade.status === 'nsa' ? 'a_confirmar' : e.aplicabilidade.status];
      return `<tr><th scope="row"><button class="link forte" data-a="indicador" data-id="${esc(i.codigo)}">${esc(i.codigo)}</button></th><td>${esc(i.titulo)}${i.conferir ? ' ' + chip('conferir redação', 'alerta') : ''}</td><td>${chip(a[0], a[1])}</td>
        <td>${nsaValido(e, i) ? 'NSA' : Number.isInteger(e.nota) ? `<strong>${e.nota}</strong>` : '<span class="mudo">sem nota</span>'}${hipoteses[i.codigo] ? ` <small>(hip. ${hipoteses[i.codigo]})</small>` : ''}</td>
        <td>${cob.sem.includes(i.codigo) ? '<span class="mudo">não</span>' : '✓'}</td><td><a href="${app.link('kanban', { ind: i.codigo })}">${ac.length}</a></td><td>${app.pessoa(e.responsavel)}</td></tr>`; }).join('')}
    </tbody></table></div></section>`;
}

export function abrirIndicador(app, cod) {
  const i = app.indicador(cod); if (!i) return;
  const s = app.store, e = s.get('indicadores', cod), p = app.perfil(), pode = podeAvaliar(p);
  const cart = s.lista('cartoes').filter(c => c.indicadores.includes(cod) && !c.arquivado);
  const evs = s.lista('evidencias').filter(x => (x.indicadores || []).includes(cod));
  const cursos = [...new Set(cart.flatMap(c => c.cursos))].map(id => s.get('cursos', id)).filter(Boolean);
  const nsa = nsaValido(e, i);
  const rec = recomendacaoIndicador(i, e, s.lista('evidencias'));
  const corpo = `
    <aside class="recomendacao" aria-label="Recomendação"><div><p class="rec-rotulo">Recomendação</p><p class="rec-texto">${esc(rec.texto)}</p><p class="rec-motivo">${esc(rec.motivo || '')}</p></div></aside>
    <p class="meta">Eixo ${i.eixo} · ${esc(app.versao.eixos[i.eixo])} · peso ${app.versao.pesos[i.eixo]}% · p. ${i.pagina} do instrumento · critério ${esc(i.tipo)} · versão ${esc(i.versao)}</p>
    ${i.condicao ? `<p class="destaque"><strong>Condição de aplicabilidade:</strong> ${esc(i.condicao)}</p>` : ''}
    ${i.obs ? `<p class="destaque"><strong>Atenção:</strong> ${esc(i.obs)}</p>` : ''}
    <div class="rolagem" tabindex="0" role="group" aria-label="Tabela: role para os lados"><table class="tabela niveis"><thead><tr><th>Nível</th><th>Síntese do critério (conferir com o PDF oficial)</th></tr></thead><tbody>
      ${[1, 2, 3, 4, 5].map(n => `<tr${e.nota === n ? ' class="atual"' : ''}><th scope="row">${n}${e.nota === n ? ' ◄' : ''}</th><td>${n >= 4 && !i.faixas ? '<em>Nível anterior mais:</em> ' : ''}${esc(i.niveis[n])}</td></tr>`).join('')}</tbody></table></div>
    <p><strong>Particularidade do nível 5:</strong> ${esc(i.particularidade5)}</p>
    <dl class="ficha">
      <dt>Aplicabilidade</dt><dd>${nsa ? `NSA — ${esc(e.aplicabilidade.fundamento)} (validado por ${app.pessoa(e.aplicabilidade.validadoPor)}, ${fmtData(e.aplicabilidade.validadoEm)})` : esc(APL[e.aplicabilidade.status === 'nsa' ? 'a_confirmar' : e.aplicabilidade.status][0]) + (e.aplicabilidade.fundamento ? ' — ' + esc(e.aplicabilidade.fundamento) : '')}</dd>
      <dt>Avaliação interna</dt><dd>${Number.isInteger(e.nota) ? `<strong>Nota ${e.nota}</strong> — ${esc(e.justificativa)} (${app.pessoa(e.avaliadoPor)}, ${fmtData(e.avaliadoEm)})` : 'Sem nota. (Não equivale a nota 1 nem a NSA.)'}</dd>
      <dt>Responsável</dt><dd>${app.pessoa(e.responsavel)}</dd><dt>Aprovador</dt><dd>${app.pessoa(e.aprovador)}</dd>
      <dt>Prova esperada</dt><dd>${esc(i.provaEsperada)}</dd>
      <dt>Prova existente</dt><dd>${evs.length ? evs.map(x => `<button class="link" data-a="evidencia" data-id="${esc(x.id)}">${esc(x.id)}</button> ${chipEv(x.situacao)}`).join(' · ') : 'Nenhuma evidência vinculada.'}${e.provaExistente ? '<br>' + esc(e.provaExistente) : ''}</dd>
      <dt>Lacuna</dt><dd>${esc(e.lacuna || '—')}</dd>
      <dt>Ações</dt><dd>${cart.map(c => `<button class="link" data-a="cartao" data-id="${esc(c.id)}">${esc(c.id)}</button> ${esc(ROTULO_FASE[c.fase])}`).join(' · ') || '<strong>Nenhuma ação cadastrada.</strong>'}</dd>
      <dt>Produto e aceite</dt><dd>${esc(i.produto)} — ${esc(i.aceite)}</dd>
      <dt>Cursos que contribuem</dt><dd>${cursos.map(c => `<a href="${app.link('cursos', { c: c.id })}">${esc(c.nome)}</a>`).join(' · ') || 'Nenhum curso vinculado por cartão.'} <a href="${app.link('cursos', { ind: cod })}">(filtrar cursos)</a></dd>
    </dl>
    <div class="f-acoes">${pode ? `<button class="btn primario" data-ai="avaliar">Atribuir nota</button><button class="btn" data-ai="aplic">Aplica-se à Integra?</button><button class="btn" data-ai="ficha">Lacuna e responsáveis</button>` : '<span class="nota">Nota e aplicabilidade são registradas por validadores e pelo gestor acadêmico/PI.</span>'}
      <label class="inline">Cenário hipotético: <select data-ai="hip"><option value="">—</option>${[1, 2, 3, 4, 5].map(n => `<option${hipoteses[cod] === n ? ' selected' : ''}>${n}</option>`).join('')}</select></label></div>
    <details><summary>Histórico (${s.historicoDe('indicadores', cod).length})</summary><ul class="hist">${s.historicoDe('indicadores', cod).map(h => `<li>${fmtQuando(h.quando)} · ${app.pessoa(h.quem)} · ${esc(h.acao)}${h.detalhe ? ' — ' + esc(h.detalhe) : ''}</li>`).join('') || '<li>Sem registros.</li>'}</ul></details>`;
  const dl = dialogo({ titulo: `${cod} · ${i.titulo}`, corpo, largo: true });
  const reabrir = () => { dl.fechar(); abrirIndicador(app, cod); };
  dl.el.addEventListener('change', ev => { if (ev.target.dataset.ai === 'hip') { const n = Number(ev.target.value); if (n) hipoteses[cod] = n; else delete hipoteses[cod]; app.pendenteRender = true; } });
  dl.el.addEventListener('click', ev => {
    const a = ev.target.dataset?.ai; if (!a || a === 'hip') return;
    if (a === 'avaliar') dialogoForm({ titulo: `${cod} · atribuir nota`, intro: 'Nota inteira de 1 a 5, por avaliador interno, com justificativa apoiada em evidência. Deixe "sem nota" enquanto não houver base.',
      campos: [{ n: 'nota', r: 'Nota', t: 'select', o: [['', 'sem nota'], ...[1, 2, 3, 4, 5].map(n => [n, String(n)])] }, { n: 'justificativa', r: 'Justificativa (evidências consideradas e critério do nível)', t: 'area', linhas: 4 }],
      valores: { nota: e.nota ?? '', justificativa: e.justificativa }, enviar: 'Registrar avaliação',
      async aoEnviar(v) {
        const nota = v.nota === '' ? null : Number(v.nota);
        if (nota !== null && v.justificativa.length < 15) throw new Error('A nota exige justificativa (mínimo de 15 caracteres).');
        await s.gravar([{ col: 'indicadores', rec: { ...s.get('indicadores', cod), nota, justificativa: v.justificativa, avaliadoPor: nota === null ? null : p.id, avaliadoEm: nota === null ? null : hojeISO() }, acao: 'avaliação interna', detalhe: `nota ${e.nota ?? 'sem nota'} → ${nota ?? 'sem nota'}: ${v.justificativa}` }]);
        reabrir();
      } });
    if (a === 'aplic') dialogoForm({ titulo: `${cod} · aplicabilidade`, intro: i.condicao ? `Rubrica: ${esc(i.condicao)}` : 'Este indicador não tem condição de NSA na rubrica: permanece aplicável.',
      campos: [{ n: 'status', r: 'Situação', t: 'select', o: i.condicao ? [['aplicavel', 'Aplicável'], ['a_confirmar', 'A confirmar'], ['nsa', 'Não se aplica (NSA)']] : [['aplicavel', 'Aplicável']] }, { n: 'fundamento', r: 'Fundamento (rubrica + página do PDI ou extrato e-MEC)', t: 'area' }],
      valores: e.aplicabilidade, enviar: 'Registrar e validar',
      async aoEnviar(v) {
        if (v.status === 'nsa' && v.fundamento.length < 15) throw new Error('NSA exige fundamento na rubrica do indicador.');
        await s.gravar([{ col: 'indicadores', rec: { ...s.get('indicadores', cod), aplicabilidade: { status: v.status, fundamento: v.fundamento, validadoPor: v.status === 'a_confirmar' ? null : p.id, validadoEm: v.status === 'a_confirmar' ? null : hojeISO() } }, acao: 'aplicabilidade', detalhe: `${e.aplicabilidade.status} → ${v.status}: ${v.fundamento}` }]);
        reabrir();
      } });
    if (a === 'ficha') dialogoForm({ titulo: `${cod} · lacuna e responsáveis`,
      campos: [{ n: 'responsavel', r: 'Responsável', t: 'select', o: app.opcoesPerfis() }, { n: 'aprovador', r: 'Aprovador', t: 'select', o: app.opcoesPerfis() }, { n: 'provaExistente', r: 'Prova existente (descrição)', t: 'area' }, { n: 'lacuna', r: 'Lacuna', t: 'area' }],
      valores: e, enviar: 'Gravar',
      async aoEnviar(v) { await s.gravar([{ col: 'indicadores', rec: { ...s.get('indicadores', cod), ...v }, acao: 'ficha do indicador', detalhe: v.lacuna }]); reabrir(); } });
  });
}

export const acoes = { 'limpar-hip': app => { hipoteses = {}; app.render(); } };
export { relatorioCobertura };
