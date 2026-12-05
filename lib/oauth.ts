// Login de verdade nas redes — OAuth oficial (Meta para Facebook e
// Instagram, X OAuth 2.0). NENHUM segredo aqui: só os IDs públicos de
// cliente (NEXT_PUBLIC_*). O segredo do app (META_APP_SECRET /
// X_CLIENT_SECRET) fica só no servidor, na rota /api/oauth-trocar —
// nunca no código do navegador nem no repositório.
// Sem as chaves configuradas, os botões mostram "a configurar" —
// nunca um sucesso falso. As chaves ainda não foram fornecidas pelo
// administrador; o fluxo funciona assim que forem ligadas (ver README).

export type RedeOAuth = 'facebook' | 'instagram' | 'x';

export interface ConfigOAuth {
  metaAppId: string;
  xClientId: string;
  // URL base do app (origem) — usada como redirect_uri.
  appUrl: string;
}

export function configOAuth(env: Record<string, string | undefined>): ConfigOAuth {
  return {
    metaAppId: (env.NEXT_PUBLIC_META_APP_ID || '').trim(),
    xClientId: (env.NEXT_PUBLIC_X_CLIENT_ID || '').trim(),
    appUrl: (env.NEXT_PUBLIC_APP_URL || 'https://paralelo1.onrender.com').replace(/\/$/, ''),
  };
}

export function oauthConfigurado(config: ConfigOAuth, rede: RedeOAuth): boolean {
  if (rede === 'x') return config.xClientId.length > 0;
  return config.metaAppId.length > 0; // facebook e instagram usam o app Meta
}

// Estado do botão de login: 'pronto' (abre o login oficial) ou
// 'a-configurar' (chave ainda não ligada — mostra a mensagem).
export function estadoBotaoOAuth(config: ConfigOAuth, rede: RedeOAuth): 'pronto' | 'a-configurar' {
  return oauthConfigurado(config, rede) ? 'pronto' : 'a-configurar';
}

// Redirect URI que o provedor devolve — o app lê ?rede=...&code=...&state=...
export function redirectUriOAuth(config: ConfigOAuth, rede: RedeOAuth): string {
  return `${config.appUrl}/?rede=${rede}`;
}

// Valor anti-falsificação (state) — guardado em sessionStorage antes de
// sair para o provedor e conferido na volta.
export function gerarEstadoOAuth(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

// PKCE (só o X exige): um segredo aleatório guardado em sessionStorage
// e o desafio SHA-256 dele que vai na URL.
export function gerarCodeVerifier(): string {
  const bytes = new Uint8Array(32);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  const b64 = typeof Buffer !== 'undefined'
    ? Buffer.from(bytes).toString('base64')
    : btoa(String.fromCharCode(...bytes));
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  const bin = typeof Buffer !== 'undefined'
    ? Buffer.from(bytes).toString('binary')
    : String.fromCharCode(...bytes);
  const b64 = typeof Buffer !== 'undefined' ? Buffer.from(bytes).toString('base64') : btoa(bin);
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function gerarCodeChallenge(verifier: string): Promise<string> {
  const subtle = typeof crypto !== 'undefined' ? crypto.subtle : undefined;
  if (!subtle) throw new Error('Este navegador não suporta PKCE (crypto.subtle indisponível).');
  const dados = new TextEncoder().encode(verifier);
  const hash = await subtle.digest('SHA-256', dados);
  return base64url(hash);
}

// ---------- URLs de autorização ----------
const VERSAO_GRAPH = 'v19.0';

export function urlLoginFacebook(config: ConfigOAuth, estado: string): string {
  const p = new URLSearchParams({
    client_id: config.metaAppId,
    redirect_uri: redirectUriOAuth(config, 'facebook'),
    state: estado,
    response_type: 'code',
    scope: 'public_profile,email',
  });
  return `https://www.facebook.com/${VERSAO_GRAPH}/dialog/oauth?${p.toString()}`;
}

// Instagram usa o mesmo login do Meta, com o escopo do Instagram
// (o app Meta precisa ter o produto Instagram configurado).
export function urlLoginInstagram(config: ConfigOAuth, estado: string): string {
  const p = new URLSearchParams({
    client_id: config.metaAppId,
    redirect_uri: redirectUriOAuth(config, 'instagram'),
    state: estado,
    response_type: 'code',
    scope: 'instagram_basic,public_profile',
  });
  return `https://www.facebook.com/${VERSAO_GRAPH}/dialog/oauth?${p.toString()}`;
}

export function urlLoginX(config: ConfigOAuth, estado: string, codeChallenge: string): string {
  const p = new URLSearchParams({
    response_type: 'code',
    client_id: config.xClientId,
    redirect_uri: redirectUriOAuth(config, 'x'),
    scope: 'tweet.read users.read offline.access',
    state: estado,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
  });
  return `https://twitter.com/i/oauth2/authorize?${p.toString()}`;
}

export function urlLoginOAuth(config: ConfigOAuth, rede: RedeOAuth, estado: string, codeChallenge?: string): string {
  if (rede === 'facebook') return urlLoginFacebook(config, estado);
  if (rede === 'instagram') return urlLoginInstagram(config, estado);
  if (!codeChallenge) throw new Error('O login do X precisa do desafio PKCE.');
  return urlLoginX(config, estado, codeChallenge);
}

// Chaves de sessionStorage usadas na volta do provedor.
export const CHAVE_ESTADO_OAUTH = 'paralelo-oauth-estado';
export const CHAVE_REDE_OAUTH = 'paralelo-oauth-rede';
export const CHAVE_VERIFIER_OAUTH = 'paralelo-oauth-verificador';
