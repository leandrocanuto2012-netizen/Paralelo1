// Registra o aceite de um convite: quem entrou com o link.
// Valida o token primeiro (só aceite de convite válido é registrado)
// e grava na tabela aceites_convite (Supabase). É isto que faz o
// carimbo chegar ao passaporte de quem convidou: o app dele busca os
// aceites em /api/convite-meus e soma na pontuação.

import { registrarAceiteServidor, supabasePublicoDeEnv } from '../../../lib/convite-servidor';

export async function POST(req: Request) {
  let corpo: { token?: string; convidadoNome?: string; convidadoUsuario?: string };
  try {
    corpo = (await req.json()) as typeof corpo;
  } catch {
    return Response.json({ ok: false, erro: 'Pedido inválido.' }, { status: 400 });
  }
  const token = (corpo.token || '').trim();
  const convidadoNome = (corpo.convidadoNome || '').trim();
  const convidadoUsuario = (corpo.convidadoUsuario || '').trim();
  if (!token || !convidadoNome || !convidadoUsuario) {
    return Response.json({ ok: false, erro: 'Faltam os dados de quem entrou.' }, { status: 400 });
  }
  const supabase = supabasePublicoDeEnv(process.env);
  if (!supabase) {
    return Response.json(
      { ok: false, erro: 'nao-configurado', mensagem: 'O registro do aceite precisa do Supabase configurado.' },
      { status: 501 },
    );
  }
  const resultado = await registrarAceiteServidor(
    token,
    { nome: convidadoNome, usuario: convidadoUsuario },
    { segredo: process.env.CONVITE_SECRET || '', supabase },
  );
  if (!resultado.ok) {
    const status = resultado.erro === 'nao-configurado' ? 501 : resultado.erro === 'falha-gravacao' ? 502 : 403;
    return Response.json({ ok: false, erro: resultado.erro || 'convite-invalido' }, { status });
  }
  return Response.json({ ok: true });
}
