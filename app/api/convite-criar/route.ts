// Cria um link de convite ASSINADO (cv2) — só para quem está logado
// na conta do banco (sessão Supabase Auth conferida no servidor) e
// com o link registrado no banco. Rota pública gerando convite
// assinado para qualquer um era o grave da auditoria (2026-12-29).
// Sem CONVITE_SECRET, sem sessão do banco ou sem registro no banco,
// recusa com erro honesto — NÃO cai para link simples (cv1 não vale).

import { autenticarUsuarioBanco, gerarTokenConviteAssinado, registrarConviteServidor, supabasePublicoDeEnv, DURACAO_CONVITE_MS } from '../../../lib/convite-servidor';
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
  if (apresentacao.length < 3 || apresentacao.length > 200) {
    return Response.json(
      { ok: false, erro: 'Escreva uma apresentação curta para o convite (mínimo 3 caracteres).' },
      { status: 400 },
    );
  }
  if (!convidadorNome) {
    return Response.json({ ok: false, erro: 'Não consegui identificar quem está convidando.' }, { status: 400 });
  }
  const supabase = supabasePublicoDeEnv(process.env);
  const auth = await autenticarUsuarioBanco(req.headers.get('authorization'), supabase);
  if (!auth.usuario) {
    const naoConfigurado = auth.erro === 'nao-configurado';
    return Response.json(
      {
        ok: false,
        erro: naoConfigurado ? 'nao-configurado' : 'sem-sessao-banco',
        mensagem: naoConfigurado
          ? 'O banco do ParaLelo ainda não está configurado neste app.'
          : 'Para criar convite, entre na sua conta do banco do ParaLelo (Perfil → Banco do ParaLelo) e tente de novo.',
      },
      { status: naoConfigurado ? 501 : 401 },
    );
  }
  const segredo = process.env.CONVITE_SECRET || '';
  if (!segredo) {
    return Response.json(
      {
        ok: false,
        erro: 'nao-configurado',
        mensagem: 'O convite assinado ainda não está configurado neste app (falta CONVITE_SECRET no Render). Nenhum convite foi criado.',
      },
      { status: 501 },
    );
  }
  // Quem convida é a conta do banco autenticada — o @ do corpo não
  // manda; vale o e-mail da sessão conferida no servidor.
  const convidadorUsuario = auth.usuario.email || (corpo.convidadorUsuario || '').trim();
  const expiraEm = Date.now() + DURACAO_CONVITE_MS;
  const { token } = gerarTokenConviteAssinado(
    { convidadorNome, convidadorUsuario, expiraEm, apresentacao },
    segredo,
  );
  const registrou = supabase
    ? await registrarConviteServidor(token, { convidadorNome, convidadorUsuario, apresentacao, expiraEm }, supabase).catch(() => false)
    : false;
  if (!registrou) {
    return Response.json(
      {
        ok: false,
        erro: 'nao-registrado-banco',
        mensagem: 'O convite não foi registrado no banco, então não foi criado. Confira se o SQL dos convites já rodou no Supabase do ParaLelo.',
      },
      { status: 503 },
    );
  }
  return Response.json({ ok: true, token, expiraEm, url: urlConvite(token) });
}
