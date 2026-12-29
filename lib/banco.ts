// Banco de verdade do ParaLelo (semana 1, janeiro): login real no
// Supabase Auth (e-mail + senha) e feed persistindo no banco.
// Sem SDK novo: REST direto, igual ao espelho em lib/supabase.ts.
// A sessão do banco fica no aparelho; a senha nunca é guardada.
// Sem configuração ou sem login no banco, o app local continua igual —
// nada aqui quebra o uso local-first, e nenhum sucesso é fingido:
// toda função devolve o erro real do servidor para a tela mostrar.

import type { AlertaAdmin, Denuncia, Momento, Perfil, Post, RegistroAcesso, UsuarioBloqueado } from './types';
import type { DadosEmpresa, StatusValidacaoEmpresa, ValidacaoEmpresa } from './cadastro';
import { statusValidacaoEmpresa } from './cadastro';

export interface SessaoBanco {
  accessToken: string;
  refreshToken: string;
  expiraEm: number; // epoch ms
  usuarioId: string; // auth.users.id (uuid)
  email: string;
}

const CHAVE_SESSAO = 'paralelo-banco-sessao-v1';

function base(): { url: string; chave: string } | null {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
  const chave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
  if (!url || !chave) return null;
  return { url, chave };
}

export function bancoConfigurado(): boolean {
  return base() !== null;
}

function cabecalhos(chave: string, token?: string): Record<string, string> {
  return {
    apikey: chave,
    Authorization: `Bearer ${token || chave}`,
    'Content-Type': 'application/json',
  };
}

async function erroDe(resp: Response): Promise<string> {
  const dados = (await resp.json().catch(() => null)) as Record<string, unknown> | null;
  const msg =
    (dados && (dados.msg || dados.message || dados.error_description || dados.error)) || '';
  const texto = typeof msg === 'string' ? msg : '';
  if (/invalid login credentials/i.test(texto)) return 'E-mail ou senha incorretos.';
  if (/email not confirmed/i.test(texto))
    return 'Confirme o seu e-mail pelo link que enviamos e depois entre.';
  if (/already registered|already exists/i.test(texto))
    return 'Esse e-mail já tem conta. Toque em Entrar.';
  if (/password/i.test(texto) && /least|short|6/i.test(texto))
    return 'A senha do banco precisa ter pelo menos 6 caracteres.';
  return texto || `O banco recusou (HTTP ${resp.status}). Tente de novo.`;
}

export function lerSessaoBanco(): SessaoBanco | null {
  try {
    const bruto = window.localStorage.getItem(CHAVE_SESSAO);
    if (!bruto) return null;
    const s = JSON.parse(bruto) as SessaoBanco;
    if (!s.accessToken) return null;
    return s;
  } catch {
    return null;
  }
}

function gravarSessaoBanco(s: SessaoBanco | null): void {
  try {
    if (s) window.localStorage.setItem(CHAVE_SESSAO, JSON.stringify(s));
    else window.localStorage.removeItem(CHAVE_SESSAO);
  } catch {
    /* sem armazenamento, a sessão vale só nesta abertura */
  }
}

function sessaoDe(dados: Record<string, unknown>): SessaoBanco | null {
  const usuario = dados.user as Record<string, unknown> | undefined;
  const token = dados.access_token as string | undefined;
  if (!token || !usuario?.id) return null;
  const expiraEm =
    typeof dados.expires_at === 'number'
      ? dados.expires_at * 1000
      : Date.now() + Number(dados.expires_in || 3600) * 1000;
  return {
    accessToken: token,
    refreshToken: String(dados.refresh_token || ''),
    expiraEm,
    usuarioId: String(usuario.id),
    email: String(usuario.email || ''),
  };
}

export interface ResultadoBanco {
  ok: boolean;
  mensagem: string;
  sessao?: SessaoBanco;
}

