// Núcleo da função "previas": lê no Drive os arquivos citados nas evidências e atualiza o texto de prévia.
// deps: { projeto, origens, supabaseDeUsuario(token), servico (cliente com chave de serviço), formatar(iso), drive { baixar(id) -> { bytes, modifiedTime } } }
import { textoDeDocx } from './docx.js';

export async function tratar(req, deps) {
  const origem = req.headers.get('origin') || '';
  const cors = { 'access-control-allow-origin': deps.origens.includes(origem) ? origem : deps.origens[0], 'access-control-allow-headers': 'authorization, content-type, apikey, x-client-info', 'access-control-allow-methods': 'POST, OPTIONS', vary: 'origin' };
  const resp = (status, corpo) => new Response(JSON.stringify(corpo), { status, headers: { ...cors, 'content-type': 'application/json; charset=utf-8' } });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return resp(405, { erro: 'Método não permitido.' });
  const token = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') || '')?.[1];
  if (!token) return resp(401, { erro: 'Entre no sistema para atualizar.' });
  const { data: u, error: eu } = await deps.supabaseDeUsuario(token).auth.getUser(token);
  if (eu || !u?.user) return resp(401, { erro: 'Sessão inválida. Entre de novo.' });
  const { data: m } = await deps.servico.from('membros').select('papel').eq('projeto', deps.projeto).eq('user_id', u.user.id).eq('ativo', true).maybeSingle();
  if (!m || !['admin', 'gestor'].includes(m.papel)) return resp(403, { erro: 'Só o administrador e a gestão atualizam pelo Drive.' });

  const { data: regs, error: er } = await deps.servico.from('registros').select('id,dados,versao').eq('projeto', deps.projeto).eq('col', 'evidencias');
  if (er) return resp(502, { erro: 'Não foi possível ler as evidências.' });
  const alvo = (regs || []).filter(r => /^[\w-]{10,}$/.test(String(r.dados?.driveId || '')));
  const res = { lidas: 0, atualizadas: [], iguais: 0, falhas: [] };
  const um = async r => {
    try {
      const { bytes, modifiedTime } = await deps.drive.baixar(r.dados.driveId), f = { modifiedTime }, texto = await textoDeDocx(bytes); res.lidas++;
      if (texto === r.dados.previaTexto) { res.iguais++; return; }
      const dados = { ...r.dados, previaTexto: texto, previaDe: 'Drive, arquivo modificado em ' + deps.formatar(f.modifiedTime) + ' · cópia na pasta do indicador', atualizadoEm: new Date().toISOString() };
      const { error } = await deps.servico.from('registros').update({ dados, versao: r.versao + 1 }).eq('projeto', deps.projeto).eq('col', 'evidencias').eq('id', r.id).eq('versao', r.versao);
      if (error) res.falhas.push({ id: r.id, motivo: 'Não foi possível gravar.' }); else res.atualizadas.push(r.id);
    } catch (e) { res.falhas.push({ id: r.id, motivo: e?.message === 'SemTexto' || e?.message === 'ArquivoInvalido' ? 'Não consegui ler o texto do arquivo.' : 'Falha ao ler o Drive.' }); }
  };
  for (let i = 0; i < alvo.length; i += 6) await Promise.all(alvo.slice(i, i + 6).map(um));
  return resp(200, res);
}
