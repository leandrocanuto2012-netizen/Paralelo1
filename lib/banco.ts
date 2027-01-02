// Banco de verdade do ParaLelo (semana 1, janeiro): login real no
// Supabase Auth (e-mail + senha) e feed persistindo no ParaLelo.
// Sem SDK novo: REST direto, igual ao espelho em lib/supabase.ts.
// A sessão da conta fica no aparelho; a senha nunca é guardada.
// Sem configuração ou sem login no ParaLelo, o app local continua igual —
// nada aqui quebra o uso local-first, e nenhum sucesso é fingido:
// toda função devolve o erro real do ParaLelo para a tela mostrar.

import type { AlertaAdmin, Denuncia, Momento, Perfil, Post, RegistroAcesso, Topico, UsuarioBloqueado } from './types';
import type { DadosEmpresa, StatusValidacaoEmpresa, ValidacaoEmpresa } from './cadastro';
import { statusValidacaoEmpresa } from './cadastro';
import { visivelParaGravar } from './visibilidade-rede';
import { CHAVE_CONVITE_PENDENTE, decidirVoltaLogin, destinoVoltaComConvite, mesclarUsuariosAdmin, montarUrlAutorizacaoBanco, sanitizarErroProvedor, type LoginAdminBruto, type UsuarioRedeAdmin } from './volta-login';
import { filtrarComunidadesBusca } from './metaverso';
import { SEGMENTOS_POR_AREA_SAUDE, tipoAcessoSaude, type AcessoSaude, type ModalidadeAgendamento, type StatusAgendamento, type StatusReceita, type StatusVinculo, type TipoAgendamento } from './saude';
import type { DecisaoVoltaLogin } from './volta-login';
import { ordenarFeedPublico } from './feed-publico';
import { validarSenhaCadastro, forcaSenha } from './senha';
import { validarCuesAudiodescricao } from './audiodescricao';
import { fotosDoBanco, normalizarFotos, validarFotos } from './fotos';
import type { FotoPost } from './types';
export { validarSenhaCadastro, forcaSenha } from './senha';

// Regra do Leandro (01/01): perfil dentro do ADM de novo, mesmo com
// função social. O login Admin 2012 tem o perfil @leandro vinculado
// e usa a rede como pessoa, além da Área Admin. Post oficial segue
// separado (autor_oficial, dentro da Área Admin). Perfil órfão
// antigo não é apagado: o SQL 25 arquiva o @ dele preservando o
// histórico ao vincular @leandro ao Admin.
export const AUTOR_OFICIAL_PARALELO = 'paralelo-oficial';
export const NOME_AUTOR_OFICIAL = 'ParaLelo · Admin';
export const MENSAGEM_ADMIN_SEM_PERFIL =
  'Complete o perfil @leandro para usar a rede; a Área Admin continua neste mesmo login.';
async function sessaoEhAdminBanco(sessao?: SessaoBanco): Promise<boolean> {
  const r = await verificarAdminBanco(sessao).catch(() => null);
  return r?.ehAdmin === true;
}

export interface SessaoBanco {
  accessToken: string;
  refreshToken: string;
  expiraEm: number; // epoch ms
  usuarioId: string; // auth.users.id (uuid)
  email: string;
  // Provedores reais que autenticaram no Supabase Auth
  // (app_metadata/identities): facebook, google, twitter, email...
  // É isto que prova Facebook/Instagram conectado no Metaverso —
  // sessão antiga sem este campo é completada em /auth/v1/user.
  provedores?: string[];
  nomeProvedor?: string;
}

function provedoresDeUsuario(usuario: Record<string, unknown>): string[] {
  const achados = new Set<string>();
  const appMeta = (usuario.app_metadata || {}) as Record<string, unknown>;
  const principal = String(appMeta.provider || '').trim().toLowerCase();
  if (principal) achados.add(principal);
  if (Array.isArray(appMeta.providers)) {
    for (const p of appMeta.providers) {
      const v = String(p || '').trim().toLowerCase();
      if (v) achados.add(v);
    }
  }
  if (Array.isArray(usuario.identities)) {
    for (const identidade of usuario.identities as Record<string, unknown>[]) {
      const v = String(identidade?.provider || '').trim().toLowerCase();
      if (v) achados.add(v);
    }
  }
  return [...achados];
}

function nomeDeUsuario(usuario: Record<string, unknown>): string {
  const meta = (usuario.user_metadata || {}) as Record<string, unknown>;
  return String(meta.full_name || meta.name || meta.preferred_username || meta.user_name || '').trim();
}

const CHAVE_SESSAO = 'paralelo-banco-sessao-v1';
const CHAVE_RECUPERAR_SENHA = 'paralelo-recuperar-senha';
const CHAVE_REFRESH = 'paralelo-banco-refresh-v1';
// Access token fica só na sessão da aba/memória. Para F5 e reabrir o
// app continuarem dentro, só o refresh token rotativo fica guardado
// neste aparelho (sem senha e sem access token persistente). Sair ou
// refresh recusado de verdade apaga os dois. Quota/storage nunca
// bloqueia a rede nem vira erro vermelho para a pessoa.
let sessaoMemoria: SessaoBanco | null = null;
interface RefreshGuardado {
  refreshToken: string;
  usuarioId?: string;
  email?: string;
  provedores?: string[];
  nomeProvedor?: string;
}
function lerRefreshGuardado(): RefreshGuardado | null {
  try {
    const bruto = window.localStorage.getItem(CHAVE_REFRESH);
    if (!bruto) return null;
    const r = JSON.parse(bruto) as RefreshGuardado;
    return r.refreshToken ? r : null;
  } catch { return null; }
}
export function temSessaoBancoParaRestaurar(): boolean {
  try {
    if (sessaoMemoria?.accessToken || sessaoMemoria?.refreshToken) return true;
    if (typeof window === 'undefined') return false;
    if (window.sessionStorage.getItem(CHAVE_SESSAO)) return true;
    if (lerRefreshGuardado()) return true;
    const legado = window.localStorage.getItem(CHAVE_SESSAO);
    return Boolean(legado);
  } catch { return Boolean(sessaoMemoria?.accessToken || sessaoMemoria?.refreshToken); }
}

function base(): { url: string; chave: string } | null {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
  const chave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
  if (!url || !chave) return null;
  return { url, chave };
}

export function bancoConfigurado(): boolean {
  return base() !== null;
}

// Timeout nunca vira invisível/sem perfil/sem aceite: quem chama
// preserva o último estado conhecido e avisa simples. Sem retry
// automático em loop e sem reload da página.
export async function fetchComTimeout(url: string, init: RequestInit = {}, ms = 10000): Promise<Response> {
  const controle = new AbortController();
  const relogio = setTimeout(() => controle.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: controle.signal });
  } finally {
    clearTimeout(relogio);
  }
}

// O timeout cobre também a leitura do corpo: resposta que chega nos
// cabeçalhos e trava no JSON não pode prender a tela de entrada.
export async function fetchJsonComTimeout(
  url: string,
  init: RequestInit = {},
  ms = 4000,
): Promise<{ resp: Response; dados: unknown; texto: string }> {
  const controle = new AbortController();
  const relogio = setTimeout(() => controle.abort(), ms);
  try {
    const resp = await fetch(url, { ...init, signal: controle.signal });
    const texto = await resp.text();
    let dados: unknown = null;
    try { dados = texto ? JSON.parse(texto) : null; } catch { dados = null; }
    return { resp, dados, texto };
  } finally {
    clearTimeout(relogio);
  }
}

function erroTimeoutBanco(e: unknown): boolean {
  return e instanceof Error && (e.name === 'AbortError' || /abort|timeout/i.test(e.message));
}

// Diagnóstico detalhado de login/perfil/Direct: só Admin validado vê.
// Nunca guarda token, senha, contato nem conteúdo de mensagem.
export interface DiagnosticoBancoAdmin {
  operacao: string;
  categoria: 'sessao' | 'perfil' | 'permissao' | 'sql' | 'timeout' | 'rede' | 'banco' | 'duplicado' | 'validacao';
  status?: number;
  codigo?: string;
  mensagemAdmin: string;
  em: number;
}
let ultimoDiagnosticoBancoMemoria: DiagnosticoBancoAdmin | null = null;
let ultimoErroPerfilUsuario: string | null = null;
export function lerUltimoErroPerfilUsuario(): string | null { return ultimoErroPerfilUsuario; }
export function lerUltimoDiagnosticoBancoAdmin(): DiagnosticoBancoAdmin | null {
  if (ultimoDiagnosticoBancoMemoria) return ultimoDiagnosticoBancoMemoria;
  try {
    void 0;
  } catch { /* memória basta */ }
  return ultimoDiagnosticoBancoMemoria;
}
// Diagnóstico é só do Admin, mas mesmo assim sanitizado: código e
// mensagem do banco sem data URL, e-mail, token, uuid nem conteúdo.
export function sanitizarMensagemDiagnosticoAdmin(texto: string): string {
  return String(texto || '')
    .replace(/data:[^\s'"]+/gi, '[midia]')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]')
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '[id]')
    .replace(/\b(?:Bearer\s+)?eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[token]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 320);
}
function registrarDiagnosticoBanco(d: DiagnosticoBancoAdmin): DiagnosticoBancoAdmin {
  const limpo = { ...d, mensagemAdmin: sanitizarMensagemDiagnosticoAdmin(d.mensagemAdmin) };
  ultimoDiagnosticoBancoMemoria = limpo;
  return limpo;
}
async function registrarDiagnosticoBancoResposta(operacao: string, resp: Response): Promise<string> {
  const dados = (await (resp.clone ? resp.clone() : resp).json().catch(() => null)) as Record<string, unknown> | null;
  const codigo = String(dados?.code || '');
  const texto = [dados?.message, dados?.details, dados?.hint, dados?.msg, dados?.error_description, dados?.error]
    .filter(Boolean).join(' · ');
  const categoria = resp.status === 401 || codigo === 'PGRST301' ? 'sessao'
    : resp.status === 403 || codigo === '42501' ? 'permissao'
    : codigo === '23505' || /duplicate key|unique constraint/i.test(texto) ? 'duplicado'
    : codigo === '23503' || /foreign key/i.test(texto) ? 'perfil'
    : codigo === '23514' || codigo === '23502' || /validacao:|check constraint|not-null/i.test(texto) ? 'validacao'
    : resp.status === 404 || codigo === '42P01' || codigo === 'PGRST204' || codigo === 'PGRST205' || /schema cache|does not exist/i.test(texto) ? 'sql'
    : 'banco';
  registrarDiagnosticoBanco({
    operacao,
    categoria,
    status: resp.status,
    codigo: codigo || undefined,
    mensagemAdmin: texto || `HTTP ${resp.status}`,
    em: Date.now(),
  });
  return texto;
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
    return 'A senha da conta precisa ter pelo menos 6 caracteres.';
  return texto || `Não foi possível concluir agora (HTTP ${resp.status}). Tente de novo.`;
}

export function lerSessaoBanco(): SessaoBanco | null {
  try {
    let bruto = window.sessionStorage.getItem(CHAVE_SESSAO);
    if (!bruto) {
      // Legado antigo guardava a sessão inteira no aparelho: migra só
      // o refresh para a chave própria e apaga a sessão completa.
      bruto = window.localStorage.getItem(CHAVE_SESSAO);
      if (bruto) {
        try {
          const legado = JSON.parse(bruto) as SessaoBanco;
          if (legado.refreshToken) {
            window.localStorage.setItem(CHAVE_REFRESH, JSON.stringify({
              refreshToken: legado.refreshToken,
              usuarioId: legado.usuarioId,
              email: legado.email,
              provedores: legado.provedores,
              nomeProvedor: legado.nomeProvedor,
            } satisfies RefreshGuardado));
          }
          if (legado.accessToken && legado.expiraEm > Date.now()) {
            window.sessionStorage.setItem(CHAVE_SESSAO, bruto);
          } else {
            bruto = null;
          }
        } catch { bruto = null; }
        window.localStorage.removeItem(CHAVE_SESSAO);
      }
    }
    if (!bruto) return sessaoMemoria?.accessToken ? sessaoMemoria : null;
    const s = JSON.parse(bruto) as SessaoBanco;
    if (!s.accessToken) return null;
    sessaoMemoria = s;
    return s;
  } catch {
    return sessaoMemoria?.accessToken ? sessaoMemoria : null;
  }
}

function gravarSessaoBanco(s: SessaoBanco | null): boolean {
  sessaoMemoria = s;
  try {
    if (s) window.sessionStorage.setItem(CHAVE_SESSAO, JSON.stringify(s));
    else window.sessionStorage.removeItem(CHAVE_SESSAO);
  } catch {
    /* sem espaço: access token segue em memória nesta aba */
  }
  try {
    if (s?.refreshToken) {
      window.localStorage.setItem(CHAVE_REFRESH, JSON.stringify({
        refreshToken: s.refreshToken,
        usuarioId: s.usuarioId,
        email: s.email,
        provedores: s.provedores,
        nomeProvedor: s.nomeProvedor,
      } satisfies RefreshGuardado));
    } else if (!s) {
      window.localStorage.removeItem(CHAVE_REFRESH);
    }
    window.localStorage.removeItem(CHAVE_SESSAO);
  } catch { /* storage indisponível: sessão da aba/memória segue */ }
  return true;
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
    provedores: provedoresDeUsuario(usuario),
    nomeProvedor: nomeDeUsuario(usuario),
  };
}

export interface ResultadoBanco {
  ok: boolean;
  mensagem: string;
  sessao?: SessaoBanco;
}

// Cria a conta ParaLelo. Com confirmação de e-mail ligada no Supabase,
// a conta nasce sem sessão: a mensagem diz para confirmar pelo link.
export async function criarContaBanco(email: string, senha: string): Promise<ResultadoBanco> {
  const cfg = base();
  if (!cfg) return { ok: false, mensagem: 'Não foi possível concluir agora. Tente novamente.' };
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
      return { ok: true, mensagem: 'Conta criada e você já está dentro do ParaLelo.', sessao };
    }
    return {
      ok: true,
      mensagem:
        'Conta criada. Abra o seu e-mail, toque no link de confirmação do ParaLelo e depois volte aqui para entrar.',
    };
  } catch {
    return { ok: false, mensagem: 'Sem conexão agora. Confira a internet e tente de novo.' };
  }
}

export async function entrarBanco(email: string, senha: string): Promise<ResultadoBanco> {
  const cfg = base();
  if (!cfg) return { ok: false, mensagem: 'Não foi possível concluir agora. Tente novamente.' };
  try {
    const resp = await fetch(`${cfg.url}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: cabecalhos(cfg.chave),
      body: JSON.stringify({ email: email.trim().toLowerCase(), password: senha }),
    });
    if (!resp.ok) return { ok: false, mensagem: await erroDe(resp) };
    const dados = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
    const sessao = sessaoDe(dados);
    if (!sessao) return { ok: false, mensagem: 'Não foi possível entrar agora. Tente de novo.' };
    gravarSessaoBanco(sessao);
    return { ok: true, mensagem: 'Você entrou no ParaLelo. Seus posts agora ficam salvos para outros aparelhos.', sessao };
  } catch {
    return { ok: false, mensagem: 'Sem conexão agora. Confira a internet e tente de novo.' };
  }
}

// Esqueci minha senha: resposta SEMPRE genérica (não revela se o
// e-mail existe). Link seguro volta com type=recovery.
export async function enviarRecuperacaoSenhaBanco(email: string): Promise<ResultadoBanco> {
  const generico='Se esse e-mail tiver conta no ParaLelo, enviamos um link para criar uma nova senha. Confira a caixa de entrada e o spam.';
  const cfg=base(); const limpo=email.trim().toLowerCase();
  if(!cfg||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(limpo)) return {ok:true,mensagem:generico};
  try{
    await fetchComTimeout(`${cfg.url}/auth/v1/recover`,{method:'POST',headers:cabecalhos(cfg.chave),body:JSON.stringify({email:limpo,options:{redirect_to:`${window.location.origin}${window.location.pathname}?recuperar-senha=1`}})});
  }catch{/* genérico também em falha de rede */}
  return {ok:true,mensagem:generico};
}
export function recuperacaoSenhaPendente(): boolean {
  try{return window.sessionStorage.getItem(CHAVE_RECUPERAR_SENHA)==='1';}catch{return false;}
}
export async function definirNovaSenhaBanco(senha:string,confirmar:string):Promise<ResultadoBanco>{
  const erro=validarSenhaCadastro(senha,confirmar); if(erro) return {ok:false,mensagem:erro};
  const cfg=base(); const sessao=await sessaoBancoValida();
  if(!cfg||!sessao) return {ok:false,mensagem:'O link de recuperação venceu. Toque em Esqueci minha senha e peça outro.'};
  try{
    const resp=await fetchComTimeout(`${cfg.url}/auth/v1/user`,{method:'PUT',headers:cabecalhos(cfg.chave,sessao.accessToken),body:JSON.stringify({password:senha})});
    if(!resp.ok) return {ok:false,mensagem:await erroDe(resp)};
    try{window.sessionStorage.removeItem(CHAVE_RECUPERAR_SENHA);}catch{}
    return {ok:true,mensagem:'Senha nova salva. Você já pode entrar com ela. ✓',sessao};
  }catch{return {ok:false,mensagem:'Sem conexão agora. Tente de novo.'};}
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

export type EstadoSessaoBanco = 'valida' | 'ausente' | 'expirada' | 'transitoria';
export interface ResultadoSessaoBanco {
  estado: EstadoSessaoBanco;
  sessao: SessaoBanco | null;
  mensagemUsuario: string | null;
}

// Devolve sessão válida, renovando pelo refresh token se venceu ou se
// o app foi fechado/reaberto. Timeout/rede/5xx é TRANSITÓRIO: preserva
// refresh e nunca deve cair no login nem apagar perfil/visibilidade.
// Só refresh recusado (400/401) é sessão expirada de verdade.
async function sessaoBancoValidaDetalhadaSemTrava(): Promise<ResultadoSessaoBanco> {
  const cfg = base();
  const sessao = lerSessaoBanco();
  const refreshGuardado = lerRefreshGuardado();
  if (!cfg) {
    return temSessaoBancoParaRestaurar()
      ? { estado: 'transitoria', sessao: null, mensagemUsuario: 'Não foi possível conferir sua entrada agora. Toque em Tentar novamente.' }
      : { estado: 'ausente', sessao: null, mensagemUsuario: null };
  }
  if (sessao && sessao.expiraEm > Date.now() + 60_000) {
    if (!sessao.usuarioId || sessao.provedores === undefined) {
      const completa = await completarSessaoBancoDetalhada();
      if (completa.sessao) return { estado: 'valida', sessao: completa.sessao, mensagemUsuario: null };
      return completa.estado === 'expirada'
        ? { estado: 'expirada', sessao: null, mensagemUsuario: 'Sua entrada venceu. Entre de novo para continuar.' }
        : { estado: 'transitoria', sessao: null, mensagemUsuario: 'Não foi possível conferir sua entrada agora. Toque em Tentar novamente.' };
    }
    return { estado: 'valida', sessao, mensagemUsuario: null };
  }
  const refreshToken = sessao?.refreshToken || refreshGuardado?.refreshToken || '';
  if (!refreshToken) {
    if (sessao || refreshGuardado) {
      gravarSessaoBanco(null);
      return { estado: 'expirada', sessao: null, mensagemUsuario: 'Sua entrada venceu. Entre de novo para continuar.' };
    }
    return { estado: 'ausente', sessao: null, mensagemUsuario: null };
  }
  // Carregamento/F5 não desloga: falha transitória de rede/timeout/5xx
  // tenta de novo (refresh preservado); só 400/401 é expiração real.
  for (let tentativa = 0; tentativa < 3; tentativa++) {
  try {
    const { resp, dados: dadosRefresh, texto: textoRefresh } = await fetchJsonComTimeout(`${cfg.url}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: cabecalhos(cfg.chave),
      body: JSON.stringify({ refresh_token: refreshToken }),
    }, 6000);
    if (!resp.ok) {
      await registrarDiagnosticoBancoResposta('restaurar-sessao-f5', new Response(textoRefresh, { status: resp.status }));
      if (resp.status === 400 || resp.status === 401) {
        gravarSessaoBanco(null);
        return { estado: 'expirada', sessao: null, mensagemUsuario: 'Sua entrada venceu. Entre de novo para continuar.' };
      }
      if (tentativa < 2) { await new Promise((r) => setTimeout(r, 800 * (tentativa + 1))); continue; }
      return { estado: 'transitoria', sessao: null, mensagemUsuario: 'Não foi possível conferir sua entrada agora. Sua conta não foi fechada; toque em Tentar novamente.' };
    }
    const dados = (dadosRefresh && typeof dadosRefresh === 'object' ? dadosRefresh : {}) as Record<string, unknown>;
    const nova = sessaoDe(dados);
    if (!nova) {
      registrarDiagnosticoBanco({ operacao: 'restaurar-sessao-f5', categoria: 'sessao', mensagemAdmin: 'Renovação respondeu sem usuário/token aproveitável; refresh preservado.', em: Date.now() });
      return { estado: 'transitoria', sessao: null, mensagemUsuario: 'Não foi possível conferir sua entrada agora. Toque em Tentar novamente.' };
    }
    gravarSessaoBanco(nova);
    registrarDiagnosticoBanco({ operacao: 'restaurar-sessao-f5', categoria: 'sessao', mensagemAdmin: 'Sessão restaurada/renovada no F5 ou reabertura.', em: Date.now() });
    return { estado: 'valida', sessao: nova, mensagemUsuario: null };
  } catch (e) {
    if (tentativa < 2) { await new Promise((r) => setTimeout(r, 800 * (tentativa + 1))); continue; }
    const timeout = e instanceof Error && (e.name === 'AbortError' || /abort|timeout/i.test(e.message));
    registrarDiagnosticoBanco({ operacao: 'restaurar-sessao-f5', categoria: timeout ? 'timeout' : 'rede', mensagemAdmin: timeout ? 'Timeout renovando sessão; refresh preservado, sem cair no login.' : 'Falha de rede renovando sessão; refresh preservado, sem cair no login.', em: Date.now() });
    return { estado: 'transitoria', sessao: null, mensagemUsuario: 'Não foi possível conferir sua entrada agora. Sua conta não foi fechada; toque em Tentar novamente.' };
  }
  }
  return { estado: 'transitoria', sessao: null, mensagemUsuario: 'Não foi possível conferir sua entrada agora. Sua conta não foi fechada; toque em Tentar novamente.' };
}

// Uma conferência/renovação por vez: Admin, perfil, Metaverso e F5
// não disputam o mesmo refresh token em paralelo.
let conferenciaSessaoEmCurso: Promise<ResultadoSessaoBanco> | null = null;
export function sessaoBancoValidaDetalhada(): Promise<ResultadoSessaoBanco> {
  if (!conferenciaSessaoEmCurso) {
    conferenciaSessaoEmCurso = sessaoBancoValidaDetalhadaSemTrava()
      .catch(() => ({
        estado: 'transitoria' as const,
        sessao: null,
        mensagemUsuario: 'Não foi possível conferir sua entrada agora. Toque em Tentar novamente.',
      }))
      .finally(() => { conferenciaSessaoEmCurso = null; });
  }
  return conferenciaSessaoEmCurso;
}

export async function sessaoBancoValida(): Promise<SessaoBanco | null> {
  return (await sessaoBancoValidaDetalhada()).sessao;
}

// Linha empresarial no ParaLelo, para a fila de validação do Admin.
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

async function lerPropriaLinha(
  cfg: { url: string; chave: string },
  sessao: SessaoBanco,
): Promise<{ linha: Record<string, unknown> | null; erro: string | null }> {
  try {
    // SQL de segurança rodado: RPC dono devolve a linha completa.
    // SQL ainda não rodado: só a ausência da função (404/PGRST202)
    // cai para a leitura direta antiga. Timeout/401/403/5xx NÃO
    // tenta outra leitura em sequência nem finge perfil ausente.
    const rpc = await fetchJsonComTimeout(`${cfg.url}/rest/v1/rpc/meu_perfil`, {
      method: 'POST',
      headers: cabecalhos(cfg.chave, sessao.accessToken),
      body: '{}',
    }, 3500).catch((e) => {
      registrarDiagnosticoBanco({
        operacao: 'ler-meu-perfil',
        categoria: erroTimeoutBanco(e) ? 'timeout' : 'rede',
        mensagemAdmin: erroTimeoutBanco(e)
          ? 'Timeout curto na RPC meu_perfil; sessão preservada e fallback não empilhado.'
          : 'Falha de rede na RPC meu_perfil; sessão preservada.',
        em: Date.now(),
      });
      return null;
    });
    if (!rpc) return { linha: null, erro: 'Não foi possível conferir seu cadastro agora. Sua conta não foi fechada; toque em Tentar novamente.' };
    if (rpc.resp.ok) {
      const linhasRpc = Array.isArray(rpc.dados) ? rpc.dados as Record<string, unknown>[] : [];
      return { linha: linhasRpc.length ? linhasRpc[0] : null, erro: null };
    }
    const rpcAusente = rpc.resp.status === 404 || /PGRST202|meu_perfil|schema cache|does not exist/i.test(rpc.texto);
    if (!rpcAusente) {
      await registrarDiagnosticoBancoResposta('ler-meu-perfil', new Response(rpc.texto, { status: rpc.resp.status }));
      return { linha: null, erro: 'Não foi possível conferir seu cadastro agora. Sua conta não foi fechada; toque em Tentar novamente.' };
    }
    registrarDiagnosticoBanco({
      operacao: 'ler-meu-perfil',
      categoria: 'sql',
      status: rpc.resp.status,
      mensagemAdmin: 'RPC meu_perfil ausente (SQL de segurança ainda não rodado); usando fallback direto limitado.',
      em: Date.now(),
    });
    const direta = await fetchJsonComTimeout(
      `${cfg.url}/rest/v1/profiles?id=eq.${encodeURIComponent(sessao.usuarioId)}&select=id,name,handle,bio,avatar_url,created_at,account_type,business_status,visivel_na_rede,mentor,mentor_area`,
      { headers: cabecalhos(cfg.chave, sessao.accessToken) },
      3500,
    );
    if (!direta.resp.ok) {
      await registrarDiagnosticoBancoResposta('ler-meu-perfil-fallback', new Response(direta.texto, { status: direta.resp.status }));
      return { linha: null, erro: 'Não foi possível conferir seu cadastro agora. Sua conta não foi fechada; toque em Tentar novamente.' };
    }
    const linhas = Array.isArray(direta.dados) ? direta.dados as Record<string, unknown>[] : [];
    return { linha: linhas.length ? linhas[0] : null, erro: null };
  } catch (e) {
    registrarDiagnosticoBanco({
      operacao: 'ler-meu-perfil',
      categoria: erroTimeoutBanco(e) ? 'timeout' : 'rede',
      mensagemAdmin: erroTimeoutBanco(e) ? 'Timeout curto lendo perfil próprio.' : 'Falha de rede lendo perfil próprio.',
      em: Date.now(),
    });
    return { linha: null, erro: 'Não foi possível conferir seu cadastro agora. Sua conta não foi fechada; toque em Tentar novamente.' };
  }
}

