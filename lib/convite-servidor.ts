// Convites no servidor — SÓ para rotas de API (app/api/convite-*).
// Importa node:crypto: NUNCA importar de componente do cliente.
// O que endurece aqui (2026-12-07):
//  - Token assinado cv2: carga + HMAC-SHA256 com CONVITE_SECRET (só no
//    servidor, variável de ambiente no Render). Sem o segredo, ninguém
//    forja um cv2 — a assinatura não bate. Tokens cv1 antigos continuam
//    valendo até expirar (24h), mas NÃO são assinados: a rota devolve
//    assinado:false e o app mostra "link simples".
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

async function restInsert(
  cfg: SupabaseRest,
  tabela: string,
  linha: Record<string, unknown>,
  buscar: FetchRest,
): Promise<boolean> {
  try {
    const resp = await buscar(`${cfg.url}/rest/v1/${tabela}`, {
      method: 'POST',
      headers: {
        apikey: cfg.chave,
        Authorization: `Bearer ${cfg.chave}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates',
      },
      body: JSON.stringify(linha),
    });
    return resp.ok;
  } catch {
    return false;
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
// revogação (tabela). cv1: decodifica e confere validade + revogação,
// mas a autenticidade NÃO pode ser provada (sem assinatura) — o
// resultado vem com assinado:false e o app mostra "link simples".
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
    const dados = decodificarTokenConvite(token);
    if (!dados) return { estado: 'inexistente', assinado: false, revogacaoVerificada: false };
    if (agora >= dados.expiraEm) {
      return { estado: 'expirado', assinado: false, convidadorNome: dados.convidadorNome, convidadorUsuario: dados.convidadorUsuario, apresentacao: dados.apresentacao, expiraEm: dados.expiraEm, revogacaoVerificada: false };
    }
    const revogado = await revogadoNoServidor(hashTokenConvite(token));
    if (revogado === true) {
      return { estado: 'revogado', assinado: false, convidadorNome: dados.convidadorNome, convidadorUsuario: dados.convidadorUsuario, apresentacao: dados.apresentacao, expiraEm: dados.expiraEm, revogacaoVerificada: true };
    }
    return { estado: 'valido', assinado: false, convidadorNome: dados.convidadorNome, convidadorUsuario: dados.convidadorUsuario, apresentacao: dados.apresentacao, expiraEm: dados.expiraEm, revogacaoVerificada: revogado !== null };
  }

  // Links antigos (cv_ + aleatório) só existem na lista local de quem
  // criou — o servidor não tem como validar.
  return { estado: 'inexistente', assinado: false, revogacaoVerificada: false };
}

// ---------- Registro, aceite e revogação ----------

// Registra o link emitido (melhor esforço: falhar não impede o convite,
// o HMAC é a autoridade — o registro serve para sincronizar aceites).
export async function registrarConviteServidor(
  token: string,
  dados: { convidadorNome: string; convidadorUsuario: string; apresentacao: string; expiraEm: number },
  supabase: SupabaseRest | null,
  buscar: FetchRest = buscarPadrao,
): Promise<boolean> {
  if (!supabase) return false;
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
  );
  return gravou ? { ok: true } : { ok: false, erro: 'falha-gravacao' };
}

// Revoga de verdade: grava o hash na tabela de revogados. A validação
// recusa o link em qualquer aparelho a partir daí.
export async function registrarRevogacaoServidor(
  token: string,
  supabase: SupabaseRest | null,
  buscar: FetchRest = buscarPadrao,
): Promise<boolean> {
  if (!supabase) return false;
  return restInsert(supabase, 'convites_revogados', { token_hash: hashTokenConvite(token) }, buscar);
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
