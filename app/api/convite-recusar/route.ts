// Convidado recusa o convite de verdade: grava a recusa no banco,
// quem convidou vê recusado e a vaga do limite libera. Aceite já
// registrado manda: recusa posterior não inibe usuário cadastrado.
import { registrarRecusaServidor, supabasePublicoDeEnv } from '../../../lib/convite-servidor';

export async function POST(req: Request) {
  let corpo: { token?: string; convidadoUsuario?: string };
  try {
    corpo = (await req.json()) as typeof corpo;
  } catch {
    return Response.json({ ok: false, erro: 'Pedido inválido.' }, { status: 400 });
  }
  const token = (corpo.token || '').trim();
  if (!token || token.length > 4096) return Response.json({ ok: false, erro: 'Falta o link do convite.' }, { status: 400 });
  const supabase = supabasePublicoDeEnv(process.env);
  if (!supabase) {
    return Response.json({ ok: false, erro: 'nao-configurado', mensagem: 'Não foi possível concluir agora. Tente novamente.' }, { status: 501 });
  }
  const resultado = await registrarRecusaServidor(token, {
    segredo: process.env.CONVITE_SECRET || '',
    supabase,
    convidadoUsuario: (corpo.convidadoUsuario || '').trim(),
  });
  if (!resultado.ok) {
    return Response.json(
      {
        ok: false,
        erro: resultado.erro || 'convite-invalido',
        mensagem: resultado.erro === 'aceito'
          ? 'Este convite já foi aceito e o cadastro permanece. Não é possível recusar depois do cadastro.'
          : resultado.erro === 'expirado'
            ? 'Este convite expirou e foi cancelado. Peça um convite novo.'
            : 'Não foi possível concluir agora. Tente novamente.',
      },
      { status: resultado.erro === 'aceito' ? 409 : 403 },
    );
  }
  return Response.json({ ok: true, estado: 'recusado' });
}
