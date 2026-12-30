// Cria um link de convite ASSINADO (cv2) — só para quem está logado
// na conta do banco (sessão Supabase Auth conferida no servidor) e
// com o link registrado no banco. Rota pública gerando convite
// assinado para qualquer um era o grave da auditoria (2026-12-29).
// Sem CONVITE_SECRET, sem sessão do banco ou sem registro no banco,
// recusa com erro honesto — NÃO cai para link simples (cv1 não vale).

import { autenticarUsuarioBanco, avaliarLimiteConvitesBanco, gerarTokenConviteAssinado, registrarConviteServidorDetalhado, supabasePublicoDeEnv, DURACAO_CONVITE_MS, type ResultadoRegistroBanco } from '../../../lib/convite-servidor';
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
  // manda; vale o e-mail da sessão conferida no servidor (sem e-mail
  // na sessão, o id da conta). É esta identidade que conta no limite.
  const convidadorUsuario = (auth.usuario.email || auth.usuario.id).trim().toLowerCase();
  // Limite de convites pendentes (máximo 3) conferido no servidor
  // sobre o banco, antes de assinar/registrar: com 3 pendentes, tem
  // que revogar um para criar outro. Sem limite: administrador
  // reconhecido no banco ou passaporte cheio (nível máximo, carimbos
  // e taxa reais do banco). Não deu para conferir = não cria no escuro.
  const avaliacao = await avaliarLimiteConvitesBanco({
    convidadorUsuario,
    tokenAcesso: auth.tokenAcesso,
    supabase,
  });
  if (!avaliacao.ok) {
    if (avaliacao.motivo === 'limite' && avaliacao.limite) {
      return Response.json(
        {
          ok: false,
          erro: 'limite-convites',
          limite: avaliacao.limite,
          mensagem: `Você já tem ${avaliacao.limite.pendentes} convites pendentes, o máximo é ${avaliacao.limite.limite}. Se algum não for efetivado, revogue um convite pendente para liberar a vaga e criar outro. Nenhum convite novo foi criado.`,
        },
        { status: 409 },
      );
    }
    return Response.json(
      {
        ok: false,
        erro: 'nao-conferiu-limite',
        mensagem: 'Não consegui conferir no banco quantos convites pendentes você tem, então nenhum convite foi criado agora. Tente de novo em instantes.',
      },
      { status: 503 },
    );
  }
  const expiraEm = Date.now() + DURACAO_CONVITE_MS;
  const { token } = gerarTokenConviteAssinado(
    { convidadorNome, convidadorUsuario, expiraEm, apresentacao },
    segredo,
  );
  // Convite anterior expirado/revogado NÃO trava este registro: token
  // novo tem id aleatório e hash próprio, sem unicidade por pessoa.
  const registro: ResultadoRegistroBanco = supabase
    ? await registrarConviteServidorDetalhado(token, { convidadorNome, convidadorUsuario, convidadorId: auth.usuario.id, apresentacao, expiraEm }, supabase).catch(() => ({ ok: false }))
    : { ok: false, codigo: 'nao-configurado' };
  if (!registro.ok) {
    // Erro honesto nomeando a causa que o banco devolveu — sem mandar
    // rodar de novo SQL que já rodou na versão certa.
    const tabelaFaltando = registro.codigo === 'PGRST205' || registro.codigo === '42P01' || registro.status === 404;
    const semPermissao = registro.codigo === '42501' || registro.status === 401 || registro.status === 403;
    return Response.json(
      {
        ok: false,
        erro: 'nao-registrado-banco',
        detalheBanco: registro.codigo || (registro.status ? `HTTP ${registro.status}` : 'sem-resposta'),
        mensagem: tabelaFaltando
          ? 'O convite não foi registrado no banco, então não foi criado: a tabela de convites ainda não existe no Supabase do ParaLelo. Rode o SQL dos convites (paralelo-convites.sql) uma vez e tente de novo.'
          : semPermissao
            ? 'O convite não foi registrado no banco, então não foi criado: o banco recusou por permissão nas tabelas de convite. Rode a versão atualizada do SQL dos convites (paralelo-convites.sql, com os grants) uma vez no Supabase do ParaLelo e tente de novo. Convite anterior expirado não trava convite novo.'
            : 'O convite não foi registrado no banco, então não foi criado. O banco não respondeu como esperado agora; tente de novo em instantes. Convite anterior expirado não trava convite novo.',
      },
      { status: 503 },
    );
  }
  const limiteDepois = {
    ...avaliacao.limite,
    pendentes: avaliacao.limite.pendentes + 1,
    restantes: avaliacao.limite.restantes === null ? null : Math.max(0, avaliacao.limite.restantes - 1),
  };
  return Response.json({ ok: true, token, expiraEm, url: urlConvite(token), limite: limiteDepois });
}