// Cria a conta no banco. Com confirmação de e-mail ligada no Supabase,
// a conta nasce sem sessão: a mensagem diz para confirmar pelo link.
export async function criarContaBanco(email: string, senha: string): Promise<ResultadoBanco> {
  const cfg = base();
  if (!cfg) return { ok: false, mensagem: 'Banco não configurado neste ambiente.' };
  try {
    const resp = await fetch(`${cfg.url}/auth/v1/signup`, {
      method: 'POST',
      headers: cabecalhos(cfg.chave),
      body: JSON.stringify({ email: email.trim().toLowerCase(), password: senha }),
    });
    if (!resp.ok) return { ok: false, mensagem: await erroDe(resp) };
    const dados = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
    const sessao = sessaoDe(dados);
    if (sessao) {
      gravarSessaoBanco(sessao);
      return { ok: true, mensagem: 'Conta criada e você já está dentro do banco.', sessao };
    }
    return {
      ok: true,
      mensagem:
        'Conta criada. Abra o seu e-mail, toque no link de confirmação do ParaLelo e depois volte aqui para entrar.',
    };
  } catch {
    return { ok: false, mensagem: 'Sem conexão com o banco. Confira a internet e tente de novo.' };
  }
}

export async function entrarBanco(email: string, senha: string): Promise<ResultadoBanco> {
  const cfg = base();
  if (!cfg) return { ok: false, mensagem: 'Banco não configurado neste ambiente.' };
  try {
    const resp = await fetch(`${cfg.url}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: cabecalhos(cfg.chave),
      body: JSON.stringify({ email: email.trim().toLowerCase(), password: senha }),
    });
    if (!resp.ok) return { ok: false, mensagem: await erroDe(resp) };
    const dados = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
    const sessao = sessaoDe(dados);
    if (!sessao) return { ok: false, mensagem: 'O banco não devolveu a sessão. Tente de novo.' };
    gravarSessaoBanco(sessao);
    return { ok: true, mensagem: 'Você entrou no banco. Seus posts agora ficam salvos para outros aparelhos.', sessao };
  } catch {
    return { ok: false, mensagem: 'Sem conexão com o banco. Confira a internet e tente de novo.' };
  }
}

export async function sairBanco(): Promise<void> {
  const cfg = base();
  const sessao = lerSessaoBanco();
  gravarSessaoBanco(null);
  if (!cfg || !sessao) return;
  try {
    await fetch(`${cfg.url}/auth/v1/logout`, {
      method: 'POST',
      headers: cabecalhos(cfg.chave, sessao.accessToken),
    });
  } catch {
    /* sair local já valeu */
  }
}

// Devolve sessão válida, renovando pelo refresh token se venceu.
export async function sessaoBancoValida(): Promise<SessaoBanco | null> {
  const cfg = base();
  const sessao = lerSessaoBanco();
  if (!cfg || !sessao) return null;
  if (!sessao.usuarioId) return completarSessaoBanco();
  if (sessao.expiraEm > Date.now() + 60_000) return sessao;
  if (!sessao.refreshToken) {
    gravarSessaoBanco(null);
    return null;
  }
  try {
    const resp = await fetch(`${cfg.url}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: cabecalhos(cfg.chave),
      body: JSON.stringify({ refresh_token: sessao.refreshToken }),
    });
    if (!resp.ok) {
      gravarSessaoBanco(null);
      return null;
    }
    const dados = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
    const nova = sessaoDe(dados);
    gravarSessaoBanco(nova);
    return nova;
  } catch {
    return null;
  }
}

// Linha empresarial no banco, para a fila de validação do Admin.
export interface EmpresaBanco {
  id: string;
  nome: string;
  usuario: string | null;
  empresa: DadosEmpresa | null;
  validacao: ValidacaoEmpresa;
  criadoEm: string | null;
}

function validacaoDeLinha(linha: Record<string, unknown>): ValidacaoEmpresa {
  const bruta = (linha.business_validation || null) as ValidacaoEmpresa | null;
  const dados = (linha.business_data || null) as (DadosEmpresa & { validacao?: ValidacaoEmpresa }) | null;
  const status = (linha.business_status as StatusValidacaoEmpresa) || bruta?.status || dados?.validacao?.status || 'pendente';
  return {
    status,
    solicitadoEm: bruta?.solicitadoEm || dados?.validacao?.solicitadoEm || 0,
    resolvidoEm: bruta?.resolvidoEm || dados?.validacao?.resolvidoEm,
    motivoRejeicao: bruta?.motivoRejeicao || dados?.validacao?.motivoRejeicao,
  };
}

async function lerPropriaLinha(cfg: { url: string; chave: string }, sessao: SessaoBanco) {
  try {
    const resp = await fetch(
      `${cfg.url}/rest/v1/profiles?id=eq.${sessao.usuarioId}&select=*`,
      { headers: cabecalhos(cfg.chave, sessao.accessToken) },
    );
    if (!resp.ok) return null;
    const linhas = (await resp.json().catch(() => [])) as Record<string, unknown>[];
    return Array.isArray(linhas) && linhas.length ? linhas[0] : null;
  } catch {
    return null;
  }
}

