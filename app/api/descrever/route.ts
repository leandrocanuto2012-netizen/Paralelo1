// Descrição automática de foto/vídeo pela Meta AI (Meta Model API).
//
// O que estava quebrado: o botão "Descrever com Meta AI" chamava esta
// rota SEM enviar a foto, e a rota nunca chamava provedor nenhum —
// mesmo com chave, respondia 501. Agora:
// - exige sessão real do ParaLelo (a chave da Meta é do Leandro e
//   não pode virar serviço público de descrição para qualquer um);
// - valida tipo/assinatura/tamanho da mídia antes de gastar provedor;
// - sem META_AI_API_KEY no ambiente do Render, responde honesto
//   "ainda não está conectada" e a descrição manual obrigatória
//   continua valendo — nunca inventa descrição;
// - com chave, chama a Meta (api.meta.ai, Responses API) com a mídia
//   em data URL e devolve a SUGESTÃO para revisão humana no campo;
// - erro do provedor vira aviso simples para usuário comum; o
//   detalhe técnico sanitizado só volta para Admin confirmado.
// A chave fica só no ambiente do servidor, fora do chat/navegador.

import {
  autenticarUsuarioBanco,
  supabasePublicoDeEnv,
  verificarAdminBanco,
} from '../../../lib/convite-servidor';
import {
  classificarErroProvedorMeta,
  configDescricaoMeta,
  erroNaoConfiguradoMeta,
  extrairTextoRespostaMeta,
  limparTextoDescricaoMeta,
  montarPedidoMeta,
  validarEntradaDescricaoMeta,
  type EntradaDescricaoMeta,
  type ErroDescricaoMeta,
} from '../../../lib/descricao-meta';

// Limite simples por usuário (memória do processo): descrição custa
// provedor, então nada de loop queimando a chave do Leandro.
const LIMITE_PEDIDOS = 12;
const JANELA_MS = 10 * 60 * 1000;
const pedidosPorUsuario = new Map<string, number[]>();

function passouDoLimite(usuarioId: string, agora: number): boolean {
  const recentes = (pedidosPorUsuario.get(usuarioId) || []).filter((t) => agora - t < JANELA_MS);
  if (recentes.length >= LIMITE_PEDIDOS) {
    pedidosPorUsuario.set(usuarioId, recentes);
    return true;
  }
  recentes.push(agora);
  pedidosPorUsuario.set(usuarioId, recentes);
  return false;
}

async function responderErro(
  erro: ErroDescricaoMeta,
  status: number,
  supabase: ReturnType<typeof supabasePublicoDeEnv>,
  tokenAcesso: string | null,
) {
  const admin = (await verificarAdminBanco(supabase, tokenAcesso).catch(() => null)) === true;
  return Response.json(
    {
      ok: false,
      codigo: erro.codigo,
      erro: erro.mensagem,
      mensagem: erro.mensagem,
      ...(admin ? { detalheAdmin: erro.detalheAdmin } : {}),
    },
    { status },
  );
}

