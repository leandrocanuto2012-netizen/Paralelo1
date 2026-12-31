// Convites no ParaLelo — SÓ para rotas de API (app/api/convite-*).
// Importa node:crypto: NUNCA importar de componente do cliente.
// O que endurece aqui (2026-12-07):
//  - Token assinado cv2: carga + HMAC-SHA256 com CONVITE_SECRET (só no
//    servidor, variável de ambiente no Render). Sem o segredo, ninguém
//    forja um cv2 — a assinatura não bate. Tokens cv1 (sem assinatura)
//    NÃO valem mais para abrir conta (2026-12-29, grave da auditoria:
//    cv1 forjado era aceito ao vivo): devolve 'forjado' (ou 'expirado').
//    Quem tem link cv1 precisa pedir um convite novo assinado.
//  - Revogação de verdade: a tabela convites_revogados no Supabase
//    (sql/paralelo-convites.sql). Um link revogado é recusado na validação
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
import { decodificarTokenConvite, DURACAO_CONVITE_MS, LIMITE_CONVITES_PENDENTES, passaporteCheio, type DadosTokenConvite } from './store';

export { LIMITE_CONVITES_PENDENTES };

export type EstadoConviteServidor =
  | 'valido'
  | 'aceito'
  | 'expirado'
  | 'revogado'
  | 'recusado'
  | 'inexistente'
  | 'forjado'
  | 'nao-configurado';

