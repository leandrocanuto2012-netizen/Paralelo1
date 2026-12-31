// Feed público do ParaLelo (regra do Leandro, 30/12): posts reais
// de todos os usuários visíveis/aprovados, amigos primeiro e, dentro
// de cada grupo, mais recentes primeiro. Privado/só amigos/
// comunidade respeita permissão; bloqueado, invisível e mídia retida
// não vazam no feed público.

import type { Amigo, Post } from './types';

export interface OpcoesFeedPublico {
  meuAutorId?: string | null;
  amigosIds?: Iterable<string>;
  amigos?: Amigo[];
  bloqueadosIds?: Iterable<string>;
  bloqueadosNomes?: Iterable<string>;
}

function normalizar(valor?: string | null): string {
  return (valor || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function postEhDeAmigo(post: Post, opcoes: OpcoesFeedPublico = {}): boolean {
  if (post.ehAmigo) return true;
  const ids = new Set(opcoes.amigosIds || []);
  if (post.autorId && ids.has(post.autorId)) return true;
  const nomes = new Set((opcoes.amigos || []).map((a) => normalizar(a.nome)));
  return Boolean(post.autor && nomes.has(normalizar(post.autor)));
}

export function postPodeAparecerNoFeedPublico(post: Post, opcoes: OpcoesFeedPublico = {}): boolean {
  if (post.moderacao?.status === 'retido' || post.moderacao?.status === 'rejeitado') return false;
  // Post oficial do Admin: sem perfil comum, público liberado aparece
  // para todos; nunca vira amigo/invisível/bloqueado.
  if (post.autorOficial) return (post.visibilidade || 'publico') === 'publico';
  const meu = Boolean(opcoes.meuAutorId && post.autorId && post.autorId === opcoes.meuAutorId);
  if (meu) return true;
  if (post.autorBloqueado) return false;
  const bloqueadosIds = new Set(opcoes.bloqueadosIds || []);
  if (post.autorId && bloqueadosIds.has(post.autorId)) return false;
  const bloqueadosNomes = new Set([...(opcoes.bloqueadosNomes || [])].map(normalizar));
  if (post.autor && bloqueadosNomes.has(normalizar(post.autor))) return false;
  // Invisível explícito fora. Null é legado sem escolha registrada:
  // não some silenciosamente, mas também não vira "visível" inventado.
  if (post.autorVisivelNaRede === false) return false;
  if (post.autorTipoConta === 'empresarial' && post.autorStatusEmpresa !== 'aprovada') return false;
  const visibilidade = post.visibilidade || 'publico';
  if (visibilidade === 'publico') return true;
  if (visibilidade === 'amigos') return postEhDeAmigo(post, opcoes);
  if (visibilidade === 'comunidade') return post.comunidadeMembro === true;
  return false; // so-eu e valor desconhecido não vazam
}

export function ordenarFeedPublico(posts: Post[], opcoes: OpcoesFeedPublico = {}): Post[] {
  const vistos = new Set<string>();
  const unicos: Post[] = [];
  for (const post of posts) {
    const chave = post.bancoId ? `banco:${post.bancoId}` : `local:${post.id}`;
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    if (postPodeAparecerNoFeedPublico(post, opcoes)) unicos.push(post);
  }
  return unicos.sort((a, b) => {
    const grupoA = (opcoes.meuAutorId && a.autorId === opcoes.meuAutorId) || postEhDeAmigo(a, opcoes) ? 0 : 1;
    const grupoB = (opcoes.meuAutorId && b.autorId === opcoes.meuAutorId) || postEhDeAmigo(b, opcoes) ? 0 : 1;
    if (grupoA !== grupoB) return grupoA - grupoB;
    if (b.criadoEm !== a.criadoEm) return b.criadoEm - a.criadoEm;
    return String(b.bancoId || b.id).localeCompare(String(a.bancoId || a.id));
  });
}
