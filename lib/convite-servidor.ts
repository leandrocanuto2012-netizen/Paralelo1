// Convites no servidor — SÓ para rotas de API (app/api/convite-*).
// Importa node:crypto: NUNCA importar de componente do cliente.
// O que endurece aqui (2026-12-07):
//  - Token assinado cv2: carga + HMAC-SHA256 com CONVITE_SECRET (só no
//    servidor, variável de ambiente no Render). Sem o segredo, ninguém
//    forja um cv2 — a assinatura não bate. Tokens cv1 (sem assinatura)
//    NÃO valem mais para abrir conta (2026-12-29, grave da auditoria:
//    cv1 forjado era aceito ao vivo): devolve 'forjado' (ou 'expirado').
//    Quem tem link cv1 precisa pedir um convite novo assinado.
//  - Revogação de verdade: a tabela convites_revogados no Supabase
//    (paralelo-convites.sql). Um link revogado é recusado na validação
//    em qualquer aparelho — não só na lista local de quem criou.
//  - Aceite registrado: a tabela aceites_convite guarda quem entrou com
//    cada link, para o carimbo chegar ao passaporte do convidador.
//    A rota /api/convite-meus devolve os aceites para o app sincronizar.
//  - Sem CONVITE_SECRET configurado, a assinatura não pode ser verificada
//    e as rotas respondem 'nao-configurado' — nunca fingem que validaram.
//  - As tabelas usam a chave publicável (anon SELECT+INSERT): não existe
//    chave de serviço neste projeto. O que vai nelas é só metadado do
//    convite (hash do token, nome e @ de quem convida, nome de quem
//    entrou). NENHUMA senha, NENHUM segredo, NENHUM token inteiro —
//    só o hash SHA-256 do token.

import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { decodificarTokenConvite, DURACAO_CONVITE_MS, type DadosTokenConvite } from './store';

export type EstadoConviteServidor =
  | 'valido'
  | 'expirado'
  | 'revogado'
  | 'inexistente'
  | 'forjado'
  | 'nao-configurado';

export interface ResultadoValidacaoConvite {
  estado: EstadoConviteServidor;
  assinado: boolean; // true só para cv2 com HMAC válido
  convidadorNome?: string;
  convidadorUsuario?: string;
  apresentacao?: string;
  expiraEm?: number;
  revogacaoVerificada: boolean; // false quando o Supabase não respondeu ou não está configurado
}

export interface AceiteServidor {
  tokenHash: string;
  convidadoNome: string;
  convidadoUsuario: string;
  criadoEm: number; // epoch ms
}

export interface SupabaseRest {
  url: string;
  chave: string;
}

// Fetch mínimo (global fetch ou stub de teste). O whatsapp-business usa
// o mesmo padrão (fetcher injetável) para testar sem rede.
export type FetchRest = (
  url: string,
  init?: { method?: string; headers?: Record<string, string>; body?: string },
) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;

const buscarPadrao: FetchRest = (url, init) => fetch(url, init) as unknown as Promise<{
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
}>;

// ---------- Hash e assinatura ----------

