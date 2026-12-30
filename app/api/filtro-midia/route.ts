// Filtro de foto/vídeo antes de ir ao ar. Sem provedor real
// configurado (FILTRO_MIDIA_URL + FILTRO_MIDIA_API_KEY no ambiente,
// fora do chat), responde reter para moderação — nunca libera no
// escuro nem finge análise. Erro/timeout do provedor também retém.
import { avaliarMidiaLocal, resultadoDeProvedor, type EntradaFiltroMidia } from '../../../lib/filtro-midia';

export async function POST(req: Request) {
  const entrada = (await req.json().catch(() => ({}))) as EntradaFiltroMidia & { midia?: string };
  const local = avaliarMidiaLocal(entrada);
  if (local.decisao === 'bloquear') return Response.json(local);
  const url = process.env.FILTRO_MIDIA_URL || '';
  const chave = process.env.FILTRO_MIDIA_API_KEY || '';
  if (!url || !chave) return Response.json(local);
  const controle = new AbortController();
  const relogio = setTimeout(() => controle.abort(), 8000);
  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${chave}` },
      body: JSON.stringify(entrada),
      signal: controle.signal,
    });
    if (!resp.ok) return Response.json({ ...local, motivo: 'erro-filtro-retem' });
    return Response.json(resultadoDeProvedor(await resp.json().catch(() => null)));
  } catch {
    return Response.json({ ...local, motivo: 'timeout-filtro-retem' });
  } finally {
    clearTimeout(relogio);
  }
}
