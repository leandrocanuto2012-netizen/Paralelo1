// Segurança proporcional do ParaLelo: limites e validações puras,
// testáveis sem navegador. Rate limit de memória protege as rotas do
// app contra abuso simples; não substitui limite do Supabase Auth,
// WAF/CDN nem regra no banco para escrita direta via REST.

export interface RegistroLimite {
  inicio: number;
  total: number;
}

export interface ResultadoLimite {
  permitido: boolean;
  restantes: number;
  tentarEmSegundos: number;
}

export function consumirLimite(
  registros: Map<string, RegistroLimite>,
  chave: string,
  limite: number,
  janelaMs: number,
  agora = Date.now(),
): ResultadoLimite {
  const atual = registros.get(chave);
  if (!atual || agora - atual.inicio >= janelaMs) {
    registros.set(chave, { inicio: agora, total: 1 });
    return { permitido: true, restantes: Math.max(0, limite - 1), tentarEmSegundos: 0 };
  }
  if (atual.total >= limite) {
    return {
      permitido: false,
      restantes: 0,
      tentarEmSegundos: Math.max(1, Math.ceil((atual.inicio + janelaMs - agora) / 1000)),
    };
  }
  atual.total += 1;
  return { permitido: true, restantes: Math.max(0, limite - atual.total), tentarEmSegundos: 0 };
}

export function limparLimitesVencidos(
  registros: Map<string, RegistroLimite>,
  janelaMs: number,
  agora = Date.now(),
): void {
  for (const [chave, registro] of registros) {
    if (agora - registro.inicio >= janelaMs) registros.delete(chave);
  }
}

// Não guarda IP puro em log/estado: só uma impressão curta para agrupar
// tentativas na memória do processo.
export function impressaoCliente(valor: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < valor.length; i++) {
    const c = valor.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(36)}-${h2.toString(36)}`;
}

export function clienteDaRequisicao(cabecalhos: Headers): string {
  const partes = cabecalhos.get('x-forwarded-for')?.split(',').map((p) => p.trim()).filter(Boolean) || [];
  const encaminhado = partes.length ? partes[partes.length - 1] : undefined;
  const real = cabecalhos.get('x-real-ip')?.trim();
  return impressaoCliente(encaminhado || real || 'sem-ip');
}

export function limiteDaRotaApi(caminho: string, metodo: string): { limite: number; janelaMs: number } {
  if (metodo !== 'POST') return { limite: 60, janelaMs: 60_000 };
  if (caminho.includes('convite-criar')) return { limite: 20, janelaMs: 60_000 };
  if (caminho.includes('convite-validar')) return { limite: 60, janelaMs: 60_000 };
  if (caminho.includes('convite-')) return { limite: 30, janelaMs: 60_000 };
  if (caminho.includes('whatsapp-verificar')) return { limite: 10, janelaMs: 60_000 };
  if (caminho.includes('oauth-trocar')) return { limite: 20, janelaMs: 60_000 };
  if (caminho.includes('filtro-midia')) return { limite: 30, janelaMs: 60_000 };
  return { limite: 30, janelaMs: 60_000 };
}

export function urlHttpsSegura(valor: string): boolean {
  try {
    const url = new URL(valor.trim());
    return url.protocol === 'https:' && Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function textoDentroDoLimite(valor: unknown, maximo: number): valor is string {
  return typeof valor === 'string' && valor.length <= maximo;
}

// Assinatura real do arquivo (magic bytes), não só MIME declarado.
// Data URL inválida ou trocada não passa como foto/vídeo/laudo.
export function assinaturaMidiaValida(dataUrl: string, tipo: 'foto' | 'video' | 'laudo'): boolean {
  const m = /^data:([^;,]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl.trim());
  if (!m) return false;
  const mime = m[1].toLowerCase();
  let bytes: Uint8Array;
  try {
    const bin = typeof atob === 'function' ? atob(m[2].replace(/\s/g, '').slice(0, 64)) : Buffer.from(m[2].slice(0, 64), 'base64').toString('binary');
    bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch { return false; }
  const hex = [...bytes.slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('');
  const ascii = String.fromCharCode(...bytes.slice(0, 16));
  if (mime === 'image/png') return hex.startsWith('89504e470d0a1a0a');
  if (mime === 'image/jpeg' || mime === 'image/jpg') return hex.startsWith('ffd8ff');
  if (mime === 'image/gif') return ascii.startsWith('GIF87a') || ascii.startsWith('GIF89a');
  if (mime === 'image/webp') return ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WEBP';
  if (mime === 'application/pdf') return tipo === 'laudo' && ascii.startsWith('%PDF-');
  if (tipo === 'foto' || tipo === 'laudo') return false;
  if (mime === 'video/webm') return hex.startsWith('1a45dfa3');
  if (mime === 'video/ogg') return ascii.startsWith('OggS');
  if (mime === 'video/mp4' || mime === 'video/quicktime') return ascii.slice(4, 8) === 'ftyp';
  return false;
}