// SHA-256 hex do token inteiro. É o que vai para o Supabase: o token
// em si nunca é guardado nem listado.
export function hashTokenConvite(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

function paraB64url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function deB64url(texto: string): Buffer | null {
  try {
    const b64 = texto.replace(/-/g, '+').replace(/_/g, '/');
    const resto = b64.length % 4;
    return Buffer.from(resto === 0 ? b64 : b64 + '='.repeat(4 - resto), 'base64');
  } catch {
    return null;
  }
}

export interface DadosTokenConviteV2 extends DadosTokenConvite {
  id: string;
}

// Gera um token assinado cv2: cv2.<carga>.<hmac>
// Carga: {v:2, id, n, u, e, a}. O id é aleatório por link (um link por
// linha no registro do Supabase).
export function gerarTokenConviteAssinado(
  input: { convidadorNome: string; convidadorUsuario: string; expiraEm: number; apresentacao: string },
  segredo: string,
): { token: string; id: string; expiraEm: number } {
  const id = randomUUID();
  const carga = JSON.stringify({
    v: 2,
    id,
    n: input.convidadorNome.trim(),
    u: input.convidadorUsuario.trim(),
    e: input.expiraEm,
    a: input.apresentacao.trim(),
  });
  const cargaB64 = paraB64url(Buffer.from(carga, 'utf8'));
  const hmac = createHmac('sha256', segredo).update(cargaB64).digest();
  return { token: `cv2.${cargaB64}.${paraB64url(hmac)}`, id, expiraEm: input.expiraEm };
}

// Decodifica a carga de um cv2 SEM verificar a assinatura — só para
// leitura/exibição. Valer mesmo, só com verificarTokenConviteAssinado.
export function decodificarTokenConviteV2(token: string | null | undefined): DadosTokenConviteV2 | null {
  if (!token || !token.startsWith('cv2.')) return null;
  const partes = token.split('.');
  if (partes.length !== 3) return null;
  const buf = deB64url(partes[1]);
  if (!buf) return null;
  let dados: unknown;
  try {
    dados = JSON.parse(buf.toString('utf8'));
  } catch {
    return null;
  }
  if (!dados || typeof dados !== 'object') return null;
  const d = dados as Record<string, unknown>;
  if (d.v !== 2) return null;
  if (typeof d.id !== 'string' || !d.id.trim()) return null;
  if (typeof d.n !== 'string' || !d.n.trim()) return null;
  if (typeof d.u !== 'string') return null;
  if (typeof d.e !== 'number' || !Number.isFinite(d.e) || d.e <= 0) return null;
  if (d.a !== undefined && typeof d.a !== 'string') return null;
  return {
    id: d.id.trim(),
    convidadorNome: d.n.trim(),
    convidadorUsuario: d.u.trim(),
    expiraEm: d.e,
    apresentacao: typeof d.a === 'string' ? d.a : '',
  };
}

// Verifica a assinatura HMAC de um cv2. Comparação em tempo constante.
export function verificarTokenConviteAssinado(
  token: string,
  segredo: string,
): { valido: boolean; dados: DadosTokenConviteV2 | null; motivo?: 'formato' | 'assinatura' } {
  const dados = decodificarTokenConviteV2(token);
  if (!dados) return { valido: false, dados: null, motivo: 'formato' };
  const partes = token.split('.');
  const esperado = createHmac('sha256', segredo).update(partes[1]).digest();
  const recebido = deB64url(partes[2]);
  if (!recebido || recebido.length !== esperado.length) {
    return { valido: false, dados: null, motivo: 'assinatura' };
  }
  if (!timingSafeEqual(recebido, esperado)) {
    return { valido: false, dados: null, motivo: 'assinatura' };
  }
  return { valido: true, dados };
}

// ---------- Supabase REST (chave publicável, como lib/supabase.ts) ----------

export function supabasePublicoDeEnv(env: NodeJS.ProcessEnv): SupabaseRest | null {
  const url = (env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
  const chave = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
  if (!url || !chave) return null;
  return { url, chave };
}

async function restSelect(
  cfg: SupabaseRest,
  tabela: string,
  query: string,
  buscar: FetchRest,
): Promise<Record<string, unknown>[] | null> {
  try {
    const resp = await buscar(`${cfg.url}/rest/v1/${tabela}?${query}`, {
      headers: { apikey: cfg.chave, Authorization: `Bearer ${cfg.chave}` },
    });
    if (!resp.ok) return null;
    const dados = (await resp.json().catch(() => null)) as unknown;
    return Array.isArray(dados) ? (dados as Record<string, unknown>[]) : null;
  } catch {
    return null;
  }
}

export interface ResultadoRegistroBanco {
  ok: boolean;
  status?: number; // HTTP do PostgREST quando houve resposta
  codigo?: string; // código do erro do banco (ex.: 42501, PGRST205), sem dado pessoal
}

// Insert nas tabelas de convite. NUNCA usar resolution=merge-duplicates
// aqui: upsert com DO UPDATE exige privilégio de UPDATE + política de
// UPDATE no Postgres, e o SQL dos convites concede só SELECT+INSERT
// (de propósito: revogar/aceitar são linhas novas). Com merge-duplicates
// o banco recusava TODO registro novo com 42501 — convite anterior
// expirado ou não — e a tela dizia "confira se o SQL já rodou" mesmo
// com o SQL rodado (relato do Leandro, 2026-12-29 noite). O certo é
// ignore-duplicates (ON CONFLICT DO NOTHING): linha repetida pelo
// token_hash não duplica nem precisa de UPDATE, e convite novo (hash
// novo, id aleatório) nunca conflita com convite anterior expirado,
// revogado ou aceito — não existe unicidade por convidador.
async function restInsert(
  cfg: SupabaseRest,
  tabela: string,
  linha: Record<string, unknown>,
  buscar: FetchRest,
  ignorarDuplicado = true,
): Promise<ResultadoRegistroBanco> {
  try {
    const resp = await buscar(`${cfg.url}/rest/v1/${tabela}`, {
      method: 'POST',
      headers: {
        apikey: cfg.chave,
        Authorization: `Bearer ${cfg.chave}`,
        'Content-Type': 'application/json',
        Prefer: ignorarDuplicado ? 'resolution=ignore-duplicates,return=minimal' : 'return=minimal',
      },
      body: JSON.stringify(linha),
    });
    if (resp.ok) return { ok: true, status: resp.status };
    const corpo = (await resp.json().catch(() => null)) as Record<string, unknown> | null;
    const codigo = corpo && typeof corpo.code === 'string' ? corpo.code : undefined;
    return { ok: false, status: resp.status, codigo };
  } catch {
    return { ok: false };
  }
}

// ---------- Autenticação no banco (Supabase Auth) ----------
// Criar convite (e verificar WhatsApp) exige sessão REAL do banco:
// o cliente manda o access token da conta do banco e o servidor
// confere em /auth/v1/user. Sem token, token inválido ou banco não
// configurado, recusa — rota pública gerando convite assinado era o
// grave da auditoria (2026-12-29).
export interface UsuarioBanco { id: string; email: string }
export async function autenticarUsuarioBanco(
  cabecalhoAutorizacao: string | null,
  supabase: SupabaseRest | null,
  buscar: FetchRest = buscarPadrao,
): Promise<{ usuario: UsuarioBanco | null; erro: 'sem-sessao' | 'sessao-invalida' | 'nao-configurado' | null }> {
  if (!supabase) return { usuario: null, erro: 'nao-configurado' };
  const m = /^Bearer\s+(.+)$/i.exec((cabecalhoAutorizacao || '').trim());
  if (!m) return { usuario: null, erro: 'sem-sessao' };
  try {
    const resp = await buscar(`${supabase.url}/auth/v1/user`, {
      headers: { apikey: supabase.chave, Authorization: `Bearer ${m[1].trim()}` },
    });
    if (!resp.ok) return { usuario: null, erro: 'sessao-invalida' };
    const dados = (await resp.json().catch(() => null)) as Record<string, unknown> | null;
    if (!dados || typeof dados.id !== 'string' || !dados.id) return { usuario: null, erro: 'sessao-invalida' };
    return { usuario: { id: dados.id, email: typeof dados.email === 'string' ? dados.email : '' }, erro: null };
  } catch {
    return { usuario: null, erro: 'sessao-invalida' };
  }
}

// ---------- Validação no servidor ----------

export interface OpcoesValidacao {
  segredo?: string;
  supabase?: SupabaseRest | null;
  agora?: number;
  buscar?: FetchRest;
}

// Verifica um token no servidor: assinatura (cv2), validade (24h) e
// revogação (tabela). cv1 sem assinatura é recusado ('forjado').
export async function validarConviteNoServidor(
  token: string,
  opts: OpcoesValidacao,
): Promise<ResultadoValidacaoConvite> {
  const agora = opts.agora ?? Date.now();
  const buscar = opts.buscar ?? buscarPadrao;

  const revogadoNoServidor = async (hash: string): Promise<boolean | null> => {
    if (!opts.supabase) return null; // sem Supabase, a revogação não pode ser conferida
    const linhas = await restSelect(
      opts.supabase,
      'convites_revogados',
      `select=token_hash&token_hash=eq.${encodeURIComponent(hash)}`,
      buscar,
    );
    if (linhas === null) return null; // tabela fora do ar ou sem acesso: não verificado
    return linhas.length > 0;
  };

  if (token.startsWith('cv2.')) {
    if (!opts.segredo) {
      return { estado: 'nao-configurado', assinado: false, revogacaoVerificada: false };
    }
    const ver = verificarTokenConviteAssinado(token, opts.segredo);
    if (!ver.valido || !ver.dados) {
      return { estado: 'forjado', assinado: false, revogacaoVerificada: false };
    }
    const d = ver.dados;
    if (agora >= d.expiraEm) {
      return { estado: 'expirado', assinado: true, convidadorNome: d.convidadorNome, convidadorUsuario: d.convidadorUsuario, apresentacao: d.apresentacao, expiraEm: d.expiraEm, revogacaoVerificada: false };
    }
    const revogado = await revogadoNoServidor(hashTokenConvite(token));
    if (revogado === true) {
      return { estado: 'revogado', assinado: true, convidadorNome: d.convidadorNome, convidadorUsuario: d.convidadorUsuario, apresentacao: d.apresentacao, expiraEm: d.expiraEm, revogacaoVerificada: true };
    }
    return { estado: 'valido', assinado: true, convidadorNome: d.convidadorNome, convidadorUsuario: d.convidadorUsuario, apresentacao: d.apresentacao, expiraEm: d.expiraEm, revogacaoVerificada: revogado !== null };
  }

  if (token.startsWith('cv1.')) {
    // cv1 não tem assinatura: qualquer um monta um. Não abre conta,
    // mesmo bem formado e dentro do prazo. Só o estado é informado.
    const dados = decodificarTokenConvite(token);
    if (dados && agora >= dados.expiraEm) {
      return { estado: 'expirado', assinado: false, expiraEm: dados.expiraEm, revogacaoVerificada: false };
    }
    return { estado: 'forjado', assinado: false, revogacaoVerificada: false };
  }

  // Links antigos (cv_ + aleatório) só existem na lista local de quem
  // criou — o servidor não tem como validar.
  return { estado: 'inexistente', assinado: false, revogacaoVerificada: false };
}

// ---------- Registro, aceite e revogação ----------

// Registra o link emitido no banco. Sem registro, a rota de criar
// recusa com erro honesto (nenhum convite fingido). Convite anterior
// expirado/revogado/aceito NÃO trava este registro: cada token tem id
// aleatório e hash próprio, e a tabela não tem unicidade por pessoa.
export async function registrarConviteServidorDetalhado(
  token: string,
  dados: { convidadorNome: string; convidadorUsuario: string; apresentacao: string; expiraEm: number },
  supabase: SupabaseRest | null,
  buscar: FetchRest = buscarPadrao,
): Promise<ResultadoRegistroBanco> {
  if (!supabase) return { ok: false, codigo: 'nao-configurado' };
  return restInsert(
    supabase,
    'convites',
    {
      token_hash: hashTokenConvite(token),
      convidador_nome: dados.convidadorNome,
      convidador_usuario: dados.convidadorUsuario,
      apresentacao: dados.apresentacao,
      expira_em: new Date(dados.expiraEm).toISOString(),
    },
    buscar,
  );
}

export async function registrarConviteServidor(
  token: string,
  dados: { convidadorNome: string; convidadorUsuario: string; apresentacao: string; expiraEm: number },
  supabase: SupabaseRest | null,
  buscar: FetchRest = buscarPadrao,
): Promise<boolean> {
  return (await registrarConviteServidorDetalhado(token, dados, supabase, buscar)).ok;
}

// Registra o aceite: valida o token primeiro (só registra aceite de
// convite válido) e grava quem entrou. É isto que faz o carimbo chegar
// ao passaporte de quem convidou.
export async function registrarAceiteServidor(
  token: string,
  convidado: { nome: string; usuario: string },
  opts: OpcoesValidacao,
): Promise<{ ok: boolean; erro?: string }> {
  const nome = convidado.nome.trim();
  const usuario = convidado.usuario.trim();
  if (!nome || !usuario) return { ok: false, erro: 'Faltam os dados de quem entrou.' };
  if (!opts.supabase) return { ok: false, erro: 'nao-configurado' };
  const validacao = await validarConviteNoServidor(token, opts);
  if (validacao.estado !== 'valido') return { ok: false, erro: validacao.estado };
  const gravou = await restInsert(
    opts.supabase,
    'aceites_convite',
    {
      token_hash: hashTokenConvite(token),
      convidado_nome: nome,
      convidado_usuario: usuario,
    },
    opts.buscar ?? buscarPadrao,
    false,
  );
  return gravou.ok ? { ok: true } : { ok: false, erro: 'falha-gravacao' };
}

// Revoga/cancela de verdade: grava o hash na tabela de revogados. A
// validação recusa o link em qualquer aparelho a partir daí. Vale
// também para convite já expirado (cancelar o expirado libera o
// Passaporte e o link continua barrando quem recebe). Repetir a
// revogação do mesmo link não duplica nem falha (ignore-duplicates).
export async function registrarRevogacaoServidorDetalhado(
  token: string,
  supabase: SupabaseRest | null,
  buscar: FetchRest = buscarPadrao,
): Promise<ResultadoRegistroBanco> {
  if (!supabase) return { ok: false, codigo: 'nao-configurado' };
  return restInsert(supabase, 'convites_revogados', { token_hash: hashTokenConvite(token) }, buscar);
}

export async function registrarRevogacaoServidor(
  token: string,
  supabase: SupabaseRest | null,
  buscar: FetchRest = buscarPadrao,
): Promise<boolean> {
  return (await registrarRevogacaoServidorDetalhado(token, supabase, buscar)).ok;
}

// Aceites dos links do convidador (pelos hashes dos links dele).
// O cliente manda só os hashes — nenhum token viaja nesta chamada.
export async function buscarAceitesConvidador(
  hashes: string[],
  supabase: SupabaseRest | null,
  buscar: FetchRest = buscarPadrao,
): Promise<AceiteServidor[] | null> {
  if (!supabase) return null;
  const limpos = [...new Set(hashes.filter((h) => /^[0-9a-f]{64}$/.test(h)))].slice(0, 200);
  if (limpos.length === 0) return [];
  const lista = limpos.map((h) => encodeURIComponent(h)).join(',');
  const linhas = await restSelect(
    supabase,
    'aceites_convite',
    `select=token_hash,convidado_nome,convidado_usuario,criado_em&token_hash=in.(${lista})&order=criado_em.asc&limit=1000`,
    buscar,
  );
  if (linhas === null) return null;
  const aceites: AceiteServidor[] = [];
  for (const l of linhas) {
    if (typeof l.token_hash !== 'string' || typeof l.convidado_nome !== 'string') continue;
    aceites.push({
      tokenHash: l.token_hash,
      convidadoNome: l.convidado_nome,
      convidadoUsuario: typeof l.convidado_usuario === 'string' ? l.convidado_usuario : '',
      criadoEm: typeof l.criado_em === 'string' ? Date.parse(l.criado_em) || Date.now() : Date.now(),
    });
  }
  return aceites;
}

export { DURACAO_CONVITE_MS };