// Perfil da própria conta ParaLelo, para a volta do login social:
// conta existente entra sem convite de novo; empresarial pendente
// vai para a tela de aguardando; sem linha = conta nova.
export interface PerfilBanco {
  nome: string;
  usuario: string;
  email: string;
  bio?: string;
  foto?: string;
  tipoConta: 'pessoal' | 'empresarial';
  statusEmpresa: StatusValidacaoEmpresa | null;
  validacao: ValidacaoEmpresa | null;
  empresa: DadosEmpresa | null;
  visivelNaRede: boolean | null;
}

export async function buscarPerfilBanco(sessaoConferida?: SessaoBanco): Promise<{
  perfil: PerfilBanco | null;
  erro: string | null;
  sessao: SessaoBanco | null;
  estadoSessao?: EstadoSessaoBanco;
}> {
  const cfg = base();
  if (!cfg) return { perfil: null, erro: 'Não foi possível concluir agora. Tente novamente.', sessao: null, estadoSessao: temSessaoBancoParaRestaurar() ? 'transitoria' : 'ausente' };
  const resultadoSessao = sessaoConferida
    ? { estado: 'valida' as const, sessao: sessaoConferida, mensagemUsuario: null }
    : await sessaoBancoValidaDetalhada();
  const sessao = resultadoSessao.sessao;
  if (!sessao) return { perfil: null, erro: resultadoSessao.estado === 'transitoria' ? resultadoSessao.mensagemUsuario : null, sessao: null, estadoSessao: resultadoSessao.estado };
  const { linha, erro } = await lerPropriaLinha(cfg, sessao);
  if (erro || !linha) return { perfil: null, erro, sessao, estadoSessao: 'valida' };
  const tipoConta = linha.account_type === 'empresarial' ? 'empresarial' : 'pessoal';
  const validacao = tipoConta === 'empresarial' ? validacaoDeLinha(linha) : null;
  return {
    perfil: {
      nome: String(linha.name || ''),
      usuario: String(linha.handle || '').replace(/^@/, ''),
      email: sessao.email,
      bio: String(linha.bio || ''),
      foto: typeof linha.avatar_url === 'string' && linha.avatar_url ? linha.avatar_url : undefined,
      tipoConta,
      statusEmpresa: validacao?.status || null,
      validacao,
      empresa: (linha.business_data as DadosEmpresa) || null,
      visivelNaRede: linha.visivel_na_rede === true ? true : linha.visivel_na_rede === false ? false : null,
    },
    erro: null,
    sessao,
    estadoSessao: 'valida',
  };
}

// Status de validação da própria conta empresarial no ParaLelo: é assim
// que a aprovação do administrador (em outro aparelho) chega aqui.
export async function buscarValidacaoEmpresaBanco(): Promise<ValidacaoEmpresa | null> {
  const cfg = base();
  const sessao = await sessaoBancoValida();
  if (!cfg || !sessao) return null;
  const { linha } = await lerPropriaLinha(cfg, sessao);
  if (!linha || linha.account_type !== 'empresarial') return null;
  return validacaoDeLinha(linha);
}

// Garante a linha do perfil no ParaLelo com id = usuário do Auth.
// É esse id que liga posts/momentos ao dono (RLS por dono).
// Criação e edição são separadas de propósito: upsert
// merge-duplicates misturava INSERT/UPDATE, disparava o trigger de
// validação empresarial em perfil pessoal existente e escondia a
// causa exata (duplicado/permissão/campo) num false genérico.
export async function sincronizarPerfilBanco(perfil: Perfil): Promise<boolean> {
  const cfg = base();
  const sessao = await sessaoBancoValida();
  if (!cfg || !sessao?.usuarioId) {
    ultimoErroPerfilUsuario = 'Entre na sua conta ParaLelo e toque em salvar de novo.';
    registrarDiagnosticoBanco({ operacao: 'criar-vincular-perfil', categoria: 'sessao', mensagemAdmin: 'Perfil não gravado: sessão sem usuário identificado.', em: Date.now() });
    return false;
  }
  const handle = perfil.usuario?.trim()
    ? (perfil.usuario.trim().startsWith('@') ? perfil.usuario.trim().toLowerCase() : `@${perfil.usuario.trim().toLowerCase()}`)
    : null;
  const basico = {
    id: sessao.usuarioId,
    name: perfil.nome?.trim() || sessao.nomeProvedor || 'Sem nome',
    handle,
    bio: perfil.bio || null,
  };
  let validacao = perfil.validacaoEmpresa;
  const leitura = await lerPropriaLinha(cfg, sessao);
  if (leitura.erro) {
    ultimoErroPerfilUsuario = 'Não foi possível conferir seu cadastro agora. Toque em salvar de novo.';
    registrarDiagnosticoBanco({ operacao: 'ler-perfil-antes-gravar', categoria: 'banco', mensagemAdmin: leitura.erro, em: Date.now() });
    return false;
  }
  const linhaAtual = leitura.linha;
  const visivelGravado = linhaAtual
    ? linhaAtual.visivel_na_rede === true ? true : linhaAtual.visivel_na_rede === false ? false : null
    : null;
  const visivelFinal = visivelParaGravar(perfil.visivelNaRede, visivelGravado);
  if (perfil.tipoConta === 'empresarial') {
    if (linhaAtual && linhaAtual.account_type === 'empresarial') {
      const doBanco = validacaoDeLinha(linhaAtual);
      if (doBanco.status !== 'pendente' && (!validacao || validacao.status === 'pendente')) validacao = doBanco;
    }
    if (!validacao) validacao = { status: statusValidacaoEmpresa(perfil) || 'pendente', solicitadoEm: Date.now() };
  }
  const empresaPublica = perfil.empresa
    ? {
        ...perfil.empresa,
        declaracaoResponsabilidade: undefined,
        cpfResponsavel: undefined,
        cpfDeclarado: Boolean(perfil.empresa.cpfResponsavel?.trim()),
        validacao,
      }
    : null;
  const completo: Record<string, unknown> = {
    ...basico,
    ...(visivelFinal === undefined ? {} : { visivel_na_rede: visivelFinal }),
    account_type: perfil.tipoConta || 'pessoal',
    business_data: empresaPublica,
    ...(!linhaAtual && perfil.tipoConta === 'empresarial'
      ? { business_status: 'pendente', business_validation: validacao }
      : {}),
  };
  const semVisivel: Record<string, unknown> = { ...completo };
  delete semVisivel.visivel_na_rede;
  const semEmpresarial: Record<string, unknown> = { ...semVisivel };
  delete semEmpresarial.account_type;
  delete semEmpresarial.business_data;
  delete semEmpresarial.business_status;
  delete semEmpresarial.business_validation;
  const enviar = (corpo: Record<string, unknown>) => {
    if (linhaAtual) {
      const { id: _id, ...edicao } = corpo;
      return fetchComTimeout(`${cfg.url}/rest/v1/profiles?id=eq.${encodeURIComponent(sessao.usuarioId)}`, {
        method: 'PATCH',
        headers: { ...cabecalhos(cfg.chave, sessao.accessToken), Prefer: 'return=representation' },
        body: JSON.stringify(edicao),
      });
    }
    return fetchComTimeout(`${cfg.url}/rest/v1/profiles`, {
      method: 'POST',
      headers: { ...cabecalhos(cfg.chave, sessao.accessToken), Prefer: 'return=representation' },
      body: JSON.stringify(corpo),
    });
  };
  const confirmarResposta = async (resp: Response): Promise<boolean> => {
    if (!resp.ok) return false;
    const linhas = (await resp.json().catch(() => [])) as unknown[];
    return Array.isArray(linhas) && linhas.length > 0;
  };
  try {
    let resp = await enviar(completo);
    if (await confirmarResposta(resp.clone())) { ultimoErroPerfilUsuario = null; return true; }
    if (resp.ok) {
      ultimoErroPerfilUsuario = 'Não consegui confirmar seu cadastro. Toque em salvar de novo.';
      registrarDiagnosticoBanco({ operacao: linhaAtual ? 'editar-perfil' : 'criar-perfil', categoria: 'permissao', status: resp.status, mensagemAdmin: 'Gravação respondeu sucesso sem linha devolvida; RLS pode ter filtrado a linha.', em: Date.now() });
      return false;
    }
    let texto = await registrarDiagnosticoBancoResposta(linhaAtual ? 'editar-perfil' : 'criar-perfil', resp);
    if (/visivel_na_rede/i.test(texto)) {
      resp = await enviar(semVisivel);
      if (await confirmarResposta(resp.clone())) { ultimoErroPerfilUsuario = null; return true; }
      texto = await registrarDiagnosticoBancoResposta('criar-perfil-sem-visibilidade-legada', resp);
    }
    if (/account_type|business_data|business_status|business_validation|validacao:|PGRST204|schema cache/i.test(texto)) {
      resp = await enviar(semEmpresarial);
      if (await confirmarResposta(resp.clone())) { ultimoErroPerfilUsuario = null; return true; }
      texto = await registrarDiagnosticoBancoResposta('criar-perfil-basico', resp);
    }
    if (/duplicate key|unique constraint|23505|profiles_handle/i.test(texto)) {
      // @ já ocupado por outra linha (ex.: perfil órfão antigo) não pode
      // quebrar o vínculo login->perfil nem o post do Admin: grava sem
      // handle (ou mantendo o handle atual) e preserva a visibilidade
      // escolhida — nunca força visível nem rouba o @ de outro.
      const semHandle: Record<string, unknown> = { ...completo, handle: linhaAtual ? (linhaAtual.handle ?? null) : null };
      resp = await enviar(semHandle);
      if (await confirmarResposta(resp.clone())) { ultimoErroPerfilUsuario = null; return true; }
      texto = await registrarDiagnosticoBancoResposta('criar-perfil-sem-handle-duplicado', resp);
      ultimoErroPerfilUsuario = 'Esse usuário (@) já está em uso. Escolha outro @ e toque em salvar de novo.';
    } else if (/foreign key|23503/i.test(texto)) {
      ultimoErroPerfilUsuario = 'Seu login foi criado, mas o cadastro não vinculou. Toque em salvar de novo; se continuar, saia e entre outra vez.';
    } else if (/row-level security|permission denied|42501/i.test(texto)) {
      ultimoErroPerfilUsuario = 'Seu login foi criado, mas o cadastro não foi autorizado a salvar. Toque em salvar de novo.';
    } else if (/validacao:|check constraint|not-null|23514|23502/i.test(texto)) {
      ultimoErroPerfilUsuario = 'Confira os campos obrigatórios do cadastro e toque em salvar de novo.';
    } else {
      ultimoErroPerfilUsuario = 'Não salvou agora. Sua tentativa ficou aqui; toque em salvar de novo.';
    }
    return false;
  } catch (e) {
    const timeout = e instanceof Error && (e.name === 'AbortError' || /abort|timeout/i.test(e.message));
    ultimoErroPerfilUsuario = timeout
      ? 'Demorou para salvar. Sua tentativa ficou aqui; toque em salvar de novo.'
      : 'Sem conexão para salvar agora. Sua tentativa ficou aqui; toque em salvar de novo.';
    registrarDiagnosticoBanco({ operacao: linhaAtual ? 'editar-perfil' : 'criar-perfil', categoria: timeout ? 'timeout' : 'rede', mensagemAdmin: timeout ? 'Timeout gravando perfil.' : 'Falha de rede gravando perfil.', em: Date.now() });
    return false;
  }
}

// Fila do administrador: contas empresariais gravadas no ParaLelo.
// Exige login no ParaLelo; sem as colunas da v2, lê o status de dentro
// de business_data. Erro real volta na mensagem — nada fingido.
export async function listarEmpresasBanco(): Promise<{ empresas: EmpresaBanco[]; erro: string | null }> {
  const cfg = base();
  if (!cfg) return { empresas: [], erro: 'Não foi possível concluir agora. Tente novamente.' };
  const sessao = await sessaoBancoValida();
  if (!sessao)
    return { empresas: [], erro: 'Entre na conta ParaLelo (Perfil → Conta ParaLelo) para ver as empresas que aguardam validação.' };
  const buscar = (select: string) =>
    fetch(`${cfg.url}/rest/v1/profiles?account_type=eq.empresarial&select=${select}&order=created_at.asc`, {
      headers: cabecalhos(cfg.chave, sessao.accessToken),
    });
  try {
    const rpc = await fetch(`${cfg.url}/rest/v1/rpc/empresas_para_validacao`, {
      method: 'POST',
      headers: { ...cabecalhos(cfg.chave, sessao.accessToken), 'Content-Type': 'application/json' },
      body: '{}',
    }).catch(() => null);
    if (rpc?.ok) {
      const linhasRpc = (await rpc.json().catch(() => [])) as Record<string, unknown>[];
      if (Array.isArray(linhasRpc)) return { erro: null, empresas: linhasRpc.map((l) => ({ id: String(l.id), nome: String(l.name || 'Empresa sem nome'), usuario: (l.handle as string) || null, empresa: (l.business_data as DadosEmpresa) || null, validacao: validacaoDeLinha(l), criadoEm: (l.created_at as string) || null })) };
    }
    let resp = await buscar('id,name,handle,business_data,business_status,business_validation,created_at');
    if (!resp.ok) {
      const texto = await resp.text().catch(() => '');
      if (/business_status|business_validation|account_type|PGRST204|schema cache/i.test(texto)) {
        resp = await buscar('id,name,handle,business_data,created_at');
        if (!resp.ok)
          return { empresas: [], erro: 'Não foi possível concluir agora. Tente novamente.' };
      } else {
        return { empresas: [], erro: `Não foi possível concluir agora a leitura das empresas (HTTP ${resp.status}).` };
      }
    }
    const linhas = (await resp.json().catch(() => [])) as Record<string, unknown>[];
    if (!Array.isArray(linhas)) return { empresas: [], erro: 'Não foi possível carregar agora. Tente novamente.' };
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
    return { empresas: [], erro: 'Sem conexão agora. Confira a internet e tente de novo.' };
  }
}

// Decisão do administrador gravada. Só grava de verdade se
// a RLS reconhecer este usuário como administrador (tabela admins do
// SQL v2); se recusar, a mensagem diz isso — sem sucesso fingido.
export async function resolverValidacaoEmpresaBanco(
  empresa: EmpresaBanco,
  decisao: 'aprovar' | 'rejeitar',
  motivo = '',
): Promise<{ ok: boolean; mensagem: string }> {
  const cfg = base();
  if (!cfg) return { ok: false, mensagem: 'Não foi possível concluir agora. Tente novamente.' };
  const sessao = await sessaoBancoValida();
  if (!sessao) return { ok: false, mensagem: 'Entre na conta ParaLelo para validar empresas de outros aparelhos.' };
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
        return { ok: false, mensagem: 'Não foi possível concluir agora. Tente novamente.' };
      return { ok: false, mensagem: 'Não foi possível concluir agora. Tente novamente.' };
    }
    const linhas = (await resp.json().catch(() => [])) as unknown[];
    if (!Array.isArray(linhas) || linhas.length === 0)
      return {
        ok: false,
        mensagem:
          'Não foi gravado a decisão: este usuário não é reconhecido como administrador. ' +
          'Não foi possível concluir agora. Tente novamente.',
      };
    return {
      ok: true,
      mensagem:
        decisao === 'aprovar'
          ? `Empresa ${empresa.nome} aprovada. O uso da rede está liberado para ela.`
          : `Empresa ${empresa.nome} rejeitada no ParaLelo, com o motivo registrado.`,
    };
  } catch {
    return { ok: false, mensagem: 'Sem conexão agora. Confira a internet e tente de novo.' };
  }
}

interface PostBanco {
  id: string;
  author_id: string;
  content: string;
  image_url?: string | null;
  images?: unknown;
  video_url?: string | null;
  ad_cues?: unknown;
  ad_audio_url?: string | null;
  image_description: string | null;
  created_at: string;
  visibility?: string | null;
  community_name?: string | null;
  moderation_status?: string | null;
  autor_oficial?: boolean | null;
  profiles?: {
    name?: string;
    handle?: string;
    visivel_na_rede?: boolean | null;
    account_type?: string | null;
    business_status?: string | null;
  } | null;
}

async function idsAmigosAceitosBanco(meuId: string): Promise<Set<string>> {
  const linhas = await linhasBanco<Record<string, unknown>>(
    `amizades?select=solicitante_id,amigo_id,status&or=(solicitante_id.eq.${encodeURIComponent(meuId)},amigo_id.eq.${encodeURIComponent(meuId)})&limit=1000`,
  ).catch(() => null);
  const ids = new Set<string>();
  for (const l of linhas || []) {
    const status = String(l.status || 'aceita');
    if (status !== 'aceita' && status !== 'ativo') continue;
    const outro = String(l.solicitante_id) === meuId ? String(l.amigo_id) : String(l.solicitante_id);
    if (outro && outro !== meuId) ids.add(outro);
  }
  return ids;
}

async function comunidadesMembroBanco(meuId: string): Promise<Set<string>> {
  const linhas = await linhasBanco<Record<string, unknown>>(
    `memberships?select=community_id,user_id,status,communities(name)&user_id=eq.${encodeURIComponent(meuId)}&limit=1000`,
  ).catch(() => null);
  const nomes = new Set<string>();
  for (const l of linhas || []) {
    const status = String(l.status || 'ativo');
    if (status !== 'ativo' && status !== 'aceita' && status !== 'membro') continue;
    const comunidade = l.communities as { name?: string } | null;
    if (comunidade?.name) nomes.add(comunidade.name);
  }
  return nomes;
}

// Lê o feed público real: todos os posts permitidos de usuários
// visíveis/aprovados, amigos aceitos primeiro e recentes primeiro em
// cada grupo. Busca separada dos amigos evita post antigo de amigo
// sumir atrás de muitos posts recentes de não amigos. RLS do SQL do
// feed é a barreira principal; o filtro aqui é defesa em profundidade
// enquanto o SQL novo não foi rodado.
export async function buscarPostsBanco(limite = 60): Promise<Post[]> {
  const cfg = base();
  if (!cfg) return [];
  const sessao = await sessaoBancoValida();
  if (!sessao) return [];
  try {
    const [amigosIds, bloqueadosIds, comunidadesMembro] = await Promise.all([
      idsAmigosAceitosBanco(sessao.usuarioId),
      idsBloqueadosBanco(sessao.usuarioId).catch(() => new Set<string>()),
      comunidadesMembroBanco(sessao.usuarioId),
    ]);
    const selectNovo = 'id,author_id,content,image_url,images,video_url,ad_cues,ad_audio_url,image_description,created_at,visibility,community_name,moderation_status,autor_oficial,profiles(name,handle,visivel_na_rede,account_type,business_status)';
    const selectSemImages = 'id,author_id,content,image_url,video_url,ad_cues,ad_audio_url,image_description,created_at,visibility,community_name,moderation_status,autor_oficial,profiles(name,handle,visivel_na_rede,account_type,business_status)';
    const selectSemAd = 'id,author_id,content,image_url,video_url,image_description,created_at,visibility,community_name,moderation_status,autor_oficial,profiles(name,handle,visivel_na_rede,account_type,business_status)';
    const selectSemOficial = 'id,author_id,content,image_url,video_url,image_description,created_at,visibility,community_name,moderation_status,profiles(name,handle,visivel_na_rede,account_type,business_status)';
    const selectSemVideo = 'id,author_id,content,image_url,image_description,created_at,visibility,community_name,moderation_status,profiles(name,handle,visivel_na_rede,account_type,business_status)';
    const selectLegado = 'id,author_id,content,image_description,created_at,profiles(name,handle)';
    const buscar = async (filtroAutor: string, max: number): Promise<PostBanco[] | null> => {
      for (const select of [selectNovo, selectSemImages, selectSemAd, selectSemOficial, selectSemVideo, selectLegado]) {
        const resp = await fetchComTimeout(
          `${cfg.url}/rest/v1/posts?select=${select}${filtroAutor}&order=created_at.desc&limit=${max}`,
          { headers: cabecalhos(cfg.chave, sessao.accessToken) },
          30000,
        ).catch(() => null);
        if (resp?.ok) {
          const linhas = (await resp.json().catch(() => [])) as PostBanco[];
          return Array.isArray(linhas) ? linhas : [];
        }
        if (select === selectLegado) return null;
      }
      return null;
    };
    // Uma consulta só: a antiga buscava prioritários + todos e
    // baixava foto/vídeo em data URL duas vezes, estourando o
    // timeout e voltando feed vazio. Amigos primeiro é ordenação
    // no cliente (ordenarFeedPublico), não precisa de 2ª consulta.
    const todos = await buscar('', limite);
    const linhas = todos || [];
    if (!linhas.length) return [];
    const postsSemInteracao: Post[] = linhas.map((l) => {
      const visibilidadeBruta = String(l.visibility || 'publico');
      const visibilidade = (['publico', 'amigos', 'comunidade', 'so-eu'].includes(visibilidadeBruta)
        ? visibilidadeBruta
        : 'so-eu') as Post['visibilidade'];
      const comunidade = l.community_name || null;
      return {
        id: `banco-${l.id}`,
        bancoId: l.id,
        autorId: l.autor_oficial ? AUTOR_OFICIAL_PARALELO : l.author_id,
        autorOficial: l.autor_oficial === true,
        autor: l.autor_oficial ? NOME_AUTOR_OFICIAL : l.profiles?.name || 'ParaLelo',
        autorUsuario: l.autor_oficial ? undefined : l.profiles?.handle ? `@${String(l.profiles.handle).replace(/^@/, '')}` : undefined,
        autorVisivelNaRede: l.autor_oficial ? true : l.profiles?.visivel_na_rede === true ? true : l.profiles?.visivel_na_rede === false ? false : null,
        autorTipoConta: l.profiles?.account_type === 'empresarial' ? 'empresarial' : l.profiles?.account_type === 'pessoal' ? 'pessoal' : null,
        autorStatusEmpresa: (['pendente', 'aprovada', 'rejeitada'].includes(String(l.profiles?.business_status))
          ? l.profiles?.business_status
          : null) as Post['autorStatusEmpresa'],
        autorBloqueado: l.autor_oficial ? false : bloqueadosIds.has(l.author_id),
        ehAmigo: l.autor_oficial ? false : amigosIds.has(l.author_id),
        comunidadeMembro: Boolean(comunidade && comunidadesMembro.has(comunidade)),
        visibilidade,
        moderacao: l.moderation_status === 'retido' || l.moderation_status === 'rejeitado'
          ? { status: l.moderation_status, motivo: 'moderacao-banco', criadoEm: Date.parse(l.created_at) || Date.now() }
          : undefined,
        texto: l.content,
        cor: 'verde' as Post['cor'],
        comunidade,
        foto: normalizarFotos(fotosDoBanco(l.images), l.image_url, l.image_description)[0]?.url,
        fotos: normalizarFotos(fotosDoBanco(l.images), l.image_url, l.image_description),
        video: l.video_url || undefined,
        adCues: (() => { const v = validarCuesAudiodescricao(l.ad_cues); return !v.erro && v.cues.length ? v.cues : undefined; })(),
        adAudio: l.ad_audio_url || undefined,
        fotoDescricao: normalizarFotos(fotosDoBanco(l.images), l.image_url, l.image_description)[0]?.descricao || undefined,
        criadoEm: Date.parse(l.created_at) || Date.now(),
        reacoes: { Amei: 0, Curti: 0, 'Boa ideia': 0 },
        minhaReacao: null,
        salvo: false,
        comentarios: [],
      };
    });
    const visiveis = ordenarFeedPublico(postsSemInteracao, {
      meuAutorId: sessao.usuarioId,
      amigosIds,
      bloqueadosIds,
    });
    if (!visiveis.length) return [];
    const ids = visiveis.map((p) => p.bancoId).filter(Boolean).join(',');
    const [reacoesResp, comentariosResp] = await Promise.all([
      fetchComTimeout(`${cfg.url}/rest/v1/post_reactions?select=post_id,user_id,reaction&post_id=in.(${ids})`, { headers: cabecalhos(cfg.chave, sessao.accessToken) }, 8000).catch(() => null),
      fetchComTimeout(`${cfg.url}/rest/v1/comments?select=id,post_id,author_id,content,created_at,profiles(name)&post_id=in.(${ids})&order=created_at.asc`, { headers: cabecalhos(cfg.chave, sessao.accessToken) }, 8000).catch(() => null),
    ]);
    const reacoes = reacoesResp?.ok ? ((await reacoesResp.json().catch(() => [])) as { post_id: string; user_id: string; reaction: string }[]) : [];
    const comentarios = comentariosResp?.ok ? ((await comentariosResp.json().catch(() => [])) as { id: string; post_id: string; author_id: string; content: string; created_at: string; profiles?: { name?: string } | null }[]) : [];
    return visiveis.map((post) => {
      const doPost = reacoes.filter((r) => r.post_id === post.bancoId);
      const contagem = { Amei: 0, Curti: 0, 'Boa ideia': 0 } as Post['reacoes'];
      let minha: Post['minhaReacao'] = null;
      for (const r of doPost) {
        if (r.reaction === 'Amei' || r.reaction === 'Curti' || r.reaction === 'Boa ideia') {
          contagem[r.reaction] += 1;
          if (r.user_id === sessao.usuarioId) minha = r.reaction;
        }
      }
      return {
        ...post,
        reacoes: contagem,
        minhaReacao: minha,
        comentarios: comentarios.filter((c) => c.post_id === post.bancoId).map((c) => ({
          id: `banco-${c.id}`, bancoId: c.id, autorId: c.author_id,
          autor: c.profiles?.name || 'ParaLelo', texto: c.content,
          criadoEm: Date.parse(c.created_at) || Date.now(),
        })),
      };
    });
  } catch {
    return [];
  }
}

