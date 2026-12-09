// Núcleo da função "drive", testável sem rede. deps: { segredo, configurado (boolean), db, drive }
//   db: { pendentes(), planejar(id), arquivoConcluir(id, driveId, nome, erro), filaConcluir(id, ok, erro) }
//   drive: { pasta(indicador) -> id da pasta, copiar({ caminho, nome, pasta }) -> id do arquivo no Drive }
// Só evidência ACEITA e não sigilosa chega aqui (o banco decide em drive_planejar). Erros: só nome e status, nunca conteúdo.
import { nomePadrao } from './nome.js';

const igual = (a, b) => { if (!a || !b) return false; let r = a.length ^ b.length; const n = Math.max(a.length, b.length); for (let i = 0; i < n; i++) r |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0); return r === 0; };
const resp = (status, corpo) => new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });
const rotulo = e => `${e?.name || 'Erro'} ${e?.status || ''}`.trim();
const MAX_FALHAS = 5;

export async function executar(req, deps) {
  if (req.method !== 'POST') return resp(405, { erro: 'Método não permitido.' });
  if (!deps.segredo || !deps.configurado) return resp(503, { erro: 'Cópia para o Drive ainda não ativada.' });
  if (!igual(req.headers.get('x-cron-segredo') || '', deps.segredo)) return resp(401, { erro: 'Não autorizado.' });
  let pedidos;
  try { pedidos = await deps.db.pendentes(); }
  catch (e) { console.error('drive: falha ao ler a fila', e?.name, e?.code); return resp(500, { erro: 'Falha ao ler a fila.' }); }
  const saida = { pedidos: pedidos.length, copiados: 0, ignorados: 0, falhas: 0 };
  for (const p of pedidos) {
    if (saida.falhas >= MAX_FALHAS) break;          // Drive recusando tudo: para em vez de insistir
    let plano;
    try { plano = await deps.db.planejar(p.id); }
    catch (e) { console.error('drive: falha ao planejar', e?.name, e?.code); saida.falhas++; await deps.db.filaConcluir(p.id, false, rotulo(e)).catch(() => {}); continue; }
    if (plano.motivo) { saida.ignorados++; await deps.db.filaConcluir(p.id, true, plano.motivo).catch(() => {}); continue; }
    let falhou = null;
    for (const it of plano.itens) {
      const nome = nomePadrao(it);
      try {
        const pasta = await deps.drive.pasta(it.indicador);
        const id = await deps.drive.copiar({ caminho: it.caminho, nome, pasta });
        await deps.db.arquivoConcluir(it.arq, id, nome, null);
        saida.copiados++;
      } catch (e) {
        console.error('drive: falha ao copiar', e?.name, e?.status);
        falhou = rotulo(e); saida.falhas++;
        await deps.db.arquivoConcluir(it.arq, null, null, falhou).catch(() => {});
      }
    }
    await deps.db.filaConcluir(p.id, !falhou, falhou).catch(() => {});
  }
  return resp(200, saida);
}
