// Lista e revoga os convites oficiais do Admin — só Admin confirmado
// no banco (is_admin com a sessão real). A lista vem do banco (SQL
// 22), então sobrevive a F5 e aparece em outro aparelho, com estado
// real: pendente, aceito, recusado, expirado ou revogado. O token só
// volta nesta rota para Admin; usuário comum e anon recebem 403.
import {
  autenticarUsuarioBanco,
  listarConvitesOficiaisAdmin,
  revogarConviteOficialHashAdmin,
  supabasePublicoDeEnv,
  verificarAdminBanco,
} from '../../../lib/convite-servidor';

export async function POST(req: Request) {
  let corpo: { acao?: string; hash?: string };
  try {
    corpo = (await req.json()) as typeof corpo;
  } catch {
    return Response.json({ ok: false, erro: 'Pedido inválido.' }, { status: 400 });
  }
  const supabase = supabasePublicoDeEnv(process.env);
  if (!supabase) {
    return Response.json(
      { ok: false, erro: 'nao-configurado', mensagem: 'Não foi possível concluir agora. Tente novamente.' },
      { status: 501 },
    );
  }
  const auth = await autenticarUsuarioBanco(req.headers.get('authorization'), supabase);
  if (!auth.usuario) {
    return Response.json(
      { ok: false, erro: 'sem-sessao-banco', mensagem: 'Entre como administrador para ver os convites oficiais.' },
      { status: 401 },
    );
  }
  const admin = await verificarAdminBanco(supabase, auth.tokenAcesso);
  if (admin !== true) {
    return Response.json(
      { ok: false, erro: 'so-admin', mensagem: 'Só o administrador vê e revoga convites oficiais.' },
      { status: 403 },
    );
  }
  if (corpo.acao === 'revogar') {
    const hash = (corpo.hash || '').trim().toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(hash)) {
      return Response.json({ ok: false, erro: 'Falta o convite para revogar.' }, { status: 400 });
    }
    const gravou = await revogarConviteOficialHashAdmin(hash, supabase, undefined, auth.tokenAcesso).catch(() => ({ ok: false } as const));
    if (!gravou.ok) {
      const aceito = 'codigo' in gravou && gravou.codigo === 'convite-nao-cancelavel';
      return Response.json(
        {
          ok: false,
          erro: aceito ? 'convite-aceito' : 'falha-gravacao',
          detalheBanco: 'codigo' in gravou ? gravou.codigo : undefined,
          mensagem: aceito
            ? 'Este convite já foi aceito e o usuário já se cadastrou. Não é possível revogar depois do cadastro.'
            : 'Não consegui gravar a revogação no ParaLelo agora. Tente de novo.',
        },
        { status: aceito ? 409 : 502 },
      );
    }
    return Response.json({ ok: true });
  }
  const lista = await listarConvitesOficiaisAdmin(supabase, auth.tokenAcesso).catch(() => ({ ok: false, convites: [], codigo: 'sem-resposta' } as const));
  if (!lista.ok) {
    return Response.json(
      {
        ok: false,
        erro: 'lista-indisponivel',
        detalheBanco: lista.codigo,
        mensagem: 'A lista de convites oficiais do banco ainda não está disponível. Rode o SQL 22 do convite do Admin; os convites deste aparelho continuam abaixo.',
      },
      { status: 503 },
    );
  }
  return Response.json({ ok: true, convites: lista.convites });
}
