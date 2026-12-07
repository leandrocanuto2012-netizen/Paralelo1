// Cria um link de convite ASSINADO (cv2).
// O HMAC usa CONVITE_SECRET — só no servidor, variável de ambiente no
// Render (nunca no repositório). Sem o segredo, responde 501
// 'nao-configurado' e o app cai para o link simples local (cv1).
// O link também é registrado no Supabase (melhor esforço): sem a tabela
// ou sem Supabase, o convite continua valendo — o HMAC é a autoridade.

import { gerarTokenConviteAssinado, registrarConviteServidor, supabasePublicoDeEnv, DURACAO_CONVITE_MS } from '../../../lib/convite-servidor';
import { urlConvite } from '../../../lib/store';

export async function POST(req: Request) {
  let corpo: { apresentacao?: string; convidadorNome?: string; convidadorUsuario?: string };
  try {
    corpo = (await req.json()) as typeof corpo;
  } catch {
    return Response.json({ ok: false, erro: 'Pedido inválido.' }, { status: 400 });
  }
  const apresentacao = (corpo.apresentacao || '').trim();
  const convidadorNome = (corpo.convidadorNome || '').trim();
  const convidadorUsuario = (corpo.convidadorUsuario || '').trim();
  if (apresentacao.length < 3 || apresentacao.length > 200) {
    return Response.json(
      { ok: false, erro: 'Escreva uma apresentação curta para o convite (mínimo 3 caracteres).' },
      { status: 400 },
    );
  }
  if (!convidadorNome) {
    return Response.json({ ok: false, erro: 'Não consegui identificar quem está convidando.' }, { status: 400 });
  }
  const segredo = process.env.CONVITE_SECRET || '';
  if (!segredo) {
    return Response.json(
      {
        ok: false,
        erro: 'nao-configurado',
        mensagem: 'O convite assinado ainda não está configurado neste app (falta CONVITE_SECRET no Render).',
      },
      { status: 501 },
    );
  }
  const expiraEm = Date.now() + DURACAO_CONVITE_MS;
  const { token } = gerarTokenConviteAssinado(
    { convidadorNome, convidadorUsuario, expiraEm, apresentacao },
    segredo,
  );
  // Registro no Supabase (melhor esforço — não impede o convite).
  const supabase = supabasePublicoDeEnv(process.env);
  if (supabase) {
    await registrarConviteServidor(
      token,
      { convidadorNome, convidadorUsuario, apresentacao, expiraEm },
      supabase,
    ).catch(() => false);
  }
  return Response.json({ ok: true, token, expiraEm, url: urlConvite(token) });
}