export interface ResultadoValidacaoConvite {
  estado: EstadoConviteServidor;
  assinado: boolean; // true só para cv2 com HMAC válido
  convidadorNome?: string;
  convidadorUsuario?: string;
  apresentacao?: string;
  criadoEm?: number;
  expiraEm?: number;
  revogacaoVerificada: boolean; // false quando o Supabase não respondeu ou não está disponível
  aceiteRegistrado?: boolean;
  canceladoAutomatico?: boolean;
  recusadoEm?: number;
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
  input: { convidadorNome: string; convidadorUsuario: string; criadoEm?: number; expiraEm: number; apresentacao: string },
  segredo: string,
): { token: string; id: string; criadoEm: number; expiraEm: number } {
  const id = randomUUID();
  const criadoEm = input.criadoEm ?? input.expiraEm - DURACAO_CONVITE_MS;
  const carga = JSON.stringify({
    v: 2,
    id,
    n: input.convidadorNome.trim(),
    u: input.convidadorUsuario.trim(),
    c: criadoEm,
    e: input.expiraEm,
    a: input.apresentacao.trim(),
  });
  const cargaB64 = paraB64url(Buffer.from(carga, 'utf8'));
  const hmac = createHmac('sha256', segredo).update(cargaB64).digest();
  return { token: `cv2.${cargaB64}.${paraB64url(hmac)}`, id, criadoEm, expiraEm: input.expiraEm };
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
  if (d.c !== undefined && (typeof d.c !== 'number' || !Number.isFinite(d.c) || d.c <= 0 || d.c > d.e)) return null;
  if (d.a !== undefined && typeof d.a !== 'string') return null;
  return {
    id: d.id.trim(),
    convidadorNome: d.n.trim(),
    convidadorUsuario: d.u.trim(),
    criadoEm: typeof d.c === 'number' ? d.c : undefined,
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
  codigo?: string; // código do erro do ParaLelo (ex.: 42501, PGRST205), sem dado pessoal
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

// RPCs de segurança: convite por hash sem enumerar tabelas anon.
// Fallback para tabela só enquanto SQL security-checks não rodou;
// depois dele, anon perde SELECT/INSERT e RPC é o caminho.
async function restRpc(
  cfg: SupabaseRest,
  funcao: string,
  corpo: Record<string, unknown>,
  buscar: FetchRest,
  tokenAcesso?: string | null,
): Promise<{ ok: boolean; status?: number; dados?: unknown; codigo?: string }> {
  try {
    const resp = await buscar(`${cfg.url}/rest/v1/rpc/${funcao}`, {
      method: 'POST',
      headers: {
        apikey: cfg.chave,
        Authorization: `Bearer ${tokenAcesso || cfg.chave}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(corpo),
    });
    const dados = await resp.json().catch(() => null);
    if (!resp.ok) {
      const codigo = dados && typeof dados === 'object' && typeof (dados as Record<string, unknown>).code === 'string'
        ? String((dados as Record<string, unknown>).code) : undefined;
      return { ok: false, status: resp.status, dados, codigo };
    }
    return { ok: true, status: resp.status, dados };
  } catch { return { ok: false }; }
}
async function estadoHashRpc(token: string, supabase: SupabaseRest | null, buscar: FetchRest) {
  if (!supabase) return null;
  const r = await restRpc(supabase, 'convite_estado_hash', { p_hash: hashTokenConvite(token) }, buscar);
  return r.ok && r.dados && typeof r.dados === 'object' && !Array.isArray(r.dados) && 'aceites' in r.dados ? r.dados as Record<string, unknown> : null;
}

// ---------- Autenticação no ParaLelo (Supabase Auth) ----------
// Criar convite (e verificar WhatsApp) exige sessão REAL do ParaLelo:
// o cliente manda o access token da conta ParaLelo e o ParaLelo
// confere em /auth/v1/user. Sem token, token inválido ou banco não
// configurado, recusa — rota pública gerando convite assinado era o
// grave da auditoria (2026-12-29).
export interface UsuarioBanco { id: string; email: string }
export async function autenticarUsuarioBanco(
  cabecalhoAutorizacao: string | null,
  supabase: SupabaseRest | null,
  buscar: FetchRest = buscarPadrao,
): Promise<{ usuario: UsuarioBanco | null; erro: 'sem-sessao' | 'sessao-invalida' | 'nao-configurado' | null; tokenAcesso: string | null }> {
  if (!supabase) return { usuario: null, erro: 'nao-configurado', tokenAcesso: null };
  const m = /^Bearer\s+(.+)$/i.exec((cabecalhoAutorizacao || '').trim());
  if (!m) return { usuario: null, erro: 'sem-sessao', tokenAcesso: null };
  try {
    const resp = await buscar(`${supabase.url}/auth/v1/user`, {
      headers: { apikey: supabase.chave, Authorization: `Bearer ${m[1].trim()}` },
    });
    if (!resp.ok) return { usuario: null, erro: 'sessao-invalida', tokenAcesso: null };
    const dados = (await resp.json().catch(() => null)) as Record<string, unknown> | null;
    if (!dados || typeof dados.id !== 'string' || !dados.id) return { usuario: null, erro: 'sessao-invalida', tokenAcesso: null };
    return { usuario: { id: dados.id, email: typeof dados.email === 'string' ? dados.email : '' }, erro: null, tokenAcesso: m[1].trim() };
  } catch {
    return { usuario: null, erro: 'sessao-invalida', tokenAcesso: null };
  }
}

// ---------- Limite de convites pendentes (máximo 3) ----------
// Regra do Leandro (2026-12-29): usuário comum tem no máximo 3
// convites pendentes ao mesmo tempo — criados, dentro da validade,
// não revogados e ainda não efetivados/aceitos. Com 3 pendentes, para
// criar outro tem que revogar um antes; revogar libera a vaga.
// Expirado não ocupa vaga e aceito sai da conta. A contagem é feita
// AQUI, no ParaLelo, sobre os registros reais do ParaLelo (convites ×
// convites_revogados × aceites_convite) e só dos convites do próprio
// usuário autenticado — esconder botão na tela não é a trava.
// Administrador fica fora do limite (convidar a base inicial), mas só
// quem o banco reconhece em public.admins via is_admin() com o token
// da sessão real — nada de exceção por nome/e-mail digitado no corpo.

export interface LimiteConvites {
  pendentes: number;
  limite: number;
  restantes: number | null; // null = sem limite (administrador ou passaporte cheio)
  admin: boolean;
  // Passaporte cheio = nível máximo já existente no app ('Lenda do
  // ParaLelo': último marco da escada, carimbos + taxa mínima),
  // conferido com aceites reais do ParaLelo. Sem limite também.
  passaporteCheio: boolean;
  carimbos: number; // aceites reais dos convites deste usuário no ParaLelo
  taxaAceitacao: number | null; // convites aceitos / convites enviados
}

// true = administrador confirmado; false = não é; null =
// não deu para conferir (RPC fora/erro) — nesse caso vale o limite
// comum, nunca a exceção no escuro.
export async function verificarAdminBanco(
  supabase: SupabaseRest | null,
  tokenAcesso: string | null,
  buscar: FetchRest = buscarPadrao,
): Promise<boolean | null> {
  if (!supabase || !tokenAcesso) return null;
  try {
    const resp = await buscar(`${supabase.url}/rest/v1/rpc/is_admin`, {
      method: 'POST',
      headers: {
        apikey: supabase.chave,
        Authorization: `Bearer ${tokenAcesso}`,
        'Content-Type': 'application/json',
      },
      body: '{}',
    });
    if (!resp.ok) return null;
    const dados = (await resp.json().catch(() => null)) as unknown;
    return dados === true;
  } catch {
    return null;
  }
}

function escaparIlike(valor: string): string {
  return valor.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
}

// Levanta do ParaLelo, só dos convites DESTE convidador: pendentes
// (dentro da validade, não revogados, não aceitos), carimbos (aceites
// reais) e taxa de aceitação (convites aceitos / enviados) para o
// passaporte cheio. null = não deu para ler: quem chama recusa
// honesto em vez de criar convite sem conferir limite/exceção.
export interface SituacaoConvitesBanco {
  pendentes: number;
  carimbos: number;
  taxaAceitacao: number | null;
  passaporteCheio: boolean;
}

export async function situacaoConvitesBanco(
  convidadorUsuario: string,
  supabase: SupabaseRest | null,
  agora: number = Date.now(),
  buscar: FetchRest = buscarPadrao,
  tokenAcesso?: string | null,
): Promise<SituacaoConvitesBanco | null> {
  if (!supabase) return null;
  const identidade = convidadorUsuario.trim().toLowerCase();
  if (!identidade) return null;
  if (tokenAcesso) {
    const rpc = await restRpc(supabase, 'convites_do_convidador', {}, buscar, tokenAcesso);
    if (rpc.ok && rpc.dados && typeof rpc.dados === 'object' && !Array.isArray(rpc.dados) && 'convites' in rpc.dados) {
      const d = rpc.dados as Record<string, unknown>;
      const convites = Array.isArray(d.convites) ? d.convites as Record<string, unknown>[] : [];
      const aceites = Array.isArray(d.aceites) ? d.aceites as Record<string, unknown>[] : [];
      const encerrados = new Set([...(Array.isArray(d.revogados) ? d.revogados as Record<string, unknown>[] : []), ...(Array.isArray(d.recusas) ? d.recusas as Record<string, unknown>[] : [])].map((l) => String(l.token_hash)));
      const hashesAceitos = new Set(aceites.map((l) => String(l.token_hash)));
      const carimbos = new Set(aceites.map((l) => `${String(l.token_hash)}|${String(l.convidado_usuario || '').trim().toLowerCase()}`)).size;
      let pendentes = 0;
      for (const c of convites) {
        const hash = String(c.token_hash);
        const expira = typeof c.expira_em === 'string' ? Date.parse(c.expira_em) : 0;
        if (agora >= expira && !hashesAceitos.has(hash)) await registrarCancelamentoHash(hash, 'expirado-automatico', supabase, buscar);
        else if (!hashesAceitos.has(hash) && !encerrados.has(hash)) pendentes += 1;
      }
      const taxa = convites.length ? hashesAceitos.size / convites.length : null;
      return { pendentes, carimbos, taxaAceitacao: taxa, passaporteCheio: passaporteCheio(carimbos, taxa) };
    }
  }
  const linhas = await restSelect(
    supabase,
    'convites',
    `select=token_hash,convidador_usuario,expira_em&convidador_usuario=ilike.${encodeURIComponent(escaparIlike(identidade))}&limit=1000`,
    buscar,
  );
  if (linhas === null) return null;
  const todos: { hash: string; expiraEm: number }[] = [];
  for (const l of linhas) {
    if (typeof l.token_hash !== 'string') continue;
    // ilike é só o filtro grosso; a identidade confere exata aqui,
    // para convite de outro usuário nunca entrar na conta.
    if (typeof l.convidador_usuario !== 'string' || l.convidador_usuario.trim().toLowerCase() !== identidade) continue;
    const expira = typeof l.expira_em === 'string' ? Date.parse(l.expira_em) : NaN;
    todos.push({ hash: l.token_hash, expiraEm: Number.isFinite(expira) ? expira : 0 });
  }
  if (todos.length === 0) {
    return { pendentes: 0, carimbos: 0, taxaAceitacao: null, passaporteCheio: false };
  }
  const lista = todos.map((c) => encodeURIComponent(c.hash)).join(',');
  const aceites = await restSelect(
    supabase,
    'aceites_convite',
    `select=token_hash,convidado_usuario&token_hash=in.(${lista})&limit=1000`,
    buscar,
  );
  if (aceites === null) return null;
  const hashesAceitos = new Set<string>();
  const carimbosVistos = new Set<string>();
  for (const l of aceites) {
    if (typeof l.token_hash !== 'string') continue;
    hashesAceitos.add(l.token_hash);
    const quem = typeof l.convidado_usuario === 'string' ? l.convidado_usuario.trim().toLowerCase() : '';
    carimbosVistos.add(`${l.token_hash}|${quem}`);
  }
  const carimbos = carimbosVistos.size;
  const taxaAceitacao = todos.length === 0 ? null : hashesAceitos.size / todos.length;
  // Expirou sem cadastro: cancela/exclui automaticamente da vaga.
  // Aceite anterior manda e nunca é cancelado; login/cadastro parcial
  // da pessoa não é tocado.
  for (const c of todos.filter((x) => agora >= x.expiraEm && !hashesAceitos.has(x.hash))) {
    await registrarCancelamentoHash(c.hash, 'expirado-automatico', supabase, buscar);
  }
  const candidatos = todos.filter((c) => agora < c.expiraEm && !hashesAceitos.has(c.hash));
  let pendentes = candidatos.length;
  if (candidatos.length > 0) {
    const listaPendentes = candidatos.map((c) => encodeURIComponent(c.hash)).join(',');
    const [revogados, recusados] = await Promise.all([
      restSelect(supabase, 'convites_revogados', `select=token_hash&token_hash=in.(${listaPendentes})&limit=1000`, buscar),
      restSelect(supabase, 'recusas_convite', `select=token_hash&token_hash=in.(${listaPendentes})&limit=1000`, buscar),
    ]);
    if (revogados === null) return null;
    const encerrados = new Set([
      ...revogados.map((l) => l.token_hash),
      ...(recusados || []).map((l) => l.token_hash),
    ].filter((h): h is string => typeof h === 'string'));
    pendentes = candidatos.filter((c) => !encerrados.has(c.hash)).length;
  }
  return {
    pendentes,
    carimbos,
    taxaAceitacao,
    passaporteCheio: passaporteCheio(carimbos, taxaAceitacao),
  };
}

export async function contarConvitesPendentesBanco(
  convidadorUsuario: string,
  supabase: SupabaseRest | null,
  agora: number = Date.now(),
  buscar: FetchRest = buscarPadrao,
): Promise<number | null> {
  const situacao = await situacaoConvitesBanco(convidadorUsuario, supabase, agora, buscar);
  return situacao ? situacao.pendentes : null;
}

// Avalia o limite para criar convite agora. ok=false com motivo
// 'limite' = já tem 3 pendentes, precisa revogar um; 'falha-leitura'
// = não deu para conferir no ParaLelo, nenhum convite é criado no escuro.
// Sem limite: administrador confirmado OU passaporte cheio
// (nível máximo da escada, carimbos/taxa reais do ParaLelo).
export async function avaliarLimiteConvitesBanco(input: {
  convidadorUsuario: string;
  tokenAcesso: string | null;
  supabase: SupabaseRest | null;
  agora?: number;
  buscar?: FetchRest;
  convidadoUsuario?: string;
}): Promise<
  | { ok: true; limite: LimiteConvites }
  | { ok: false; motivo: 'limite' | 'falha-leitura'; limite: LimiteConvites | null }
> {
  const buscar = input.buscar ?? buscarPadrao;
  const admin = (await verificarAdminBanco(input.supabase, input.tokenAcesso, buscar)) === true;
  const situacao = await situacaoConvitesBanco(
    input.convidadorUsuario,
    input.supabase,
    input.agora ?? Date.now(),
    buscar,
    input.tokenAcesso,
  );
  if (admin) {
    // Administrador confirmado: fora do limite. Se a
    // leitura da situação falhar, não trava — a exceção é do ParaLelo,
    // não da contagem.
    return {
      ok: true,
      limite: {
        pendentes: situacao?.pendentes ?? 0,
        limite: LIMITE_CONVITES_PENDENTES,
        restantes: null,
        admin: true,
        passaporteCheio: situacao?.passaporteCheio ?? false,
        carimbos: situacao?.carimbos ?? 0,
        taxaAceitacao: situacao?.taxaAceitacao ?? null,
      },
    };
  }
  if (situacao === null) return { ok: false, motivo: 'falha-leitura', limite: null };
  const semLimite = situacao.passaporteCheio;
  const limite: LimiteConvites = {
    pendentes: situacao.pendentes,
    limite: LIMITE_CONVITES_PENDENTES,
    restantes: semLimite ? null : Math.max(0, LIMITE_CONVITES_PENDENTES - situacao.pendentes),
    admin: false,
    passaporteCheio: situacao.passaporteCheio,
    carimbos: situacao.carimbos,
    taxaAceitacao: situacao.taxaAceitacao,
  };
  if (!semLimite && situacao.pendentes >= LIMITE_CONVITES_PENDENTES) {
    return { ok: false, motivo: 'limite', limite };
  }
  return { ok: true, limite };
}

// ---------- Validação no ParaLelo ----------

export interface OpcoesValidacao {
  segredo?: string;
  supabase?: SupabaseRest | null;
  agora?: number;
  buscar?: FetchRest;
  convidadoUsuario?: string;
}

async function aceitesDoHash(token: string, supabase: SupabaseRest | null, buscar: FetchRest) {
  if (!supabase) return null;
  const estado = await estadoHashRpc(token, supabase, buscar);
  if (estado && Array.isArray(estado.aceites)) return estado.aceites as Record<string, unknown>[];
  return restSelect(supabase, 'aceites_convite', `select=token_hash,convidado_usuario,criado_em&token_hash=eq.${hashTokenConvite(token)}&limit=100`, buscar);
}

async function recusaDoHash(token: string, supabase: SupabaseRest | null, buscar: FetchRest) {
  if (!supabase) return null;
  const estado = await estadoHashRpc(token, supabase, buscar);
  if (estado) return estado.recusa && typeof estado.recusa === 'object' ? estado.recusa as Record<string, unknown> : null;
  const linhas = await restSelect(supabase, 'recusas_convite', `select=token_hash,recusado_em&token_hash=eq.${hashTokenConvite(token)}&limit=1`, buscar);
  return linhas && linhas.length ? linhas[0] : null;
}

export async function registrarCancelamentoHash(
  tokenHash: string,
  motivo: 'revogado' | 'expirado-automatico',
  supabase: SupabaseRest | null,
  buscar: FetchRest = buscarPadrao,
  tokenAcesso?: string | null,
): Promise<ResultadoRegistroBanco> {
  if (!supabase) return { ok: false, codigo: 'nao-configurado' };
  const rpc = await restRpc(supabase, 'convite_cancelar_hash', { p_hash: tokenHash, p_motivo: motivo }, buscar, tokenAcesso);
  if (rpc.ok && rpc.dados === true) return { ok: true, status: rpc.status };
  if (rpc.ok && rpc.dados === false) return { ok: false, status: rpc.status, codigo: 'convite-nao-cancelavel' };
  // RPC ausente/inesperada: fallback pré-SQL abaixo.
  const comMotivo = await restInsert(supabase, 'convites_revogados', { token_hash: tokenHash, motivo }, buscar);
  if (comMotivo.ok) return comMotivo;
  // Banco ainda sem a coluna motivo: o cancelamento real continua
  // gravado pelo hash; o SQL do ciclo acrescenta o motivo depois.
  if (comMotivo.codigo === 'PGRST204' || comMotivo.codigo === '42703') {
    return restInsert(supabase, 'convites_revogados', { token_hash: tokenHash }, buscar);
  }
  return comMotivo;
}

// Verifica um token no ParaLelo: assinatura (cv2), validade real e
// revogação (tabela). cv1 sem assinatura é recusado ('forjado').
export async function validarConviteNoServidor(
  token: string,
  opts: OpcoesValidacao,
): Promise<ResultadoValidacaoConvite> {
  const agora = opts.agora ?? Date.now();
  const buscar = opts.buscar ?? buscarPadrao;

  const revogadoNoServidor = async (hash: string): Promise<boolean | null> => {
    if (!opts.supabase) return null; // sem Supabase, a revogação não pode ser conferida
    const estado = await estadoHashRpc(token, opts.supabase, buscar);
    if (estado) return estado.revogado === true;
    const linhas = await restSelect(
      opts.supabase,
      'convites_revogados',
      `select=token_hash&token_hash=eq.${encodeURIComponent(hash)}`,
      buscar,
    );
    if (linhas === null) return null; // tabela fora do ar ou sem acesso: não verificado
    return linhas.length > 0;
  };

  const aceiteJaRegistrado = async (): Promise<boolean> => {
    const usuario = opts.convidadoUsuario?.trim().toLowerCase();
    if (!usuario || !opts.supabase) return false;
    const linhas = await aceitesDoHash(token, opts.supabase, buscar);
    return Boolean(linhas?.some((l) => l.token_hash === hashTokenConvite(token) && typeof l.convidado_usuario === 'string' && l.convidado_usuario.trim().toLowerCase() === usuario));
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
    // Aceite registrado antes de expirar/revogar permanece válido:
    // expiração só impede novo cadastro ainda não aceito, nunca
    // inibe login/perfil/postagem de usuário existente.
    if (await aceiteJaRegistrado()) {
      return { estado: 'aceito', assinado: true, convidadorNome: d.convidadorNome, convidadorUsuario: d.convidadorUsuario, apresentacao: d.apresentacao, criadoEm: d.criadoEm, expiraEm: d.expiraEm, revogacaoVerificada: true, aceiteRegistrado: true };
    }
    const recusa = await recusaDoHash(token, opts.supabase ?? null, buscar);
    if (recusa) {
      return { estado: 'recusado', assinado: true, convidadorNome: d.convidadorNome, convidadorUsuario: d.convidadorUsuario, apresentacao: d.apresentacao, criadoEm: d.criadoEm, expiraEm: d.expiraEm, revogacaoVerificada: true, recusadoEm: typeof recusa.recusado_em === 'string' ? Date.parse(recusa.recusado_em) || undefined : undefined };
    }
    if (agora >= d.expiraEm) {
      const cancelou = await registrarCancelamentoHash(hashTokenConvite(token), 'expirado-automatico', opts.supabase ?? null, buscar);
      return { estado: 'expirado', assinado: true, convidadorNome: d.convidadorNome, convidadorUsuario: d.convidadorUsuario, apresentacao: d.apresentacao, criadoEm: d.criadoEm, expiraEm: d.expiraEm, revogacaoVerificada: cancelou.ok, canceladoAutomatico: cancelou.ok };
    }
    const revogado = await revogadoNoServidor(hashTokenConvite(token));
    if (revogado === true) {
      return { estado: 'revogado', assinado: true, convidadorNome: d.convidadorNome, convidadorUsuario: d.convidadorUsuario, apresentacao: d.apresentacao, criadoEm: d.criadoEm, expiraEm: d.expiraEm, revogacaoVerificada: true };
    }
    return { estado: 'valido', assinado: true, convidadorNome: d.convidadorNome, convidadorUsuario: d.convidadorUsuario, apresentacao: d.apresentacao, criadoEm: d.criadoEm, expiraEm: d.expiraEm, revogacaoVerificada: revogado !== null };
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
  // criou — o ParaLelo não tem como validar.
  return { estado: 'inexistente', assinado: false, revogacaoVerificada: false };
}

// ---------- Registro, aceite e revogação ----------

// Registra o link emitido no ParaLelo. Sem registro, a rota de criar
// recusa com erro honesto (nenhum convite fingido). Convite anterior
// expirado/revogado/aceito NÃO trava este registro: cada token tem id
// aleatório e hash próprio, e a tabela não tem unicidade por pessoa.
export async function registrarConviteServidorDetalhado(
  token: string,
  dados: { convidadorNome: string; convidadorUsuario: string; convidadorId?: string; apresentacao: string; expiraEm: number },
  supabase: SupabaseRest | null,
  buscar: FetchRest = buscarPadrao,
  tokenAcesso?: string | null,
): Promise<ResultadoRegistroBanco> {
  if (!supabase) return { ok: false, codigo: 'nao-configurado' };
  if (tokenAcesso) {
    const rpc = await restRpc(supabase, 'convite_registrar', {
      p_hash: hashTokenConvite(token), p_nome: dados.convidadorNome, p_usuario: dados.convidadorUsuario,
      p_apresentacao: dados.apresentacao, p_expira: new Date(dados.expiraEm).toISOString(),
    }, buscar, tokenAcesso);
    if (rpc.ok && rpc.dados === true) return { ok: true, status: rpc.status };
    if (rpc.ok && rpc.dados === false) return { ok: false, status: rpc.status, codigo: '42501' };
  }
  const base = {
    token_hash: hashTokenConvite(token),
    convidador_nome: dados.convidadorNome,
    convidador_usuario: dados.convidadorUsuario,
    apresentacao: dados.apresentacao,
    expira_em: new Date(dados.expiraEm).toISOString(),
  };
  if (dados.convidadorId) {
    const comId = await restInsert(supabase, 'convites', { ...base, convidador_id: dados.convidadorId }, buscar);
    if (comId.ok) return comId;
  }
  return restInsert(supabase, 'convites', base, buscar);
}

export async function registrarConviteServidor(
  token: string,
  dados: { convidadorNome: string; convidadorUsuario: string; convidadorId?: string; apresentacao: string; expiraEm: number },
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
  const buscar = opts.buscar ?? buscarPadrao;
  const existentes = await restSelect(
    opts.supabase,
    'aceites_convite',
    `select=token_hash,convidado_usuario&token_hash=eq.${hashTokenConvite(token)}&limit=100`,
    buscar,
  );
  if (existentes && existentes.some((l) => l.token_hash === hashTokenConvite(token) && typeof l.convidado_usuario === 'string' && l.convidado_usuario.trim().toLowerCase() === usuario.toLowerCase())) {
    return { ok: true };
  }
  const validacao = await validarConviteNoServidor(token, { ...opts, convidadoUsuario: usuario });
  if (validacao.estado !== 'valido' && validacao.estado !== 'aceito') return { ok: false, erro: validacao.estado };
  const rpcAceite = await restRpc(opts.supabase, 'convite_registrar_aceite', {
    p_hash: hashTokenConvite(token), p_nome: nome, p_usuario: usuario,
  }, buscar);
  if (rpcAceite.ok && typeof rpcAceite.dados === 'boolean') return rpcAceite.dados ? { ok: true } : { ok: false, erro: 'falha-gravacao' };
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

// Quem convidou só revoga até o cadastro/aceite. Se já existe aceite
// no banco, o servidor recusa a revogação e o usuário permanece.
// Expirado sem aceite vira cancelamento automático; recusado já está
// encerrado e liberou a vaga.
export async function registrarRevogacaoServidorDetalhado(
  token: string,
  supabase: SupabaseRest | null,
  buscar: FetchRest = buscarPadrao,
  opts: { segredo?: string; agora?: number; tokenAcesso?: string | null; donoId?: string; donoUsuario?: string } = {},
): Promise<ResultadoRegistroBanco> {
  if (!supabase) return { ok: false, codigo: 'nao-configurado' };
  const aceites = await aceitesDoHash(token, supabase, buscar);
  if (aceites && aceites.length > 0) return { ok: false, codigo: 'convite-aceito' };
  if (await recusaDoHash(token, supabase, buscar)) return { ok: true };
  const dados = decodificarTokenConviteV2(token);
  const expirado = Boolean(dados && (opts.agora ?? Date.now()) >= dados.expiraEm);
  if (!expirado && opts.donoUsuario && dados && dados.convidadorUsuario.trim().toLowerCase() !== opts.donoUsuario.trim().toLowerCase()) {
    return { ok: false, codigo: 'convite-de-outro-dono' };
  }
  return registrarCancelamentoHash(hashTokenConvite(token), expirado ? 'expirado-automatico' : 'revogado', supabase, buscar, opts.tokenAcesso);
}

export async function registrarRevogacaoServidor(
  token: string,
  supabase: SupabaseRest | null,
  buscar: FetchRest = buscarPadrao,
): Promise<boolean> {
  return (await registrarRevogacaoServidorDetalhado(token, supabase, buscar)).ok;
}

// Convidado recusa de verdade: grava recusa no banco, quem convidou
// vê recusado, vaga libera e nenhum aceite/carimbo é criado. Se já
// cadastrou/aceitou, recusa posterior não inibe o usuário.
export async function registrarRecusaServidor(
  token: string,
  opts: OpcoesValidacao,
): Promise<{ ok: boolean; erro?: string }> {
  if (!opts.supabase) return { ok: false, erro: 'nao-configurado' };
  const buscar = opts.buscar ?? buscarPadrao;
  const aceites = await aceitesDoHash(token, opts.supabase, buscar);
  const usuario = opts.convidadoUsuario?.trim().toLowerCase();
  if (aceites?.some((l) => !usuario || (typeof l.convidado_usuario === 'string' && l.convidado_usuario.trim().toLowerCase() === usuario))) {
    return { ok: false, erro: 'aceito' };
  }
  const validacao = await validarConviteNoServidor(token, opts);
  if (validacao.estado === 'recusado') return { ok: true };
  if (validacao.estado !== 'valido') return { ok: false, erro: validacao.estado };
  const rpcRecusa = await restRpc(opts.supabase, 'convite_registrar_recusa', { p_hash: hashTokenConvite(token) }, buscar);
  if (rpcRecusa.ok && typeof rpcRecusa.dados === 'boolean') return rpcRecusa.dados ? { ok: true } : { ok: false, erro: 'falha-gravacao' };
  const gravou = await restInsert(opts.supabase, 'recusas_convite', { token_hash: hashTokenConvite(token) }, buscar);
  return gravou.ok ? { ok: true } : { ok: false, erro: 'falha-gravacao' };
}

export interface EstadoConviteServidorResumo {
  tokenHash: string;
  estado: 'aceito' | 'recusado' | 'revogado' | 'expirado';
  em?: number;
}

// Estados reais dos links de quem convidou, para passaporte/lista.
// Expirado sem aceite é cancelado automaticamente aqui também.
export async function buscarEstadosConvites(
  hashes: string[],
  supabase: SupabaseRest | null,
  agora: number = Date.now(),
  buscar: FetchRest = buscarPadrao,
  tokenAcesso?: string | null,
): Promise<EstadoConviteServidorResumo[]> {
  if (!supabase) return [];
  const limpos = [...new Set(hashes.filter((h) => /^[0-9a-f]{64}$/.test(h)))].slice(0, 200);
  if (!limpos.length) return [];
  const lista = limpos.map((h) => encodeURIComponent(h)).join(',');
  let rpcDados: Record<string, unknown> | null = null;
  if (tokenAcesso) {
    const rpc = await restRpc(supabase, 'convites_estados_hashes', { p_hashes: limpos }, buscar, tokenAcesso);
    if (rpc.ok && rpc.dados && typeof rpc.dados === 'object') rpcDados = rpc.dados as Record<string, unknown>;
  }
  const [convites, aceites, recusas, revogados] = rpcDados ? [
    Array.isArray(rpcDados.convites) ? rpcDados.convites as Record<string, unknown>[] : [],
    Array.isArray(rpcDados.aceites) ? rpcDados.aceites as Record<string, unknown>[] : [],
    Array.isArray(rpcDados.recusas) ? rpcDados.recusas as Record<string, unknown>[] : [],
    Array.isArray(rpcDados.revogados) ? rpcDados.revogados as Record<string, unknown>[] : [],
  ] : await Promise.all([
    restSelect(supabase, 'convites', `select=token_hash,expira_em&token_hash=in.(${lista})&limit=1000`, buscar),
    restSelect(supabase, 'aceites_convite', `select=token_hash,criado_em&token_hash=in.(${lista})&limit=1000`, buscar),
    restSelect(supabase, 'recusas_convite', `select=token_hash,recusado_em&token_hash=in.(${lista})&limit=1000`, buscar),
    restSelect(supabase, 'convites_revogados', `select=token_hash,revogado_em,motivo&token_hash=in.(${lista})&limit=1000`, buscar),
  ]);
  const aceitos = new Set((aceites || []).map((l) => String(l.token_hash)));
  const recusados = new Map((recusas || []).map((l) => [String(l.token_hash), l]));
  const revogadosMap = new Map((revogados || []).map((l) => [String(l.token_hash), l]));
  const estados: EstadoConviteServidorResumo[] = [];
  for (const c of convites || []) {
    const hash = String(c.token_hash);
    if (aceitos.has(hash)) { estados.push({ tokenHash: hash, estado: 'aceito' }); continue; }
    if (recusados.has(hash)) { estados.push({ tokenHash: hash, estado: 'recusado', em: Date.parse(String(recusados.get(hash)?.recusado_em || '')) || undefined }); continue; }
    const expira = typeof c.expira_em === 'string' ? Date.parse(c.expira_em) : NaN;
    if (Number.isFinite(expira) && agora >= expira) {
      await registrarCancelamentoHash(hash, 'expirado-automatico', supabase, buscar);
      estados.push({ tokenHash: hash, estado: 'expirado', em: expira });
      continue;
    }
    if (revogadosMap.has(hash)) estados.push({ tokenHash: hash, estado: 'revogado', em: Date.parse(String(revogadosMap.get(hash)?.revogado_em || '')) || undefined });
  }
  return estados;
}

// Aceites dos links do convidador (pelos hashes dos links dele).
// O cliente manda só os hashes — nenhum token viaja nesta chamada.
export async function buscarAceitesConvidador(
  hashes: string[],
  supabase: SupabaseRest | null,
  buscar: FetchRest = buscarPadrao,
  tokenAcesso?: string | null,
): Promise<AceiteServidor[] | null> {
  if (!supabase) return null;
  const limpos = [...new Set(hashes.filter((h) => /^[0-9a-f]{64}$/.test(h)))].slice(0, 200);
  if (limpos.length === 0) return [];
  const lista = limpos.map((h) => encodeURIComponent(h)).join(',');
  let linhas: Record<string, unknown>[] | null = null;
  if (tokenAcesso) {
    const rpc = await restRpc(supabase, 'convites_estados_hashes', { p_hashes: limpos }, buscar, tokenAcesso);
    if (rpc.ok && rpc.dados && typeof rpc.dados === 'object' && !Array.isArray(rpc.dados) && 'aceites' in rpc.dados) {
      const aceites = (rpc.dados as Record<string, unknown>).aceites;
      if (Array.isArray(aceites)) linhas = aceites as Record<string, unknown>[];
    }
  }
  if (linhas === null) linhas = await restSelect(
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

// Aceites de todos os convites DESTE dono (e-mail da sessão ou id da
// conta), para o passaporte contabilizar mesmo se a lista local de
// links se perdeu ou o convite foi criado em outro aparelho com a
// mesma identidade. Convite de outra identidade não entra: legado de
// outra conta do Leandro só aparece na lista do Admin para conferência.
export async function buscarAceitesDoConvidador(
  identidade: { email: string; id?: string },
  supabase: SupabaseRest | null,
  buscar: FetchRest = buscarPadrao,
  tokenAcesso?: string | null,
): Promise<AceiteServidor[]> {
  if (!supabase) return [];
  if (tokenAcesso) {
    const rpc = await restRpc(supabase, 'convites_do_convidador', {}, buscar, tokenAcesso);
    if (rpc.ok && rpc.dados && typeof rpc.dados === 'object' && !Array.isArray(rpc.dados) && 'aceites' in rpc.dados) {
      const aceites = (rpc.dados as Record<string, unknown>).aceites;
      if (Array.isArray(aceites)) return (aceites as Record<string, unknown>[]).map((l) => ({
        tokenHash: String(l.token_hash), convidadoNome: String(l.convidado_nome || ''),
        convidadoUsuario: String(l.convidado_usuario || ''),
        criadoEm: typeof l.criado_em === 'string' ? Date.parse(l.criado_em) || Date.now() : Date.now(),
      }));
    }
  }
  const email = identidade.email.trim().toLowerCase();
  let linhas = identidade.id
    ? await restSelect(
        supabase,
        'convites',
        `select=token_hash,convidador_usuario,convidador_id&or=(convidador_usuario.ilike.${encodeURIComponent(escaparIlike(email))},convidador_id.eq.${encodeURIComponent(identidade.id)})&limit=1000`,
        buscar,
      )
    : null;
  if (linhas === null) {
    linhas = await restSelect(
      supabase,
      'convites',
      `select=token_hash,convidador_usuario&convidador_usuario=ilike.${encodeURIComponent(escaparIlike(email))}&limit=1000`,
      buscar,
    );
  }
  if (!linhas) return [];
  const hashes = linhas
    .filter((l) => {
      const donoEmail = typeof l.convidador_usuario === 'string' && l.convidador_usuario.trim().toLowerCase() === email;
      const donoId = Boolean(identidade.id) && l.convidador_id === identidade.id;
      return donoEmail || donoId;
    })
    .map((l) => String(l.token_hash));
  if (!hashes.length) return [];
  return (await buscarAceitesConvidador(hashes, supabase, buscar)) || [];
}

// ---------- Convite oficial do Admin (sem limite, lista no banco) ----------
// O Admin convida quem quiser: sem limite de pendentes, validade de
// 12h como os demais, convidado cria usuário comum (nunca Admin).
// Para a lista sobreviver a F5 e outro aparelho — inclusive copiar o
// link de novo — o SQL 22 guarda o token oficial numa tabela fechada
// (convites_admin_links, sem grant para anon/authenticated) acessível
// só por RPC que exige is_admin(). Convite de usuário comum continua
// só com hash, sem token guardado. Sem o SQL 22, o registro cai para
// o caminho antigo (hash) e listaBanco=false avisa a tela — nunca
// finge que a lista do banco existe.
export interface ConviteOficialAdmin {
  tokenHash: string;
  token?: string; // só volta para Admin confirmado, via RPC do SQL 22
  codigo?: string;
  apresentacao: string;
  criadoEm?: number;
  expiraEm: number;
  estado: 'pendente' | 'aceito' | 'recusado' | 'expirado' | 'revogado';
  convidadoNome?: string;
  convidadoUsuario?: string;
  estadoEm?: number;
}

export async function registrarConviteOficialServidor(
token: string,
  dados: { convidadorNome: string; convidadorUsuario: string; convidadorId?: string; apresentacao: string; expiraEm: number; codigo: string },
  supabase: SupabaseRest | null,
  buscar: FetchRest = buscarPadrao,
  tokenAcesso?: string | null,
): Promise<ResultadoRegistroBanco & { listaBanco: boolean }> {
  if (!supabase) return { ok: false, codigo: 'nao-configurado', listaBanco: false };
  if (tokenAcesso) {
    const rpc = await restRpc(supabase, 'convite_oficial_registrar', {
      p_hash: hashTokenConvite(token), p_token: token, p_nome: dados.convidadorNome,
      p_usuario: dados.convidadorUsuario, p_apresentacao: dados.apresentacao,
      p_expira: new Date(dados.expiraEm).toISOString(), p_codigo: dados.codigo,
    }, buscar, tokenAcesso);
    if (rpc.ok && rpc.dados === true) return { ok: true, status: rpc.status, listaBanco: true };
    if (rpc.ok && rpc.dados === false) return { ok: false, status: rpc.status, codigo: '42501', listaBanco: false };
  }
  const fallback = await registrarConviteServidorDetalhado(token, dados, supabase, buscar, tokenAcesso);
  return { ...fallback, listaBanco: false };
}

export async function listarConvitesOficiaisAdmin(
  supabase: SupabaseRest | null,
  tokenAcesso: string | null,
  buscar: FetchRest = buscarPadrao,
): Promise<{ ok: boolean; convites: ConviteOficialAdmin[]; codigo?: string; status?: number }> {
  if (!supabase || !tokenAcesso) return { ok: false, convites: [], codigo: 'sem-sessao' };
  const rpc = await restRpc(supabase, 'admin_convites_oficiais', {}, buscar, tokenAcesso);
  if (!rpc.ok || !Array.isArray(rpc.dados)) {
    return { ok: false, convites: [], codigo: rpc.codigo || (rpc.status ? `HTTP ${rpc.status}` : 'sem-resposta'), status: rpc.status };
  }
  const convites: ConviteOficialAdmin[] = [];
  for (const bruto of rpc.dados as Record<string, unknown>[]) {
    if (typeof bruto.token_hash !== 'string') continue;
    const estadoBruto = String(bruto.estado || 'pendente');
    const estado = (['pendente', 'aceito', 'recusado', 'expirado', 'revogado'].includes(estadoBruto)
      ? estadoBruto : 'pendente') as ConviteOficialAdmin['estado'];
    convites.push({
      tokenHash: bruto.token_hash,
      token: typeof bruto.token === 'string' && bruto.token ? bruto.token : undefined,
      codigo: typeof bruto.codigo === 'string' && bruto.codigo ? bruto.codigo : undefined,
      apresentacao: typeof bruto.apresentacao === 'string' ? bruto.apresentacao : '',
      criadoEm: typeof bruto.criado_em === 'string' ? Date.parse(bruto.criado_em) || undefined : undefined,
      expiraEm: typeof bruto.expira_em === 'string' ? Date.parse(bruto.expira_em) || 0 : 0,
      estado,
      convidadoNome: typeof bruto.convidado_nome === 'string' && bruto.convidado_nome ? bruto.convidado_nome : undefined,
      convidadoUsuario: typeof bruto.convidado_usuario === 'string' && bruto.convidado_usuario ? bruto.convidado_usuario : undefined,
      estadoEm: typeof bruto.estado_em === 'string' ? Date.parse(bruto.estado_em) || undefined : undefined,
    });
  }
  return { ok: true, convites };
}

export async function revogarConviteOficialHashAdmin(
  tokenHash: string,
  supabase: SupabaseRest | null,
  buscar: FetchRest = buscarPadrao,
  tokenAcesso?: string | null,
): Promise<ResultadoRegistroBanco> {
  if (!supabase) return { ok: false, codigo: 'nao-configurado' };
  if (!/^[0-9a-f]{64}$/.test(tokenHash)) return { ok: false, codigo: 'hash-invalido' };
  if (tokenAcesso) {
    const rpc = await restRpc(supabase, 'admin_revogar_convite_oficial', { p_hash: tokenHash }, buscar, tokenAcesso);
    if (rpc.ok && rpc.dados === true) return { ok: true, status: rpc.status };
    if (rpc.ok && rpc.dados === false) return { ok: false, status: rpc.status, codigo: 'convite-nao-cancelavel' };
  }
  // Sem SQL 22: convite_cancelar_hash já aceita Admin (is_admin).
  return registrarCancelamentoHash(tokenHash, 'revogado', supabase, buscar, tokenAcesso);
}
