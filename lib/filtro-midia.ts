// Filtro de fotos e vídeos eróticos/ofensivos antes de ir ao ar.
// Sem provedor real configurado, foto/vídeo NÃO publica direto:
// fica retido para moderação do Admin (sem sucesso falso). Com
// provedor, a rota /api/filtro-midia decide; erro/timeout retém.
// Conteúdo médico/terapia legítimo em dúvida vai para humano,
// nunca é bloqueado automaticamente por palavra clínica.
export type ContextoMidia = 'post' | 'momento' | 'perfil' | 'comunidade' | 'mural' | 'saude' | 'canal';
export type DecisaoFiltroMidia = 'liberar' | 'reter-moderacao' | 'bloquear';

export interface EntradaFiltroMidia {
  tipo: 'foto' | 'video';
  contexto: ContextoMidia;
  descricao?: string;
  texto?: string;
  nomeArquivo?: string;
}

export interface ResultadoFiltroMidia {
  decisao: DecisaoFiltroMidia;
  mensagem: string;
  motivo: string;
}

const EXPLICITO =
  /\b(porn[oô]|pornografia|sexo expl[ií]cito|nudez expl[ií]cita|pelad[oa]s?|er[oó]tic[oa]s?|sensual expl[ií]cito|conte[uú]do adulto|onlyfans|striptease)\b/i;
const AMBIGUO = /\b(nudez|nu|nua|corpo|biqu[ií]ni|sunga|lingerie|massagem sensual)\b/i;
const CLINICO =
  /\b(m[eé]dic[oa]|cl[ií]nica|terapia|fisioterapia|exame|laudo|consulta|tratamento|sa[uú]de|enfermagem|curativo|amamenta)/i;

export function avaliarMidiaLocal(entrada: EntradaFiltroMidia): ResultadoFiltroMidia {
  const texto = `${entrada.descricao || ''} ${entrada.texto || ''} ${entrada.nomeArquivo || ''}`;
  if (EXPLICITO.test(texto)) {
    return {
      decisao: 'bloquear',
      mensagem: 'Esta foto/vídeo não pode ser publicado no ParaLelo.',
      motivo: 'descricao-explicita',
    };
  }
  if (AMBIGUO.test(texto) && (CLINICO.test(texto) || entrada.contexto === 'saude')) {
    return {
      decisao: 'reter-moderacao',
      mensagem: 'Foto/vídeo enviado para verificação. Ele só aparece depois da aprovação.',
      motivo: 'duvida-clinica-humano',
    };
  }
  if (AMBIGUO.test(texto)) {
    return {
      decisao: 'reter-moderacao',
      mensagem: 'Foto/vídeo enviado para verificação. Ele só aparece depois da aprovação.',
      motivo: 'duvida-moderacao',
    };
  }
  // Sem provedor conectado, não fingimos que a imagem foi analisada:
  // retém para o Admin olhar antes de ir ao ar.
  return {
    decisao: 'reter-moderacao',
    mensagem: 'Foto/vídeo enviado para verificação. Ele só aparece depois da aprovação.',
    motivo: 'sem-provedor-moderacao',
  };
}

export function resultadoDeProvedor(dados: unknown): ResultadoFiltroMidia {
  const d = (dados || {}) as Record<string, unknown>;
  const decisao = String(d.decisao || d.decision || '').toLowerCase();
  if (decisao === 'liberar' || decisao === 'allow' || decisao === 'approved') {
    return { decisao: 'liberar', mensagem: 'Foto/vídeo liberado.', motivo: 'provedor-liberou' };
  }
  if (decisao === 'bloquear' || decisao === 'block' || decisao === 'rejected') {
    return {
      decisao: 'bloquear',
      mensagem: 'Esta foto/vídeo não pode ser publicado no ParaLelo.',
      motivo: 'provedor-bloqueou',
    };
  }
  return {
    decisao: 'reter-moderacao',
    mensagem: 'Foto/vídeo enviado para verificação. Ele só aparece depois da aprovação.',
    motivo: 'provedor-duvida-ou-erro',
  };
}

// Cliente: chama a rota; timeout/erro retém, nunca publica.
export async function verificarMidia(
  entrada: EntradaFiltroMidia & { midia?: string },
  buscar: typeof fetch = fetch,
  timeoutMs = 8000,
): Promise<ResultadoFiltroMidia> {
  const local = avaliarMidiaLocal(entrada);
  if (local.decisao === 'bloquear') return local;
  const controle = new AbortController();
  let relogio: ReturnType<typeof setTimeout> | undefined;
  try {
    const resp = await Promise.race([
      buscar('/api/filtro-midia', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(entrada),
        signal: controle.signal,
      }),
      new Promise<never>((_, rejeitar) => {
        relogio = setTimeout(() => { controle.abort(); rejeitar(new Error('timeout')); }, timeoutMs);
      }),
    ]);
    if (!resp.ok) return { ...local, motivo: 'erro-filtro-retem' };
    return resultadoDeProvedor(await resp.json().catch(() => null));
  } catch {
    return { ...local, motivo: 'timeout-filtro-retem' };
  } finally {
    if (relogio) clearTimeout(relogio);
  }
}
