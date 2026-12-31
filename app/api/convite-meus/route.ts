// Devolve os aceites dos links do convidador, para o carimbo chegar
// ao passaporte dele. O app manda só os HASHES dos links dele — nenhum
// token viaja nesta chamada. Sem Supabase, responde 501
// 'nao-configurado' (o app usa só os carimbos locais nesse caso).

import { autenticarUsuarioBanco, avaliarLimiteConvitesBanco, buscarAceitesConvidador, buscarAceitesDoConvidador, buscarEstadosConvites, supabasePublicoDeEnv } from '../../../lib/convite-servidor';

export async function POST(req: Request) {
  let corpo: { hashes?: unknown };
  try {
    corpo = (await req.json()) as typeof corpo;
  } catch {
    return Response.json({ ok: false, erro: 'Pedido inválido.' }, { status: 400 });
  }
  const hashes = Array.isArray(corpo.hashes)
    ? corpo.hashes.filter((h): h is string => typeof h === 'string' && /^[a-f0-9]{64}$/i.test(h)).slice(0, 100)
    : [];
  const supabase = supabasePublicoDeEnv(process.env);
  if (!supabase) {
    if (hashes.length === 0) return Response.json({ ok: true, aceites: [], estados: [], limite: null });
    return Response.json(
      { ok: false, erro: 'nao-configurado', mensagem: 'Não foi possível concluir agora. Tente novamente.' },
      { status: 501 },
    );
  }
  // Situação do limite de convites pendentes do usuário autenticado
  // (pendentes/restam, ou sem limite por Admin/passaporte cheio),
  // contada no ParaLelo — a tela mostra isto, não número local fingido.
  let limite = null;
  const auth = await autenticarUsuarioBanco(req.headers.get('authorization'), supabase);
  if (auth.usuario) {
    const avaliacao = await avaliarLimiteConvitesBanco({
      convidadorUsuario: (auth.usuario.email || auth.usuario.id).trim().toLowerCase(),
      tokenAcesso: auth.tokenAcesso,
      supabase,
    });
    limite = avaliacao.limite;
  }
  // Aceites pelos hashes locais + aceites dos convites do dono
  // autenticado (identidade ADM canônica 2012 reconhece os dela
  // mesmo sem lista local; sem duplicar).
  const doDono = auth.usuario
    ? await buscarAceitesDoConvidador({ email: auth.usuario.email || '', id: auth.usuario.id }, supabase, undefined, auth.tokenAcesso).catch(() => [])
    : [];
  if (hashes.length === 0) {
    return Response.json({ ok: true, aceites: doDono, estados: [], limite });
  }
  const porHash = await buscarAceitesConvidador(hashes, supabase, undefined, auth.tokenAcesso);
  const vistos = new Set<string>();
  const aceites = [...(porHash || []), ...doDono].filter((a) => {
    const chave = `${a.tokenHash}|${a.convidadoUsuario.trim().toLowerCase()}`;
    if (vistos.has(chave)) return false;
    vistos.add(chave);
    return true;
  });
  if (porHash === null && doDono.length === 0) {
    return Response.json(
      { ok: false, erro: 'falha-leitura', mensagem: 'Não consegui ler os aceites. Tente de novo.', limite },
      { status: 502 },
    );
  }
  const estados = await buscarEstadosConvites(hashes, supabase, Date.now(), undefined, auth.tokenAcesso).catch(() => []);
  return Response.json({ ok: true, aceites, estados, limite });
}
