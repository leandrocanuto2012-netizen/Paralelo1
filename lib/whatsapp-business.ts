// Verificação por código via API do WhatsApp Business (Meta).
// Só funciona com as credenciais configuradas no servidor:
//   WHATSAPP_BUSINESS_PHONE_NUMBER_ID — ID do número no Meta Business
//   WHATSAPP_BUSINESS_ACCESS_TOKEN   — token de acesso (nunca no repo)
//   WHATSAPP_BUSINESS_TEMPLATE       — nome do modelo de mensagem
//                                      (opcional; padrão 'codigo_verificacao')
// Sem elas, tudo devolve 'nao-configurado' e NADA é marcado como
// confirmado. O código NUNCA é devolvido ao cliente (grave da
// auditoria 2026-12-29): o servidor devolve só um desafio assinado
// (HMAC de número+código+validade, segredo WHATSAPP_OTP_SECRET ou
// CONVITE_SECRET) e confere o código digitado no servidor.

export interface ConfigWhatsAppBusiness {
  phoneNumberId: string;
  accessToken: string;
  template: string;
}

export function configWhatsAppBusiness(env: Record<string, string | undefined>): ConfigWhatsAppBusiness {
  return {
    phoneNumberId: (env.WHATSAPP_BUSINESS_PHONE_NUMBER_ID || '').trim(),
    accessToken: (env.WHATSAPP_BUSINESS_ACCESS_TOKEN || '').trim(),
    template: (env.WHATSAPP_BUSINESS_TEMPLATE || 'codigo_verificacao').trim() || 'codigo_verificacao',
  };
}

export function whatsappBusinessConfigurado(config: ConfigWhatsAppBusiness): boolean {
  return config.phoneNumberId.length > 0 && config.accessToken.length > 0;
}

export function faltandoWhatsAppBusiness(config: ConfigWhatsAppBusiness): string[] {
  const faltando: string[] = [];
  if (!config.phoneNumberId) faltando.push('WHATSAPP_BUSINESS_PHONE_NUMBER_ID');
  if (!config.accessToken) faltando.push('WHATSAPP_BUSINESS_ACCESS_TOKEN');
  return faltando;
}

export type ResultadoEnvioCodigo =
  | { ok: true; codigo: string }
  | { ok: false; erro: 'nao-configurado' | 'envio-falhou'; detalhe?: string };

export type FetchFn = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;

// Gera o código de 6 dígitos e envia pelo modelo do WhatsApp Business.
// Sem configuração, devolve 'nao-configurado' SEM chamar a API.
export async function enviarCodigoWhatsApp(
  numeroDigitos: string,
  config: ConfigWhatsAppBusiness,
  fetchFn: FetchFn = fetch as unknown as FetchFn,
): Promise<ResultadoEnvioCodigo> {
  if (!whatsappBusinessConfigurado(config)) {
    return { ok: false, erro: 'nao-configurado' };
  }
  const digitos = numeroDigitos.replace(/\D/g, '');
  if (digitos.length < 10) {
    return { ok: false, erro: 'envio-falhou', detalhe: 'Número inválido.' };
  }
  const codigo = gerarCodigoWhatsAppSeguro();
  const url = `https://graph.facebook.com/v19.0/${encodeURIComponent(config.phoneNumberId)}/messages`;
  const corpo = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: digitos,
    type: 'template',
    template: {
      name: config.template,
      language: { code: 'pt_BR' },
      components: [{ type: 'body', parameters: [{ type: 'text', text: codigo }] }],
    },
  };
  try {
    const resp = await fetchFn(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(corpo),
    });
    if (!resp.ok) {
      return { ok: false, erro: 'envio-falhou', detalhe: `A API do WhatsApp respondeu ${resp.status}.` };
    }
    return { ok: true, codigo };
  } catch {
    return { ok: false, erro: 'envio-falhou', detalhe: 'Não foi possível falar com a API do WhatsApp.' };
  }
}

// ---------- Desafio assinado (código nunca vai ao cliente) ----------
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';

export const VALIDADE_CODIGO_WHATSAPP_MS = 10 * 60 * 1000;

export function numeroWhatsAppValido(numero: string): string | null {
  const digitos = (numero || '').replace(/\D/g, '');
  // Brasil: DDI 55 opcional + DDD (11-99) + 8/9 dígitos.
  const semDdi = digitos.startsWith('55') && digitos.length >= 12 ? digitos.slice(2) : digitos;
  if (semDdi.length < 10 || semDdi.length > 11) return null;
  const ddd = Number(semDdi.slice(0, 2));
  if (ddd < 11 || ddd > 99) return null;
  return digitos.startsWith('55') ? digitos : `55${semDdi}`;
}

function hmacDesafio(segredo: string, numero: string, codigo: string, expiraEm: number): string {
  return createHmac('sha256', segredo).update(`whatsapp:${numero}:${codigo}:${expiraEm}`).digest('base64url');
}

export function gerarDesafioWhatsApp(numero: string, codigo: string, segredo: string, agora: number = Date.now()): { desafio: string; expiraEm: number } {
  const expiraEm = agora + VALIDADE_CODIGO_WHATSAPP_MS;
  const carga = Buffer.from(JSON.stringify({ n: numero, e: expiraEm }), 'utf8').toString('base64url');
  return { desafio: `wa1.${carga}.${hmacDesafio(segredo, numero, codigo, expiraEm)}`, expiraEm };
}

export function conferirDesafioWhatsApp(
  desafio: string,
  numero: string,
  codigoDigitado: string,
  segredo: string,
  agora: number = Date.now(),
): { ok: boolean; erro?: 'formato' | 'expirado' | 'numero' | 'codigo' } {
  const partes = (desafio || '').split('.');
  if (partes.length !== 3 || partes[0] !== 'wa1') return { ok: false, erro: 'formato' };
  let dados: { n?: unknown; e?: unknown };
  try {
    dados = JSON.parse(Buffer.from(partes[1], 'base64url').toString('utf8'));
  } catch {
    return { ok: false, erro: 'formato' };
  }
  if (typeof dados.n !== 'string' || typeof dados.e !== 'number') return { ok: false, erro: 'formato' };
  if (agora >= dados.e) return { ok: false, erro: 'expirado' };
  if (dados.n !== numero) return { ok: false, erro: 'numero' };
  const codigo = (codigoDigitado || '').replace(/\D/g, '');
  if (!/^\d{6}$/.test(codigo)) return { ok: false, erro: 'codigo' };
  const esperado = Buffer.from(hmacDesafio(segredo, numero, codigo, dados.e));
  const recebido = Buffer.from(partes[2]);
  if (esperado.length !== recebido.length || !timingSafeEqual(esperado, recebido)) return { ok: false, erro: 'codigo' };
  return { ok: true };
}

export function gerarCodigoWhatsAppSeguro(): string {
  return String(randomInt(100000, 1000000));
}