export async function POST(req: Request) {
  const supabase = supabasePublicoDeEnv(process.env);
  const auth = await autenticarUsuarioBanco(req.headers.get('authorization'), supabase);
  if (!auth.usuario) {
    return Response.json(
      {
        ok: false,
        codigo: 'sem-sessao',
        erro: 'Entre na sua conta do ParaLelo para usar a descrição automática. A descrição à mão continua valendo.',
        mensagem: 'Entre na sua conta do ParaLelo para usar a descrição automática. A descrição à mão continua valendo.',
      },
      { status: 401 },
    );
  }

  let corpo: Partial<EntradaDescricaoMeta> & { acao?: string; imagem?: string };
  try {
    corpo = (await req.json()) as typeof corpo;
  } catch {
    corpo = {};
  }
  const config = configDescricaoMeta(process.env);

  // Diagnóstico só Admin: diz o que falta conectar e, se houver
  // chave, confere de verdade na Meta (lista de modelos) sem gastar
  // descrição. Nunca devolve a chave.
  if (corpo.acao === 'diagnostico') {
    const admin = (await verificarAdminBanco(supabase, auth.tokenAcesso).catch(() => null)) === true;
    if (!admin) {
      return Response.json(
        { ok: false, codigo: 'so-admin', mensagem: 'Só o administrador confere a conexão da descrição automática.' },
        { status: 403 },
      );
    }
    if (!config.configurado) {
      const erro = erroNaoConfiguradoMeta(config);
      return Response.json({
        ok: true,
        configurado: false,
        modelo: config.modelo,
        faltando: config.faltando,
        detalheAdmin: erro.detalheAdmin,
      });
    }
    const controle = new AbortController();
    const relogio = setTimeout(() => controle.abort(), 15000);
    try {
      const resp = await fetch(`${config.baseUrl}/models`, {
        headers: { Authorization: `Bearer ${config.chave}` },
        signal: controle.signal,
      });
      if (!resp.ok) {
        const erro = classificarErroProvedorMeta(resp.status);
        return Response.json({
          ok: true,
          configurado: true,
          chaveAceita: false,
          modelo: config.modelo,
          detalheAdmin: erro.detalheAdmin,
        });
      }
      const dados = (await resp.json().catch(() => null)) as { data?: Array<{ id?: string }> } | null;
      const modelos = Array.isArray(dados?.data) ? dados.data.map((m) => m.id).filter(Boolean) : [];
      const modeloExiste = modelos.length === 0 || modelos.includes(config.modelo);
      return Response.json({
        ok: true,
        configurado: true,
        chaveAceita: true,
        modelo: config.modelo,
        modeloExiste,
        detalheAdmin: modeloExiste
          ? `Meta respondeu e aceitou a chave. Modelo em uso: ${config.modelo}. Teste com uma foto no post oficial ou no feed.`
          : `Meta aceitou a chave, mas o modelo ${config.modelo} não está na lista da conta. Ajuste META_AI_MODELO no Render para um modelo da conta em dev.meta.ai.`,
      });
    } catch {
      return Response.json({
        ok: true,
        configurado: true,
        chaveAceita: false,
        modelo: config.modelo,
        detalheAdmin: 'Não consegui falar com a Meta agora (rede/timeout ao conferir a chave). Tente de novo em instantes.',
      });
    } finally {
      clearTimeout(relogio);
    }
  }

  // Compatibilidade: ParaLook antigo mandava { imagem }.
  const entrada: Partial<EntradaDescricaoMeta> = {
    tipo: corpo.tipo || (corpo.imagem ? 'foto' : undefined),
    midia: corpo.midia || corpo.imagem,
    duracaoSegundos: typeof corpo.duracaoSegundos === 'number' ? corpo.duracaoSegundos : undefined,
  };
  const erroEntrada = validarEntradaDescricaoMeta(entrada);
  if (erroEntrada) return responderErro(erroEntrada, 400, supabase, auth.tokenAcesso);

  if (!config.configurado) {
    return responderErro(erroNaoConfiguradoMeta(config), 501, supabase, auth.tokenAcesso);
  }
  if (passouDoLimite(auth.usuario.id, Date.now())) {
    return responderErro(
      {
        codigo: 'limite-usuario',
        mensagem: 'Você pediu muitas descrições automáticas agora. Espere alguns minutos ou escreva a descrição à mão.',
        detalheAdmin: `Limite de ${LIMITE_PEDIDOS} descrições em 10 minutos por usuário atingido.`,
      },
      429,
      supabase,
      auth.tokenAcesso,
    );
  }

  const entradaValida = entrada as EntradaDescricaoMeta;
  const controle = new AbortController();
  const relogio = setTimeout(() => controle.abort(), entradaValida.tipo === 'video' ? 110000 : 60000);
  try {
    const resp = await fetch(`${config.baseUrl}/responses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.chave}`,
      },
      body: JSON.stringify(montarPedidoMeta(entradaValida, config.modelo)),
      signal: controle.signal,
    });
    if (!resp.ok) {
      return responderErro(classificarErroProvedorMeta(resp.status), 502, supabase, auth.tokenAcesso);
    }
    const dados = await resp.json().catch(() => null);
    const limpo = limparTextoDescricaoMeta(extrairTextoRespostaMeta(dados), entradaValida.tipo);
    if (!limpo.ok) return responderErro(limpo.erro, 502, supabase, auth.tokenAcesso);
    return Response.json({
      ok: true,
      descricao: limpo.descricao,
      tipo: entradaValida.tipo,
      provedor: 'Meta AI',
      revisar: true,
      mensagem: 'Sugestão da Meta AI pronta. Confira e corrija antes de publicar — a descrição final é sua.',
    });
  } catch {
    return responderErro(
      {
        codigo: 'rede-provedor',
        mensagem: 'Não consegui falar com a descrição automática agora. Escreva a descrição à mão ou tente de novo em instantes.',
        detalheAdmin: 'Falha de rede/timeout ao chamar a Meta Model API para descrever mídia.',
      },
      502,
      supabase,
      auth.tokenAcesso,
    );
  } finally {
    clearTimeout(relogio);
  }
}
