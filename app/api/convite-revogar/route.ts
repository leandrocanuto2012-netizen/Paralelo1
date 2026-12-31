// Revoga um link de convite DE VERDADE.
// Grava o hash do token na tabela convites_revogados (Supabase): a
// partir daí, a validação recusa o link em qualquer aparelho — não só
// na lista local de quem criou. Sem Supabase configurado, responde 501
// 'nao-configurado': o app já revogou localmente, mas o link continua
// valendo em outros aparelhos até expirar (validade real do link).

import { autenticarUsuarioBanco, registrarRevogacaoServidorDetalhado, supabasePublicoDeEnv } from '../../../lib/convite-servidor';

export async function POST(req: Request) {
  let corpo: { token?: string };
  try {
    corpo = (await req.json()) as typeof corpo;
  } catch {
    return Response.json({ ok: false, erro: 'Pedido inválido.' }, { status: 400 });
  }
  const token = (corpo.token || '').trim();
  if (!token || token.length > 4096) {
    return Response.json({ ok: false, erro: 'Falta o link do convite.' }, { status: 400 });
  }
  const supabase = supabasePublicoDeEnv(process.env);
  if (!supabase) {
    return Response.json(
      {
        ok: false,
        erro: 'nao-configurado',
        mensagem: 'Não foi possível concluir agora. Tente novamente.',
      },
      { status: 501 },
    );
  }
  const auth = await autenticarUsuarioBanco(req.headers.get('authorization'), supabase);
  if (!auth.usuario) {
    return Response.json({ ok: false, erro: 'sem-sessao-banco', mensagem: 'Entre na sua conta ParaLelo para cancelar um convite seu.' }, { status: 401 });
  }
  const gravou = await registrarRevogacaoServidorDetalhado(token, supabase, undefined, {
    segredo: process.env.CONVITE_SECRET || '', tokenAcesso: auth.tokenAcesso,
    donoId: auth.usuario.id, donoUsuario: auth.usuario.email || auth.usuario.id,
  });
  if (!gravou.ok) {
    if (gravou.codigo === 'convite-aceito') {
      return Response.json(
        { ok: false, erro: 'convite-aceito', mensagem: 'Este convite já foi aceito e o usuário já se cadastrou. Não é possível revogar depois do cadastro.' },
        { status: 409 },
      );
    }
    const tabelaFaltando = gravou.codigo === 'PGRST205' || gravou.codigo === '42P01' || gravou.status === 404;
    const semPermissao = gravou.codigo === '42501' || gravou.status === 401 || gravou.status === 403;
    return Response.json(
      {
        ok: false,
        erro: 'falha-gravacao',
        detalheBanco: gravou.codigo || (gravou.status ? `HTTP ${gravou.status}` : 'sem-resposta'),
        mensagem: tabelaFaltando
          ? 'Não foi possível concluir agora. Tente novamente.'
          : semPermissao
            ? 'Não foi possível concluir agora. Tente novamente.'
            : 'Não consegui gravar o cancelamento no ParaLelo agora. Tente de novo em instantes.',
      },
      { status: 502 },
    );
  }
  return Response.json({ ok: true });
}
