// Filtro de foto/vídeo antes de ir ao ar. Sem provedor real
// configurado (FILTRO_MIDIA_URL + FILTRO_MIDIA_API_KEY no ambiente,
// fora do chat), responde reter para moderação — nunca libera no
// escuro nem finge análise. Erro/timeout do provedor também retém.
import { avaliarMidiaLocal, resultadoDeProvedor, type EntradaFiltroMidia } from '../../../lib/filtro-midia';
import { assinaturaMidiaValida } from '../../../lib/seguranca';

export async function POST(req: Request) {
  const entrada = (await req.json().catch(() => ({}))) as EntradaFiltroMidia & { midia?: string };
  if (
    (entrada.tipo !== 'foto' && entrada.tipo !== 'video') ||
    (entrada.descricao?.length || 0) > 2000 ||
    (entrada.texto?.length || 0) > 2000 ||
    (entrada.nomeArquivo?.length || 0) > 255 ||
    (entrada.midia?.length || 0) > 6_000_000
  ) {
    return Response.json(
      { decisao: 'reter-moderacao', mensagem: 'Foto/vídeo enviado para verificação. Ele só aparece depois da aprovação.', motivo: 'entrada-invalida-retem' },
      { status: 400 },
    );
  }
  if (entrada.midia && !assinaturaMidiaValida(entrada.midia, entrada.tipo)) {
    return Response.json(
      { decisao: 'bloquear', mensagem: 'Este arquivo não é uma foto/vídeo válido.', motivo: 'assinatura-invalida' },
      { status: 400 },
    );
  }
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
