// Verificação de WhatsApp por código — conferência NO SERVIDOR.
// POST { acao:'enviar', numero }  → envia o código pela API Business
//   e devolve só um desafio assinado (o código NUNCA vai ao cliente).
// POST { acao:'conferir', numero, codigo, desafio } → o servidor
//   confere; só então o app pode gravar a confirmação no banco.
// Exige sessão real da conta do banco. Sem credenciais Business ou
// sem segredo do desafio, 501 'nao-configurado' e nada é confirmado.
// Abrir o wa.me à mão NÃO confirma número (manual declarado na tela).

import { autenticarUsuarioBanco, supabasePublicoDeEnv } from '../../../lib/convite-servidor';
import {
  conferirDesafioWhatsApp,
  configWhatsAppBusiness,
  enviarCodigoWhatsApp,
  gerarDesafioWhatsApp,
  numeroWhatsAppValido,
  whatsappBusinessConfigurado,
} from '../../../lib/whatsapp-business';

// Tentativas por desafio (memória do processo; o desafio expira em
// 10 min). Reiniciar o servidor zera o contador, mas não o prazo.
const tentativas = new Map<string, number>();
const MAX_TENTATIVAS = 5;

function segredoDesafio(): string {
  return process.env.WHATSAPP_OTP_SECRET || process.env.CONVITE_SECRET || '';
}

export async function GET() {
  const config = configWhatsAppBusiness(process.env as Record<string, string | undefined>);
  return Response.json({ configurado: whatsappBusinessConfigurado(config) && Boolean(segredoDesafio()) });
}

export async function POST(req: Request) {
  let corpo: { acao?: string; numero?: string; codigo?: string; desafio?: string };
  try {
    corpo = (await req.json()) as typeof corpo;
  } catch {
    return Response.json({ ok: false, erro: 'Pedido inválido.' }, { status: 400 });
  }
  const numero = numeroWhatsAppValido(corpo.numero || '');
  if (!numero) {
    return Response.json({ ok: false, erro: 'numero-invalido', mensagem: 'Digite o número com DDD válido.' }, { status: 400 });
  }
  const config = configWhatsAppBusiness(process.env as Record<string, string | undefined>);
  if (!whatsappBusinessConfigurado(config) || !segredoDesafio()) {
    return Response.json(
      {
        ok: false,
        erro: 'nao-configurado',
        mensagem: 'A verificação por código ainda não está configurada no servidor. O número continua NÃO confirmado.',
      },
      { status: 501 },
    );
  }
  const auth = await autenticarUsuarioBanco(req.headers.get('authorization'), supabasePublicoDeEnv(process.env));
  if (!auth.usuario) {
    return Response.json(
      {
        ok: false,
        erro: auth.erro === 'nao-configurado' ? 'nao-configurado' : 'sem-sessao-banco',
        mensagem: 'Para verificar o WhatsApp, entre na sua conta do banco do ParaLelo (Perfil → Banco do ParaLelo) e tente de novo.',
      },
      { status: auth.erro === 'nao-configurado' ? 501 : 401 },
    );
  }

  if (corpo.acao === 'conferir') {
    const desafio = (corpo.desafio || '').trim();
    const usadas = tentativas.get(desafio) || 0;
    if (usadas >= MAX_TENTATIVAS) {
      return Response.json({ ok: false, erro: 'tentativas', mensagem: 'Muitas tentativas. Peça um código novo.' }, { status: 429 });
    }
    tentativas.set(desafio, usadas + 1);
    const r = conferirDesafioWhatsApp(desafio, numero, corpo.codigo || '', segredoDesafio());
    if (!r.ok) {
      const mensagem =
        r.erro === 'expirado'
          ? 'O código expirou. Peça um código novo.'
          : r.erro === 'numero'
            ? 'Este código foi enviado para outro número.'
            : 'O código não confere. Confira o número que chegou no seu WhatsApp.';
      return Response.json({ ok: false, erro: r.erro || 'codigo', mensagem }, { status: 400 });
    }
    tentativas.delete(desafio);
    return Response.json({ ok: true, confirmadoNoServidor: true });
  }

  // acao 'enviar' (padrão)
  const resultado = await enviarCodigoWhatsApp(numero, config);
  if (!resultado.ok) {
    return Response.json({ ok: false, erro: resultado.erro, mensagem: resultado.detalhe || 'Não foi possível enviar o código.' }, { status: 502 });
  }
  const { desafio, expiraEm } = gerarDesafioWhatsApp(numero, resultado.codigo, segredoDesafio());
  return Response.json({ ok: true, desafio, expiraEm });
}