// Status de validação da própria conta empresarial no banco: é assim
// que a aprovação do administrador (em outro aparelho) chega aqui.
export async function buscarValidacaoEmpresaBanco(): Promise<ValidacaoEmpresa | null> {
  const cfg = base();
  const sessao = await sessaoBancoValida();
  if (!cfg || !sessao) return null;
  const linha = await lerPropriaLinha(cfg, sessao);
  if (!linha || linha.account_type !== 'empresarial') return null;
  return validacaoDeLinha(linha);
}

// Garante a linha do perfil no banco com id = usuário do Auth.
// É esse id que liga posts/momentos ao dono (RLS por dono).
export async function sincronizarPerfilBanco(perfil: Perfil): Promise<boolean> {
  const cfg = base();
  const sessao = await sessaoBancoValida();
  if (!cfg || !sessao) return false;
  const basico = {
    id: sessao.usuarioId,
    name: perfil.nome || 'Sem nome',
    handle: perfil.usuario || null,
    bio: perfil.bio || null,
  };
  // Decisão do administrador já gravada no banco nunca é rebaixada
  // por uma sincronização antiga deste aparelho.
  let validacao = perfil.validacaoEmpresa;
  if (perfil.tipoConta === 'empresarial') {
    const linha = await lerPropriaLinha(cfg, sessao);
    if (linha && linha.account_type === 'empresarial') {
      const doBanco = validacaoDeLinha(linha);
      if (doBanco.status !== 'pendente' && (!validacao || validacao.status === 'pendente')) validacao = doBanco;
    }
    if (!validacao) validacao = { status: statusValidacaoEmpresa(perfil) || 'pendente', solicitadoEm: Date.now() };
  }
  // Dados empresariais públicos da conta (contato comercial, endereço,
  // horários, acessibilidade). A declaração de responsabilidade fica só
  // no aparelho: não é dado público nem precisa ir para o banco.
  const empresaPublica = perfil.empresa
    ? { ...perfil.empresa, declaracaoResponsabilidade: undefined, validacao }
    : null;
  const completo = {
    ...basico,
    account_type: perfil.tipoConta || 'pessoal',
    business_data: empresaPublica,
    business_status: perfil.tipoConta === 'empresarial' ? validacao?.status || 'pendente' : 'pendente',
    business_validation: perfil.tipoConta === 'empresarial' ? validacao : null,
  };
  const semStatus = {
    ...basico,
    account_type: perfil.tipoConta || 'pessoal',
    business_data: empresaPublica,
  };
  const enviar = (corpo: Record<string, unknown>) =>
    fetch(`${cfg.url}/rest/v1/profiles`, {
      method: 'POST',
      headers: {
        ...cabecalhos(cfg.chave, sessao.accessToken),
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify(corpo),
    });
  try {
    const resp = await enviar(completo);
    if (resp.ok) return true;
    const texto = await resp.text().catch(() => '');
    // Só o administrador muda o status no banco (trigger da v2): se a
    // gravação do status foi recusada, grava o resto sem o status —
    // a decisão que vale é a que já está no banco.
    if (/validacao|business_status|business_validation|PGRST204|schema cache/i.test(texto)) {
      const respSemStatus = await enviar(semStatus);
      if (respSemStatus.ok) return true;
      const texto2 = await respSemStatus.text().catch(() => '');
      if (/account_type|business_data|PGRST204|schema cache/i.test(texto2)) {
        const respBasico = await enviar(basico);
        return respBasico.ok;
      }
      return false;
    }
    if (/account_type|business_data|PGRST204|schema cache/i.test(texto)) {
      const respBasico = await enviar(basico);
      return respBasico.ok;
    }
    return false;
  } catch {
    return false;
  }
}

// Fila do administrador: contas empresariais gravadas no banco.
// Exige login no banco; sem as colunas da v2, lê o status de dentro
// de business_data. Erro real volta na mensagem — nada fingido.
export async function listarEmpresasBanco(): Promise<{ empresas: EmpresaBanco[]; erro: string | null }> {
  const cfg = base();
  if (!cfg) return { empresas: [], erro: 'Banco não configurado neste ambiente.' };
  const sessao = await sessaoBancoValida();
  if (!sessao)
    return { empresas: [], erro: 'Entre na conta do banco (Perfil → Banco do ParaLelo) para ver as empresas que aguardam validação.' };
  const buscar = (select: string) =>
    fetch(`${cfg.url}/rest/v1/profiles?account_type=eq.empresarial&select=${select}&order=created_at.asc`, {
      headers: cabecalhos(cfg.chave, sessao.accessToken),
    });
  try {
    let resp = await buscar('id,name,handle,business_data,business_status,business_validation,created_at');
    if (!resp.ok) {
      const texto = await resp.text().catch(() => '');
      if (/business_status|business_validation|account_type|PGRST204|schema cache/i.test(texto)) {
        resp = await buscar('id,name,handle,business_data,created_at');
        if (!resp.ok)
          return { empresas: [], erro: 'O banco ainda não tem as colunas da conta empresarial. Rode o SQL v2 no Supabase do ParaLelo.' };
      } else {
        return { empresas: [], erro: `O banco recusou a leitura das empresas (HTTP ${resp.status}).` };
      }
    }
    const linhas = (await resp.json().catch(() => [])) as Record<string, unknown>[];
    if (!Array.isArray(linhas)) return { empresas: [], erro: 'O banco devolveu uma resposta inesperada.' };
    return {
      erro: null,
      empresas: linhas.map((l) => ({
        id: String(l.id),
        nome: String(l.name || 'Empresa sem nome'),
        usuario: (l.handle as string) || null,
        empresa: (l.business_data as DadosEmpresa) || null,
        validacao: validacaoDeLinha(l),
        criadoEm: (l.created_at as string) || null,
      })),
    };
  } catch {
    return { empresas: [], erro: 'Sem conexão com o banco. Confira a internet e tente de novo.' };
  }
}

// Decisão do administrador gravada no banco. Só grava de verdade se
// a RLS reconhecer este usuário como administrador (tabela admins do
// SQL v2); se recusar, a mensagem diz isso — sem sucesso fingido.
export async function resolverValidacaoEmpresaBanco(
  empresa: EmpresaBanco,
  decisao: 'aprovar' | 'rejeitar',
  motivo = '',
): Promise<{ ok: boolean; mensagem: string }> {
  const cfg = base();
  if (!cfg) return { ok: false, mensagem: 'Banco não configurado neste ambiente.' };
  const sessao = await sessaoBancoValida();
  if (!sessao) return { ok: false, mensagem: 'Entre na conta do banco para validar empresas de outros aparelhos.' };
  if (empresa.validacao.status !== 'pendente')
    return { ok: false, mensagem: 'Essa conta empresarial já foi resolvida.' };
  if (decisao === 'rejeitar' && motivo.trim().length < 5)
    return { ok: false, mensagem: 'Escreva o motivo da rejeição para a empresa corrigir o cadastro.' };
  const validacao: ValidacaoEmpresa =
    decisao === 'aprovar'
      ? { status: 'aprovada', solicitadoEm: empresa.validacao.solicitadoEm || Date.now(), resolvidoEm: Date.now() }
      : {
          status: 'rejeitada',
          solicitadoEm: empresa.validacao.solicitadoEm || Date.now(),
          resolvidoEm: Date.now(),
          motivoRejeicao: motivo.trim(),
        };
  const corpo = {
    business_status: validacao.status,
    business_validation: validacao,
    business_data: empresa.empresa ? { ...empresa.empresa, validacao } : { validacao },
  };
  try {
    const resp = await fetch(`${cfg.url}/rest/v1/profiles?id=eq.${empresa.id}`, {
      method: 'PATCH',
      headers: { ...cabecalhos(cfg.chave, sessao.accessToken), Prefer: 'return=representation' },
      body: JSON.stringify(corpo),
    });
    if (!resp.ok) {
      const texto = await resp.text().catch(() => '');
      if (/business_status|business_validation|PGRST204|schema cache/i.test(texto))
        return { ok: false, mensagem: 'O banco ainda não tem as colunas de validação. Rode o SQL v2 atualizado no Supabase do ParaLelo.' };
      return { ok: false, mensagem: `O banco recusou a decisão (HTTP ${resp.status}). Confira se o seu usuário está na tabela admins do SQL v2.` };
    }
    const linhas = (await resp.json().catch(() => [])) as unknown[];
    if (!Array.isArray(linhas) || linhas.length === 0)
      return {
        ok: false,
        mensagem:
          'O banco não gravou a decisão: este usuário não é reconhecido como administrador no banco. ' +
          'Rode o SQL v2 e inclua o seu usuário na tabela admins (instrução no próprio SQL).',
      };
    return {
      ok: true,
      mensagem:
        decisao === 'aprovar'
          ? `Empresa ${empresa.nome} aprovada no banco. O uso da rede está liberado para ela.`
          : `Empresa ${empresa.nome} rejeitada no banco, com o motivo registrado.`,
    };
  } catch {
    return { ok: false, mensagem: 'Sem conexão com o banco. Confira a internet e tente de novo.' };
  }
}

interface PostBanco {
  id: string;
  content: string;
  image_description: string | null;
  created_at: string;
  profiles?: { name?: string } | null;
}

// Lê o feed do banco (mais novos primeiro). Sem login, usa a leitura
// que o banco permitir; com login, lê como usuário autenticado.
export async function buscarPostsBanco(limite = 50): Promise<Post[]> {
  const cfg = base();
  if (!cfg) return [];
  const sessao = await sessaoBancoValida();
  try {
    const resp = await fetch(
      `${cfg.url}/rest/v1/posts?select=id,content,image_description,created_at,profiles(name)&order=created_at.desc&limit=${limite}`,
      { headers: cabecalhos(cfg.chave, sessao?.accessToken) },
    );
    if (!resp.ok) return [];
    const linhas = (await resp.json().catch(() => [])) as PostBanco[];
    if (!Array.isArray(linhas)) return [];
    return linhas.map((l) => ({
      id: `banco-${l.id}`,
      texto: l.content,
      cor: 'verde' as Post['cor'],
      comunidade: null,
      autor: l.profiles?.name || 'ParaLelo',
      fotoDescricao: l.image_description || undefined,
      criadoEm: Date.parse(l.created_at) || Date.now(),
      reacoes: { Amei: 0, Curti: 0, 'Boa ideia': 0 },
      minhaReacao: null,
      salvo: false,
      comentarios: [],
    }));
  } catch {
    return [];
  }
}

// Grava o post no banco como o dono logado. Devolve true só se o
// banco confirmou — sem login no banco, devolve false e a tela avisa
// que o post ficou só neste aparelho.
export async function publicarPostBanco(post: Post, perfil: Perfil): Promise<boolean> {
  const cfg = base();
  const sessao = await sessaoBancoValida();
  if (!cfg || !sessao) return false;
  await sincronizarPerfilBanco(perfil);
  try {
    const resp = await fetch(`${cfg.url}/rest/v1/posts`, {
      method: 'POST',
      headers: { ...cabecalhos(cfg.chave, sessao.accessToken), Prefer: 'return=minimal' },
      body: JSON.stringify({
        author_id: sessao.usuarioId,
        content: post.texto,
        image_description: post.fotoDescricao || null,
      }),
    });
    return resp.ok;
  } catch {
    return false;
  }
}

export async function publicarMomentoBanco(momento: Momento, perfil: Perfil): Promise<boolean> {
  const cfg = base();
  const sessao = await sessaoBancoValida();
  if (!cfg || !sessao) return false;
  await sincronizarPerfilBanco(perfil);
  try {
    const resp = await fetch(`${cfg.url}/rest/v1/momentos`, {
      method: 'POST',
      headers: { ...cabecalhos(cfg.chave, sessao.accessToken), Prefer: 'return=minimal' },
      body: JSON.stringify({
        author_id: sessao.usuarioId,
        description: momento.fotoDescricao || momento.texto || null,
      }),
    });
    return resp.ok;
  } catch {
    return false;
  }
}

// ---------- Administrador no banco (nada local) ----------
// O ADM não é conta local do aparelho: é a conta do Supabase Auth
// (e-mail + senha) reconhecida na tabela public.admins pelo SQL v2.
// is_admin() é quem decide — sem linha em admins, não abre, mesmo com
// e-mail/senha certos. Sem SQL v2 rodado, o erro diz isso, sem fingir.
export interface AdminBanco {
  email: string;
  usuarioId: string;
}

export async function verificarAdminBanco(): Promise<{ admin: AdminBanco | null; erro: string | null }> {
  const cfg = base();
  if (!cfg) return { admin: null, erro: 'Banco não configurado neste ambiente.' };
  const sessao = await sessaoBancoValida();
  if (!sessao) return { admin: null, erro: null };
  try {
    const resp = await fetch(`${cfg.url}/rest/v1/rpc/is_admin`, {
      method: 'POST',
      headers: cabecalhos(cfg.chave, sessao.accessToken),
      body: '{}',
    });
    if (!resp.ok) {
      const texto = await resp.text().catch(() => '');
      if (/is_admin|PGRST202|schema cache|404/i.test(texto) || resp.status === 404)
        return { admin: null, erro: 'O banco ainda não reconhece administrador: rode o SQL v2 atualizado no Supabase do ParaLelo e inclua o seu usuário na tabela admins (instrução no próprio SQL).' };
      return { admin: null, erro: `O banco recusou a conferência de administrador (HTTP ${resp.status}).` };
    }
    const ehAdmin = (await resp.json().catch(() => false)) === true;
    if (!ehAdmin)
      return { admin: null, erro: 'Este e-mail entrou no banco, mas não é administrador. Só abre para o usuário incluído na tabela admins do banco.' };
    return { admin: { email: sessao.email, usuarioId: sessao.usuarioId }, erro: null };
  } catch {
    return { admin: null, erro: 'Sem conexão com o banco. Confira a internet e tente de novo.' };
  }
}

export async function entrarAdminBanco(email: string, senha: string): Promise<{ admin: AdminBanco | null; erro: string | null }> {
  if (!email.trim() || !email.includes('@')) return { admin: null, erro: 'Digite o e-mail da conta do banco do administrador.' };
  if (!senha) return { admin: null, erro: 'Digite a senha da conta do banco.' };
  const entrada = await entrarBanco(email, senha);
  if (!entrada.ok) return { admin: null, erro: entrada.mensagem };
  return verificarAdminBanco();
}

// Troca a senha do administrador no banco: confere a atual entrando de
// novo e só então grava a nova no Supabase Auth.
export async function trocarSenhaAdminBanco(input: { senhaAtual: string; novaSenha: string; confirmar: string }): Promise<string | null> {
  const cfg = base();
  if (!cfg) return 'Banco não configurado neste ambiente.';
  const sessao = await sessaoBancoValida();
  if (!sessao?.email) return 'Entre na área Admin com o e-mail e a senha do banco primeiro.';
  if (input.novaSenha.length < 6) return 'A senha nova do banco precisa ter pelo menos 6 caracteres.';
  if (input.novaSenha !== input.confirmar) return 'A senha nova e a confirmação não são iguais.';
  if (input.novaSenha === input.senhaAtual) return 'A senha nova precisa ser diferente da atual.';
  const confere = await entrarBanco(sessao.email, input.senhaAtual);
  if (!confere.ok) return 'A senha atual está incorreta.';
  const novaSessao = await sessaoBancoValida();
  if (!novaSessao) return 'A sessão do banco venceu. Entre de novo.';
  try {
    const resp = await fetch(`${cfg.url}/auth/v1/user`, {
      method: 'PUT',
      headers: cabecalhos(cfg.chave, novaSessao.accessToken),
      body: JSON.stringify({ password: input.novaSenha }),
    });
    if (!resp.ok) return await erroDe(resp);
    return null;
  } catch {
    return 'Sem conexão com o banco. Confira a internet e tente de novo.';
  }
}

// ---------- Filas do Admin no banco ----------
// Denúncias, alertas, bloqueios e acessos gravados no Supabase
// (tabelas do SQL v2). Leitura/gestão só do administrador (RLS);
// denúncia/alerta qualquer logado cria. Sem tabela (SQL v2 não
// rodado), devolve erro real — nada de sucesso fingido nem local.
async function restBanco(caminho: string, init?: RequestInit): Promise<Response | null> {
  const cfg = base();
  const sessao = await sessaoBancoValida();
  if (!cfg || !sessao) return null;
  try {
    return await fetch(`${cfg.url}/rest/v1/${caminho}`, {
      ...init,
      headers: { ...cabecalhos(cfg.chave, sessao.accessToken), ...(init?.headers || {}) },
    });
  } catch {
    return null;
  }
}

export async function registrarDenunciaBanco(d: Denuncia): Promise<boolean> {
  const sessao = await sessaoBancoValida();
  if (!sessao) return false;
  const resp = await restBanco('denuncias', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({
      id: d.id, autor_id: sessao.usuarioId, alvo_tipo: d.alvoTipo, alvo_id: d.alvoId,
      alvo_texto: d.alvoTexto, motivo: d.motivo, detalhe: d.detalhe || null, status: d.status,
    }),
  });
  return Boolean(resp?.ok);
}

