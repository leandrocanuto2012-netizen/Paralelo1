// Presença real do ParaLelo: online só com heartbeat gravado no
// banco (profiles.ultimo_acesso_em, SQL 27) há menos de 2 minutos.
// Sem dado do banco, ninguém aparece online — nada de fingir.
export const JANELA_ONLINE_MS = 2 * 60 * 1000;

export function onlineAgora(ultimoAcessoEm: number | null | undefined, agora = Date.now()): boolean {
  return typeof ultimoAcessoEm === 'number' && ultimoAcessoEm > 0 && agora - ultimoAcessoEm < JANELA_ONLINE_MS && ultimoAcessoEm <= agora + 60000;
}

export function rotuloPresenca(ultimoAcessoEm: number | null | undefined, agora = Date.now()): string | null {
  if (!ultimoAcessoEm) return null;
  if (onlineAgora(ultimoAcessoEm, agora)) return 'Online agora';
  const min = Math.floor((agora - ultimoAcessoEm) / 60000);
  if (min < 60) return `Visto há ${Math.max(1, min)} min`;
  const horas = Math.floor(min / 60);
  if (horas < 24) return `Visto há ${horas} h`;
  const dias = Math.floor(horas / 24);
  return dias === 1 ? 'Visto ontem' : `Visto há ${dias} dias`;
}

// Amigos online primeiro; depois quem foi visto mais recentemente;
// sem presença conhecida vai para o fim, em ordem de nome.
export function ordenarPorPresenca<T>(
  itens: T[],
  presencaPorId: Map<string, number | null>,
  idDe: (item: T) => string,
  agora = Date.now(),
  nomeDe: (item: T) => string = (item) => String((item as { nome?: string }).nome || ''),
): T[] {
  return [...itens].sort((a, b) => {
    const pa = presencaPorId.get(idDe(a)) ?? null;
    const pb = presencaPorId.get(idDe(b)) ?? null;
    const oa = onlineAgora(pa, agora) ? 0 : 1;
    const ob = onlineAgora(pb, agora) ? 0 : 1;
    if (oa !== ob) return oa - ob;
    if (pa && pb && pa !== pb) return pb - pa;
    if (pa && !pb) return -1;
    if (!pa && pb) return 1;
    return nomeDe(a).localeCompare(nomeDe(b), 'pt-BR');
  });
}
