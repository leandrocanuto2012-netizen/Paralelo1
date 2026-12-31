// Guarda dura contra "banco local" (regra do Leandro, 30/12):
// dado da rede NUNCA vira verdade em localStorage/sessionStorage/
// IndexedDB/cache do navegador. Tentativa sobe erro explícito,
// registra diagnóstico só para Admin e avisa simples a pessoa.
// Permitido: preferência acessibilidade/aparelho não sensível e
// access token na sessão da aba e refresh token rotativo no aparelho.

export const EVENTO_STORAGE_REDE_PROIBIDO = 'paralelo-storage-rede-proibido';
export const MENSAGEM_STORAGE_REDE_USUARIO =
  'Não salvou neste aparelho. A rede só salva na sua conta; tente novamente.';

export const CHAVES_PREFERENCIA_PERMITIDAS = new Set<string>([
  'paralelo-acessibilidade-v1',
  'paralelo-boas-vindas-v1',
  'paralelo-permissoes-config-v1',
  'paralelo-lgpd-consentimento-v1',
  'paralelo-lgpd-registro-v1',
  'paralelo-lgpd-autorizacao-v1',
  'paralelo-sessao-v1',
  'paralelo-sessao-inicio-v1',
  'paralelo-marcos-v1',
  'paralelo-privacidade-v1',
  'paralelo-filtro-feed-v1',
  'paralelo-dicas-v1',
  'paralelo-foto-colorida-v1',
  'paralelo-ferramentas-ocultas',
  'paralelo-instalar-app-oculto-v1',
  'paralelo-ultima-aba',
]);

export const CHAVES_TOKEN_SESSAO_PERMITIDAS = new Set<string>([
  'paralelo-banco-sessao-v1',
  'paralelo-banco-refresh-v1',
  'paralelo-convite-pendente',
  'paralelo-recuperar-senha',
  'paralelo-oauth-estado',
  'paralelo-oauth-rede',
  'paralelo-oauth-verificador',
]);

export interface DiagnosticoStorageRedeAdmin {
  operacao: string;
  categoria: 'storage-rede-proibido';
  chave: string;
  destino: string;
  mensagemAdmin: string;
  em: number;
}

let ultimoDiagnostico: DiagnosticoStorageRedeAdmin | null = null;

export function lerUltimoDiagnosticoStorageRedeAdmin(): DiagnosticoStorageRedeAdmin | null {
  return ultimoDiagnostico;
}

export class ErroStorageRedeProibido extends Error {
  readonly codigo = 'STORAGE_REDE_PROIBIDO';
  readonly mensagemUsuario = MENSAGEM_STORAGE_REDE_USUARIO;
  readonly diagnostico: DiagnosticoStorageRedeAdmin;
  constructor(chave: string, destino: string) {
    super(`STORAGE_REDE_PROIBIDO: ${destino}:${chave}`);
    this.name = 'ErroStorageRedeProibido';
    this.diagnostico = {
      operacao: 'tentativa-storage-rede',
      categoria: 'storage-rede-proibido',
      chave,
      destino,
      mensagemAdmin: `Tentativa bloqueada de gravar dado da rede em ${destino} (${chave}). Nada foi salvo no aparelho.`,
      em: Date.now(),
    };
  }
}

export function chaveStoragePermitida(chave: string, destino = 'localStorage'): boolean {
  if (CHAVES_PREFERENCIA_PERMITIDAS.has(chave)) return destino === 'localStorage' || destino === 'sessionStorage';
  // Refresh token rotativo pode ficar no aparelho para reabrir dentro;
  // access token completo continua só na sessão da aba.
  if (chave === 'paralelo-banco-refresh-v1') return destino === 'localStorage';
  if (CHAVES_TOKEN_SESSAO_PERMITIDAS.has(chave)) return destino === 'sessionStorage';
  return false;
}

// Allowlist fechada: chave desconhecida também falha. Assim, função
// nova não cria banco local por acidente com nome novo.
export function assertStoragePermitido(chave: string, destino = 'localStorage'): void {
  if (chaveStoragePermitida(chave, destino)) return;
  const erro = new ErroStorageRedeProibido(chave, destino);
  ultimoDiagnostico = erro.diagnostico;
  try {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(EVENTO_STORAGE_REDE_PROIBIDO, { detail: erro.diagnostico }));
    }
  } catch { /* diagnóstico em memória basta */ }
  throw erro;
}

export function assertSemIndexedDbRede(chave: string): never {
  return assertStoragePermitido(chave, 'IndexedDB') as never;
}

export function assertSemCacheRede(chave: string): never {
  return assertStoragePermitido(chave, 'CacheStorage') as never;
}