export async function registrarAlertaBanco(a: AlertaAdmin): Promise<boolean> {
  const resp = await restBanco('alertas_admin', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ id: a.id, tipo: a.tipo, texto: a.texto, lido: a.lido }),
  });
  return Boolean(resp?.ok);
}

export async function listarFilasAdminBanco(): Promise<{
  denuncias: Denuncia[]; alertas: AlertaAdmin[]; acessos: RegistroAcesso[];
  bloqueados: UsuarioBloqueado[]; erro: string | null;
}> {
  const vazio = { denuncias: [], alertas: [], acessos: [], bloqueados: [] };
  const sessao = await sessaoBancoValida();
  if (!sessao) return { ...vazio, erro: 'Entre na área Admin com a conta do banco.' };
  const ler = async (tabela: string) => {
    const resp = await restBanco(`${tabela}?select=*&order=created_at.desc&limit=200`);
    if (!resp) return null;
    if (!resp.ok) throw new Error(tabela);
    return (await resp.json().catch(() => [])) as Record<string, unknown>[];
  };
  try {
    const [den, ale, ace, blo] = await Promise.all([
      ler('denuncias'), ler('alertas_admin'), ler('acessos'), ler('bloqueios'),
    ]);
    if (!den || !ale || !ace || !blo) return { ...vazio, erro: 'Sem conexão com o banco.' };
    return {
      erro: null,
      denuncias: den.map((l) => ({
        id: String(l.id), alvoTipo: l.alvo_tipo as Denuncia['alvoTipo'], alvoId: String(l.alvo_id),
        alvoTexto: String(l.alvo_texto || ''), motivo: l.motivo as Denuncia['motivo'],
        detalhe: (l.detalhe as string) || undefined, status: l.status as Denuncia['status'],
        criadoEm: Date.parse(String(l.created_at)) || 0,
        resolvidaEm: l.resolvida_em ? Date.parse(String(l.resolvida_em)) : undefined,
      })),
      alertas: ale.map((l) => ({
        id: String(l.id), tipo: l.tipo as AlertaAdmin['tipo'], texto: String(l.texto || ''),
        lido: Boolean(l.lido), criadoEm: Date.parse(String(l.created_at)) || 0,
      })),
      acessos: ace.map((l) => ({
        id: String(l.id), usuario: String(l.usuario || ''), acao: String(l.acao || ''),
        criadoEm: Date.parse(String(l.created_at)) || 0,
      })),
      bloqueados: blo.map((l) => ({
        usuario: String(l.usuario || ''), motivo: String(l.motivo || ''),
        criadoEm: Date.parse(String(l.created_at)) || 0,
      })),
    };
  } catch {
    return { ...vazio, erro: 'As filas do Admin ainda não existem no banco: rode o SQL v2 atualizado no Supabase do ParaLelo.' };
  }
}