// RPC só-Admin do SQL 23 (security definer, is_admin no banco):
// criar/moderar/listar post oficial sem depender de policy de
// SELECT/INSERT/UPDATE da tabela — policy duplicada/restritiva ou
// feed_pode_ver_post regredido escondia o oficial author_id null do
// retorno, da fila e do F5 mesmo com SQL 21/22 rodados (31/12).
// Sem o SQL 23, o chamador cai para o caminho direto antigo e o
// diagnóstico nomeia o SQL que falta; nada é dado como gravado.
interface ResultadoRpcAdmin {
  ok: boolean; status: number; dados: unknown; codigo: string; texto: string; ausente: boolean;
}
async function rpcAdminPostOficial(
  nome: string,
  corpo: Record<string, unknown>,
  sessao: SessaoBanco,
  timeoutMs = 30000,
): Promise<ResultadoRpcAdmin> {
  const cfg = base();
  if (!cfg) return { ok: false, status: 0, dados: null, codigo: '', texto: '', ausente: false };
  try {
    const resp = await fetchComTimeout(`${cfg.url}/rest/v1/rpc/${nome}`, {
      method: 'POST',
      headers: cabecalhos(cfg.chave, sessao.accessToken),
      body: JSON.stringify(corpo),
    }, timeoutMs);
    const textoBruto = await resp.text().catch(() => '');
    let dados: unknown = null;
    try { dados = textoBruto ? JSON.parse(textoBruto) : null; } catch { dados = null; }
    const registro = (dados && typeof dados === 'object' && !Array.isArray(dados))
      ? dados as Record<string, unknown> : null;
    const codigo = String(registro?.code || '');
    const texto = [registro?.message, registro?.details, registro?.hint]
      .filter(Boolean).join(' · ');
    const ausente = resp.status === 404 || codigo === 'PGRST202'
      || /could not find the function|schema cache/i.test(texto);
    return { ok: resp.ok, status: resp.status, dados, codigo, texto, ausente };
  } catch (e) {
    return {
      ok: false, status: 0, dados: null, codigo: '',
      texto: erroTimeoutBanco(e) ? 'timeout' : 'rede', ausente: false,
    };
  }
}
function diagnosticoRpcAdmin(operacao: string, r: ResultadoRpcAdmin): void {
  registrarDiagnosticoBanco({
    operacao,
    categoria: r.ausente ? 'sql' : r.status === 401 ? 'sessao'
      : r.status === 403 || r.codigo === '42501' ? 'permissao'
      : r.texto === 'timeout' ? 'timeout' : r.texto === 'rede' ? 'rede' : 'banco',
    status: r.status || undefined,
    codigo: r.codigo || undefined,
    mensagemAdmin: r.ausente
      ? 'RPC de publicação/moderação não existe no banco: rode o SQL 24 inteiro (ordem 24, inclui a 23) no Supabase do ParaLelo e tente de novo. Nada dado como gravado.'
      : (r.texto || `HTTP ${r.status}`),
    em: Date.now(),
  });
}

// Grava o post no ParaLelo como o dono logado e devolve o id gravado.
// Visibilidade privada/só amigos/comunidade só grava se as colunas do
// SQL do feed existirem: sem elas, recusa em vez de vazar como público.
export async function publicarPostBanco(
  post: Post,
  perfil?: Perfil,
  statusModeracao: 'liberado' | 'retido' = post.moderacao?.status === 'retido' ? 'retido' : 'liberado',
  oficial = false,
): Promise<{ bancoId: string; autorId: string } | null> {
  const cfg = base();
  const sessao = await sessaoBancoValida();
  if (!cfg || !sessao) return null;
  // Admin tem perfil @leandro e posta como pessoa no feed; post
  // OFICIAL só quando nasce dentro da Área Admin (oficial=true).
  const ehAdmin = await sessaoEhAdminBanco(sessao);
  const oficialPost = oficial && ehAdmin;
  if (!oficialPost && !(await garantirMeuPerfilBanco())) {
    registrarDiagnosticoBanco({ operacao: 'publicar-post-sem-perfil', categoria: 'banco', mensagemAdmin: 'Post não gravado: login sem perfil vinculado e criação do perfil mínimo falhou.', em: Date.now() });
    return null;
  }
  void perfil;
  const fotos = normalizarFotos(post.fotos, post.foto, post.fotoDescricao);
  if (validarFotos(fotos)) return null;
  const fotosTotal = fotos.reduce((n, f) => n + f.url.length, 0);
  const visibilidade = oficialPost ? 'publico' : post.visibilidade || 'publico';
  if (oficialPost) {
    // Caminho oficial do SQL 23: RPC is_admin grava e devolve a
    // linha conferida (id/status/autor/tamanho da foto), sem ecoar
    // a foto e sem depender de policy da tabela.
    const rpc = await rpcAdminPostOficial('admin_post_oficial_criar', {
      p_content: post.texto,
      p_image_url: fotos[0]?.url || null,
      p_images: fotos.length ? fotos : null,
      p_image_description: fotos[0]?.descricao || null,
      p_video_url: post.video || null,
      p_ad_cues: post.adCues && post.adCues.length ? post.adCues : null,
      p_ad_audio_url: post.adAudio || null,
      p_moderation_status: statusModeracao,
    }, sessao);
    if (rpc.ok) {
      const linha = (rpc.dados && typeof rpc.dados === 'object' && !Array.isArray(rpc.dados))
        ? rpc.dados as Record<string, unknown> : null;
      const bancoId = typeof linha?.id === 'string' ? linha.id : '';
      const fotoConfere = (!fotos.length || Number(linha?.image_url_tamanho) === fotos[0].url.length)
        && (fotos.length <= 1 || (Number(linha?.images_qtd) === fotos.length && Number(linha?.images_total) === fotosTotal));
      if (bancoId && linha?.autor_oficial === true && !linha?.author_id
        && linha?.moderation_status === statusModeracao && fotoConfere) {
        return { bancoId, autorId: AUTOR_OFICIAL_PARALELO };
      }
      registrarDiagnosticoBanco({ operacao: 'publicar-post-oficial-rpc-divergencia', categoria: 'banco', status: rpc.status, mensagemAdmin: 'RPC do post oficial respondeu sem confirmar id/autor/status/foto; nada dado como publicado.', em: Date.now() });
      return null;
    }
    diagnosticoRpcAdmin('publicar-post-oficial-rpc', rpc);
    if (!rpc.ausente) return null;
    if (fotos.length > 1) return null; // conjunto exige SQL 26
    // Sem SQL 24: segue para o insert direto antigo abaixo.
  } else {
    // Pessoal (comum ou @leandro) foto/vídeo pela RPC do SQL 24: grava como dono, força
    // retido com mídia e devolve id/status/tamanhos sem ecoar a
    // mídia — relê baixando data URL inteiro com timeout curto era
    // um dos motivos de "não está publicando" (31/12).
    const rpc = await rpcAdminPostOficial('post_criar_midia', {
      p_content: post.texto,
      p_image_url: fotos[0]?.url || null,
      p_images: fotos.length ? fotos : null,
      p_image_description: fotos[0]?.descricao || null,
      p_video_url: post.video || null,
      p_ad_cues: post.adCues && post.adCues.length ? post.adCues : null,
      p_ad_audio_url: post.adAudio || null,
      p_visibility: visibilidade,
      p_community_name: post.comunidade || null,
    }, sessao, 60000);
    if (rpc.ok) {
      const linha = (rpc.dados && typeof rpc.dados === 'object' && !Array.isArray(rpc.dados))
        ? rpc.dados as Record<string, unknown> : null;
      const bancoId = typeof linha?.id === 'string' ? linha.id : '';
      const fotoConfere = (!fotos.length || Number(linha?.image_url_tamanho) === fotos[0].url.length)
        && (fotos.length <= 1 || (Number(linha?.images_qtd) === fotos.length && Number(linha?.images_total) === fotosTotal));
      const videoConfere = !post.video || Number(linha?.video_url_tamanho) === post.video.length;
      const statusEsperado = fotos.length || post.video ? 'retido' : 'liberado';
      if (bancoId && linha?.author_id === sessao.usuarioId && linha?.autor_oficial !== true
        && linha?.moderation_status === statusEsperado && fotoConfere && videoConfere) {
        return { bancoId, autorId: sessao.usuarioId };
      }
      registrarDiagnosticoBanco({ operacao: 'publicar-post-rpc-divergencia', categoria: 'banco', status: rpc.status, mensagemAdmin: 'RPC de publicação comum respondeu sem confirmar id/autor/status/tamanho da mídia; nada dado como publicado.', em: Date.now() });
      return null;
    }
    if (!rpc.ausente) {
      diagnosticoRpcAdmin('publicar-post-rpc', rpc);
      return null;
    }
    if (fotos.length > 1) {
      registrarDiagnosticoBanco({ operacao: 'publicar-post-fotos-sem-sql26', categoria: 'sql', mensagemAdmin: 'Post com várias fotos exige o SQL 26 inteiro; nada publicado sem o conjunto.', em: Date.now() });
      return null;
    }
    // Sem SQL 24: insert direto abaixo, com timeout maior p/ mídia.
  }
  const corpoNovo: Record<string, unknown> = {
    author_id: oficialPost ? null : sessao.usuarioId,
    ...(oficialPost ? { autor_oficial: true } : {}),
    content: post.texto,
    image_url: fotos[0]?.url || null,
    images: fotos.length ? fotos : null,
    video_url: post.video || null,
    ad_cues: post.adCues && post.adCues.length ? post.adCues : null,
    ad_audio_url: post.adAudio || null,
    image_description: fotos[0]?.descricao || null,
    visibility: visibilidade,
    community_name: post.comunidade || null,
    moderation_status: statusModeracao,
  };
  // Retorno mínimo (só id): foto/vídeo em data URL não volta ecoado
  // no INSERT; a relê abaixo confere mídia/status/autor de verdade.
  const tentar = async (corpo: Record<string, unknown>) => fetchComTimeout(`${cfg.url}/rest/v1/posts?select=id`, {
    method: 'POST',
    headers: { ...cabecalhos(cfg.chave, sessao.accessToken), Prefer: 'return=representation' },
    body: JSON.stringify(corpo),
  }, 60000);
  // Variantes sem colunas opcionais VAZIAS: post oficial de foto sem
  // audiodescrição não pode cair porque o SQL 19 (ad_cues/ad_audio_url)
  // ainda não rodou — era o defeito provado 30/12 (retido não guardava,
  // aprovar não gravava, F5 fila vazia/total 0). Coluna com dado nunca
  // é descartada: AD/vídeo/retido/privado/oficial sem a coluna dele
  // recusa honesto em vez de perder conteúdo ou vazar.
  const variantes: Record<string, unknown>[] = [corpoNovo];
  let baseVariante: Record<string, unknown> = corpoNovo;
  if (fotos.length <= 1) { const semImages = { ...corpoNovo }; delete semImages.images; variantes.push(semImages); baseVariante = semImages; }
  const semAd: Record<string, unknown> = { ...baseVariante };
  if (!post.adCues?.length && !post.adAudio) { delete semAd.ad_cues; delete semAd.ad_audio_url; variantes.push(semAd); }
  const semVideo: Record<string, unknown> = { ...semAd };
  if (!post.video) { delete semVideo.video_url; variantes.push(semVideo); }
  const semComunidade: Record<string, unknown> = { ...semVideo };
  if (!post.comunidade) { delete semComunidade.community_name; variantes.push(semComunidade); }
  if (!oficialPost && visibilidade === 'publico' && statusModeracao === 'liberado' && !post.video) {
    const legado: Record<string, unknown> = { ...semComunidade };
    delete legado.visibility; delete legado.moderation_status;
    variantes.push(legado);
  }
  try {
    let resp: Response | null = null;
    for (let i = 0; i < variantes.length; i++) {
      resp = await tentar(variantes[i]);
      if (resp.ok) break;
      const texto = await resp.clone().text().catch(() => '');
      const colunaAusente = /visibility|community_name|moderation_status|video_url|ad_cues|ad_audio_url|autor_oficial|images|PGRST204|schema cache/i.test(texto);
      if (!colunaAusente || i === variantes.length - 1) {
        await registrarDiagnosticoBancoResposta(oficialPost ? 'publicar-post-oficial' : 'publicar-post', resp);
        return null;
      }
    }
    if (!resp?.ok) return null;
    const linhas = (await resp.json().catch(() => [])) as { id?: string; autor_oficial?: boolean; author_id?: string | null }[];
    const bancoId = Array.isArray(linhas) ? linhas[0]?.id : undefined;
    if (!bancoId) {
      // Insert 201 sem linha = SELECT/RLS não enxerga a linha nova
      // (oficial author_id null fora do feed_pode_ver_post antigo).
      registrarDiagnosticoBanco({ operacao: oficialPost ? 'publicar-post-oficial-sem-retorno' : 'publicar-post-sem-retorno', categoria: 'permissao', status: resp.status, mensagemAdmin: 'Insert respondeu sem linha: a policy de SELECT não enxerga o post novo. Confira SQL 21 (feed_pode_ver_post com LEFT JOIN e posts_leitura_feed_publico). Nada dado como publicado.', em: Date.now() });
      return null;
    }
    // Relê conferindo foto/vídeo/status: gravado de verdade, não só 201.
    // A relê também degrada sem colunas opcionais vazias (SQL 19).
    const selectsVolta = [
      'id,image_url,images,video_url,ad_cues,ad_audio_url,moderation_status,autor_oficial,author_id',
      'id,image_url,video_url,ad_cues,ad_audio_url,moderation_status,autor_oficial,author_id',
      'id,image_url,video_url,moderation_status,autor_oficial,author_id',
      'id,image_url,moderation_status,autor_oficial,author_id',
      'id,image_url,moderation_status',
    ];
    let linha: Record<string, unknown> | undefined;
    for (const select of selectsVolta) {
      const volta = await linhasBanco<Record<string, unknown>>(
        `posts?select=${select}&id=eq.${encodeURIComponent(bancoId)}`, 60000,
      ).catch(() => null);
      if (volta?.[0]) { linha = volta[0]; break; }
      if (volta && volta.length === 0) break;
    }
    if (!linha) {
      registrarDiagnosticoBanco({ operacao: oficialPost ? 'publicar-post-oficial-releitura' : 'publicar-post-releitura', categoria: 'permissao', mensagemAdmin: 'Post inserido mas a relê não achou a linha: SELECT/RLS não enxerga o post. Confira SQL 21 (feed_pode_ver_post com LEFT JOIN e posts_leitura_feed_publico). Não confirmado.', em: Date.now() });
      return null;
    }
    const divergiu = (campo: string) => {
      registrarDiagnosticoBanco({ operacao: oficialPost ? 'publicar-post-oficial-divergencia' : 'publicar-post-divergencia', categoria: 'banco', mensagemAdmin: `Relê do post divergiu em ${campo}; nada dado como publicado.`, em: Date.now() });
      return null;
    };
    if (oficialPost && 'autor_oficial' in linha && linha.autor_oficial !== true) return divergiu('autor_oficial');
    if (oficialPost && linha.author_id) return divergiu('author_id do oficial');
    if (fotos.length && linha.image_url !== fotos[0].url) return divergiu('foto');
    if (fotos.length > 1) {
      const voltaFotos = fotosDoBanco(linha.images);
      if (voltaFotos.length !== fotos.length
        || voltaFotos.some((f, i) => f.url !== fotos[i].url || f.descricao !== fotos[i].descricao)) return divergiu('conjunto de fotos');
    }
    if (post.video && linha.video_url !== post.video) return divergiu('video');
    if (post.adAudio && linha.ad_audio_url !== post.adAudio) return divergiu('audiodescricao gravada');
    if (post.adCues && post.adCues.length) {
      const voltaCues = validarCuesAudiodescricao(linha.ad_cues);
      if (voltaCues.erro || JSON.stringify(voltaCues.cues) !== JSON.stringify(post.adCues)) return divergiu('audiodescricao em texto');
    }
    if (linha.moderation_status && linha.moderation_status !== statusModeracao) return divergiu('moderation_status');
    return { bancoId, autorId: oficialPost ? AUTOR_OFICIAL_PARALELO : sessao.usuarioId };
  } catch (e) {
    registrarDiagnosticoBanco({ operacao: oficialPost ? 'publicar-post-oficial-rede' : 'publicar-post-rede', categoria: erroTimeoutBanco(e) ? 'timeout' : 'rede', mensagemAdmin: erroTimeoutBanco(e) ? 'Timeout gravando post; nada confirmado.' : 'Falha de rede gravando post; nada confirmado.', em: Date.now() });
    return null;
  }
}

