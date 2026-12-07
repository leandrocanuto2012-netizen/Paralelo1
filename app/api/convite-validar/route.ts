// Valida um link de convite no servidor.
// cv2: confere a assinatura HMAC (CONVITE_SECRET), a validade (24h) e
// a revogação (tabela convites_revogados). Token forjado → 'forjado'.
// cv1 (links antigos): confere validade + revogação, mas a autenticidade
// NÃO pode ser provada (sem assinatura) — devolve assinado:false.
// Sem CONVITE_SECRET, um cv2 não pode ser verificado → 501
// 'nao-configurado' (o app usa a validação local nesse caso).

import { supabasePublicoDeEnv, validarConviteNoServidor } from '../../../lib/convite-servidor';

export async function POST(req: Request) {
  let corpo: { token?: string };
  try {
    corpo = (await req.json()) as typeof corpo;
  } catch {
    return Response.json({ ok: false, erro: 'Pedido inválido.' }, { status: 400 });
  }
  const token = (corpo.token || '').trim();
  if (!token) {
    return Response.json({ ok: false, erro: 'Falta o link do convite.' }, { status: 400 });
  }
  const resultado = await validarConviteNoServidor(token, {
    segredo: process.env.CONVITE_SECRET || '',
    supabase: supabasePublicoDeEnv(process.env),
  });
  if (resultado.estado === 'nao-configurado') {
    return Response.json(
      {
        ok: false,
        erro: 'nao-configurado',
        mensagem: 'A validação assinada ainda não está configurada neste app (falta CONVITE_SECRET no Render).',
      },
      { status: 501 },
    );
  }
  return Response.json({ ok: true, ...resultado });
}
