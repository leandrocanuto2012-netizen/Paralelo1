// Revoga um link de convite DE VERDADE.
// Grava o hash do token na tabela convites_revogados (Supabase): a
// partir daí, a validação recusa o link em qualquer aparelho — não só
// na lista local de quem criou. Sem Supabase configurado, responde 501
// 'nao-configurado': o app já revogou localmente, mas o link continua
// valendo em outros aparelhos até expirar (24h).

import { registrarRevogacaoServidor, supabasePublicoDeEnv } from '../../../lib/convite-servidor';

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
  const supabase = supabasePublicoDeEnv(process.env);
  if (!supabase) {
    return Response.json(
      {
        ok: false,
        erro: 'nao-configurado',
        mensagem: 'A revogação no servidor precisa do Supabase configurado.',
      },
      { status: 501 },
    );
  }
  const gravou = await registrarRevogacaoServidor(token, supabase);
  if (!gravou) {
    return Response.json(
      { ok: false, erro: 'falha-gravacao', mensagem: 'Não consegui gravar a revogação. Tente de novo.' },
      { status: 502 },
    );
  }
  return Response.json({ ok: true });
}