// Decisão de moderação gravada e relida no banco (post/momento/
// tópico/mural): aprovar só libera na tela depois desta confirmação;
// falhar mantém retido, sem sucesso falso e sem sumir no F5.
export type TipoModeracaoBanco = 'post' | 'momento' | 'topico' | 'mural';
const TABELA_MODERACAO: Record<TipoModeracaoBanco, string> = {
  post: 'posts', momento: 'momentos', topico: 'forum_topics', mural: 'forum_mural',
};
export async function decidirModeracaoBanco(
  tipo: TipoModeracaoBanco,
  bancoId: string,
  decisao: 'aprovar' | 'rejeitar',
): Promise<boolean> {
  const sessao = await sessaoBancoValida();
  if (!sessao || !bancoId) return false;
  const status = decisao === 'aprovar' ? 'liberado' : 'rejeitado';
  const tabela = TABELA_MODERACAO[tipo];
  if (tipo === 'post' && (await sessaoEhAdminBanco(sessao))) {
    // Aprovar/rejeitar oficial e comum pela RPC is_admin do SQL 23:
    // PATCH direto dependia de UPDATE+SELECT enxergarem a linha.
    const rpc = await rpcAdminPostOficial('admin_post_moderar', {
      p_post_id: bancoId, p_moderation_status: status,
    }, sessao);
    if (rpc.ok) {
      const linha = (rpc.dados && typeof rpc.dados === 'object' && !Array.isArray(rpc.dados))
        ? rpc.dados as Record<string, unknown> : null;
      if (linha?.id === bancoId && linha?.moderation_status === status) return true;
      registrarDiagnosticoBanco({ operacao: 'moderar-post-rpc-divergencia', categoria: 'banco', status: rpc.status, mensagemAdmin: 'RPC de moderação respondeu sem confirmar id/status; decisão NÃO dada como gravada.', em: Date.now() });
      return false;
    }
    diagnosticoRpcAdmin('moderar-post-rpc', rpc);
    if (!rpc.ausente) return false;
    // Sem SQL 24: segue para o PATCH direto antigo abaixo.
  }
  if (tipo !== 'post' && (await sessaoEhAdminBanco(sessao))) {
    const rpc = await rpcAdminPostOficial('admin_moderar_midia', {
      p_tipo: tipo, p_id: bancoId, p_moderation_status: status,
    }, sessao);
    if (rpc.ok) {
      const linha = (rpc.dados && typeof rpc.dados === 'object' && !Array.isArray(rpc.dados))
        ? rpc.dados as Record<string, unknown> : null;
      if (linha?.id === bancoId && linha?.moderation_status === status) return true;
      registrarDiagnosticoBanco({ operacao: `moderar-${tipo}-rpc-divergencia`, categoria: 'banco', status: rpc.status, mensagemAdmin: 'RPC de moderação respondeu sem confirmar id/status; decisão NÃO dada como gravada.', em: Date.now() });
      return false;
    }
    if (!rpc.ausente) {
      diagnosticoRpcAdmin(`moderar-${tipo}-rpc`, rpc);
      return false;
    }
  }
  const resp = await restBanco(`${tabela}?select=id,moderation_status&id=eq.${encodeURIComponent(bancoId)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ moderation_status: status }),
  }).catch(() => null);
  if (!resp?.ok) {
    if (resp) await registrarDiagnosticoBancoResposta(`moderar-${tipo}`, resp);
    return false;
  }
  const linhas = (await resp.json().catch(() => [])) as Record<string, unknown>[];
  if (!Array.isArray(linhas) || !linhas.length) {
    registrarDiagnosticoBanco({ operacao: `moderar-${tipo}-sem-linha`, categoria: 'permissao', status: resp.status, mensagemAdmin: 'PATCH de moderação respondeu sem linha: UPDATE/SELECT RLS filtrou ou id não existe. Para post oficial, confira SQL 21. Decisão NÃO gravada.', em: Date.now() });
    return false;
  }
  const volta = await linhasBanco<Record<string, unknown>>(
    `${tabela}?select=id,moderation_status&id=eq.${encodeURIComponent(bancoId)}`,
  ).catch(() => null);
  return volta?.[0]?.moderation_status === status;
}

// Exclui o post NO BANCO (RLS só deixa o dono). true só se o banco
// confirmou a exclusão — sem isso o post ressuscitaria ao reabrir.
export async function excluirPostBanco(bancoId: string): Promise<boolean> {
  const cfg = base();
  const sessao = await sessaoBancoValida();
  if (!cfg || !sessao) return false;
  try {
    const resp = await fetch(`${cfg.url}/rest/v1/posts?id=eq.${encodeURIComponent(bancoId)}`, {
      method: 'DELETE',
      headers: { ...cabecalhos(cfg.chave, sessao.accessToken), Prefer: 'return=representation' },
    });
    if (!resp.ok) return false;
    const linhas = (await resp.json().catch(() => [])) as unknown[];
    return Array.isArray(linhas) && linhas.length > 0;
  } catch {
    return false;
  }
}

// Reação no ParaLelo: grava/troca (upsert) ou tira (delete). true só
// com confirmação do ParaLelo.
export async function reagirPostBanco(bancoId: string, reacao: string | null): Promise<boolean> {
  const cfg = base();
  const sessao = await sessaoBancoValida();
  if (!cfg || !sessao) return false;
  try {
    if (!reacao) {
      const resp = await fetch(`${cfg.url}/rest/v1/post_reactions?post_id=eq.${encodeURIComponent(bancoId)}&user_id=eq.${encodeURIComponent(sessao.usuarioId)}`, {
        method: 'DELETE', headers: cabecalhos(cfg.chave, sessao.accessToken),
      });
      return resp.ok;
    }
    const resp = await fetch(`${cfg.url}/rest/v1/post_reactions`, {
      method: 'POST',
      headers: { ...cabecalhos(cfg.chave, sessao.accessToken), Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ post_id: bancoId, user_id: sessao.usuarioId, reaction: reacao }),
    });
    return resp.ok;
  } catch {
    return false;
  }
}

// Comentário no ParaLelo, como o autor logado. Devolve o id gravado.
export async function comentarPostBanco(bancoId: string, texto: string): Promise<{ bancoId: string; autorId: string } | null> {
  const cfg = base();
  const sessao = await sessaoBancoValida();
  if (!cfg || !sessao) return null;
  try {
    const resp = await fetch(`${cfg.url}/rest/v1/comments`, {
      method: 'POST',
      headers: { ...cabecalhos(cfg.chave, sessao.accessToken), Prefer: 'return=representation' },
      body: JSON.stringify({ post_id: bancoId, author_id: sessao.usuarioId, content: texto.trim() }),
    });
    if (!resp.ok) return null;
    const linhas = (await resp.json().catch(() => [])) as { id?: string }[];
    const id = Array.isArray(linhas) ? linhas[0]?.id : undefined;
    return id ? { bancoId: id, autorId: sessao.usuarioId } : null;
  } catch {
    return null;
  }
}

// Apaga comentário NO BANCO (dono ou admin, conforme RLS).
export async function excluirComentarioBanco(bancoId: string): Promise<boolean> {
  const cfg = base();
  const sessao = await sessaoBancoValida();
  if (!cfg || !sessao) return false;
  try {
    const resp = await fetch(`${cfg.url}/rest/v1/comments?id=eq.${encodeURIComponent(bancoId)}`, {
      method: 'DELETE',
      headers: { ...cabecalhos(cfg.chave, sessao.accessToken), Prefer: 'return=representation' },
    });
    if (!resp.ok) return false;
    const linhas = (await resp.json().catch(() => [])) as unknown[];
    return Array.isArray(linhas) && linhas.length > 0;
  } catch {
    return false;
  }
}

export async function publicarMomentoBanco(
  momento: Momento,
  perfil?: Perfil,
  statusModeracao: 'liberado' | 'retido' = momento.moderacao?.status === 'retido' ? 'retido' : 'liberado',
): Promise<{ bancoId: string; autorId: string } | null> {
  const sessao = await sessaoBancoValida();
  if (!sessao) return null;
  if (!(await garantirMeuPerfilBanco())) return null;
  void perfil;
  const fotos = normalizarFotos(momento.fotos, momento.foto, momento.fotoDescricao);
  if (validarFotos(fotos)) return null;
  const midia = fotos[0]?.url || momento.video || null;
  const rpcMomento = await rpcAdminPostOficial('momento_criar_midia', {
    p_media_url: midia,
    p_images: fotos.length ? fotos : null,
    p_description: fotos[0]?.descricao || momento.texto || null,
  }, sessao, 60000);
  if (rpcMomento.ok) {
    const linha = (rpcMomento.dados && typeof rpcMomento.dados === 'object' && !Array.isArray(rpcMomento.dados))
      ? rpcMomento.dados as Record<string, unknown> : null;
    const bancoId = typeof linha?.id === 'string' ? linha.id : '';
    const midiaConfere = (!midia || Number(linha?.media_url_tamanho) === midia.length)
      && (fotos.length <= 1 || Number(linha?.images_qtd) === fotos.length);
    const statusEsperado = midia ? 'retido' : 'liberado';
    if (bancoId && linha?.author_id === sessao.usuarioId
      && linha?.moderation_status === statusEsperado && midiaConfere) {
      return { bancoId, autorId: sessao.usuarioId };
    }
    registrarDiagnosticoBanco({ operacao: 'publicar-momento-rpc-divergencia', categoria: 'banco', status: rpcMomento.status, mensagemAdmin: 'RPC do momento respondeu sem confirmar id/autor/status/tamanho; nada dado como publicado.', em: Date.now() });
    return null;
  }
  if (!rpcMomento.ausente) {
    diagnosticoRpcAdmin('publicar-momento-rpc', rpcMomento);
    return null;
  }
  if (fotos.length > 1) return null; // conjunto exige SQL 26
  // Sem SQL 24: caminho direto abaixo.
  const corpo: Record<string, unknown> = {
    author_id: sessao.usuarioId,
    media_url: midia,
    images: fotos.length ? fotos : null,
    description: fotos[0]?.descricao || momento.texto || null,
    moderation_status: statusModeracao,
  };
  let resp = await restBanco('momentos', {
    method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(corpo),
  }, undefined, 60000).catch(() => null);
  if (!resp?.ok) {
    const texto = resp ? await resp.clone().text().catch(() => '') : '';
    // Sem a coluna de moderação, momento retido NÃO grava liberado.
    if (!/moderation_status|PGRST204|schema cache/i.test(texto) || statusModeracao !== 'liberado') {
      if (resp) await registrarDiagnosticoBancoResposta('publicar-momento', resp);
      return null;
    }
    const { moderation_status: _m, ...legado } = corpo;
    resp = await restBanco('momentos', {
      method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(legado),
    }, undefined, 60000).catch(() => null);
    if (!resp?.ok) return null;
  }
  const linhas = (await resp.json().catch(() => [])) as { id?: string }[];
  const bancoId = Array.isArray(linhas) ? linhas[0]?.id : undefined;
  if (!bancoId) return null;
  const volta = await linhasBanco<Record<string, unknown>>(
    `momentos?select=id,media_url,moderation_status&id=eq.${encodeURIComponent(bancoId)}`, 60000,
  ).catch(() => null);
  const linha = volta?.[0];
  if (!linha || (midia && linha.media_url !== midia)) return null;
  if (linha.moderation_status && linha.moderation_status !== statusModeracao) return null;
  return { bancoId, autorId: sessao.usuarioId };
}

// Momentos reais do banco (liberados vigentes + retidos do próprio/
// Admin para a fila). F5/outro aparelho relê daqui, não do aparelho.
export async function buscarMomentosBanco(): Promise<Momento[]> {
  const sessao = await sessaoBancoValida();
  if (!sessao) return [];
  const selects = [
    'id,author_id,media_url,images,description,created_at,expires_at,moderation_status,profiles(name,handle)',
    'id,author_id,media_url,description,created_at,expires_at,moderation_status,profiles(name,handle)',
    'id,author_id,media_url,description,created_at,expires_at,profiles(name,handle)',
  ];
  for (const select of selects) {
    const linhas = await linhasBanco<Record<string, unknown>>(
      `momentos?select=${select}&order=created_at.desc&limit=50`, 30000,
    ).catch(() => null);
    if (!linhas) continue;
    const agora = Date.now();
    return linhas
      .filter((l) => {
        const status = String(l.moderation_status || 'liberado');
        if (status === 'rejeitado') return false;
        const expira = Date.parse(String(l.expires_at || '')) || 0;
        return expira > agora || status === 'retido';
      })
      .map((l): Momento => {
        const midia = typeof l.media_url === 'string' && l.media_url ? l.media_url : undefined;
        const ehVideo = Boolean(midia && /^data:video\//i.test(midia));
        const status = String(l.moderation_status || 'liberado');
        return {
          id: `banco-${String(l.id)}`, bancoId: String(l.id), autorId: String(l.author_id || ''),
          autor: (l.profiles as { name?: string } | null)?.name || 'ParaLelo',
          texto: typeof l.description === 'string' ? l.description : undefined,
          foto: ehVideo ? undefined : normalizarFotos(fotosDoBanco(l.images), midia, String(l.description || ''))[0]?.url,
          fotos: ehVideo ? undefined : normalizarFotos(fotosDoBanco(l.images), midia, String(l.description || '')),
          video: ehVideo ? midia : undefined,
          fotoDescricao: typeof l.description === 'string' ? l.description : undefined,
          moderacao: status === 'retido'
            ? { status: 'retido', motivo: 'moderacao-banco', criadoEm: Date.parse(String(l.created_at || '')) || agora }
            : undefined,
          criadoEm: Date.parse(String(l.created_at || '')) || agora,
        };
      });
  }
  return [];
}

// ---------- Administrador no ParaLelo (nada local) ----------
// O ADM não é conta local do aparelho: é a conta do Supabase Auth
// (e-mail + senha) reconhecida na tabela public.admins pelo SQL v2.
// is_admin() é quem decide — sem linha em admins, não abre, mesmo com
// e-mail/senha certos. Sem SQL v2 rodado, o erro diz isso, sem fingir.
export interface AdminBanco {
  email: string;
  usuarioId: string;
}

export async function verificarAdminBanco(sessaoConferida?: SessaoBanco): Promise<{
  admin: AdminBanco | null;
  erro: string | null;
  sessao: SessaoBanco | null;
  ehAdmin: boolean;
}> {
  const cfg = base();
  if (!cfg) return { admin: null, erro: 'Não foi possível concluir agora. Tente novamente.', sessao: null, ehAdmin: false };
  const sessao = sessaoConferida || await sessaoBancoValida();
  if (!sessao) return { admin: null, erro: null, sessao: null, ehAdmin: false };
  try {
    const { resp, dados, texto } = await fetchJsonComTimeout(`${cfg.url}/rest/v1/rpc/is_admin`, {
      method: 'POST',
      headers: cabecalhos(cfg.chave, sessao.accessToken),
      body: '{}',
    }, 3500);
    if (!resp.ok) {
      if (/is_admin|PGRST202|schema cache|404/i.test(texto) || resp.status === 404)
        return { admin: null, erro: 'Não foi possível concluir agora. Tente novamente.', sessao, ehAdmin: false };
      return { admin: null, erro: 'Não foi possível carregar agora. Tente novamente.', sessao, ehAdmin: false };
    }
    let ehAdmin = dados === true;
    // Link por e-mail pode autenticar outra identidade Auth do mesmo
    // Admin 2012 (Facebook x e-mail), com UUID fora de public.admins.
    // A RPC do SQL 28 só reconcilia se o banco confirmar e-mail exato
    // verificado; sem SQL 28, nada é concedido pelo cliente.
    if (!ehAdmin && sessao.email.trim().toLowerCase() === 'leandrocanuto2012@gmail.com') {
      const reconciliou = await fetchJsonComTimeout(`${cfg.url}/rest/v1/rpc/admin_garantir_acesso_email_verificado`, {
        method: 'POST',
        headers: cabecalhos(cfg.chave, sessao.accessToken),
        body: '{}',
      }, 3500).catch(() => null);
      if (reconciliou?.resp.ok && (reconciliou.dados as { ok?: boolean } | null)?.ok) {
        const reconferiu = await fetchJsonComTimeout(`${cfg.url}/rest/v1/rpc/is_admin`, {
          method: 'POST',
          headers: cabecalhos(cfg.chave, sessao.accessToken),
          body: '{}',
        }, 3500).catch(() => null);
        ehAdmin = Boolean(reconferiu?.resp.ok && reconferiu.dados === true);
      }
    }
    if (!ehAdmin)
      return { admin: null, erro: null, sessao, ehAdmin: false };
    return { admin: { email: sessao.email, usuarioId: sessao.usuarioId }, erro: null, sessao, ehAdmin: true };
  } catch (e) {
    registrarDiagnosticoBanco({
      operacao: 'conferir-admin',
      categoria: erroTimeoutBanco(e) ? 'timeout' : 'rede',
      mensagemAdmin: erroTimeoutBanco(e) ? 'Timeout curto conferindo is_admin; sessão preservada.' : 'Falha de rede conferindo is_admin; sessão preservada.',
      em: Date.now(),
    });
    return { admin: null, erro: 'Não foi possível conferir sua entrada agora. Toque em Tentar novamente.', sessao, ehAdmin: false };
  }
}

export async function entrarAdminBanco(email: string, senha: string): Promise<{ admin: AdminBanco | null; erro: string | null }> {
  if (!email.trim() || !email.includes('@')) return { admin: null, erro: 'Digite o e-mail da conta ParaLelo do administrador.' };
  if (!senha) return { admin: null, erro: 'Digite a senha da conta ParaLelo.' };
  const entrada = await entrarBanco(email, senha);
  if (!entrada.ok) return { admin: null, erro: entrada.mensagem };
  return verificarAdminBanco();
}

// Troca a senha do administrador: confere a atual entrando de
// novo e só então grava a nova no Supabase Auth.
export async function trocarSenhaAdminBanco(input: { senhaAtual: string; novaSenha: string; confirmar: string }): Promise<string | null> {
  const cfg = base();
  if (!cfg) return 'Não foi possível concluir agora. Tente novamente.';
  const sessao = await sessaoBancoValida();
  if (!sessao?.email) return 'Entre na área Admin com o e-mail e a senha da conta primeiro.';
  if (input.novaSenha.length < 6) return 'A senha nova do ParaLelo precisa ter pelo menos 6 caracteres.';
  if (input.novaSenha !== input.confirmar) return 'A senha nova e a confirmação não são iguais.';
  if (input.novaSenha === input.senhaAtual) return 'A senha nova precisa ser diferente da atual.';
  const confere = await entrarBanco(sessao.email, input.senhaAtual);
  if (!confere.ok) return 'A senha atual está incorreta.';
  const novaSessao = await sessaoBancoValida();
  if (!novaSessao) return 'A sessão da conta venceu. Entre de novo.';
  try {
    const resp = await fetch(`${cfg.url}/auth/v1/user`, {
      method: 'PUT',
      headers: cabecalhos(cfg.chave, novaSessao.accessToken),
      body: JSON.stringify({ password: input.novaSenha }),
    });
    if (!resp.ok) return await erroDe(resp);
    return null;
  } catch {
    return 'Sem conexão agora. Confira a internet e tente de novo.';
  }
}

// ---------- Filas do Admin no ParaLelo ----------
// Denúncias, alertas, bloqueios e acessos gravados no Supabase
// (tabelas do SQL v2). Leitura/gestão só do administrador (RLS);
// denúncia/alerta qualquer logado cria. Sem tabela (SQL v2 não
// rodado), devolve erro real — nada de sucesso fingido nem local.
async function restBanco(caminho: string, init?: RequestInit, operacaoDirect?: string, timeoutMs = 10000): Promise<Response | null> {
  const cfg = base();
  const sessao = await sessaoBancoValida();
  if (!cfg || !sessao) {
    if (operacaoDirect) registrarDiagnosticoBanco({
      operacao: operacaoDirect,
      categoria: !cfg ? 'sql' : 'sessao',
      mensagemAdmin: !cfg ? 'Configuração pública do banco ausente no ambiente.' : 'Sem sessão válida ao chamar o Direct.',
      em: Date.now(),
    });
    return null;
  }
  try {
    const resp = await fetchComTimeout(`${cfg.url}/rest/v1/${caminho}`, {
      ...init,
      headers: { ...cabecalhos(cfg.chave, sessao.accessToken), ...(init?.headers || {}) },
    }, timeoutMs);
    if (operacaoDirect && !resp.ok) {
      const dados = (await (resp.clone ? resp.clone() : resp).json().catch(() => null)) as Record<string, unknown> | null;
      const codigo = String(dados?.code || '');
      const detalhe = [dados?.message, dados?.details, dados?.hint].filter(Boolean).join(' · ');
      registrarDiagnosticoBanco({
        operacao: operacaoDirect,
        categoria: categoriaErroDirect(resp.status, codigo),
        status: resp.status,
        codigo: codigo || undefined,
        mensagemAdmin: detalhe || `HTTP ${resp.status} em ${caminho.split('?')[0]}`,
        em: Date.now(),
      });
    }
    return resp;
  } catch (e) {
    if (operacaoDirect) {
      const timeout = e instanceof Error && (e.name === 'AbortError' || /abort|timeout/i.test(e.message));
      registrarDiagnosticoBanco({
        operacao: operacaoDirect,
        categoria: timeout ? 'timeout' : 'rede',
        mensagemAdmin: timeout ? 'Timeout de 10s chamando o Direct.' : 'Falha de rede chamando o Direct.',
        em: Date.now(),
      });
    }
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
  if (!sessao) return { ...vazio, erro: 'Entre na área Admin com a conta ParaLelo.' };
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
    if (!den || !ale || !ace || !blo) return { ...vazio, erro: 'Sem conexão agora.' };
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
    return { ...vazio, erro: 'Não foi possível concluir agora. Tente novamente.' };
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
// Google, Facebook, LinkedIn (OIDC) e X são entradas do Supabase Auth; Instagram
// entra pela conta Meta/Facebook (o Supabase não tem provedor
// Instagram separado — declarado na tela, sem fingir). Cada provedor
// precisa estar ligado no painel do Supabase (Authentication →
// Providers) com as chaves do Leandro fora do chat; desligado, o
// banco devolve o erro na volta e nada é fingido. O link por e-mail
// (magic link) usa o e-mail já configurado no Supabase.
export type ProvedorBanco = 'google' | 'facebook' | 'linkedin_oidc' | 'twitter';

export function entrarComProvedorBanco(provedor: ProvedorBanco, destino?: string): string | null {
  const cfg = base();
  if (!cfg) return 'Não foi possível concluir agora. Tente novamente.';
  // Preserva o convite no redirect da entrada (caso Tanko: Google
  // perdia o ?convite= e o aceite nunca era registrado) e guarda o
  // token na sessão do aparelho como reserva para a volta.
  try {
    const convite = new URLSearchParams(window.location.search).get('convite');
    if (convite) window.sessionStorage.setItem(CHAVE_CONVITE_PENDENTE, convite);
  } catch { /* reserva é bônus; o destino já carrega o convite */ }
  const volta =
    destino ||
    destinoVoltaComConvite(window.location.origin, window.location.pathname, window.location.search);
  window.location.href = montarUrlAutorizacaoBanco(cfg.url, provedor, volta);
  return null;
}

export async function enviarLinkEmailBanco(email: string): Promise<ResultadoBanco> {
  const cfg = base();
  if (!cfg) return { ok: false, mensagem: 'Não foi possível concluir agora. Tente novamente.' };
  if (!email.trim() || !email.includes('@'))
    return { ok: false, mensagem: 'Digite o seu e-mail para receber o link de entrada.' };
  try {
    const resp = await fetchComTimeout(`${cfg.url}/auth/v1/otp`, {
      method: 'POST',
      headers: cabecalhos(cfg.chave),
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        create_user: true,
        options: { email_redirect_to: destinoVoltaComConvite(window.location.origin, window.location.pathname, window.location.search) },
      }),
    });
    if (!resp.ok) return { ok: false, mensagem: await erroDe(resp) };
    return { ok: true, mensagem: 'Link enviado. Abra o seu e-mail e toque no link para entrar no ParaLelo — sem senha.' };
  } catch {
    return { ok: false, mensagem: 'Sem conexão agora. Confira a internet e tente de novo.' };
  }
}

// Volta do login social/link: o Supabase devolve a sessão no
// fragmento da URL (#access_token=...) ou o erro da entrada no
// fragmento/query (?error=...). Captura, limpa a URL (mantendo o
// ?convite=) e devolve erro resumido sem token/código. Antes, erro
// na query e código sem sessão eram ignorados em silêncio e a
// pessoa caía na tela de login sem saber o motivo.
function limparUrlVolta(): void {
  try {
    const q = new URLSearchParams(window.location.search);
    const convite = q.get('convite');
    const aba = q.get('aba');
    const partes = [
      convite ? `convite=${encodeURIComponent(convite)}` : '',
      aba === 'metaverso' || aba === 'redes' ? `aba=${aba}` : '',
    ].filter(Boolean);
    const busca = partes.length ? `?${partes.join('&')}` : '';
    window.history.replaceState(null, '', window.location.pathname + busca);
  } catch {
    /* limpar é cosmético; a decisão da volta não depende disso */
  }
}

export function capturarSessaoBancoDaUrl(): { entrou: boolean; erro: string | null } {
  try {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const busca = new URLSearchParams(window.location.search);
    const erro = hash.get('error_description') || hash.get('error') || busca.get('error_description') || busca.get('error');
    if (erro) {
      limparUrlVolta();
      return { entrou: false, erro: sanitizarErroProvedor(erro) };
    }
    if (hash.get('type')==='recovery'||busca.get('recuperar-senha')==='1') { try{window.sessionStorage.setItem(CHAVE_RECUPERAR_SENHA,'1');}catch{} }
    const token = hash.get('access_token');
    if (!token) {
      if (busca.get('code')) {
        limparUrlVolta();
        return {
          entrou: false,
          erro: 'O login voltou da entrada, mas a sessão não foi confirmada no ParaLelo. Toque no botão de novo ou entre com e-mail e senha.',
        };
      }
      return { entrou: false, erro: null };
    }
    const expiraEm = Number(hash.get('expires_at') || 0) * 1000 || Date.now() + Number(hash.get('expires_in') || 3600) * 1000;
    // O e-mail/id vêm da conferência da sessão (completarSessaoBanco
    // busca o usuário); aqui guardamos o token recebido.
    const gravou = gravarSessaoBanco({
      accessToken: token,
      refreshToken: hash.get('refresh_token') || '',
      expiraEm,
      usuarioId: '',
      email: '',
    });
    limparUrlVolta();
    if (!gravou)
      return {
        entrou: false,
        erro: 'Não foi possível concluir a entrada agora. Tente novamente.',
      };
    return { entrou: true, erro: null };
  } catch {
    return {
      entrou: false,
      erro: 'O login voltou da entrada, mas não consegui concluir a entrada neste aparelho. Tente de novo ou entre com e-mail e senha.',
    };
  }
}

// Completa a sessão vinda do login social/link: busca id/e-mail do
// usuário no ParaLelo com o token recebido.
export async function completarSessaoBancoDetalhada(): Promise<ResultadoSessaoBanco> {
  const cfg = base();
  const sessao = lerSessaoBanco();
  if (!cfg || !sessao?.accessToken) {
    return temSessaoBancoParaRestaurar()
      ? { estado: 'transitoria', sessao: null, mensagemUsuario: 'Não foi possível conferir sua entrada agora. Toque em Tentar novamente.' }
      : { estado: 'ausente', sessao: null, mensagemUsuario: null };
  }
  if (sessao.usuarioId && sessao.email && sessao.provedores !== undefined) {
    return { estado: 'valida', sessao, mensagemUsuario: null };
  }
  try {
    const { resp, dados: dadosUsuario, texto: textoUsuario } = await fetchJsonComTimeout(`${cfg.url}/auth/v1/user`, {
      headers: cabecalhos(cfg.chave, sessao.accessToken),
    }, 4000);
    if (!resp.ok) {
      await registrarDiagnosticoBancoResposta('restaurar-sessao-f5', new Response(textoUsuario, { status: resp.status }));
      if (sessao.usuarioId) return { estado: 'valida', sessao, mensagemUsuario: null };
      if (resp.status === 401 || resp.status === 403) {
        gravarSessaoBanco(null);
        return { estado: 'expirada', sessao: null, mensagemUsuario: 'Sua entrada venceu. Entre de novo para continuar.' };
      }
      return { estado: 'transitoria', sessao: null, mensagemUsuario: 'Não foi possível conferir sua entrada agora. Toque em Tentar novamente.' };
    }
    const usuario = (dadosUsuario && typeof dadosUsuario === 'object' ? dadosUsuario : {}) as Record<string, unknown>;
    if (!usuario.id) {
      return sessao.usuarioId
        ? { estado: 'valida', sessao, mensagemUsuario: null }
        : { estado: 'transitoria', sessao: null, mensagemUsuario: 'Não foi possível conferir sua entrada agora. Toque em Tentar novamente.' };
    }
    const completa: SessaoBanco = {
      ...sessao,
      usuarioId: String(usuario.id),
      email: String(usuario.email || sessao.email || ''),
      provedores: provedoresDeUsuario(usuario),
      nomeProvedor: nomeDeUsuario(usuario) || sessao.nomeProvedor || '',
    };
    gravarSessaoBanco(completa);
    return { estado: 'valida', sessao: completa, mensagemUsuario: null };
  } catch (e) {
    const timeout = e instanceof Error && (e.name === 'AbortError' || /abort|timeout/i.test(e.message));
    registrarDiagnosticoBanco({ operacao: 'restaurar-sessao-f5', categoria: timeout ? 'timeout' : 'rede', mensagemAdmin: timeout ? 'Timeout identificando login; token/refresh preservados, sem cair no login.' : 'Falha de rede identificando login; token/refresh preservados.', em: Date.now() });
    return sessao.usuarioId
      ? { estado: 'valida', sessao, mensagemUsuario: null }
      : { estado: 'transitoria', sessao: null, mensagemUsuario: 'Não foi possível conferir sua entrada agora. Toque em Tentar novamente.' };
  }
}

export async function completarSessaoBanco(): Promise<SessaoBanco | null> {
  return (await completarSessaoBancoDetalhada()).sessao;
}

// Resolve a volta do login social/link de ponta a ponta: sessão
// confirmada no ParaLelo + is_admin + perfil no ParaLelo viram destino e
// aviso (lib/volta-login). Nenhum caminho volta calado ao login:
// admin abre Admin, conta existente entra, empresarial pendente
// aguarda, conta nova sem convite ouve o motivo na tela.
export interface ResultadoVoltaLoginBanco extends DecisaoVoltaLogin {
  sessao: SessaoBanco | null;
  perfilBanco: PerfilBanco | null;
  ehAdmin: boolean;
}

async function resolverVoltaLoginBancoSemPrazo(
  volta: { entrou: boolean; erro: string | null },
  contexto: {
    perfilLocalExiste: boolean;
    perfilLocalEmail?: string | null;
    empresaLocalBloqueada: boolean;
    conviteValido: boolean;
    aceiteRegistrado?: boolean;
    conviteNaoConferido?: boolean;
  },
): Promise<ResultadoVoltaLoginBanco> {
  if (volta.erro) {
    const d = decidirVoltaLogin({
      erroProvedor: volta.erro,
      sessaoConfirmada: false,
      ehAdmin: false,
      perfilBanco: null,
      perfilLocalCompativel: false,
      empresaLocalBloqueada: false,
      conviteValido: contexto.conviteValido,
      aceiteRegistrado: contexto.aceiteRegistrado,
    });
    return { ...d, sessao: null, perfilBanco: null, ehAdmin: false };
  }
  const resultadoSessao = await sessaoBancoValidaDetalhada();
  const sessao = resultadoSessao.sessao;
  if (!sessao) {
    const d = decidirVoltaLogin({
      sessaoConfirmada: false,
      ehAdmin: false,
      perfilBanco: null,
      perfilLocalCompativel: false,
      empresaLocalBloqueada: false,
      conviteValido: contexto.conviteValido,
      aceiteRegistrado: contexto.aceiteRegistrado,
      erroTransitorio: resultadoSessao.estado === 'transitoria',
      sessaoExpirada: resultadoSessao.estado === 'expirada',
      conviteNaoConferido: contexto.conviteNaoConferido,
    });
    return { ...d, sessao: null, perfilBanco: null, ehAdmin: false };
  }
  const admin = await verificarAdminBanco(sessao);
  // Perfil dentro do ADM (01/01): a entrada/F5/link por e-mail chama
  // a RPC que vincula @leandro e relê o perfil real antes do gate.
  // Sem isto, o Admin abria com perfil só local e caía em completar
  // cadastro, mesmo com SQL 25 rodado.
  if (admin.ehAdmin) await garantirPerfilAdminLeandroBanco(sessao).catch(() => false);
  const perfil = await buscarPerfilBanco(sessao);
  const emailLocal = (contexto.perfilLocalEmail || '').trim().toLowerCase();
  const perfilLocalCompativel = Boolean(
    !admin.ehAdmin && contexto.perfilLocalExiste && emailLocal && sessao.email && emailLocal === sessao.email.trim().toLowerCase(),
  );
  const erroBanco = admin.ehAdmin ? null : perfil.erro || (!perfil.perfil ? admin.erro : null);
  const d = decidirVoltaLogin({
    sessaoConfirmada: true,
    email: sessao.email,
    ehAdmin: admin.ehAdmin,
    perfilBanco: perfil.perfil
      ? { tipoConta: perfil.perfil.tipoConta, statusEmpresa: perfil.perfil.statusEmpresa }
      : null,
    perfilLocalCompativel,
    empresaLocalBloqueada: perfilLocalCompativel && contexto.empresaLocalBloqueada,
    conviteValido: contexto.conviteValido,
    aceiteRegistrado: contexto.aceiteRegistrado,
    erroBanco,
    erroTransitorio: Boolean(perfil.erro || admin.erro),
    conviteNaoConferido: contexto.conviteNaoConferido,
  });
  // Leitura do perfil recusada pelo ParaLelo não é "conta nova": sem
  // perfil conferido e sem admin, não entra nem acusa falta de
  // convite — mostra o erro real do ParaLelo.
  if (perfil.erro && !admin.ehAdmin && d.destino === 'login') {
    return {
      destino: 'tentar-novamente',
      aviso: 'Não foi possível conferir seu cadastro agora. Sua conta não foi fechada; toque em Tentar novamente.',
      limparSessao: false,
      sessao,
      perfilBanco: null,
      ehAdmin: false,
    };
  }
  return { ...d, sessao, perfilBanco: perfil.perfil, ehAdmin: admin.ehAdmin };
}

// Prazo total curto da conferência de entrada. Se estourar, a tela
// sai do carregando com Tentar novamente/Sair e a sessão válida não
// é apagada nem cai no login; diagnóstico detalhado só no Admin.
export async function resolverVoltaLoginBanco(
  volta: { entrou: boolean; erro: string | null },
  contexto: {
    perfilLocalExiste: boolean;
    perfilLocalEmail?: string | null;
    empresaLocalBloqueada: boolean;
    conviteValido: boolean;
    aceiteRegistrado?: boolean;
    conviteNaoConferido?: boolean;
  },
): Promise<ResultadoVoltaLoginBanco> {
  let relogio: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      resolverVoltaLoginBancoSemPrazo(volta, contexto),
      new Promise<ResultadoVoltaLoginBanco>((resolve) => {
        relogio = setTimeout(() => {
          registrarDiagnosticoBanco({
            operacao: 'conferir-entrada',
            categoria: 'timeout',
            mensagemAdmin: 'Prazo total de 7s conferindo sessão/perfil/Admin; sessão preservada, tela liberada para tentar novamente ou sair.',
            em: Date.now(),
          });
          const sessao = lerSessaoBanco();
          resolve({
            destino: 'tentar-novamente',
            aviso: 'Não foi possível conferir sua entrada agora. Sua conta não foi fechada; toque em Tentar novamente.',
            limparSessao: false,
            sessao: sessao?.usuarioId ? sessao : null,
            perfilBanco: null,
            ehAdmin: false,
          });
        }, 7000);
      }),
    ]);
  } finally {
    if (relogio) clearTimeout(relogio);
  }
}

// Confirmação de WhatsApp gravada NO BANCO (tabela
// whatsapp_confirmacoes, SQL em sql/paralelo-convites.sql). Só é chamada
// depois que o ParaLelo conferiu o código; se a gravação falhar
// (tabela ainda não criada, sem sessão), devolve false e a tela NÃO
// marca confirmado — regra do Leandro: sem banco, não valida feito.
export async function gravarConfirmacaoWhatsAppBanco(numeroMascarado: string): Promise<boolean> {
  const cfg = base();
  const sessao = await sessaoBancoValida();
  if (!cfg || !sessao) return false;
  try {
    const resp = await fetch(`${cfg.url}/rest/v1/whatsapp_confirmacoes`, {
      method: 'POST',
      headers: { ...cabecalhos(cfg.chave, sessao.accessToken), Prefer: 'resolution=merge-duplicates' },
      body: JSON.stringify({
        user_id: sessao.usuarioId,
        numero_mascarado: numeroMascarado,
        metodo: 'business',
        confirmado_em: new Date().toISOString(),
      }),
    });
    return resp.ok;
  } catch {
    return false;
  }
}

// ---------- Direct (mensagens diretas no ParaLelo) ----------
// Tabelas direct_conversas/direct_mensagens/direct_bloqueios do
// sql/paralelo-direct.sql. Sem sessão da conta ou sem SQL rodado, as
// funções devolvem vazio/null/false e a tela avisa — nada fingido.
import type { CategoriaErroDirect, ClienteDirect, DiagnosticoDirect, MensagemDirect, PessoaDirect } from './direct';

async function linhasBanco<T>(caminho: string, timeoutMs = 10000): Promise<T[] | null> {
  const resp = await restBanco(caminho, undefined, undefined, timeoutMs);
  if (!resp || !resp.ok) return null;
  const dados = (await resp.json().catch(() => null)) as T[] | null;
  return Array.isArray(dados) ? dados : null;
}

// Diagnóstico do Direct: detalhe técnico só para o Admin validado.
// Usuário comum recebe aviso simples; aqui nunca vai token, contato
// nem conteúdo de mensagem — só operação/categoria/status/código.
const CHAVE_DIAGNOSTICO_DIRECT = 'paralelo-direct-diagnostico-admin';
let ultimoDiagnosticoDirect: DiagnosticoDirect | null = null;

function categoriaErroDirect(status: number, codigo: string): CategoriaErroDirect {
  if (status === 401 || codigo === 'PGRST301') return 'sessao';
  if (status === 403 || codigo === '42501') return 'permissao';
  if (status === 404 || codigo === '42P01' || codigo === 'PGRST205' || codigo === 'PGRST204') return 'sql';
  if (codigo === '23503') return 'perfil';
  return 'banco';
}

function registrarDiagnosticoDirect(d: DiagnosticoDirect): DiagnosticoDirect {
  ultimoDiagnosticoDirect = d;
  void CHAVE_DIAGNOSTICO_DIRECT;
  return d;
}

export function lerUltimoDiagnosticoDirect(): DiagnosticoDirect | null {
  if (ultimoDiagnosticoDirect) return ultimoDiagnosticoDirect;
  void CHAVE_DIAGNOSTICO_DIRECT;
  return ultimoDiagnosticoDirect;
}

async function linhasDirect<T>(caminho: string, operacao: string): Promise<T[]> {
  const resp = await restBanco(caminho, undefined, operacao);
  if (!resp || !resp.ok) throw new Error('direct-falhou');
  const dados = (await resp.json().catch(() => null)) as T[] | null;
  if (!Array.isArray(dados)) {
    registrarDiagnosticoBanco({ operacao, categoria: 'banco', mensagemAdmin: 'Resposta inesperada do banco no Direct.', em: Date.now() });
    throw new Error('direct-falhou');
  }
  return dados;
}

export interface AberturaDirectBanco {
  cliente: ClienteDirect | null;
  erroUsuario: string | null;
  precisaCadastro: boolean;
}

// Abrir o Direct exige sessão + perfil real vinculado/completo:
// conversa referencia profiles.id, então Admin/login sem perfil
// não cria conversa no escuro nem cai em erro genérico.
export async function abrirDirectBanco(): Promise<AberturaDirectBanco> {
  const sessao = await sessaoBancoValida();
  if (!sessao) {
    registrarDiagnosticoBanco({ operacao: 'abrir-direct', categoria: 'sessao', mensagemAdmin: 'Direct aberto sem sessão válida.', em: Date.now() });
    return { cliente: null, erroUsuario: 'Entre na sua conta ParaLelo para usar o Direct.', precisaCadastro: false };
  }
  const perfil = await buscarPerfilBanco().catch(() => null);
  if (!perfil || perfil.erro) {
    registrarDiagnosticoBanco({ operacao: 'conferir-perfil-direct', categoria: 'banco', mensagemAdmin: perfil?.erro || 'Falha conferindo perfil antes do Direct.', em: Date.now() });
    return { cliente: null, erroUsuario: 'Não foi possível concluir agora. Tente novamente.', precisaCadastro: false };
  }
  if (!perfil.perfil || !perfil.perfil.nome.trim() || !perfil.perfil.usuario.trim() || perfil.perfil.visivelNaRede === null) {
    registrarDiagnosticoBanco({ operacao: 'conferir-perfil-direct', categoria: 'perfil', mensagemAdmin: 'Login existe, mas perfil ausente/incompleto ou visibilidade não confirmada; Direct bloqueado antes de criar conversa.', em: Date.now() });
    return { cliente: null, erroUsuario: 'Complete seu cadastro para usar o Direct.', precisaCadastro: true };
  }
  const meuId = sessao.usuarioId;
  const cliente: ClienteDirect = {
    meuId,
    ultimoErro: null,
    listarConversasBrutas: async () => {
      try {
        return await linhasDirect<{ id: string; participante_a: string; participante_b: string; updated_at: string }>(
          'direct_conversas?select=id,participante_a,participante_b,updated_at&order=updated_at.desc&limit=100',
          'listar-conversas',
        );
      } catch (e) { cliente.ultimoErro = lerUltimoDiagnosticoDirect(); throw e; }
    },
    buscarPessoas: async (ids) => {
      if (!ids.length) return [];
      try {
        const linhas = await linhasDirect<{ id: string; name: string; handle: string | null }>(
          `profiles?select=id,name,handle&id=in.(${ids.join(',')})`,
          'buscar-pessoas-conversas',
        );
        return linhas.map((l) => ({
          id: l.id,
          nome: l.name || 'Pessoa do ParaLelo',
          usuario: l.handle ? `@${String(l.handle).replace(/^@/, '')}` : undefined,
        }));
      } catch (e) { cliente.ultimoErro = lerUltimoDiagnosticoDirect(); throw e; }
    },
    ultimasMensagens: async (conversaIds) => {
      if (!conversaIds.length) return [];
      try {
        return await linhasDirect<{ conversa_id: string; texto: string; created_at: string }>(
          `direct_mensagens?select=conversa_id,texto,created_at&conversa_id=in.(${conversaIds.join(',')})&order=created_at.desc&limit=300`,
          'ultimas-mensagens',
        );
      } catch (e) { cliente.ultimoErro = lerUltimoDiagnosticoDirect(); throw e; }
    },
    listarMensagens: async (conversaId) => {
      try {
        const linhas = await linhasDirect<{
          id: string; conversa_id: string; autor_id: string; texto: string;
          created_at: string; lida_em: string | null;
        }>(
          `direct_mensagens?select=id,conversa_id,autor_id,texto,created_at,lida_em&conversa_id=eq.${encodeURIComponent(conversaId)}&order=created_at.asc&limit=500`,
          'listar-mensagens',
        );
        return linhas.map((l) => ({
          id: l.id,
          conversaId: l.conversa_id,
          autorId: l.autor_id,
          texto: l.texto,
          criadoEm: Date.parse(l.created_at) || 0,
          lidaEm: l.lida_em ? Date.parse(l.lida_em) : null,
        }));
      } catch (e) { cliente.ultimoErro = lerUltimoDiagnosticoDirect(); throw e; }
    },
    buscarConversaDoPar: async (a, b) => {
      const linhas = await linhasDirect<{ id: string }>(
        `direct_conversas?select=id&participante_a=eq.${encodeURIComponent(a)}&participante_b=eq.${encodeURIComponent(b)}&limit=1`,
        'buscar-conversa-par',
      ).catch(() => { cliente.ultimoErro = lerUltimoDiagnosticoDirect(); return null; });
      return linhas && linhas[0] ? linhas[0].id : null;
    },
    criarConversa: async (a, b, criadaPor) => {
      const resp = await restBanco('direct_conversas', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ participante_a: a, participante_b: b, criada_por: criadaPor }),
      }, 'criar-conversa');
      if (!resp || !resp.ok) { cliente.ultimoErro = lerUltimoDiagnosticoDirect(); return null; }
      const linhas = (await resp.json().catch(() => [])) as { id?: string }[];
      return Array.isArray(linhas) && linhas[0]?.id ? linhas[0].id : null;
    },
    enviarMensagem: async (conversaId, autorId, texto) => {
      const resp = await restBanco('direct_mensagens', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ conversa_id: conversaId, autor_id: autorId, texto }),
      }, 'enviar-mensagem');
      if (!resp || !resp.ok) { cliente.ultimoErro = lerUltimoDiagnosticoDirect(); return null; }
      const linhas = (await resp.json().catch(() => [])) as {
        id?: string; conversa_id?: string; autor_id?: string; texto?: string;
        created_at?: string; lida_em?: string | null;
      }[];
      const l = Array.isArray(linhas) ? linhas[0] : undefined;
      if (!l?.id) return null;
      const mensagem: MensagemDirect = {
        id: l.id,
        conversaId: l.conversa_id || conversaId,
        autorId: l.autor_id || autorId,
        texto: l.texto || texto,
        criadoEm: l.created_at ? Date.parse(l.created_at) || Date.now() : Date.now(),
        lidaEm: l.lida_em ? Date.parse(l.lida_em) : null,
      };
      return mensagem;
    },
    bloqueiosMeus: async () => {
      try {
        const linhas = await linhasDirect<{ bloqueado_id: string }>(
          `direct_bloqueios?select=bloqueado_id&bloqueador_id=eq.${encodeURIComponent(meuId)}`,
          'listar-bloqueios',
        );
        return linhas.map((l) => l.bloqueado_id);
      } catch (e) { cliente.ultimoErro = lerUltimoDiagnosticoDirect(); throw e; }
    },
    bloquear: async (bloqueadoId) => {
      const resp = await restBanco('direct_bloqueios', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ bloqueador_id: meuId, bloqueado_id: bloqueadoId }),
      }, 'bloquear');
      if (!resp?.ok) cliente.ultimoErro = lerUltimoDiagnosticoDirect();
      return Boolean(resp?.ok);
    },
    desbloquear: async (bloqueadoId) => {
      const resp = await restBanco(
        `direct_bloqueios?bloqueador_id=eq.${encodeURIComponent(meuId)}&bloqueado_id=eq.${encodeURIComponent(bloqueadoId)}`,
        { method: 'DELETE' },
        'desbloquear',
      );
      if (!resp?.ok) cliente.ultimoErro = lerUltimoDiagnosticoDirect();
      return Boolean(resp?.ok);
    },
  };
  return { cliente, erroUsuario: null, precisaCadastro: false };
}

export async function clienteDirectBanco(): Promise<ClienteDirect | null> {
  return (await abrirDirectBanco()).cliente;
}

// Busca pessoas com conta ParaLelo (para iniciar Direct). Só perfis
// reais do ParaLelo; amigo local sem conta não vira contato inventado.
export async function buscarPerfisBancoResultado(termo: string): Promise<{ pessoas: PessoaDirect[]; erro: string | null }> {
  const sessao = await sessaoBancoValida();
  const t = termo.trim().replace(/^@/, '');
  if (!sessao) {
    registrarDiagnosticoBanco({ operacao: 'buscar-pessoa-direct', categoria: 'sessao', mensagemAdmin: 'Busca do Direct sem sessão válida.', em: Date.now() });
    return { pessoas: [], erro: 'Entre novamente na sua conta ParaLelo para buscar.' };
  }
  if (t.length < 2) return { pessoas: [], erro: null };
  const padrao = encodeURIComponent(`*${t}*`);
  try {
    const linhas = await linhasDirect<{ id: string; name: string; handle: string | null }>(
      `profiles?select=id,name,handle&visivel_na_rede=eq.true&or=(name.ilike.${padrao},handle.ilike.${padrao})&limit=20`,
      'buscar-pessoa-direct',
    );
    return {
      pessoas: linhas
        .filter((l) => l.id !== sessao.usuarioId)
        .map((l) => ({
          id: l.id,
          nome: l.name || 'Pessoa do ParaLelo',
          usuario: l.handle ? `@${String(l.handle).replace(/^@/, '')}` : undefined,
        })),
      erro: null,
    };
  } catch {
    return { pessoas: [], erro: 'Não foi possível concluir agora. Tente novamente.' };
  }
}

export async function buscarPerfisBanco(termo: string): Promise<PessoaDirect[]> {
  return (await buscarPerfisBancoResultado(termo)).pessoas;
}

// Apaga mensagem do Direct NO BANCO (autor ou admin, conforme RLS) —
// usado quando o admin resolve denúncia como "apagar".
export async function excluirMensagemDirectBanco(mensagemId: string): Promise<boolean> {
  const resp = await restBanco(`direct_mensagens?id=eq.${encodeURIComponent(mensagemId)}`, {
    method: 'DELETE',
    headers: { Prefer: 'return=representation' },
  });
  if (!resp || !resp.ok) return false;
  const linhas = (await resp.json().catch(() => [])) as unknown[];
  return Array.isArray(linhas) && linhas.length > 0;
}

// ---------- Procurar amigo / localizar pessoa (2026-12-29) ----------
// Só pessoas realmente cadastradas no ParaLelo (profiles). Nome/@ é
// parcial (L acha quem tem L, LE refina). E-mail/telefone é exato,
// pela função do ParaLelo, só se a pessoa autorizou ser localizada assim
// e o resultado nunca traz e-mail/telefone de ninguém.
export interface PessoaBuscaAmigo {
  id: string;
  nome: string;
  usuario?: string;
  bio?: string;
  foto?: string;
}
export type TipoTermoBusca = 'nome' | 'email' | 'telefone' | 'vazio';
export function classificarTermoBusca(termo: string): TipoTermoBusca {
  const t = termo.trim();
  if (!t) return 'vazio';
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t)) return 'email';
  const digitos = t.replace(/\D/g, '');
  if (/^[+()\d\s.-]+$/.test(t) && digitos.length >= 10) return 'telefone';
  return 'nome';
}
function pessoaBuscaDeLinha(l: Record<string, unknown>): PessoaBuscaAmigo {
  return {
    id: String(l.id),
    nome: typeof l.name === 'string' && l.name ? l.name : 'Pessoa do ParaLelo',
    usuario: typeof l.handle === 'string' && l.handle ? `@${l.handle.replace(/^@/, '')}` : undefined,
    bio: typeof l.bio === 'string' && l.bio ? l.bio : undefined,
    foto: typeof l.avatar_url === 'string' && l.avatar_url ? l.avatar_url : undefined,
  };
}
export async function buscarAmigosBanco(
  termo: string,
): Promise<{ estado: 'sem-sessao' | 'ok' | 'erro'; pessoas: PessoaBuscaAmigo[]; mensagem?: string }> {
  const sessao = await sessaoBancoValida();
  if (!sessao) return { estado: 'sem-sessao', pessoas: [] };
  const tipo = classificarTermoBusca(termo);
  if (tipo === 'vazio') return { estado: 'ok', pessoas: [] };
  try {
    if (tipo === 'email' || tipo === 'telefone') {
      const resp = await restBanco('rpc/buscar_pessoa_contato_exato', {
        method: 'POST',
        body: JSON.stringify({ p_termo: termo.trim() }),
      });
      if (!resp || !resp.ok) {
        return {
          estado: 'erro',
          pessoas: [],
          mensagem: 'Não foi possível concluir agora. Tente novamente.',
        };
      }
      const linhas = (await resp.json().catch(() => [])) as Record<string, unknown>[];
      return { estado: 'ok', pessoas: (Array.isArray(linhas) ? linhas : []).map(pessoaBuscaDeLinha) };
    }
    const limpo = termo.trim().replace(/^@/, '').replace(/[,()*%_\\]/g, ' ').trim();
    if (!limpo) return { estado: 'ok', pessoas: [] };
    const padrao = encodeURIComponent(`*${limpo}*`);
    const [linhas, bloqueios] = await Promise.all([
      linhasBanco<Record<string, unknown>>(
        `profiles?select=id,name,handle,bio,avatar_url&visivel_na_rede=eq.true&or=(name.ilike.${padrao},handle.ilike.${padrao})&limit=20`,
      ),
      linhasBanco<{ bloqueador_id: string; bloqueado_id: string }>(
        `direct_bloqueios?select=bloqueador_id,bloqueado_id&or=(bloqueador_id.eq.${encodeURIComponent(sessao.usuarioId)},bloqueado_id.eq.${encodeURIComponent(sessao.usuarioId)})`,
      ).catch(() => [] as { bloqueador_id: string; bloqueado_id: string }[]),
    ]);
    const bloqueados = new Set<string>();
    for (const b of bloqueios || []) {
      bloqueados.add(b.bloqueador_id === sessao.usuarioId ? b.bloqueado_id : b.bloqueador_id);
    }
    if (linhas === null) {
      // Legado sem coluna visivel_na_rede (SQL de visibilidade não
      // rodado): ninguém some silenciosamente — busca por nome/@
      // continua, com aviso explícito de estado legado.
      const legado = await linhasBanco<Record<string, unknown>>(
        `profiles?select=id,name,handle,bio,avatar_url&or=(name.ilike.${padrao},handle.ilike.${padrao})&limit=20`,
      );
      if (legado === null) {
        return { estado: 'erro', pessoas: [], mensagem: 'Não foi possível concluir agora. Tente novamente.' };
      }
      return {
        estado: 'ok',
        pessoas: legado
          .filter((l) => String(l.id) !== sessao.usuarioId && !bloqueados.has(String(l.id)))
          .map(pessoaBuscaDeLinha),
        mensagem: 'Não foi possível concluir agora. Tente novamente.',
      };
    }
    return {
      estado: 'ok',
      pessoas: linhas
        .filter((l) => String(l.id) !== sessao.usuarioId && !bloqueados.has(String(l.id)))
        .map(pessoaBuscaDeLinha),
    };
  } catch {
    return { estado: 'erro', pessoas: [], mensagem: 'Sem conexão agora para buscar. Tente de novo.' };
  }
}
// Consentimento de localização: a pessoa decide se pode ser achada
// pelo e-mail da conta e/ou pelo telefone que ela mesma informar.
export async function salvarLocalizacaoContatoBanco(input: {
  email: boolean;
  telefone: boolean;
  numero?: string;
}): Promise<boolean> {
  const sessao = await sessaoBancoValida();
  if (!sessao) return false;
  const digitos = (input.numero || '').replace(/\D/g, '');
  const resp = await restBanco(`profiles?id=eq.${encodeURIComponent(sessao.usuarioId)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({
      localizar_email: input.email,
      localizar_telefone: input.telefone && digitos.length >= 10,
      telefone_busca: input.telefone && digitos.length >= 10 ? digitos : null,
    }),
  });
  return Boolean(resp?.ok);
}

