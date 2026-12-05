// Verificação por código via API do WhatsApp Business (Meta).
// GET  → diz se a verificação por código está configurada (sem segredos).
// POST { numero } → envia o código de 6 dígitos pelo modelo do WhatsApp
// Business e devolve o código ao app (que o guarda só na memória) para
// conferir o que a pessoa digitou. Sem as credenciais no servidor,
// responde 501 'nao-configurado' e a interface usa a confirmação
// gratuita pelo wa.me (rota 1).

import { configWhatsAppBusiness, enviarCodigoWhatsApp, whatsappBusinessConfigurado } from '../../../lib/whatsapp-business';

export async function GET() {
  const config = configWhatsAppBusiness(process.env as Record<string, string | undefined>);
  return Response.json({ configurado: whatsappBusinessConfigurado(config) });
}

export async function POST(req: Request) {
  let corpo: { numero?: string };
  try {
    corpo = (await req.json()) as typeof corpo;
  } catch {
    return Response.json({ ok: false, erro: 'Pedido inválido.' }, { status: 400 });
  }
  const numero = (corpo.numero || '').trim();
  if (!numero) {
    return Response.json({ ok: false, erro: 'Falta o número.' }, { status: 400 });
  }
  const config = configWhatsAppBusiness(process.env as Record<string, string | undefined>);
  if (!whatsappBusinessConfigurado(config)) {
    return Response.json(
      {
        ok: false,
        erro: 'nao-configurado',
        mensagem:
          'A verificação por código ainda não está configurada. Use a confirmação gratuita pelo WhatsApp (wa.me).',
      },
      { status: 501 },
    );
  }
  const resultado = await enviarCodigoWhatsApp(numero, config);
  if (!resultado.ok) {
    return Response.json({ ok: false, erro: resultado.erro, mensagem: resultado.detalhe || 'Não foi possível enviar o código.' }, { status: 502 });
  }
  return Response.json({ ok: true, codigo: resultado.codigo });
}