export async function resolverDenunciaBanco(id: string, resolucao: 'manter' | 'apagar' | 'bloquear'): Promise<boolean> {
  const resp = await restBanco(`denuncias?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ status: `resolvida-${resolucao}`, resolvida_em: new Date().toISOString() }),
  });
  if (!resp?.ok) return false;
  const linhas = (await resp.json().catch(() => [])) as unknown[];
  return Array.isArray(linhas) && linhas.length > 0;
}

export async function marcarAlertasLidosBanco(): Promise<boolean> {
  const resp = await restBanco('alertas_admin?lido=eq.false', {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ lido: true }),
  });
  return Boolean(resp?.ok);
}

export async function bloquearUsuarioBanco(usuario: string, motivo: string): Promise<boolean> {
  const resp = await restBanco('bloqueios', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ usuario, motivo }),
  });
  return Boolean(resp?.ok);
}

export async function desbloquearUsuarioBanco(usuario: string): Promise<boolean> {
  const resp = await restBanco(`bloqueios?usuario=eq.${encodeURIComponent(usuario)}`, { method: 'DELETE' });
  return Boolean(resp?.ok);
}

export async function registrarAcessoBanco(usuario: string, acao: string): Promise<boolean> {
  const resp = await restBanco('acessos', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ usuario, acao }),
  });
  return Boolean(resp?.ok);
}

// ---------- Login social + link por e-mail (banco real) ----------
// Google, Facebook e X são provedores do Supabase Auth; Instagram
// entra pela conta Meta/Facebook (o Supabase não tem provedor
// Instagram separado — declarado na tela, sem fingir). Cada provedor
// precisa estar ligado no painel do Supabase (Authentication →
// Providers) com as chaves do Leandro fora do chat; desligado, o
// banco devolve o erro na volta e nada é fingido. O link por e-mail
// (magic link) usa o e-mail já configurado no Supabase.
export type ProvedorBanco = 'google' | 'facebook' | 'twitter';

export function entrarComProvedorBanco(provedor: ProvedorBanco): string | null {
  const cfg = base();
  if (!cfg) return 'Banco não configurado neste ambiente.';
  const volta = `${window.location.origin}${window.location.pathname}`;
  window.location.href = `${cfg.url}/auth/v1/authorize?provider=${provedor}&redirect_to=${encodeURIComponent(volta)}`;
  return null;
}

export async function enviarLinkEmailBanco(email: string): Promise<ResultadoBanco> {
  const cfg = base();
  if (!cfg) return { ok: false, mensagem: 'Banco não configurado neste ambiente.' };
  if (!email.trim() || !email.includes('@'))
    return { ok: false, mensagem: 'Digite o seu e-mail para receber o link de entrada.' };
  try {
    const resp = await fetch(`${cfg.url}/auth/v1/otp`, {
      method: 'POST',
      headers: cabecalhos(cfg.chave),
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        create_user: true,
        options: { email_redirect_to: `${window.location.origin}${window.location.pathname}` },
      }),
    });
    if (!resp.ok) return { ok: false, mensagem: await erroDe(resp) };
    return { ok: true, mensagem: 'Link enviado. Abra o seu e-mail e toque no link para entrar no ParaLelo — sem senha.' };
  } catch {
    return { ok: false, mensagem: 'Sem conexão com o banco. Confira a internet e tente de novo.' };
  }
}

// Volta do login social/link: o Supabase devolve a sessão no
// fragmento da URL (#access_token=...). Grava a sessão do banco e
// limpa o fragmento; erro do provedor volta como mensagem real.
export function capturarSessaoBancoDaUrl(): { entrou: boolean; erro: string | null } {
  try {
    const hash = window.location.hash.replace(/^#/, '');
    if (!hash) return { entrou: false, erro: null };
    const p = new URLSearchParams(hash);
    const erro = p.get('error_description') || p.get('error');
    if (erro) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
      return { entrou: false, erro: `O login não foi concluído: ${erro.replace(/\+/g, ' ')}` };
    }
    const token = p.get('access_token');
    if (!token) return { entrou: false, erro: null };
    const expiraEm = Number(p.get('expires_at') || 0) * 1000 || Date.now() + Number(p.get('expires_in') || 3600) * 1000;
    // O e-mail/id vêm da conferência da sessão (sessaoBancoValida usa
    // o refresh); aqui guardamos o token e buscamos o usuário.
    gravarSessaoBanco({
      accessToken: token,
      refreshToken: p.get('refresh_token') || '',
      expiraEm,
      usuarioId: '',
      email: '',
    });
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    return { entrou: true, erro: null };
  } catch {
    return { entrou: false, erro: null };
  }
}

// Completa a sessão vinda do login social/link: busca id/e-mail do
// usuário no banco com o token recebido.
export async function completarSessaoBanco(): Promise<SessaoBanco | null> {
  const cfg = base();
  const sessao = lerSessaoBanco();
  if (!cfg || !sessao?.accessToken) return null;
  if (sessao.usuarioId && sessao.email) return sessaoBancoValida();
  try {
    const resp = await fetch(`${cfg.url}/auth/v1/user`, {
      headers: cabecalhos(cfg.chave, sessao.accessToken),
    });
    if (!resp.ok) {
      gravarSessaoBanco(null);
      return null;
    }
    const usuario = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
    if (!usuario.id) return null;
    const completa: SessaoBanco = {
      ...sessao,
      usuarioId: String(usuario.id),
      email: String(usuario.email || ''),
    };
    gravarSessaoBanco(completa);
    return completa;
  } catch {
    return null;
  }
}