// Vincula @leandro ao login Admin (regra 01/01) pela RPC do SQL 25,
// que arquiva o @ do órfão sem apagar histórico e recusa @ de
// pessoa real com login. Sem o SQL 25, tenta sincronizar o perfil
// pessoal; se o @ estiver ocupado pelo órfão, grava sem handle e o
// diagnóstico Admin nomeia o SQL 25 — nunca rouba o @ nem apaga.
export async function garantirPerfilAdminLeandroBanco(sessao?: SessaoBanco): Promise<boolean> {
  const cfg = base();
  const atual = sessao || (await sessaoBancoValida());
  if (!cfg || !atual?.usuarioId) return false;
  try {
    const resp = await fetchComTimeout(`${cfg.url}/rest/v1/rpc/admin_garantir_perfil_leandro`, {
      method: 'POST',
      headers: { ...cabecalhos(cfg.chave, atual.accessToken), 'Content-Type': 'application/json' },
      body: '{}',
    });
    if (resp.ok) {
      const dados = (await resp.json().catch(() => null)) as { ok?: boolean } | null;
      if (dados?.ok) return true;
    } else {
      const texto = await registrarDiagnosticoBancoResposta('admin-garantir-perfil-leandro', resp);
      if (/admin_garantir_perfil_leandro|PGRST202|schema cache|404/i.test(texto)) {
        registrarDiagnosticoBanco({ operacao: 'admin-perfil-leandro-sem-sql25', categoria: 'banco', mensagemAdmin: 'RPC admin_garantir_perfil_leandro ausente: rode o SQL 25 inteiro no Supabase do ParaLelo para vincular @leandro ao Admin arquivando o órfão.', em: Date.now() });
      }
    }
  } catch {
    registrarDiagnosticoBanco({ operacao: 'admin-garantir-perfil-leandro-rede', categoria: 'rede', mensagemAdmin: 'Falha de rede vinculando @leandro ao Admin; nada confirmado.', em: Date.now() });
  }
  const perfil = {
    nome: atual.nomeProvedor || 'Leandro', usuario: '@leandro', bio: '', cidade: '', uf: '',
    email: atual.email, whatsapp: '', tipoConta: 'pessoal' as const, visivelNaRede: true,
  } as unknown as Perfil;
  return sincronizarPerfilBanco(perfil);
}

// Logado sem linha em profiles quebrava a FK de amizades (caso
// Tanko 30/12): garante perfil mínimo real vinculado ao login antes
// de gravar relação. Comum nasce INVISÍVEL; Admin garante @leandro.
export async function garantirMeuPerfilBanco(): Promise<boolean> {
  const sessao = await sessaoBancoValida();
  if (!sessao?.usuarioId) return false;
  if (await sessaoEhAdminBanco(sessao)) return garantirPerfilAdminLeandroBanco(sessao);
  const atual = await buscarPerfilBanco(sessao).catch(() => null);
  if (atual?.perfil) return true;
  if (atual?.erro) return false;
  const baseHandle = (sessao.email.split('@')[0] || 'pessoa').toLowerCase().replace(/[^a-z0-9_]/g,'').slice(0,20) || 'pessoa';
  const perfilMinimo = {
    nome: sessao.nomeProvedor || baseHandle,
    usuario: `@${baseHandle}${sessao.usuarioId.replace(/-/g,'').slice(0,4)}`,
    bio: '', cidade:'', uf:'', email:sessao.email, whatsapp:'', tipoConta:'pessoal' as const, visivelNaRede:false,
  } as unknown as Perfil;
  return sincronizarPerfilBanco(perfilMinimo);
}

export async function adicionarAmigoBanco(pessoaId: string): Promise<{ ok: boolean; mensagem: string }> {
  const sessao = await sessaoBancoValida();
  if (!sessao) return { ok: false, mensagem: 'Entre na conta ParaLelo para adicionar amigo. Nada foi fingido.' };
  if (pessoaId === AUTOR_OFICIAL_PARALELO) return { ok: false, mensagem: 'O ParaLelo · Admin não é um perfil de amigo.' };
  if (!(await garantirMeuPerfilBanco())) {
    registrarDiagnosticoBanco({operacao:'amizade-sem-perfil',categoria:'banco',mensagemAdmin:'Solicitação não gravada: login sem perfil vinculado e criação do perfil mínimo falhou.',em:Date.now()});
    return { ok:false, mensagem:'Complete seu cadastro para adicionar amigo. Nada foi fingido.' };
  }
  if (!pessoaId || pessoaId === sessao.usuarioId) return { ok: false, mensagem: 'Essa pessoa não pode ser adicionada.' };
  // Amizade só ativa com aceite dos dois lados (30/12/2026): nasce
  // solicitação pendente, igual ao vínculo medicinal (estados
  // separados). Sem o SQL de saúde, avisa honesto — nada fingido.
  const resp = await restBanco('amizades', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ solicitante_id: sessao.usuarioId, amigo_id: pessoaId, status: 'pendente' }),
  });
  if (!resp?.ok) {
    const texto = resp ? await registrarDiagnosticoBancoResposta('solicitar-amizade', resp) : '';
    if (!resp) registrarDiagnosticoBanco({operacao:'solicitar-amizade',categoria:'rede',mensagemAdmin:'Sem resposta gravando solicitação de amizade.',em:Date.now()});
    if (/status|PGRST204|schema cache/i.test(texto))
      return { ok: false, mensagem: 'Não foi possível concluir agora. Tente novamente.' };
    if (/foreign key|23503/i.test(texto))
      return { ok: false, mensagem: 'Complete seu cadastro para adicionar amigo. Nada foi fingido.' };
    if (/duplicate|unique|23505/i.test(texto))
      return { ok: false, mensagem: 'Já existe solicitação ou amizade com essa pessoa. Não duplicamos.' };
    return { ok: false, mensagem: 'Não foi gravado a solicitação de amizade. Tente de novo — nada foi fingido.' };
  }
  const voltaAmigo = await linhasBanco<Record<string, unknown>>(
    `amizades?select=solicitante_id,amigo_id,status&solicitante_id=eq.${sessao.usuarioId}&amigo_id=eq.${encodeURIComponent(pessoaId)}`,
  ).catch(() => null);
  if (!voltaAmigo?.length) return { ok: false, mensagem: 'Não consegui confirmar a solicitação. Tente de novo.' };
  return { ok: true, mensagem: 'Solicitação de amizade enviada e gravada. Só vira amizade quando a pessoa aceitar. ✓' };
}

