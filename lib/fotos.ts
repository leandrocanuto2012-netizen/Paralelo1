import type { FotoPost } from './types';

export const MAX_FOTOS_POST = 10;
export const TAMANHO_MAX_FOTO = 2_000_000;
export const TAMANHO_MAX_FOTOS_TOTAL = 8_000_000;

// Normaliza o conjunto de fotos de um post/momento/tópico/mural:
// aceita o formato novo (fotos[]) ou o antigo (foto+descrição) e
// devolve sempre a lista ordenada. Descrição é obrigatória por foto.
export function normalizarFotos(
  fotos?: FotoPost[] | null,
  fotoAntiga?: string | null,
  descricaoAntiga?: string | null,
): FotoPost[] {
  if (Array.isArray(fotos) && fotos.length) {
    return fotos
      .filter((f) => f && typeof f.url === 'string' && f.url)
      .map((f) => ({ url: f.url, descricao: String(f.descricao || '').trim() }));
  }
  if (fotoAntiga) return [{ url: fotoAntiga, descricao: String(descricaoAntiga || '').trim() }];
  return [];
}

export function validarFotos(fotos: FotoPost[]): string | null {
  if (fotos.length > MAX_FOTOS_POST) {
    return `No máximo ${MAX_FOTOS_POST} fotos por post. Tire ${fotos.length - MAX_FOTOS_POST} e tente de novo.`;
  }
  let total = 0;
  for (let i = 0; i < fotos.length; i++) {
    const f = fotos[i];
    if (!/^data:image\/(png|jpe?g|webp|gif);base64,/.test(f.url)) {
      return `A foto ${i + 1} não é uma imagem válida (use PNG, JPG, WEBP ou GIF).`;
    }
    if (f.url.length > TAMANHO_MAX_FOTO) {
      return `A foto ${i + 1} é muito grande (máximo 2 MB por foto). Escolha uma menor.`;
    }
    if (!f.descricao || f.descricao.trim().length < 3) {
      return `A foto ${i + 1} precisa de uma descrição com pelo menos 3 caracteres (acessibilidade).`;
    }
    total += f.url.length;
  }
  if (total > TAMANHO_MAX_FOTOS_TOTAL) {
    return 'As fotos juntas passam de 8 MB. Tire alguma ou escolha fotos menores — nada foi publicado.';
  }
  return null;
}

// Lê o jsonb `images` do banco ([{url,descricao}]) com defesa:
// item inválido é descartado, nunca inventado.
export function fotosDoBanco(valor: unknown): FotoPost[] {
  if (!Array.isArray(valor)) return [];
  return valor
    .filter((f): f is Record<string, unknown> => Boolean(f) && typeof f === 'object')
    .filter((f) => typeof f.url === 'string' && Boolean(f.url))
    .slice(0, MAX_FOTOS_POST)
    .map((f) => ({ url: String(f.url), descricao: String(f.descricao || '').trim() }));
}
