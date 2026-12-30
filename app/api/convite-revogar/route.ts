// Revoga um link de convite DE VERDADE.
// Grava o hash do token na tabela convites_revogados (Supabase): a
// partir daí, a validação recusa o link em qualquer aparelho — não só
// na lista local de quem criou. Sem Supabase configurado, responde 501
// 'nao-configurado': o app já revogou localmente, mas o link continua
// valendo em outros aparelhos até expirar (24h).

import { registrarRevogacaoServidorDetalhado, supabasePublicoDeEnv } from '../../../lib/convite-servidor';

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
  const gravou = await registrarRevogacaoServidorDetalhado(token, supabase);
  if (!gravou.ok) {
    const tabelaFaltando = gravou.codigo === 'PGRST205' || gravou.codigo === '42P01' || gravou.status === 404;
    const semPermissao = gravou.codigo === '42501' || gravou.status === 401 || gravou.status === 403;
    return Response.json(
      {
        ok: false,
        erro: 'falha-gravacao',
        detalheBanco: gravou.codigo || (gravou.status ? `HTTP ${gravou.status}` : 'sem-resposta'),
        mensagem: tabelaFaltando
          ? 'Não consegui gravar o cancelamento no banco: a tabela de convites ainda não existe no Supabase do ParaLelo. Rode o SQL dos convites (paralelo-convites.sql) uma vez e tente de novo.'
          : semPermissao
            ? 'Não consegui gravar o cancelamento no banco: o banco recusou por permissão nas tabelas de convite. Rode a versão atualizada do SQL dos convites (paralelo-convites.sql, com os grants) uma vez no Supabase do ParaLelo e tente de novo.'
            : 'Não consegui gravar o cancelamento no banco agora. Tente de novo em instantes.',
      },
      { status: 502 },
    );
  }
  return Response.json({ ok: true });
}