// ---------- Procurar nas áreas: Farmácias, Clínicas, Médicos,
// Mentores e Fóruns (ordem do Leandro, 2026-12-29) ----------
// Mesmo padrão de Amigos: só cadastro real do ParaLelo, estado vazio
// honesto, sem sessão aviso para entrar sem fingir busca. Empresa
// pendente/rejeitada nunca aparece como ativa. Nada inventado:
// endereço, convênio, horário e contato só os que a própria empresa
// cadastrou como dado público aprovado.
export type AreaBuscaEmpresa = 'farmacias' | 'clinicas' | 'medicos' | 'terapias';
export interface EmpresaBusca {
  id: string;
  nome: string;
  usuario?: string;
  segmento: string;
  especialidades?: string;
  descricao?: string;
  cidade?: string;
  uf?: string;
  horarios?: string;
  acessibilidadeLocal?: string[];
  contatoPublico?: string;
  site?: string;
  foto?: string;
  registroProfissional?: string;
  enderecoPublico?: string;
  atendimentoOnline?: boolean;
  entregaRetirada?: string;
  tiposTerapia?: string;
  modalidadeSessao?: string;
}
const SEGMENTOS_POR_AREA: Record<AreaBuscaEmpresa, string[]> = SEGMENTOS_POR_AREA_SAUDE;
function normalizarBusca(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}
async function idsBloqueadosBanco(meuId: string): Promise<Set<string>> {
  const bloqueios = await linhasBanco<{ bloqueador_id: string; bloqueado_id: string }>(
    `direct_bloqueios?select=bloqueador_id,bloqueado_id&or=(bloqueador_id.eq.${encodeURIComponent(meuId)},bloqueado_id.eq.${encodeURIComponent(meuId)})`,
  ).catch(() => [] as { bloqueador_id: string; bloqueado_id: string }[]);
  const ids = new Set<string>();
  for (const b of bloqueios || []) ids.add(b.bloqueador_id === meuId ? b.bloqueado_id : b.bloqueador_id);
  return ids;
}
export async function buscarEmpresasBanco(
  area: AreaBuscaEmpresa,
  termo: string,
): Promise<{ estado: 'sem-sessao' | 'ok' | 'erro'; empresas: EmpresaBusca[]; mensagem?: string }> {
  const sessao = await sessaoBancoValida();
  if (!sessao) return { estado: 'sem-sessao', empresas: [] };
  try {
    const [linhas, bloqueados] = await Promise.all([
      (async () => {
        const rpc = await restBanco('rpc/buscar_empresas_aprovadas', { method: 'POST', body: '{}' }).catch(() => null);
        if (rpc?.ok) {
          const dados = (await rpc.json().catch(() => null)) as Record<string, unknown>[] | null;
          if (Array.isArray(dados)) return dados;
        }
        return linhasBanco<Record<string, unknown>>(
          'profiles?select=id,name,handle,bio,avatar_url,account_type,business_status' +
            '&account_type=eq.empresarial&business_status=eq.aprovada&visivel_na_rede=eq.true&order=name.asc&limit=100',
        );
      })(),
      idsBloqueadosBanco(sessao.usuarioId),
    ]);
    if (linhas === null) {
      return { estado: 'erro', empresas: [], mensagem: 'Não foi possível concluir agora a busca agora. Tente de novo em instantes.' };
    }
    const t = normalizarBusca(termo.replace(/^@/, ''));
    const segmentos = SEGMENTOS_POR_AREA[area];
    const empresas: EmpresaBusca[] = [];
    for (const l of linhas) {
      const dados = (l.business_data || {}) as Record<string, unknown>;
      const segmento = typeof dados.segmento === 'string' ? dados.segmento : '';
      if (!segmentos.includes(segmento)) continue;
      if (bloqueados.has(String(l.id))) continue;
      // Médicos: só quem declarou registro profissional no cadastro
      // exigente — farmácia não entra como médico.
      if (area === 'medicos' && !(typeof dados.registroProfissional === 'string' && dados.registroProfissional.trim())) continue;
      const empresa: EmpresaBusca = {
        id: String(l.id),
        nome: typeof dados.nome === 'string' && dados.nome ? dados.nome : String(l.name || 'Empresa do ParaLelo'),
        usuario: typeof l.handle === 'string' && l.handle ? `@${l.handle.replace(/^@/, '')}` : undefined,
        segmento,
        especialidades: typeof dados.especialidades === 'string' && dados.especialidades ? dados.especialidades : undefined,
        descricao: typeof dados.descricao === 'string' && dados.descricao ? dados.descricao : undefined,
        cidade: typeof dados.cidade === 'string' && dados.cidade ? dados.cidade : undefined,
        uf: typeof dados.uf === 'string' && dados.uf ? dados.uf : undefined,
        horarios: typeof dados.horarios === 'string' && dados.horarios ? dados.horarios : undefined,
        acessibilidadeLocal: Array.isArray(dados.acessibilidadeLocal)
          ? (dados.acessibilidadeLocal as unknown[]).filter((a): a is string => typeof a === 'string')
          : undefined,
        contatoPublico:
          (typeof dados.whatsapp === 'string' && dados.whatsapp) ||
          (typeof dados.telefone === 'string' && dados.telefone) ||
          (typeof dados.email === 'string' && dados.email) ||
          undefined,
        site: typeof dados.site === 'string' && dados.site ? dados.site : undefined,
        foto: typeof l.avatar_url === 'string' && l.avatar_url ? l.avatar_url : undefined,
        registroProfissional: typeof dados.registroProfissional === 'string' ? dados.registroProfissional : undefined,
        enderecoPublico: [dados.endereco, dados.numero, dados.bairro].filter((v) => typeof v === 'string' && v).join(', ') || undefined,
        atendimentoOnline: dados.atendimentoOnline === true,
        entregaRetirada: typeof dados.entregaRetirada === 'string' ? dados.entregaRetirada : undefined,
        tiposTerapia: typeof dados.tiposTerapia === 'string' ? dados.tiposTerapia : undefined,
        modalidadeSessao: typeof dados.modalidadeSessao === 'string' ? dados.modalidadeSessao : undefined,
      };
      if (t) {
        const texto = normalizarBusca(
          [empresa.nome, empresa.usuario || '', empresa.segmento, empresa.especialidades || '',
           empresa.descricao || '', empresa.cidade || '', empresa.uf || ''].join(' '),
        );
        if (!texto.includes(t)) continue;
      }
      empresas.push(empresa);
    }
    return { estado: 'ok', empresas: empresas.slice(0, 30) };
  } catch {
    return { estado: 'erro', empresas: [], mensagem: 'Sem conexão agora para buscar. Tente de novo.' };
  }
}

// Mentores: só quem se declarou mentor no próprio perfil, gravado no
// banco (colunas mentor/mentor_area do sql/paralelo-buscas-areas.sql).
// Sem declaração, ninguém é listado como mentor.
export interface MentorBusca {
  id: string;
  nome: string;
  usuario?: string;
  area?: string;
  bio?: string;
  foto?: string;
}
export async function buscarMentoresBanco(
  termo: string,
): Promise<{ estado: 'sem-sessao' | 'ok' | 'erro'; mentores: MentorBusca[]; mensagem?: string }> {
  const sessao = await sessaoBancoValida();
  if (!sessao) return { estado: 'sem-sessao', mentores: [] };
  try {
    const [linhas, bloqueados] = await Promise.all([
      linhasBanco<Record<string, unknown>>(
        'profiles?select=id,name,handle,bio,avatar_url,mentor,mentor_area&mentor=eq.true&visivel_na_rede=eq.true&order=name.asc&limit=100',
      ),
      idsBloqueadosBanco(sessao.usuarioId),
    ]);
    if (linhas === null) {
      return {
        estado: 'erro', mentores: [],
        mensagem: 'Não foi possível concluir agora. Tente novamente.',
      };
    }
    const t = normalizarBusca(termo.replace(/^@/, ''));
    const mentores = linhas
      .filter((l) => String(l.id) !== sessao.usuarioId && !bloqueados.has(String(l.id)))
      .map((l): MentorBusca => ({
        id: String(l.id),
        nome: typeof l.name === 'string' && l.name ? l.name : 'Mentor do ParaLelo',
        usuario: typeof l.handle === 'string' && l.handle ? `@${l.handle.replace(/^@/, '')}` : undefined,
        area: typeof l.mentor_area === 'string' && l.mentor_area ? l.mentor_area : undefined,
        bio: typeof l.bio === 'string' && l.bio ? l.bio : undefined,
        foto: typeof l.avatar_url === 'string' && l.avatar_url ? l.avatar_url : undefined,
      }))
      .filter((m) => !t || normalizarBusca([m.nome, m.usuario || '', m.area || '', m.bio || ''].join(' ')).includes(t));
    return { estado: 'ok', mentores: mentores.slice(0, 30) };
  } catch {
    return { estado: 'erro', mentores: [], mensagem: 'Sem conexão agora para buscar. Tente de novo.' };
  }
}
export async function salvarDeclaracaoMentorBanco(input: {
  mentor: boolean;
  area?: string;
}): Promise<{ ok: boolean; mensagem: string }> {
  const sessao = await sessaoBancoValida();
  if (!sessao) return { ok: false, mensagem: 'Entre na conta ParaLelo para se declarar mentor. Nada foi fingido.' };
  if (input.mentor && !(input.area || '').trim()) {
    return { ok: false, mensagem: 'Escreva a área em que você pode mentorar (ex.: Negócios, Estudos).' };
  }
  const resp = await restBanco(`profiles?id=eq.${encodeURIComponent(sessao.usuarioId)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ mentor: input.mentor, mentor_area: input.mentor ? (input.area || '').trim() : null }),
  });
  if (!resp?.ok) {
    return { ok: false, mensagem: 'Não foi possível concluir agora. Tente novamente.' };
  }
  return {
    ok: true,
    mensagem: input.mentor
      ? 'Você se declarou mentor e isso foi gravado. Quem procurar mentor pode te encontrar. ✓'
      : 'Declaração de mentor retirada e gravada.',
  };
}

// Fóruns: procurar fórum/tópico existente no ParaLelo (communities +
// forum_topics). A busca não cria fórum nenhum.
export interface ForumBusca {
  id: string;
  nome: string;
  descricao?: string;
}
export interface TopicoBusca {
  id: string;
  titulo: string;
  texto: string;
  comunidade?: string;
  autor: string;
  autorId: string;
  criadoEm: number;
}
export async function buscarForunsBanco(
  termo: string,
): Promise<{ estado: 'sem-sessao' | 'ok' | 'erro'; foruns: ForumBusca[]; topicos: TopicoBusca[]; mensagem?: string }> {
  const sessao = await sessaoBancoValida();
  if (!sessao) return { estado: 'sem-sessao', foruns: [], topicos: [] };
  try {
    const [comunidades, topicos] = await Promise.all([
      linhasBanco<Record<string, unknown>>('communities?select=id,name,description&order=name.asc&limit=100'),
      linhasBanco<Record<string, unknown>>(
        'forum_topics?select=id,title,content,community_id,author_id,created_at,profiles(name)&order=created_at.desc&limit=100',
      ),
    ]);
    if (comunidades === null || topicos === null) {
      return { estado: 'erro', foruns: [], topicos: [], mensagem: 'Não foi possível concluir agora a busca de fóruns agora. Tente de novo em instantes.' };
    }
    const t = normalizarBusca(termo);
    const nomeComunidade = new Map(comunidades.map((c) => [String(c.id), String(c.name || '')]));
    const foruns = comunidades
      .map((c): ForumBusca => ({
        id: String(c.id),
        nome: String(c.name || 'Fórum do ParaLelo'),
        descricao: typeof c.description === 'string' && c.description ? c.description : undefined,
      }))
      .filter((f) => !t || normalizarBusca(`${f.nome} ${f.descricao || ''}`).includes(t));
    const topicosBusca = topicos
      .map((l): TopicoBusca => ({
        id: String(l.id),
        titulo: String(l.title || 'Tópico'),
        texto: String(l.content || ''),
        comunidade: l.community_id ? nomeComunidade.get(String(l.community_id)) : undefined,
        autor: (l.profiles as { name?: string } | null)?.name || 'ParaLelo',
        autorId: String(l.author_id || ''),
        criadoEm: Date.parse(String(l.created_at || '')) || 0,
      }))
      .filter((x) => !t || normalizarBusca(`${x.titulo} ${x.texto} ${x.comunidade || ''}`).includes(t));
    return { estado: 'ok', foruns: foruns.slice(0, 30), topicos: topicosBusca.slice(0, 30) };
  } catch {
    return { estado: 'erro', foruns: [], topicos: [], mensagem: 'Sem conexão agora para buscar. Tente de novo.' };
  }
}
export async function entrarForumBanco(comunidadeId: string): Promise<{ ok: boolean; mensagem: string }> {
  const sessao = await sessaoBancoValida();
  if (!sessao) return { ok: false, mensagem: 'Entre na conta ParaLelo para entrar no fórum. Nada foi fingido.' };
  const resp = await restBanco('memberships', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ community_id: comunidadeId, user_id: sessao.usuarioId }),
  });
  if (!resp?.ok) return { ok: false, mensagem: 'Não foi gravado sua entrada no fórum. Tente de novo — nada foi fingido.' };
  return { ok: true, mensagem: 'Você entrou no fórum e isso foi gravado. ✓' };
}

// ---------- Mural de avisos dos Fóruns (ordem do Leandro) ----------
// Tabela forum_mural (sql/paralelo-buscas-areas.sql): publicar grava no
// banco e só aparece como publicado depois da confirmação; listar só
// publicação real com autor real; apagar só dono ou admin (RLS).
export interface PublicacaoMural {
  id: string;
  autorId: string;
  autor: string;
  autorUsuario?: string;
  titulo?: string;
  texto: string;
  foto?: string;
  fotos?: FotoPost[];
  fotoDescricao?: string;
  criadoEm: number;
  meu: boolean;
  moderacao?: 'retido' | 'liberado' | 'rejeitado';
}
export async function listarMuralBanco(): Promise<{
  estado: 'sem-sessao' | 'ok' | 'erro';
  publicacoes: PublicacaoMural[];
  mensagem?: string;
}> {
  const sessao = await sessaoBancoValida();
  if (!sessao) return { estado: 'sem-sessao', publicacoes: [] };
  try {
    const [linhas, bloqueados] = await Promise.all([
      linhasBanco<Record<string, unknown>>(
        'forum_mural?select=id,author_id,titulo,texto,foto_url,images,foto_descricao,moderation_status,created_at,profiles(name,handle)' +
          '&order=created_at.desc&limit=50',
      ),
      idsBloqueadosBanco(sessao.usuarioId),
    ]);
    let linhasOk = linhas;
    if (linhasOk === null) {
      linhasOk = await linhasBanco<Record<string, unknown>>(
        'forum_mural?select=id,author_id,titulo,texto,foto_url,foto_descricao,created_at,profiles(name,handle)&order=created_at.desc&limit=50',
      ).catch(() => null);
    }
    if (linhasOk === null) {
      return {
        estado: 'erro', publicacoes: [],
        mensagem: 'Não foi possível concluir agora. Tente novamente.',
      };
    }
    return {
      estado: 'ok',
      publicacoes: linhasOk
        .filter((l) => !bloqueados.has(String(l.author_id)))
        .filter((l) => String(l.moderation_status || 'liberado') === 'liberado' || String(l.author_id) === sessao.usuarioId)
        .map((l): PublicacaoMural => ({
          id: String(l.id),
          autorId: String(l.author_id),
          autor: (l.profiles as { name?: string } | null)?.name || 'ParaLelo',
          autorUsuario: (l.profiles as { handle?: string } | null)?.handle
            ? `@${String((l.profiles as { handle?: string }).handle).replace(/^@/, '')}`
            : undefined,
          titulo: typeof l.titulo === 'string' && l.titulo ? l.titulo : undefined,
          texto: String(l.texto || ''),
          foto: normalizarFotos(fotosDoBanco(l.images), String(l.foto_url || ''), String(l.foto_descricao || ''))[0]?.url,
          fotos: normalizarFotos(fotosDoBanco(l.images), String(l.foto_url || ''), String(l.foto_descricao || '')),
          fotoDescricao: typeof l.foto_descricao === 'string' && l.foto_descricao ? l.foto_descricao : undefined,
          criadoEm: Date.parse(String(l.created_at || '')) || 0,
          meu: String(l.author_id) === sessao.usuarioId,
          moderacao: (['retido', 'liberado', 'rejeitado'].includes(String(l.moderation_status))
            ? String(l.moderation_status) : 'liberado') as PublicacaoMural['moderacao'],
        })),
    };
  } catch {
    return { estado: 'erro', publicacoes: [], mensagem: 'Sem conexão agora para abrir o mural. Tente de novo.' };
  }
}
export async function publicarMuralBanco(input: {
  titulo?: string;
  texto: string;
  foto?: string;
  fotos?: FotoPost[];
  fotoDescricao?: string;
  statusModeracao?: 'liberado' | 'retido';
}): Promise<{ ok: boolean; mensagem: string; id?: string }> {
  const sessao = await sessaoBancoValida();
  if (!sessao) return { ok: false, mensagem: 'Entre na conta ParaLelo para publicar no mural. Nada foi fingido.' };
  if (!input.texto.trim()) return { ok: false, mensagem: 'Escreva o aviso antes de publicar no mural.' };
  const fotos = normalizarFotos(input.fotos, input.foto, input.fotoDescricao);
  const erroFotos = validarFotos(fotos);
  if (erroFotos) return { ok: false, mensagem: erroFotos };
  if (!(await garantirMeuPerfilBanco())) {
    return { ok: false, mensagem: 'Complete seu cadastro para publicar no mural. Nada foi fingido.' };
  }
  const status = input.statusModeracao || 'liberado';
  const resp = await restBanco('forum_mural', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({
      author_id: sessao.usuarioId,
      titulo: (input.titulo || '').trim() || null,
      texto: input.texto.trim(),
      foto_url: fotos[0]?.url || null,
      images: fotos.length ? fotos : null,
      foto_descricao: fotos[0]?.descricao || null,
      moderation_status: status,
    }),
  });
  if (!resp?.ok) {
    if (resp) await registrarDiagnosticoBancoResposta('publicar-mural', resp);
    return { ok: false, mensagem: status === 'retido'
      ? 'Não consegui guardar a foto para verificação agora. Nada foi publicado; tente de novo.'
      : 'Não foi possível concluir agora. Tente novamente.' };
  }
  const linhas = (await resp.json().catch(() => [])) as { id?: string }[];
  const id = Array.isArray(linhas) ? linhas[0]?.id : undefined;
  if (!id) return { ok: false, mensagem: 'Não consegui confirmar a publicação. Tente novamente.' };
  let volta = await linhasBanco<Record<string, unknown>>(
    `forum_mural?select=id,foto_url,images,moderation_status&id=eq.${encodeURIComponent(id)}`,
  ).catch(() => null);
  if (!volta && fotos.length <= 1) volta = await linhasBanco<Record<string, unknown>>(
    `forum_mural?select=id,foto_url,moderation_status&id=eq.${encodeURIComponent(id)}`,
  ).catch(() => null);
  if (!volta?.length || (fotos.length && volta[0].foto_url !== fotos[0].url)
    || (fotos.length > 1 && fotosDoBanco(volta[0].images).length !== fotos.length)) {
    return { ok: false, mensagem: 'Não consegui confirmar a publicação. Tente novamente.' };
  }
  return { ok: true, id, mensagem: status === 'retido'
    ? 'Foto guardada para verificação. Ela só aparece no mural depois da aprovação.'
    : 'Publicado no mural e gravado. ✓' };
}
export async function excluirMuralBanco(id: string): Promise<boolean> {
  const resp = await restBanco(`forum_mural?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { Prefer: 'return=representation' },
  });
  if (!resp || !resp.ok) return false;
  const linhas = (await resp.json().catch(() => [])) as unknown[];
  return Array.isArray(linhas) && linhas.length > 0;
}

// ---------- Ficar visível na rede + Buscar comunidades ----------
// Ordem do Leandro (2026-12-30): check no início do cadastro; só
// visível aparece em busca pública. Alterar depois salva.
export async function salvarVisibilidadeRedeBanco(visivel: boolean): Promise<{ ok: boolean; mensagem: string }> {
  const sessao = await sessaoBancoValida();
  if (!sessao) return { ok: false, mensagem: 'Entre na conta ParaLelo para mudar sua visibilidade. Nada foi fingido.' };
  const resp = await restBanco(`profiles?id=eq.${encodeURIComponent(sessao.usuarioId)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ visivel_na_rede: visivel }),
  });
  if (!resp?.ok) {
    return { ok: false, mensagem: 'Não foi possível concluir agora. Tente novamente.' };
  }
  return {
    ok: true,
    mensagem: visivel
      ? 'Você está visível na rede e isso foi gravado. Quem procurar pode te encontrar. ✓'
      : 'Você saiu das buscas da rede e isso foi gravado.',
  };
}

export interface ComunidadeBanco {
  id: string;
  nome: string;
  descricao?: string;
  tema?: string;
  membros: number;
  jaMembro: boolean;
  solicitacaoPendente: boolean;
}
export async function buscarComunidadesBanco(
  termo: string,
): Promise<{ estado: 'sem-sessao' | 'ok' | 'erro'; comunidades: ComunidadeBanco[]; mensagem?: string }> {
  const sessao = await sessaoBancoValida();
  if (!sessao) return { estado: 'sem-sessao', comunidades: [] };
  try {
    const [comunidades, membros] = await Promise.all([
      linhasBanco<Record<string, unknown>>(
        'communities?select=id,name,description,tema,publica&publica=eq.true&order=name.asc&limit=100',
      ),
      linhasBanco<Record<string, unknown>>('memberships?select=community_id,user_id,status&limit=1000'),
    ]);
    if (comunidades === null) {
      return {
        estado: 'erro', comunidades: [],
        mensagem: 'Não foi possível concluir agora. Tente novamente.',
      };
    }
    const contagem = new Map<string, number>();
    const meuStatus = new Map<string, string>();
    for (const m of membros || []) {
      const cid = String(m.community_id);
      if (m.status !== 'pendente') contagem.set(cid, (contagem.get(cid) || 0) + 1);
      if (String(m.user_id) === sessao.usuarioId) meuStatus.set(cid, String(m.status || 'ativo'));
    }
    const todas = comunidades.map((c): ComunidadeBanco & { publica?: boolean } => ({
      id: String(c.id),
      nome: String(c.name || 'Comunidade do ParaLelo'),
      descricao: typeof c.description === 'string' && c.description ? c.description : undefined,
      tema: typeof c.tema === 'string' && c.tema ? c.tema : undefined,
      membros: contagem.get(String(c.id)) || 0,
      jaMembro: meuStatus.get(String(c.id)) === 'ativo',
      solicitacaoPendente: meuStatus.get(String(c.id)) === 'pendente',
      publica: c.publica !== false,
    }));
    return { estado: 'ok', comunidades: filtrarComunidadesBusca(todas, termo).slice(0, 30) };
  } catch {
    return { estado: 'erro', comunidades: [], mensagem: 'Sem conexão agora para buscar comunidades. Tente de novo.' };
  }
}
export async function entrarComunidadeBanco(comunidadeId: string): Promise<{ ok: boolean; mensagem: string }> {
  const sessao = await sessaoBancoValida();
  if (!sessao) return { ok: false, mensagem: 'Entre na conta ParaLelo para entrar na comunidade. Nada foi fingido.' };
  const resp = await restBanco('memberships', {
    method: 'POST',
    headers: { Prefer: 'resolution=ignore-duplicates,return=representation' },
    body: JSON.stringify({ community_id: comunidadeId, user_id: sessao.usuarioId, status: 'ativo' }),
  });
  if (!resp?.ok) return { ok: false, mensagem: 'Não foi gravado sua entrada na comunidade. Tente de novo — nada foi fingido.' };
  const volta = await linhasBanco<Record<string, unknown>>(
    `memberships?select=community_id,user_id,status&community_id=eq.${encodeURIComponent(comunidadeId)}&user_id=eq.${sessao.usuarioId}`,
  ).catch(() => null);
  if (!volta?.length) return { ok: false, mensagem: 'Não consegui confirmar sua entrada na comunidade. Tente de novo.' };
  return { ok: true, mensagem: 'Você entrou na comunidade e isso foi gravado. ✓' };
}

// ---------- Saúde completa: Médico / Farmácia / Clínica de Terapias
// (30/12/2026) ----------
// Tabelas saude_vinculos, saude_agendamentos e saude_receitas do
// sql/paralelo-saude-completo.sql (pendente Leandro rodar no Supabase do
// ParaLelo). Sem SQL rodado, toda função avisa honestamente que falta
// rodar — nunca finge gravado. RLS: só participantes (e Admin onde
// cabe moderação); receita só médico+paciente+farmácia autorizada.
export const MSG_SQL_SAUDE_PENDENTE =
  'Não foi possível concluir agora. Tente novamente.';

async function erroSaudeBanco(resp: Response | null, padrao: string): Promise<string> {
  if (!resp) return 'Sem conexão agora. Nada foi fingido.';
  const texto = await resp.text().catch(() => '');
  if (/saude_vinculos|saude_agendamentos|saude_receitas|PGRST205|42P01|schema cache|does not exist/i.test(texto))
    return MSG_SQL_SAUDE_PENDENTE;
  if (/exclusion|23P01|conflito/i.test(texto))
    return 'Horário em conflito com outro atendimento já gravado. Escolha outro horário — nada foi duplicado.';
  if (/duplicate|unique|23505/i.test(texto))
    return 'Isso já existe no ParaLelo (duplicado recusado). Nada foi duplicado.';
  if (/bloqueio/i.test(texto)) return 'Não é possível: há bloqueio entre vocês.';
  if (/aprovad|visivel|vinculo|validacao/i.test(texto))
    return 'Não foi possível concluir agora: profissional não aprovado/visível ou vínculo medicinal não ativo.';
  if (/receita|assinatura|documento|avaliacao/i.test(texto))
    return 'Não foi possível concluir agora a receita: só fica pronta com avaliação registrada, documento real anexado e assinatura válida do médico.';
  return padrao;
}

export interface MeuAcessoSaude {
  meuId: string;
  acesso: AcessoSaude;
  tipo: ReturnType<typeof tipoAcessoSaude>;
  nome: string;
  horarios?: string;
  especialidades?: string;
  descricao?: string;
}

export async function meuAcessoSaudeBanco(): Promise<{ estado: 'sem-sessao' | 'ok' | 'erro'; dados: MeuAcessoSaude | null; mensagem?: string }> {
  const sessao = await sessaoBancoValida();
  if (!sessao) return { estado: 'sem-sessao', dados: null };
  const linhas = await linhasBanco<Record<string, unknown>>(
    `profiles?select=id,name,account_type,business_data,business_status,visivel_na_rede&id=eq.${encodeURIComponent(sessao.usuarioId)}`,
  );
  if (!linhas || !linhas.length)
    return { estado: 'erro', dados: null, mensagem: 'Não achei seu perfil no ParaLelo. Entre na conta ParaLelo (Perfil → Conta ParaLelo).' };
  const l = linhas[0];
  const dados = (l.business_data || {}) as Record<string, unknown>;
  const segmento = l.account_type === 'empresarial' && typeof dados.segmento === 'string' ? dados.segmento : null;
  const acesso: AcessoSaude = {
    segmento,
    statusValidacao: typeof l.business_status === 'string' ? l.business_status : null,
    visivelNaRede: l.visivel_na_rede === true,
    registroProfissional: typeof dados.registroProfissional === 'string' ? dados.registroProfissional : null,
  };
  return {
    estado: 'ok',
    dados: {
      meuId: sessao.usuarioId,
      acesso,
      tipo: tipoAcessoSaude(segmento),
      nome: typeof dados.nome === 'string' && dados.nome ? dados.nome : String(l.name || 'Meu perfil'),
      horarios: typeof dados.horarios === 'string' ? dados.horarios : undefined,
      especialidades: typeof dados.especialidades === 'string' ? dados.especialidades : undefined,
      descricao: typeof dados.descricao === 'string' ? dados.descricao : undefined,
    },
  };
}

async function nomesDePerfis(ids: string[]): Promise<Map<string, { nome: string; usuario?: string }>> {
  const unicos = [...new Set(ids.filter(Boolean))];
  const mapa = new Map<string, { nome: string; usuario?: string }>();
  if (!unicos.length) return mapa;
  const linhas = await linhasBanco<{ id: string; name: string; handle: string | null }>(
    `profiles?select=id,name,handle&id=in.(${unicos.join(',')})`,
  );
  for (const l of linhas || [])
    mapa.set(String(l.id), {
      nome: l.name || 'Pessoa do ParaLelo',
      usuario: l.handle ? `@${String(l.handle).replace(/^@/, '')}` : undefined,
    });
  return mapa;
}

// ----- Vínculo médico-paciente -----
export interface VinculoBanco {
  id: string;
  medicoId: string;
  pacienteId: string;
  solicitadoPor: string;
  status: StatusVinculo;
  outroNome: string;
  outroUsuario?: string;
  souMedico: boolean;
  criadoEm: string;
}

export async function listarVinculosBanco(): Promise<{ estado: 'sem-sessao' | 'ok' | 'erro'; vinculos: VinculoBanco[]; mensagem?: string }> {
  const sessao = await sessaoBancoValida();
  if (!sessao) return { estado: 'sem-sessao', vinculos: [] };
  const resp = await restBanco('saude_vinculos?select=*&order=criado_em.desc&limit=200');
  if (!resp?.ok) return { estado: 'erro', vinculos: [], mensagem: await erroSaudeBanco(resp, 'Não foi possível concluir agora a leitura dos vínculos.') };
  const linhas = (await resp.json().catch(() => [])) as Record<string, unknown>[];
  const nomes = await nomesDePerfis(linhas.flatMap((l) => [String(l.medico_id), String(l.paciente_id)]));
  return {
    estado: 'ok',
    vinculos: linhas.map((l) => {
      const souMedico = String(l.medico_id) === sessao.usuarioId;
      const outroId = souMedico ? String(l.paciente_id) : String(l.medico_id);
      return {
        id: String(l.id),
        medicoId: String(l.medico_id),
        pacienteId: String(l.paciente_id),
        solicitadoPor: String(l.solicitado_por),
        status: String(l.status) as StatusVinculo,
        outroNome: nomes.get(outroId)?.nome || 'Pessoa do ParaLelo',
        outroUsuario: nomes.get(outroId)?.usuario,
        souMedico,
        criadoEm: String(l.criado_em || ''),
      };
    }),
  };
}

export async function solicitarVinculoBanco(input: { medicoId: string; pacienteId: string }): Promise<{ ok: boolean; mensagem: string }> {
  const sessao = await sessaoBancoValida();
  if (!sessao) return { ok: false, mensagem: 'Entre na conta ParaLelo para solicitar o vínculo. Nada foi fingido.' };
  if (sessao.usuarioId !== input.medicoId && sessao.usuarioId !== input.pacienteId)
    return { ok: false, mensagem: 'Você só solicita vínculo em que você é o médico ou o paciente.' };
  if (input.medicoId === input.pacienteId) return { ok: false, mensagem: 'Vínculo consigo mesmo não existe.' };
  const resp = await restBanco('saude_vinculos', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({
      medico_id: input.medicoId,
      paciente_id: input.pacienteId,
      solicitado_por: sessao.usuarioId,
      status: 'pendente',
    }),
  });
  if (!resp?.ok) return { ok: false, mensagem: await erroSaudeBanco(resp, 'Não foi gravado a solicitação de vínculo.') };
  return { ok: true, mensagem: 'Solicitação de vínculo medicinal gravada. Só ativa com o aceite do outro lado. ✓' };
}

export async function responderVinculoBanco(id: string, status: StatusVinculo): Promise<{ ok: boolean; mensagem: string }> {
  const resp = await restBanco(`saude_vinculos?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ status, respondido_em: new Date().toISOString() }),
  });
  if (!resp?.ok) return { ok: false, mensagem: await erroSaudeBanco(resp, 'Não foi possível concluir agora essa resposta ao vínculo.') };
  const linhas = (await resp.json().catch(() => [])) as unknown[];
  if (!Array.isArray(linhas) || !linhas.length)
    return { ok: false, mensagem: 'Não foi gravado: essa transição não é permitida para você neste vínculo.' };
  return { ok: true, mensagem: 'Vínculo atualizado e gravado. ✓' };
}

