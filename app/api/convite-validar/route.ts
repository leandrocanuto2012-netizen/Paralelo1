// Valida um link de convite no ParaLelo.
// cv2: confere a assinatura HMAC (CONVITE_SECRET), a validade real assinada no link e
// a revogação (tabela convites_revogados). Token forjado → 'forjado'.
// cv1 (sem assinatura): recusado como 'forjado' — não abre conta.
// Sem CONVITE_SECRET, um cv2 não pode ser verificado → 501
// 'nao-configurado' (o app usa a validação local nesse caso).

import { supabasePublicoDeEnv, validarConviteNoServidor } from '../../../lib/convite-servidor';

export async function POST(req: Request) {
  let corpo: { token?: string; convidadoUsuario?: string };
  try {
    corpo = (await req.json()) as typeof corpo;
  } catch {
    return Response.json({ ok: false, erro: 'Pedido inválido.' }, { status: 400 });
  }
  const token = (corpo.token || '').trim();
  if (!token || token.length > 4096) {
    return Response.json({ ok: false, erro: 'Falta o link do convite.' }, { status: 400 });
  }
  const resultado = await validarConviteNoServidor(token, {
    segredo: process.env.CONVITE_SECRET || '',
    supabase: supabasePublicoDeEnv(process.env),
    convidadoUsuario: (corpo.convidadoUsuario || '').trim(),
  });
  if (resultado.estado === 'nao-configurado') {
    return Response.json(
      {
        ok: false,
        erro: 'nao-configurado',
        mensagem: 'Não foi possível concluir agora. Tente novamente.',
      },
      { status: 501 },
    );
  }
  return Response.json({ ok: true, ...resultado });
}
