// Verificação por código via API do WhatsApp Business (Meta).
// Só funciona com as credenciais configuradas no servidor:
//   WHATSAPP_BUSINESS_PHONE_NUMBER_ID — ID do número no Meta Business
//   WHATSAPP_BUSINESS_ACCESS_TOKEN   — token de acesso (nunca no repo)
//   WHATSAPP_BUSINESS_TEMPLATE       — nome do modelo de mensagem
//                                      (opcional; padrão 'codigo_verificacao')
// Sem elas, tudo devolve 'nao-configurado' e a interface usa a
// confirmação gratuita pelo wa.me. O código gerado aqui é devolvido
// ao app (que o guarda só na memória) para conferir o que a pessoa
// digitou — não é um serviço de OTP endurecido, e isso está escrito
// na interface.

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
  const codigo = String(Math.floor(100000 + Math.random() * 900000));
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