// ----- Amizade com aceite (separada do vínculo) -----
export interface AmizadeBanco {
  solicitanteId: string;
  amigoId: string;
  status: string;
  outroId: string;
  outroNome: string;
  outroUsuario?: string;
  euSolicitei: boolean;
}

export async function listarAmizadesBanco(): Promise<{ estado: 'sem-sessao' | 'ok' | 'erro'; amizades: AmizadeBanco[]; mensagem?: string }> {
  const sessao = await sessaoBancoValida();
  if (!sessao) return { estado: 'sem-sessao', amizades: [] };
  const resp = await restBanco('amizades?select=solicitante_id,amigo_id,status&limit=200');
  if (!resp?.ok) {
    const texto = resp ? await resp.text().catch(() => '') : '';
    return {
      estado: 'erro',
      amizades: [],
      mensagem: /status|PGRST204|schema cache/i.test(texto) ? MSG_SQL_SAUDE_PENDENTE : 'Não foi possível concluir agora a leitura das amizades.',
    };
  }
  const linhas = (await resp.json().catch(() => [])) as Record<string, unknown>[];
  const nomes = await nomesDePerfis(linhas.flatMap((l) => [String(l.solicitante_id), String(l.amigo_id)]));
  return {
    estado: 'ok',
    amizades: linhas.map((l) => {
      const euSolicitei = String(l.solicitante_id) === sessao.usuarioId;
      const outroId = euSolicitei ? String(l.amigo_id) : String(l.solicitante_id);
      return {
        solicitanteId: String(l.solicitante_id),
        amigoId: String(l.amigo_id),
        status: String(l.status || 'aceita'),
        outroId,
        outroNome: nomes.get(outroId)?.nome || 'Pessoa do ParaLelo',
        outroUsuario: nomes.get(outroId)?.usuario,
        euSolicitei,
      };
    }),
  };
}

export async function responderAmizadeBanco(
  solicitanteId: string,
  amigoId: string,
  status: 'aceita' | 'recusada' | 'cancelada',
): Promise<{ ok: boolean; mensagem: string }> {
  const resp = await restBanco(
    `amizades?solicitante_id=eq.${encodeURIComponent(solicitanteId)}&amigo_id=eq.${encodeURIComponent(amigoId)}`,
    {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ status, respondido_em: new Date().toISOString() }),
    },
  );
  if (!resp?.ok) return { ok: false, mensagem: await erroSaudeBanco(resp, 'Não foi possível concluir agora essa resposta à amizade.') };
  const linhas = (await resp.json().catch(() => [])) as unknown[];
  if (!Array.isArray(linhas) || !linhas.length)
    return { ok: false, mensagem: 'Não foi gravado: quem solicitou não aceita a própria amizade.' };
  return { ok: true, mensagem: 'Amizade atualizada e gravada. ✓' };
}

// ----- Agendamentos / atendimentos -----
export interface AgendamentoBanco {
  id: string;
  profissionalId: string;
  solicitanteId: string;
  criadoPor: string;
  tipo: TipoAgendamento;
  modalidade: ModalidadeAgendamento;
  inicio: string;
  fim: string;
  status: StatusAgendamento;
  motivo?: string;
  motivoEncerramento?: string;
  outroNome: string;
  souProfissional: boolean;
}

export async function listarAgendamentosBanco(): Promise<{ estado: 'sem-sessao' | 'ok' | 'erro'; agendamentos: AgendamentoBanco[]; mensagem?: string }> {
  const sessao = await sessaoBancoValida();
  if (!sessao) return { estado: 'sem-sessao', agendamentos: [] };
  const resp = await restBanco('saude_agendamentos?select=*&order=inicio.asc&limit=300');
  if (!resp?.ok) return { estado: 'erro', agendamentos: [], mensagem: await erroSaudeBanco(resp, 'Não foi possível concluir agora a leitura da agenda.') };
  const linhas = (await resp.json().catch(() => [])) as Record<string, unknown>[];
  const nomes = await nomesDePerfis(linhas.flatMap((l) => [String(l.profissional_id), String(l.solicitante_id)]));
  return {
    estado: 'ok',
    agendamentos: linhas.map((l) => {
      const souProfissional = String(l.profissional_id) === sessao.usuarioId;
      const outroId = souProfissional ? String(l.solicitante_id) : String(l.profissional_id);
      return {
        id: String(l.id),
        profissionalId: String(l.profissional_id),
        solicitanteId: String(l.solicitante_id),
        criadoPor: String(l.criado_por),
        tipo: String(l.tipo) as TipoAgendamento,
        modalidade: String(l.modalidade) as ModalidadeAgendamento,
        inicio: String(l.inicio),
        fim: String(l.fim),
        status: String(l.status) as StatusAgendamento,
        motivo: typeof l.motivo === 'string' ? l.motivo : undefined,
        motivoEncerramento: typeof l.motivo_encerramento === 'string' ? l.motivo_encerramento : undefined,
        outroNome: nomes.get(outroId)?.nome || 'Pessoa do ParaLelo',
        souProfissional,
      };
    }),
  };
}

export async function criarAgendamentoBanco(input: {
  profissionalId: string;
  solicitanteId: string;
  tipo: TipoAgendamento;
  modalidade: ModalidadeAgendamento;
  inicio: string;
  fim: string;
  motivo: string;
}): Promise<{ ok: boolean; mensagem: string }> {
  const sessao = await sessaoBancoValida();
  if (!sessao) return { ok: false, mensagem: 'Entre na conta ParaLelo para agendar. Nada foi fingido.' };
  if (sessao.usuarioId !== input.profissionalId && sessao.usuarioId !== input.solicitanteId)
    return { ok: false, mensagem: 'Você só agenda atendimento em que você participa.' };
  if (input.motivo.trim().length < 3) return { ok: false, mensagem: 'Escreva o motivo do atendimento.' };
  const resp = await restBanco('saude_agendamentos', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({
      profissional_id: input.profissionalId,
      solicitante_id: input.solicitanteId,
      criado_por: sessao.usuarioId,
      tipo: input.tipo,
      modalidade: input.modalidade,
      inicio: input.inicio,
      fim: input.fim,
      motivo: input.motivo.trim(),
      status: sessao.usuarioId === input.profissionalId ? 'confirmada' : 'solicitada',
    }),
  });
  if (!resp?.ok) return { ok: false, mensagem: await erroSaudeBanco(resp, 'Não foi gravado o agendamento.') };
  return {
    ok: true,
    mensagem:
      sessao.usuarioId === input.profissionalId
        ? 'Atendimento agendado e gravado. ✓'
        : 'Solicitação de agendamento gravada. Aguarde o profissional aceitar. ✓',
  };
}

export async function atualizarAgendamentoBanco(
  id: string,
  mudanca: { status?: StatusAgendamento; inicio?: string; fim?: string; motivoEncerramento?: string },
): Promise<{ ok: boolean; mensagem: string }> {
  const corpo: Record<string, unknown> = { atualizado_em: new Date().toISOString() };
  if (mudanca.status) corpo.status = mudanca.status;
  if (mudanca.inicio) corpo.inicio = mudanca.inicio;
  if (mudanca.fim) corpo.fim = mudanca.fim;
  if (mudanca.motivoEncerramento) corpo.motivo_encerramento = mudanca.motivoEncerramento.trim();
  const resp = await restBanco(`saude_agendamentos?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify(corpo),
  });
  if (!resp?.ok) return { ok: false, mensagem: await erroSaudeBanco(resp, 'Não foi possível concluir agora essa mudança na agenda.') };
  const linhas = (await resp.json().catch(() => [])) as unknown[];
  if (!Array.isArray(linhas) || !linhas.length)
    return { ok: false, mensagem: 'Não foi gravado: essa mudança não é permitida para você neste agendamento.' };
  return { ok: true, mensagem: 'Agenda atualizada e gravada. ✓' };
}

// ----- Receitas -----
export interface ReceitaBanco {
  id: string;
  medicoId: string;
  pacienteId: string;
  medicamento: string;
  uso?: string;
  motivo: string;
  anexoAnteriorUrl?: string;
  status: StatusReceita;
  motivoRecusa?: string;
  avaliacaoRegistrada: boolean;
  documentoUrl?: string;
  assinaturaValida: boolean;
  farmaciaAutorizadaId?: string | null;
  outroNome: string;
  souMedico: boolean;
  criadoEm: string;
}

export async function listarReceitasBanco(): Promise<{ estado: 'sem-sessao' | 'ok' | 'erro'; receitas: ReceitaBanco[]; mensagem?: string }> {
  const sessao = await sessaoBancoValida();
  if (!sessao) return { estado: 'sem-sessao', receitas: [] };
  const resp = await restBanco('saude_receitas?select=*&order=criado_em.desc&limit=300');
  if (!resp?.ok) return { estado: 'erro', receitas: [], mensagem: await erroSaudeBanco(resp, 'Não foi possível concluir agora a leitura das receitas.') };
  const linhas = (await resp.json().catch(() => [])) as Record<string, unknown>[];
  const nomes = await nomesDePerfis(linhas.flatMap((l) => [String(l.medico_id), String(l.paciente_id)]));
  return {
    estado: 'ok',
    receitas: linhas.map((l) => {
      const souMedico = String(l.medico_id) === sessao.usuarioId;
      const outroId = souMedico ? String(l.paciente_id) : String(l.medico_id);
      return {
        id: String(l.id),
        medicoId: String(l.medico_id),
        pacienteId: String(l.paciente_id),
        medicamento: String(l.medicamento || ''),
        uso: typeof l.uso === 'string' ? l.uso : undefined,
        motivo: String(l.motivo || ''),
        anexoAnteriorUrl: typeof l.anexo_anterior_url === 'string' ? l.anexo_anterior_url : undefined,
        status: String(l.status) as StatusReceita,
        motivoRecusa: typeof l.motivo_recusa === 'string' ? l.motivo_recusa : undefined,
        avaliacaoRegistrada: l.avaliacao_registrada === true,
        documentoUrl: typeof l.documento_url === 'string' ? l.documento_url : undefined,
        assinaturaValida: l.assinatura_valida === true,
        farmaciaAutorizadaId: typeof l.farmacia_autorizada_id === 'string' ? l.farmacia_autorizada_id : null,
        outroNome: nomes.get(outroId)?.nome || 'Pessoa do ParaLelo',
        souMedico,
        criadoEm: String(l.criado_em || ''),
      };
    }),
  };
}

export async function solicitarReceitaBanco(input: {
  medicoId: string;
  medicamento: string;
  uso?: string;
  motivo: string;
  anexoAnteriorUrl?: string;
}): Promise<{ ok: boolean; mensagem: string }> {
  const sessao = await sessaoBancoValida();
  if (!sessao) return { ok: false, mensagem: 'Entre na conta ParaLelo para solicitar receita. Nada foi fingido.' };
  if (input.medicamento.trim().length < 3) return { ok: false, mensagem: 'Escreva o medicamento como está na receita anterior.' };
  if (input.motivo.trim().length < 5) return { ok: false, mensagem: 'Escreva o motivo da solicitação/renovação.' };
  const resp = await restBanco('saude_receitas', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({
      medico_id: input.medicoId,
      paciente_id: sessao.usuarioId,
      medicamento: input.medicamento.trim(),
      uso: input.uso?.trim() || null,
      motivo: input.motivo.trim(),
      anexo_anterior_url: input.anexoAnteriorUrl?.trim() || null,
      status: 'solicitada',
    }),
  });
  if (!resp?.ok) return { ok: false, mensagem: await erroSaudeBanco(resp, 'Não foi gravado a solicitação de receita.') };
  return {
    ok: true,
    mensagem:
      'Solicitação de receita gravada. Nada é automático: o médico avalia e pode pedir consulta, recusar com motivo ou anexar a receita assinada. ✓',
  };
}

export async function responderReceitaBanco(
  id: string,
  mudanca: {
    status: StatusReceita;
    motivoRecusa?: string;
    avaliacaoRegistrada?: boolean;
    documentoUrl?: string;
    assinaturaValida?: boolean;
  },
): Promise<{ ok: boolean; mensagem: string }> {
  const corpo: Record<string, unknown> = { status: mudanca.status, atualizado_em: new Date().toISOString() };
  if (mudanca.motivoRecusa) corpo.motivo_recusa = mudanca.motivoRecusa.trim();
  if (mudanca.avaliacaoRegistrada !== undefined) corpo.avaliacao_registrada = mudanca.avaliacaoRegistrada;
  if (mudanca.documentoUrl) corpo.documento_url = mudanca.documentoUrl.trim();
  if (mudanca.assinaturaValida !== undefined) corpo.assinatura_valida = mudanca.assinaturaValida;
  const resp = await restBanco(`saude_receitas?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify(corpo),
  });
  if (!resp?.ok) return { ok: false, mensagem: await erroSaudeBanco(resp, 'Não foi possível concluir agora essa resposta à receita.') };
  const linhas = (await resp.json().catch(() => [])) as unknown[];
  if (!Array.isArray(linhas) || !linhas.length)
    return { ok: false, mensagem: 'Não foi gravado: só o médico da solicitação responde a receita.' };
  return { ok: true, mensagem: 'Receita atualizada e gravada. ✓' };
}

