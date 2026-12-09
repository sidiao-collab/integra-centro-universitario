// Modo de equipe: PostgreSQL/Supabase com autenticação por convite, autorização no servidor (RLS +
// função gravar_lote) e histórico protegido. Este módulo só usa a URL do projeto e a chave pública
// ("anon"/publishable). Nenhum segredo administrativo deve existir no front-end.
import { ErroConflito, COLECOES } from './store.js';

export class BackendSupabase {
  constructor(cfg) { this.modo = 'equipe'; this.cfg = cfg; this.sb = null; this.membro = null; }

  async conectar() {
    const { createClient } = await import(this.cfg.sdkUrl || './vendor/supabase-js-2.120.0.mjs');
    this.sb = createClient(this.cfg.supabaseUrl, this.cfg.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
    const { data } = await this.sb.auth.getSession();
    this.sessaoAuth = data.session;
    if (data.session) await this.conferirSenhaProvisoria();
    return !!data.session;
  }
  /** O servidor é quem sabe se a senha provisória ainda vale (o metadado da conta a própria pessoa edita). */
  async conferirSenhaProvisoria() {
    const { data } = await this.sb.rpc('senha_provisoria_pendente');
    this._provisoria = data === true;
  }
  /** Assistente de IA (função no servidor; a chave da IA nunca chega ao navegador). Devolve { texto, aviso } ou lança Error com a mensagem do servidor. */
  async assistente(acao, alvoId) {
    const { data } = await this.sb.auth.getSession();
    if (!data.session) throw new Error('Entre no sistema para usar o assistente.');
    let r;
    try {
      r = await fetch(`${this.cfg.supabaseUrl}/functions/v1/assistente`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + data.session.access_token, apikey: this.cfg.supabaseAnonKey }, body: JSON.stringify({ acao, alvoId }) });
    } catch { throw new Error('Sem conexão com o assistente. Tente de novo.'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.erro || 'O assistente não respondeu. Tente de novo.');
    return j;
  }
  /** Relê no Drive os documentos das evidências (função "previas", só administrador e gestão) e atualiza o texto da prévia. Devolve { lidas, atualizadas, iguais, falhas }. */
  async atualizarPrevias() {
    const { data } = await this.sb.auth.getSession();
    if (!data.session) throw new Error('Entre no sistema para atualizar.');
    let r;
    try { r = await fetch(`${this.cfg.supabaseUrl}/functions/v1/previas`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + data.session.access_token, apikey: this.cfg.supabaseAnonKey }, body: '{}' }); }
    catch { throw new Error('Sem conexão com o servidor. Tente de novo.'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.erro || 'Não foi possível atualizar pelo Drive. Tente de novo.');
    return j;
  }
  urlRetorno() { return this.cfg.urlRetorno || location.origin + location.pathname; }
  /** Login por e-mail e senha. Não há cadastro aberto: a conta é criada pelo administrador, com senha provisória. */
  async entrar(email, senha) {
    const { data, error } = await this.sb.auth.signInWithPassword({ email, password: senha });
    if (error) {
      const m = error.message || '';
      if (/invalid login credentials/i.test(m)) throw new Error('E-mail ou senha incorretos. Confira os dois; se esqueceu a senha, peça ao administrador uma nova senha provisória.');
      if (/email not confirmed/i.test(m)) throw new Error('Esta conta ainda não foi liberada. Avise o administrador.');
      if (/rate limit|too many/i.test(m)) throw new Error('Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.');
      console.warn('login:', m); throw new Error('Não foi possível entrar agora. Confira o e-mail e a senha e tente de novo; se continuar, avise o administrador.');
    }
    this.sessaoAuth = data.session;
    await this.conferirSenhaProvisoria();
  }
  /** Cadastro individual: a pessoa cria a própria conta. Sem convite válido, fica aguardando a aprovação do administrador. */
  async cadastrar({ nome, email, senha, cargo, codigo }) {
    const { data, error } = await this.sb.auth.signUp({ email, password: senha, options: { data: { nome } } });
    if (error) {
      const m = error.message || '';
      if (/already registered|already exists/i.test(m)) throw new Error('Este e-mail já tem conta. Use a aba "Entrar".');
      if (/signups? not allowed|disabled/i.test(m)) throw new Error('O cadastro está fechado no momento. Fale com o administrador.');
      if (/at least|weak|should be|password/i.test(m)) throw new Error('Senha fraca: use pelo menos 8 caracteres, com letras e números.');
      if (/rate limit|too many/i.test(m)) throw new Error('Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.');
      throw new Error('Não foi possível criar a conta: ' + m);
    }
    if (!data.session) throw new Error('Não foi possível concluir o cadastro com este e-mail. Se você já tem conta, use a aba "Entrar"; se não, fale com o administrador.');
    this.sessaoAuth = data.session;
    return this.pedirAcesso({ nome, cargo, codigo });
  }
  /** Registra o pedido de acesso (ou usa o convite). Retorna { estado: 'membro'|'aprovado'|'pendente', aviso? }. */
  async pedirAcesso({ nome = '', cargo = '', codigo = '' } = {}) {
    const chamar = cod => this.sb.rpc('solicitar_acesso', { p_projeto: this.cfg.projeto, p_nome: nome || this.sessaoAuth?.user?.user_metadata?.nome || '', p_cargo: cargo, p_codigo: cod || null });
    let { data, error } = await chamar(codigo);
    if (error && codigo) {
      const aviso = (error.message || '').replace(/^NEGADO:/, ''); ({ data, error } = await chamar(''));
      if (!error) return { estado: data, aviso };
    }
    if (error) throw new Error((error.message || 'Falha ao registrar o pedido de acesso.').replace(/^NEGADO:/, ''));
    return { estado: data };
  }
  async admin(fn, args = {}) {
    const { data, error } = await this.sb.rpc(fn, { p_projeto: this.cfg.projeto, ...args });
    if (error) throw new Error((error.message || 'Operação não concluída.').replace(/^NEGADO:/, ''));
    return data;
  }
  /** Primeiro acesso: a senha provisória precisa ser trocada por uma senha pessoal. */
  precisaDefinirSenha() { return !!this.sessaoAuth && (this._provisoria === true || this.sessaoAuth.user?.user_metadata?.senha_provisoria === true); }
  async definirSenha(nova) {
    const { data, error } = await this.sb.auth.updateUser({ password: nova, data: { senha_provisoria: false } });
    if (error) {
      const m = error.message || '';
      if (/different from the old/i.test(m)) throw new Error('A nova senha precisa ser diferente da senha provisória.');
      if (/at least|weak|should be/i.test(m)) throw new Error('Senha fraca: use pelo menos 8 caracteres, com letras e números.');
      throw new Error('Não foi possível gravar a senha: ' + m);
    }
    const { error: e2 } = await this.sb.rpc('senha_provisoria_concluir');
    if (e2) throw new Error((e2.message || 'Não foi possível concluir a troca de senha.').replace(/^NEGADO:/, ''));
    this._provisoria = false;
    if (data?.user && this.sessaoAuth) this.sessaoAuth.user = data.user;
  }
  async sair() { await this.sb.auth.signOut(); location.reload(); }

  async usuario() {
    if (!this.sessaoAuth) return null;
    const { data, error } = await this.sb.from('membros').select('perfil_id,papel,cursos,ativo').eq('projeto', this.cfg.projeto).eq('user_id', this.sessaoAuth.user.id).maybeSingle();
    if (error) throw new Error('Falha ao ler sua designação: ' + error.message);
    if (!data || !data.ativo) return { email: this.sessaoAuth.user.email, perfilId: null, semDesignacao: true };
    this.membro = data;
    return { email: this.sessaoAuth.user.email, perfilId: data.perfil_id, papel: data.papel, cursos: data.cursos };
  }

  async carregar() {
    const s = Object.fromEntries(COLECOES.map(c => [c, []]));
    for (let de = 0; ; de += 1000) {
      const { data, error } = await this.sb.from('registros').select('col,id,dados,versao').eq('projeto', this.cfg.projeto).range(de, de + 999);
      if (error) throw new Error('Falha ao carregar o projeto: ' + error.message);
      data.forEach(r => { if (s[r.col]) s[r.col].push({ ...r.dados, id: r.id, v: r.versao }); });
      if (data.length < 1000) break;
    }
    const { data: h, error: eh } = await this.sb.from('historico').select('seq,quando,perfil_id,col,alvo,acao,detalhe').eq('projeto', this.cfg.projeto).order('seq', { ascending: false }).limit(3000);
    if (eh) throw new Error('Falha ao carregar o histórico: ' + eh.message);
    s.historico = h.reverse().map(x => ({ id: 'h' + x.seq, quando: x.quando, quem: x.perfil_id, col: x.col, alvo: x.alvo, acao: x.acao, detalhe: x.detalhe }));
    return s;
  }

  /** Lote atômico no servidor: versões, autorização, gravação e histórico na mesma transação. */
  async gravar(ops, hist) {
    const p_ops = ops.map((o, i) => { const { v, ...dados } = o.dados; return { col: o.col, id: o.id, dados, v_esperada: o.vEsperada, acao: hist[i]?.acao || 'edição', detalhe: hist[i]?.detalhe || '' }; });
    const { error } = await this.sb.rpc('gravar_lote', { p_projeto: this.cfg.projeto, p_ops });
    if (!error) return;
    const m = /CONFLITO:([^:]+):(.+)$/.exec(error.message || '');
    if (m) {
      const { data } = await this.sb.from('registros').select('dados,versao').eq('projeto', this.cfg.projeto).eq('col', m[1]).eq('id', m[2]).maybeSingle();
      throw new ErroConflito(m[1], m[2], data ? { ...data.dados, id: m[2], v: data.versao } : null);
    }
    throw new Error((error.message || 'Falha ao gravar').replace(/^NEGADO:/, 'Não autorizado: '));
  }

  assinar(cb) {
    let t = null; const dispara = () => { clearTimeout(t); t = setTimeout(cb, 400); };
    this.sb.channel('projeto-' + this.cfg.projeto)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'registros', filter: `projeto=eq.${this.cfg.projeto}` }, dispara)
      .subscribe();
  }

  // Anexos restritos: bucket privado; a URL assinada é pedida no momento da leitura e o servidor
  // confere a autorização (política em storage.objects) a cada pedido.
  async enviarAnexo(evidenciaId, arquivo) {
    const caminho = `${this.cfg.projeto}/${evidenciaId}/${Date.now()}-${arquivo.name.replace(/[^\w.\-]+/g, '_')}`;
    const { error } = await this.sb.storage.from('evidencias').upload(caminho, arquivo, { upsert: false });
    if (error) throw new Error(/mime|type|size|exceed/i.test(error.message || '') ? 'Arquivo não aceito: use PDF, imagem, Word, Excel, PowerPoint, texto, CSV ou ZIP, com até 20 MB.' : 'Falha ao enviar o anexo: ' + error.message);
    return caminho;
  }
  async urlAnexo(caminho) {
    const { data, error } = await this.sb.storage.from('evidencias').createSignedUrl(caminho, 120);
    if (error) throw new Error('Acesso ao anexo não autorizado ou indisponível.');
    return data.signedUrl;
  }
  /** Bytes do anexo guardado (para calcular o selo). O acesso é conferido no servidor, como na visualização. */
  async bytesAnexo(caminho) {
    const r = await fetch(await this.urlAnexo(caminho), { referrerPolicy: 'no-referrer' });
    if (!r.ok) throw new Error('Não foi possível ler o anexo para selar.');
    return r.arrayBuffer();
  }
  /** Grava os selos (SHA-256) dos PDFs de uma evidência aceita. Devolve quantos selos novos entraram. */
  async selar(evidenciaId, selos) {
    const { data, error } = await this.sb.rpc('selar_evidencia', { p_projeto: this.cfg.projeto, p_evidencia: evidenciaId, p_selos: selos });
    if (error) throw new Error((error.message || 'Não foi possível selar.').replace(/^NEGADO:/, ''));
    return data;
  }
  async selosDe(evidenciaId) {
    const { data, error } = await this.sb.rpc('selos_da_evidencia', { p_projeto: this.cfg.projeto, p_evidencia: evidenciaId });
    return error ? [] : data || [];
  }
  async nomes() {
    const { data } = await this.sb.from('designacoes').select('perfil_id,nome,portaria').eq('projeto', this.cfg.projeto);
    return data || [];
  }
}
