// Devolve os aceites dos links do convidador, para o carimbo chegar
// ao passaporte dele. O app manda só os HASHES dos links dele — nenhum
// token viaja nesta chamada. Sem Supabase, responde 501
// 'nao-configurado' (o app usa só os carimbos locais nesse caso).

import { buscarAceitesConvidador, supabasePublicoDeEnv } from '../../../lib/convite-servidor';

export async function POST(req: Request) {
  let corpo: { hashes?: unknown };
  try {
    corpo = (await req.json()) as typeof corpo;
  } catch {
    return Response.json({ ok: false, erro: 'Pedido inválido.' }, { status: 400 });
  }
  const hashes = Array.isArray(corpo.hashes) ? corpo.hashes.filter((h): h is string => typeof h === 'string') : [];
  if (hashes.length === 0) {
    return Response.json({ ok: true, aceites: [] });
  }
  const supabase = supabasePublicoDeEnv(process.env);
  if (!supabase) {
    return Response.json(
      { ok: false, erro: 'nao-configurado', mensagem: 'A sincronização dos aceites precisa do Supabase configurado.' },
      { status: 501 },
    );
  }
  const aceites = await buscarAceitesConvidador(hashes, supabase);
  if (aceites === null) {
    return Response.json(
      { ok: false, erro: 'falha-leitura', mensagem: 'Não consegui ler os aceites. Tente de novo.' },
      { status: 502 },
    );
  }
  return Response.json({ ok: true, aceites });
}