// Farmácia só recebe a receita se o paciente enviar/autorizar
// expressamente — e só receita pronta, com documento real.
export async function autorizarFarmaciaReceitaBanco(
  receitaId: string,
  farmaciaId: string | null,
): Promise<{ ok: boolean; mensagem: string }> {
  const resp = await restBanco(`saude_receitas?id=eq.${encodeURIComponent(receitaId)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ farmacia_autorizada_id: farmaciaId, atualizado_em: new Date().toISOString() }),
  });
  if (!resp?.ok) return { ok: false, mensagem: await erroSaudeBanco(resp, 'Não foi possível concluir agora a autorização para a farmácia.') };
  const linhas = (await resp.json().catch(() => [])) as unknown[];
  if (!Array.isArray(linhas) || !linhas.length)
    return { ok: false, mensagem: 'Não foi gravado: só o paciente dono autoriza a farmácia, e só com receita pronta.' };
  return {
    ok: true,
    mensagem: farmaciaId
      ? 'Receita enviada/autorizada para a farmácia escolhida, gravado. ✓'
      : 'Autorização da farmácia retirada e gravada.',
  };
}

// ---------- Admin: usuários da rede + convites/aceites (caso Tanko)
// Admin validado (is_admin no ParaLelo) lista TODOS os perfis do ParaLelo,
// inclusive invisíveis/legados, com selo — sem contato privado.
// Identidade ADM canônica do Leandro: só leandrocanuto2012@gmail.com
// (decisão dele 30/12; SQL garante em public.admins). Quem não está
// em admins não abre Admin nem vê botão, qualquer que seja o login.
export const EMAIL_ADMIN_CANONICO = 'leandrocanuto2012@gmail.com';

export async function listarUsuariosAdminBanco(): Promise<{
  estado: 'sem-sessao' | 'ok' | 'erro';
  usuarios: UsuarioRedeAdmin[];
  mensagem?: string;
}> {
  const sessao = await sessaoBancoValida();
  if (!sessao) return { estado: 'sem-sessao', usuarios: [] };
  let linhas: Record<string, unknown>[] | null = null;
  const rpcPerfis = await restBanco('rpc/admin_perfis_resumo', { method: 'POST', body: '{}' }).catch(() => null);
  if (rpcPerfis?.ok) {
    const dados = (await rpcPerfis.json().catch(() => null)) as Record<string, unknown>[] | null;
    if (Array.isArray(dados)) linhas = dados;
  }
  if (linhas === null) linhas = await linhasBanco<Record<string, unknown>>(
    'profiles?select=id,name,handle,account_type,business_status,visivel_na_rede,created_at&order=created_at.asc&limit=500',
  );
  let legado = false;
  if (linhas === null) {
    legado = true;
    linhas = await linhasBanco<Record<string, unknown>>(
      'profiles?select=id,name,handle,account_type,business_status,created_at&order=created_at.asc&limit=500',
    );
  }
  if (linhas === null)
    return { estado: 'erro', usuarios: [], mensagem: 'Não foi possível concluir agora. Tente novamente.' };
  let aceites: { convidado_usuario: string; convidado_nome: string }[] = [];
  const rpcAceites = await restBanco('rpc/admin_aceites_convite', { method: 'POST', body: '{}' }).catch(() => null);
  if (rpcAceites?.ok) {
    const dados = (await rpcAceites.json().catch(() => null)) as { convidado_usuario: string; convidado_nome: string }[] | null;
    if (Array.isArray(dados)) aceites = dados;
  }
  if (!aceites.length) aceites = await linhasBanco<{ convidado_usuario: string; convidado_nome: string }>(
    'aceites_convite?select=convidado_usuario,convidado_nome&limit=1000',
  ).catch(() => [] as { convidado_usuario: string; convidado_nome: string }[]) || [];
  const comAceite = new Set<string>();
  for (const a of aceites || []) {
    if (a.convidado_usuario) comAceite.add(a.convidado_usuario.trim().toLowerCase().replace(/^@/, ''));
    if (a.convidado_nome) comAceite.add(a.convidado_nome.trim().toLowerCase());
  }
  const perfis: UsuarioRedeAdmin[] = linhas.map((l) => {
      const handle = typeof l.handle === 'string' ? l.handle.replace(/^@/, '') : '';
      const nome = String(l.name || 'Pessoa do ParaLelo');
      return {
        id: String(l.id),
        nome,
        usuario: handle ? `@${handle}` : undefined,
        tipoConta: typeof l.account_type === 'string' ? l.account_type : 'pessoal',
        statusEmpresa: typeof l.business_status === 'string' ? l.business_status : null,
        visivelNaRede: legado ? null : l.visivel_na_rede === true ? true : l.visivel_na_rede === false ? false : null,
        temAceiteConvite: comAceite.has(handle.toLowerCase()) || comAceite.has(nome.trim().toLowerCase()),
        criadoEm: typeof l.created_at === 'string' ? l.created_at : null,
        loginExiste: false,
        perfilExiste: true,
        postagensBanco: 0,
      };
    });
  // Logins reais (função Admin no SQL) + postagens gravadas: clicar/
  // carregar nunca zera; sem a função, perfis+aceites continuam.
  let logins: LoginAdminBruto[] = [];
  try {
    const respRpc = await restBanco('rpc/listar_logins_admin', { method: 'POST', body: JSON.stringify({}) });
    if (respRpc?.ok) {
      const dados = (await respRpc.json().catch(() => [])) as Record<string, unknown>[];
      if (Array.isArray(dados)) {
        logins = dados.map((d) => ({
          id: String(d.id),
          email: typeof d.email === 'string' ? d.email : null,
          nome: typeof d.nome === 'string' ? d.nome : null,
          criadoEm: typeof d.criado_em === 'string' ? d.criado_em : null,
          ultimoLoginEm: typeof d.ultimo_login_em === 'string' ? d.ultimo_login_em : null,
        }));
      }
    }
  } catch { /* sem função ainda: não zera a lista */ }
  const postsBanco = await linhasBanco<{ author_id: string | null }>('posts?select=author_id&limit=2000').catch(() => []);
  const postagensPorAutor: Record<string, number> = {};
  for (const post of postsBanco || []) {
    if (post.author_id) postagensPorAutor[post.author_id] = (postagensPorAutor[post.author_id] || 0) + 1;
  }
  const [amizadesBanco, membershipsBanco] = await Promise.all([
    linhasBanco<Record<string, unknown>>('amizades?select=solicitante_id,amigo_id,status&limit=2000').catch(() => []),
    linhasBanco<Record<string, unknown>>('memberships?select=community_id,user_id,status&limit=2000').catch(() => []),
  ]);
  const amigosPorUsuario: Record<string, number> = {};
  for (const a of amizadesBanco || []) {
    if (a.status === 'aceita' || a.status === 'ativo') {
      for (const id of [a.solicitante_id, a.amigo_id]) if (typeof id === 'string') amigosPorUsuario[id] = (amigosPorUsuario[id] || 0) + 1;
    }
  }
  const comunidadesPorUsuario: Record<string, number> = {};
  for (const m of membershipsBanco || []) {
    if (typeof m.user_id === 'string' && m.status !== 'pendente') comunidadesPorUsuario[m.user_id] = (comunidadesPorUsuario[m.user_id] || 0) + 1;
  }
  return {
    estado: 'ok',
    mensagem: legado ? 'Alguns estados ainda estão pendentes de confirmação.' : undefined,
    usuarios: mesclarUsuariosAdmin(
      logins,
      perfis,
      (aceites || []).map((a) => ({ nome: a.convidado_nome, usuario: a.convidado_usuario })),
      postagensPorAutor,
    )
      // ADM não é usuário da rede: o login Admin (e eventual perfil
      // antigo ligado a ele) não entra na lista de usuários comuns,
      // nem como invisível/sem aceite. Órfão sem login continua
      // listado para conferência, sem apagar.
      .filter((u) => u.id !== sessao.usuarioId)
      .map((u) => ({ ...u, amigosBanco: amigosPorUsuario[u.id] || 0, comunidadesBanco: comunidadesPorUsuario[u.id] || 0 })),
  };
}

export interface ConviteAdminResumo {
  donoMascarado: string;
  convidadoNome?: string;
  convidadoUsuario?: string;
  criadoEm?: string;
  expiraEm?: string;
  aceito: boolean;
  estado: 'aceito' | 'recusado' | 'revogado' | 'expirado' | 'pendente';
}

function mascararEmail(email: string): string {
  const [antes, depois] = email.split('@');
  if (!depois) return email;
  return `${antes.slice(0, 3)}…@${depois}`;
}

// Convites e aceites recentes para o Admin conferir de qual
// identidade saiu cada convite (conflito ADM/identidade): dono
// mascarado, quem aceitou, sem token e sem contato privado.
export async function listarConvitesAdminBanco(): Promise<{
  estado: 'sem-sessao' | 'ok' | 'erro';
  convites: ConviteAdminResumo[];
  mensagem?: string;
}> {
  const sessao = await sessaoBancoValida();
  if (!sessao) return { estado: 'sem-sessao', convites: [] };
  const [convites, aceites, recusas, revogados] = await Promise.all([
    linhasBanco<Record<string, unknown>>(
      'convites?select=token_hash,convidador_usuario,expira_em,criado_em&order=criado_em.desc&limit=100',
    ),
    linhasBanco<Record<string, unknown>>(
      'aceites_convite?select=token_hash,convidado_nome,convidado_usuario,criado_em&order=criado_em.desc&limit=200',
    ),
    linhasBanco<Record<string, unknown>>('recusas_convite?select=token_hash,recusado_em&order=recusado_em.desc&limit=200'),
    linhasBanco<Record<string, unknown>>('convites_revogados?select=token_hash,revogado_em,motivo&order=revogado_em.desc&limit=200'),
  ]);
  if (convites === null && aceites === null)
    return { estado: 'erro', convites: [], mensagem: 'Não foi possível concluir agora. Tente novamente.' };
  const aceitePorHash = new Map<string, Record<string, unknown>>();
  for (const a of aceites || []) if (typeof a.token_hash === 'string') aceitePorHash.set(a.token_hash, a);
  const recusados = new Set((recusas || []).map((r) => String(r.token_hash)));
  const revogadosMap = new Map((revogados || []).map((r) => [String(r.token_hash), r]));
  const hashesConvites = new Set((convites || []).map((c) => String(c.token_hash)));
  const lista: ConviteAdminResumo[] = (convites || []).map((c) => {
    const aceite = aceitePorHash.get(String(c.token_hash));
    const expira = typeof c.expira_em === 'string' ? Date.parse(c.expira_em) : NaN;
    const estado = aceite
      ? 'aceito' as const
      : recusados.has(String(c.token_hash))
        ? 'recusado' as const
        : Number.isFinite(expira) && Date.now() >= expira
          ? 'expirado' as const
          : revogadosMap.has(String(c.token_hash))
            ? 'revogado' as const
            : 'pendente' as const;
    return {
      donoMascarado: mascararEmail(String(c.convidador_usuario || 'desconhecido')),
      convidadoNome: aceite && typeof aceite.convidado_nome === 'string' ? aceite.convidado_nome : undefined,
      convidadoUsuario: aceite && typeof aceite.convidado_usuario === 'string' ? aceite.convidado_usuario : undefined,
      criadoEm: typeof c.criado_em === 'string' ? c.criado_em : undefined,
      expiraEm: typeof c.expira_em === 'string' ? c.expira_em : undefined,
      aceito: Boolean(aceite),
      estado,
    };
  });
  for (const a of aceites || []) {
    if (typeof a.token_hash === 'string' && !hashesConvites.has(a.token_hash)) {
      lista.push({
        donoMascarado: 'convite sem registro (legado)',
        convidadoNome: typeof a.convidado_nome === 'string' ? a.convidado_nome : undefined,
        convidadoUsuario: typeof a.convidado_usuario === 'string' ? a.convidado_usuario : undefined,
        criadoEm: typeof a.criado_em === 'string' ? a.criado_em : undefined,
        aceito: true,
        estado: 'aceito',
      });
    }
  }
  return { estado: 'ok', convites: lista };
}

// Salvo de verdade = escrita confirmada E leitura de volta igual.
// Temporário/local nunca finge salvo: falha/timeout devolve ok=false
// e quem chamou avisa simples e mantém a tentativa para repetir.
export async function sincronizarPerfilBancoConfirmado(
  perfil: Perfil,
): Promise<{ ok: boolean; mensagem: string; semConta: boolean }> {
  const sessao = await sessaoBancoValida().catch(() => null);
  if (!sessao) {
    return {
      ok: false,
      semConta: true,
      mensagem: 'Ainda não salvou na sua conta. Entre na conta ParaLelo e toque em salvar de novo.',
    };
  }
  const gravou = await sincronizarPerfilBanco(perfil).catch(() => false);
  if (!gravou) {
    return { ok: false, semConta: false, mensagem: ultimoErroPerfilUsuario || 'Não salvou agora. Sua tentativa ficou aqui; toque em salvar de novo.' };
  }
  const volta = await buscarPerfilBanco().catch(() => null);
  const pb = volta?.perfil;
  const visivelConfere =
    perfil.visivelNaRede === undefined || pb?.visivelNaRede === perfil.visivelNaRede || pb?.visivelNaRede === null;
  const handleConfere = !perfil.usuario || pb?.usuario.toLowerCase() === perfil.usuario.replace(/^@/, '').toLowerCase();
  if (!pb || !visivelConfere || !handleConfere) {
    return { ok: false, semConta: false, mensagem: 'Não consegui confirmar que salvou. Toque em salvar de novo.' };
  }
  return { ok: true, semConta: false, mensagem: 'Salvo e confirmado.' };
}

// Tópico de fórum só existe depois de gravar e ler de volta.
export async function criarTopicoBanco(input: {
  titulo: string;
  texto: string;
  foto?: string;
  fotos?: FotoPost[];
  fotoDescricao?: string;
  statusModeracao?: 'liberado' | 'retido';
}): Promise<{ ok: boolean; mensagem: string; id?: string }> {
  const sessao = await sessaoBancoValida();
  if (!sessao) return { ok: false, mensagem: 'Entre na sua conta ParaLelo para publicar. Nada foi publicado.' };
  if (!(await garantirMeuPerfilBanco())) return { ok: false, mensagem: 'Complete seu cadastro para publicar. Nada foi publicado.' };
  const fotos = normalizarFotos(input.fotos, input.foto, input.fotoDescricao);
  const erroFotos = validarFotos(fotos);
  if (erroFotos) return { ok: false, mensagem: erroFotos };
  const status = input.statusModeracao || 'liberado';
  const resp = await restBanco('forum_topics', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({
      author_id: sessao.usuarioId,
      title: input.titulo.trim(),
      content: input.texto.trim(),
      image_url: fotos[0]?.url || null,
      images: fotos.length ? fotos : null,
      image_description: fotos[0]?.descricao || null,
      moderation_status: status,
    }),
  });
  if (!resp?.ok) {
    if (resp) await registrarDiagnosticoBancoResposta('criar-topico', resp);
    return { ok: false, mensagem: status === 'retido'
      ? 'Não consegui guardar a foto para verificação agora. Nada foi publicado; tente de novo.'
      : 'Não foi publicado agora. Tente novamente.' };
  }
  const linhas = (await resp.json().catch(() => [])) as { id?: string }[];
  const id = Array.isArray(linhas) ? linhas[0]?.id : undefined;
  if (!id) return { ok: false, mensagem: 'Não consegui confirmar a publicação. Tente novamente.' };
  let volta = await linhasBanco<Record<string, unknown>>(
    `forum_topics?select=id,image_url,images,moderation_status&id=eq.${encodeURIComponent(id)}`,
  ).catch(() => null);
  if (!volta && fotos.length <= 1) volta = await linhasBanco<Record<string, unknown>>(
    `forum_topics?select=id,image_url,moderation_status&id=eq.${encodeURIComponent(id)}`,
  ).catch(() => null);
  if (!volta?.length || (fotos.length && volta[0].image_url !== fotos[0].url)
    || (fotos.length > 1 && fotosDoBanco(volta[0].images).length !== fotos.length)) {
    return { ok: false, mensagem: 'Não consegui confirmar a publicação. Tente novamente.' };
  }
  return { ok: true, mensagem: status === 'retido'
    ? 'Foto guardada para verificação. O tópico só aparece depois da aprovação.'
    : 'Publicado e confirmado. ✓', id };
}

// Tópicos reais do banco (liberados + retidos do próprio/Admin).
export async function buscarTopicosBanco(): Promise<Topico[]> {
  const sessao = await sessaoBancoValida();
  if (!sessao) return [];
  const selects = [
    'id,author_id,title,content,image_url,images,image_description,moderation_status,created_at,profiles(name,handle)',
    'id,author_id,title,content,image_url,image_description,moderation_status,created_at,profiles(name,handle)',
    'id,author_id,title,content,created_at,profiles(name,handle)',
  ];
  for (const select of selects) {
    const linhas = await linhasBanco<Record<string, unknown>>(
      `forum_topics?select=${select}&order=created_at.desc&limit=100`,
    ).catch(() => null);
    if (!linhas) continue;
    return linhas
      .filter((l) => String(l.moderation_status || 'liberado') !== 'rejeitado')
      .map((l): Topico => ({
        id: `banco-${String(l.id)}`, bancoId: String(l.id), autorId: String(l.author_id || ''),
        autor: (l.profiles as { name?: string } | null)?.name || 'ParaLelo',
        titulo: String(l.title || ''), texto: String(l.content || ''), comunidade: null,
        foto: normalizarFotos(fotosDoBanco(l.images), String(l.image_url || ''), String(l.image_description || ''))[0]?.url,
        fotos: normalizarFotos(fotosDoBanco(l.images), String(l.image_url || ''), String(l.image_description || '')),
        fotoDescricao: typeof l.image_description === 'string' ? l.image_description : undefined,
        moderacao: String(l.moderation_status || '') === 'retido'
          ? { status: 'retido', motivo: 'moderacao-banco', criadoEm: Date.parse(String(l.created_at || '')) || Date.now() }
          : undefined,
        criadoEm: Date.parse(String(l.created_at || '')) || Date.now(),
        respostas: [],
      }));
  }
  return [];
}

// Fila de moderação REAL do banco: Admin aprova de qualquer aparelho
// o que ficou retido (post/momento/tópico/mural), com foto/vídeo.
export interface RetidosModeracaoBanco {
  posts: Post[]; momentos: Momento[]; topicos: Topico[]; mural: PublicacaoMural[];
}
export async function buscarRetidosModeracaoBanco(): Promise<RetidosModeracaoBanco> {
  const vazio: RetidosModeracaoBanco = { posts: [], momentos: [], topicos: [], mural: [] };
  const sessao = await sessaoBancoValida();
  if (!sessao) return vazio;
  const [postsL, momentos, topicos, muralL] = await Promise.all([
    // Fila oficial pela RPC is_admin do SQL 23 (retido com foto,
    // inclusive author_id null); sem a RPC, leitura direta antiga.
    rpcAdminPostOficial('admin_posts_retidos', {}, sessao).then(async (rpc) => {
      if (rpc.ok && Array.isArray(rpc.dados)) return rpc.dados as Record<string, unknown>[];
      if (!rpc.ausente) diagnosticoRpcAdmin('fila-retidos-rpc', rpc);
      return linhasBanco<Record<string, unknown>>(
      'posts?select=id,author_id,autor_oficial,content,image_url,images,video_url,ad_cues,ad_audio_url,image_description,visibility,community_name,created_at,profiles(name,handle)&moderation_status=eq.retido&order=created_at.desc&limit=100',
    ).catch(() => null).then(async (comAd) => comAd ?? linhasBanco<Record<string, unknown>>(
      'posts?select=id,author_id,autor_oficial,content,image_url,video_url,image_description,visibility,community_name,created_at,profiles(name,handle)&moderation_status=eq.retido&order=created_at.desc&limit=100',
    ).catch(() => null)).then(async (comOficial) => comOficial ?? linhasBanco<Record<string, unknown>>(
      'posts?select=id,author_id,content,image_url,image_description,visibility,community_name,created_at,profiles(name,handle)&moderation_status=eq.retido&order=created_at.desc&limit=100',
    ).catch(() => null));
    }),
    buscarMomentosBanco().catch(() => [] as Momento[]),
    buscarTopicosBanco().catch(() => [] as Topico[]),
    linhasBanco<Record<string, unknown>>(
      'forum_mural?select=id,author_id,titulo,texto,foto_url,images,foto_descricao,created_at,profiles(name,handle)&moderation_status=eq.retido&order=created_at.desc&limit=100',
    ).catch(() => null),
  ]);
  return {
    posts: (postsL || []).map((l): Post => ({
      id: `banco-${String(l.id)}`, bancoId: String(l.id),
      autorId: l.autor_oficial ? AUTOR_OFICIAL_PARALELO : String(l.author_id || ''),
      autorOficial: l.autor_oficial === true,
      autor: l.autor_oficial ? NOME_AUTOR_OFICIAL : (l.profiles as { name?: string } | null)?.name || String(l.autor_nome || 'ParaLelo'),
      autorUsuario: l.autor_oficial ? undefined : ((l.profiles as { handle?: string } | null)?.handle || l.autor_handle)
        ? `@${String((l.profiles as { handle?: string } | null)?.handle || l.autor_handle).replace(/^@/, '')}` : undefined,
      texto: String(l.content || ''), cor: 'verde', comunidade: (l.community_name as string) || null,
      foto: normalizarFotos(fotosDoBanco(l.images), String(l.image_url || ''), String(l.image_description || ''))[0]?.url,
      fotos: normalizarFotos(fotosDoBanco(l.images), String(l.image_url || ''), String(l.image_description || '')),
      video: typeof l.video_url === 'string' && l.video_url ? l.video_url : undefined,
      adCues: (() => { const v = validarCuesAudiodescricao(l.ad_cues); return !v.erro && v.cues.length ? v.cues : undefined; })(),
      adAudio: typeof l.ad_audio_url === 'string' && l.ad_audio_url ? l.ad_audio_url : undefined,
      fotoDescricao: typeof l.image_description === 'string' ? l.image_description : undefined,
      visibilidade: (['publico', 'amigos', 'comunidade', 'so-eu'].includes(String(l.visibility))
        ? String(l.visibility) : 'publico') as Post['visibilidade'],
      moderacao: { status: 'retido', motivo: 'moderacao-banco', criadoEm: Date.parse(String(l.created_at || '')) || Date.now() },
      criadoEm: Date.parse(String(l.created_at || '')) || Date.now(),
      reacoes: { Amei: 0, Curti: 0, 'Boa ideia': 0 }, minhaReacao: null, salvo: false, comentarios: [],
    })),
    momentos: momentos.filter((m) => m.moderacao?.status === 'retido'),
    topicos: topicos.filter((t) => t.moderacao?.status === 'retido'),
    mural: (muralL || []).map((l): PublicacaoMural => ({
      id: String(l.id), autorId: String(l.author_id || ''),
      autor: (l.profiles as { name?: string } | null)?.name || 'ParaLelo',
      titulo: typeof l.titulo === 'string' && l.titulo ? l.titulo : undefined,
      texto: String(l.texto || ''),
      foto: normalizarFotos(fotosDoBanco(l.images), String(l.foto_url || ''), String(l.foto_descricao || ''))[0]?.url,
      fotos: normalizarFotos(fotosDoBanco(l.images), String(l.foto_url || ''), String(l.foto_descricao || '')),
      fotoDescricao: typeof l.foto_descricao === 'string' ? l.foto_descricao : undefined,
      criadoEm: Date.parse(String(l.created_at || '')) || Date.now(),
      meu: String(l.author_id) === sessao.usuarioId, moderacao: 'retido',
    })),
  };
}

// ---------- Perfil público clicável (todos os perfis) ----------
// Só perfil visível/aprovado (ou o próprio/Admin) e só posts
// públicos liberados. Privado/invisível/bloqueado/retido não vaza:
// a leitura passa pelo RLS e o filtro aqui reforça.
export interface PerfilPublicoBanco {
  id: string; nome: string; usuario?: string; bio?: string; foto?: string;
  tipoConta: string; cidade?: string; privado?: boolean;
  posts: { id: string; texto: string; foto?: string; fotos?: FotoPost[]; fotoDescricao?: string; criadoEm: string }[];
}
export async function buscarPerfilPublicoBanco(perfilId: string): Promise<{ perfil: PerfilPublicoBanco | null; mensagem?: string }> {
  const sessao = await sessaoBancoValida();
  if (!sessao) return { perfil: null, mensagem: 'Entre na conta ParaLelo para ver perfis.' };
  if (!perfilId || perfilId === AUTOR_OFICIAL_PARALELO) return { perfil: null, mensagem: 'Post oficial do ParaLelo não tem perfil de pessoa.' };
  // Cartão mínimo (SQL 27): perfil privado mostra só foto/nome/@ e o
  // aviso — bio, posts e dados nunca vazam.
  const cartao = await rpcAdminPostOficial('perfil_cartao', { p_id: perfilId }, sessao, 10000);
  if (cartao.ok && Array.isArray(cartao.dados) && cartao.dados[0]) {
    const c = cartao.dados[0] as Record<string, unknown>;
    if (c.privado === true) return { perfil: {
      id: String(c.id), nome: String(c.name || 'Pessoa do ParaLelo'),
      usuario: c.handle ? `@${String(c.handle).replace(/^@/, '')}` : undefined,
      foto: typeof c.avatar_url === 'string' && c.avatar_url ? c.avatar_url : undefined,
      tipoConta: 'pessoal', privado: true, posts: [],
    }};
  }
  const linhas = await linhasBanco<Record<string, unknown>>(
    `profiles?select=id,name,handle,bio,avatar_url,account_type,business_status,visivel_na_rede&id=eq.${encodeURIComponent(perfilId)}&limit=1`,
  ).catch(() => null);
  const l = linhas?.[0];
  if (!l) return { perfil: null, mensagem: 'Esse perfil não está público.' };
  const souEu = String(l.id) === sessao.usuarioId;
  const empresarial = l.account_type === 'empresarial';
  if (!souEu && (l.visivel_na_rede !== true || (empresarial && l.business_status !== 'aprovada')))
    return { perfil: {
      id: String(l.id), nome: String(l.name || 'Pessoa do ParaLelo'),
      usuario: typeof l.handle === 'string' && l.handle ? (l.handle.startsWith('@') ? l.handle : `@${l.handle}`) : undefined,
      foto: typeof l.avatar_url === 'string' && l.avatar_url ? l.avatar_url : undefined,
      tipoConta: empresarial ? 'empresarial' : 'pessoal', privado: true, posts: [],
    }};
  const postsLinhas = await linhasBanco<Record<string, unknown>>(
    `posts?select=id,content,image_url,images,image_description,created_at,visibility,moderation_status&author_id=eq.${encodeURIComponent(perfilId)}&visibility=eq.publico&moderation_status=eq.liberado&order=created_at.desc&limit=50`,
  ).catch(() => null);
  return { perfil: {
    id: String(l.id), nome: String(l.name || 'Pessoa do ParaLelo'),
    usuario: typeof l.handle === 'string' && l.handle ? (l.handle.startsWith('@') ? l.handle : `@${l.handle}`) : undefined,
    bio: typeof l.bio === 'string' ? l.bio : undefined,
    foto: typeof l.avatar_url === 'string' && l.avatar_url ? l.avatar_url : undefined,
    tipoConta: empresarial ? 'empresarial' : 'pessoal',
    posts: (postsLinhas || []).map((x) => ({
      id: String(x.id), texto: String(x.content || ''),
      foto: normalizarFotos(fotosDoBanco(x.images), String(x.image_url || ''), String(x.image_description || ''))[0]?.url,
      fotos: normalizarFotos(fotosDoBanco(x.images), String(x.image_url || ''), String(x.image_description || '')),
      fotoDescricao: typeof x.image_description === 'string' ? x.image_description : undefined,
      criadoEm: String(x.created_at || ''),
    })),
  }};
}

// ---------- Admin: listas reais do Total da rede ----------
export interface AdminTotaisBanco {
  posts: { id: string; texto: string; autor: string; autorId: string; criadoEm: string; visibilidade: string }[];
  comentarios: { id: string; texto: string; autor: string; autorId: string; postTexto: string; criadoEm: string }[];
  acessos: { id: string; usuario: string; acao: string; criadoEm: string }[];
  erro: string | null;
}
export async function listarAdminTotaisBanco(): Promise<AdminTotaisBanco> {
  const sessao = await sessaoBancoValida();
  if (!sessao) return { posts: [], comentarios: [], acessos: [], erro: 'Sem sessão.' };
  const [postsL, comentariosL, acessosL] = await Promise.all([
    // Posts da rede pela RPC is_admin do SQL 23: oficial author_id
    // null entra na lista/contador; sem a RPC, leitura direta antiga.
    rpcAdminPostOficial('admin_posts_lista', {}, sessao).then(async (rpc) => {
      if (rpc.ok && Array.isArray(rpc.dados)) return rpc.dados as Record<string, unknown>[];
      if (!rpc.ausente) diagnosticoRpcAdmin('posts-rede-rpc', rpc);
      return linhasBanco<Record<string, unknown>>('posts?select=id,author_id,autor_oficial,content,created_at,visibility,moderation_status&order=created_at.desc&limit=200').catch(() => null)
        .then(async (comOficial) => comOficial ?? linhasBanco<Record<string, unknown>>('posts?select=id,author_id,content,created_at,visibility&order=created_at.desc&limit=200').catch(() => null));
    }),
    linhasBanco<Record<string, unknown>>('comments?select=id,post_id,author_id,content,created_at&order=created_at.desc&limit=200').catch(() => null),
    linhasBanco<Record<string, unknown>>('acessos?select=id,usuario,acao,created_at&order=created_at.desc&limit=200').catch(() => null),
  ]);
  const ids = [...(postsL || []), ...(comentariosL || [])].map((x) => String(x.author_id || '')).filter(Boolean);
  const nomes = await nomesDePerfis(ids).catch(() => new Map());
  const postTexto = new Map((postsL || []).map((x) => [String(x.id), String(x.content || '')]));
  return {
    erro: postsL === null && comentariosL === null && acessosL === null ? 'Não carregou agora. Mostrando o último estado conhecido.' : null,
    posts: (postsL || []).map((x) => ({ id: String(x.id), texto: String(x.content || ''), autor: x.autor_oficial || !x.author_id ? NOME_AUTOR_OFICIAL : nomes.get(String(x.author_id))?.nome || String(x.autor_nome || 'Pessoa do ParaLelo'), autorId: x.author_id ? String(x.author_id) : AUTOR_OFICIAL_PARALELO, criadoEm: String(x.created_at || ''), visibilidade: String(x.visibility || 'publico') })),
    comentarios: (comentariosL || []).map((x) => ({ id: String(x.id), texto: String(x.content || ''), autor: nomes.get(String(x.author_id))?.nome || 'Pessoa do ParaLelo', autorId: String(x.author_id || ''), postTexto: postTexto.get(String(x.post_id)) || '', criadoEm: String(x.created_at || '') })),
    acessos: (acessosL || []).map((x) => ({ id: String(x.id), usuario: String(x.usuario || ''), acao: String(x.acao || ''), criadoEm: String(x.created_at || '') })),
  };
}

// ---------- @ reivindicável sem roubar de ninguém ----------
// Conta comum convidada (separada do ADM) reivindica um @ livre ou
// preso em perfil órfão sem login, desde que o Admin tenha reservado
// esse @ para o e-mail dela. Perfil órfão não é apagado: o @ dele
// vira @<handle>-arquivo-<id> e o histórico fica. @ de pessoa real
// (com login) nunca é tomado. Admin não reivindica: ADM sem perfil.
export interface ResultadoHandle { ok: boolean; mensagem: string; handle?: string }
async function rpcHandle(nome: string, corpo: Record<string, unknown>): Promise<ResultadoHandle> {
  const sessao = await sessaoBancoValida();
  if (!sessao) return { ok: false, mensagem: 'Entre na sua conta ParaLelo e tente de novo.' };
  const resp = await restBanco(`rpc/${nome}`, { method: 'POST', body: JSON.stringify(corpo) }).catch(() => null);
  if (!resp) return { ok: false, mensagem: 'Sem conexão agora. Nada foi alterado; tente de novo.' };
  if (!resp.ok) {
    await registrarDiagnosticoBancoResposta(nome, resp);
    return { ok: false, mensagem: 'Não consegui concluir agora. Se o SQL novo ainda não rodou, o administrador precisa rodar e você tenta de novo.' };
  }
  const dados = (await resp.json().catch(() => null)) as { ok?: boolean; mensagem?: string; handle?: string } | null;
  if (!dados) return { ok: false, mensagem: 'Não consegui confirmar agora. Confira seu @ e tente de novo.' };
  return { ok: dados.ok === true, mensagem: dados.mensagem || (dados.ok ? 'Pronto.' : 'Não foi possível.'), handle: dados.handle };
}
export async function reivindicarHandleBanco(handle: string): Promise<ResultadoHandle> {
  const sessao = await sessaoBancoValida();
  if (sessao && (await sessaoEhAdminBanco(sessao)) && handle.trim().toLowerCase().replace(/^@/, '') === 'leandro') {
    const ok = await garantirPerfilAdminLeandroBanco(sessao);
    return ok
      ? { ok: true, handle: '@leandro', mensagem: 'Pronto: seu perfil de administrador agora é @leandro.' }
      : { ok: false, mensagem: 'Não consegui vincular @leandro agora. Confira o SQL 25 no Diagnóstico do banco da Área Admin.' };
  }
  return rpcHandle('reivindicar_handle', { p_handle: handle });
}
export async function adminReservarHandleBanco(handle: string, email: string): Promise<ResultadoHandle> {
  return rpcHandle('admin_reservar_handle', { p_handle: handle, p_email: email });
}
export async function adminLiberarHandleBanco(handle: string): Promise<ResultadoHandle> {
  return rpcHandle('admin_liberar_handle', { p_handle: handle });
}

// ---------- Presença, recibo de leitura e cartão de perfil (SQL 27) ----------
// Heartbeat real: grava ultimo_acesso_em do próprio perfil no banco.
// Sem SQL 27, falha em silêncio e ninguém aparece online (não finge).
export async function tocarPresencaBanco(): Promise<boolean> {
  const sessao = await sessaoBancoValida();
  if (!sessao) return false;
  const rpc = await rpcAdminPostOficial('presenca_tocar', {}, sessao, 8000);
  return rpc.ok;
}

// Presença só de amigos aceitos (RPC filtra no banco); mapa id -> ms.
export async function buscarPresencasAmigosBanco(): Promise<Map<string, number | null>> {
  const mapa = new Map<string, number | null>();
  const sessao = await sessaoBancoValida();
  if (!sessao) return mapa;
  const rpc = await rpcAdminPostOficial('presencas_amigos', {}, sessao, 10000);
  if (!rpc.ok || !Array.isArray(rpc.dados)) return mapa;
  for (const l of rpc.dados as Record<string, unknown>[]) {
    const id = String(l.id || '');
    if (id) mapa.set(id, l.ultimo_acesso_em ? Date.parse(String(l.ultimo_acesso_em)) || null : null);
  }
  return mapa;
}

// Recibo de leitura do Direct: marca lida_em das mensagens recebidas
// na conversa (RPC SQL 27; reserva PATCH permitido pela policy antiga
// direct_mensagens_lida). Só confirma com relitura do banco.
export async function marcarLidasDirectBanco(conversaId: string): Promise<boolean> {
  const sessao = await sessaoBancoValida();
  if (!sessao || !conversaId) return false;
  const rpc = await rpcAdminPostOficial('direct_marcar_lidas', { p_conversa: conversaId }, sessao, 10000);
  if (rpc.ok) return true;
  const resp = await restBanco(
    `direct_mensagens?conversa_id=eq.${encodeURIComponent(conversaId)}&autor_id=neq.${encodeURIComponent(sessao.usuarioId)}&lida_em=is.null`,
    { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ lida_em: new Date().toISOString() }) },
    'marcar-lidas-direct',
  );
  return Boolean(resp?.ok);
}

// Resolve @handle para o id do perfil (menção clicável). RPC SQL 27;
// reserva leitura direta de handle visível.
export async function resolverHandleBanco(handle: string): Promise<string | null> {
  const limpo = handle.replace(/^@/, '').trim().toLowerCase();
  if (!limpo) return null;
  const sessao = await sessaoBancoValida();
  if (!sessao) return null;
  const rpc = await rpcAdminPostOficial('perfil_por_handle', { p_handle: limpo }, sessao, 8000);
  if (rpc.ok && Array.isArray(rpc.dados) && rpc.dados[0]) {
    const id = String((rpc.dados[0] as Record<string, unknown>).id || '');
    if (id) return id;
  }
  const linhas = await linhasBanco<{ id: string }>(
    `profiles?select=id&or=(handle.eq.${encodeURIComponent(limpo)},handle.eq.${encodeURIComponent('@' + limpo)})&limit=1`,
  ).catch(() => null);
  return linhas?.[0]?.id || null;
}
