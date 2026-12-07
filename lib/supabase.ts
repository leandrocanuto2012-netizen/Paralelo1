// Sincronização OPCIONAL com o Supabase (espelho, nunca fonte primária).
// Local-first: tudo funciona sem Supabase. Se as variáveis estiverem
// configuradas E o acesso funcionar, tentamos espelhar os dados;
// qualquer falha é só avisada, nunca quebra o app.
// Fotos NUNCA são enviadas (só a descrição). WhatsApp só mascarado.

import type {
  Acessibilidade,
  Conexoes,
  Momento,
  Perfil,
  Post,
  Reacao,
  ServicoLink,
  Topico,
} from './types';

export interface StatusSupabase {
  configurado: boolean;
  acessivel: boolean | null; // null = ainda não testado
  erro?: string;
  testadoEm?: number; // epoch ms do último teste — mostra que o botão respondeu
}

export function supabaseConfigurado(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const chave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
  return Boolean(url && chave);
}

function base(): { url: string; chave: string } | null {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
  const chave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
  if (!url || !chave) return null;
  return { url, chave };
}

// Testa leitura na tabela profiles (1 linha). Em 2026-12-03 o anon estava
// bloqueado (401/42501); enquanto não liberarem o SELECT, volta erro.
// Carimba testadoEm em todo resultado: antes o botão devolvia o mesmo
// estado da abertura e nada mudava na tela (observado 2026-12-05).
export async function testarSupabase(): Promise<StatusSupabase> {
  const resultado = await testarSupabaseInterno();
  return { ...resultado, testadoEm: Date.now() };
}

async function testarSupabaseInterno(): Promise<StatusSupabase> {
  const cfg = base();
  if (!cfg) return { configurado: false, acessivel: null };
  try {
    const resp = await fetch(`${cfg.url}/rest/v1/profiles?select=id&limit=1`, {
      headers: {
        apikey: cfg.chave,
        Authorization: `Bearer ${cfg.chave}`,
        'Content-Type': 'application/json',
      },
    });
    if (resp.ok) return { configurado: true, acessivel: true };
    if (resp.status === 401) {
      return {
        configurado: true,
        acessivel: false,
        erro: 'HTTP 401 — a leitura para o papel anon não está liberada. Rode o SQL de liberação no Supabase.',
      };
    }
    if (resp.status === 403) {
      return {
        configurado: true,
        acessivel: false,
        erro: 'HTTP 403 — o papel anon não tem permissão de leitura no Supabase.',
      };
    }
    return {
      configurado: true,
      acessivel: false,
      erro: `HTTP ${resp.status} — libere o SELECT para o papel anon no Supabase.`,
    };
  } catch (e) {
    return {
      configurado: true,
      acessivel: false,
      erro: e instanceof Error ? e.message : 'Sem conexão com o Supabase.',
    };
  }
}

// Espelha UM registro (sem foto, sem número completo). Melhor esforço:
// retorna false em qualquer falha; o dado local continua valendo.
export async function espelharRegistro(
  tabela: string,
  registro: Record<string, unknown>,
): Promise<boolean> {
  const cfg = base();
  if (!cfg) return false;
  try {
    const resp = await fetch(`${cfg.url}/rest/v1/${tabela}`, {
      method: 'POST',
      headers: {
        apikey: cfg.chave,
        Authorization: `Bearer ${cfg.chave}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates',
      },
      body: JSON.stringify(registro),
    });
    return resp.ok;
  } catch {
    return false;
  }
}

// Espelha e devolve a linha criada (com o id gerado pelo banco), ou null.
// O id devolvido fica no mapa local (paralelo-supabase-map-v1) para ligar
// os registros locais aos remotos (author_id, post_id, etc.).
export async function espelharERetornar(
  tabela: string,
  registro: Record<string, unknown>,
): Promise<Record<string, unknown> | null> {
  const cfg = base();
  if (!cfg) return null;
  try {
    const resp = await fetch(`${cfg.url}/rest/v1/${tabela}`, {
      method: 'POST',
      headers: {
        apikey: cfg.chave,
        Authorization: `Bearer ${cfg.chave}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation,resolution=merge-duplicates',
      },
      body: JSON.stringify(registro),
    });
    if (!resp.ok) return null;
    const dados = await resp.json().catch(() => null);
    if (Array.isArray(dados)) return (dados[0] as Record<string, unknown>) || null;
    return (dados as Record<string, unknown>) || null;
  } catch {
    return null;
  }
}

// ---------- espelho por entidade (payloads no formato das 11 tabelas) ----------
// As 11 tabelas do paralelo-banco.sql. Os inserts omitem o id (o banco
// gera o uuid) e nunca mandam foto nem número completo. O id do perfil
// remoto, quando existir, vai como author_id/user_id.
// HONESTO: a escrita com a chave anon é recusada pelo RLS atual
// (escrita_autenticada exige papel authenticated), e os inserts de posts,
// comentários etc. exigem author_id. Sem um perfil remoto ligado e sem
// escrita liberada, o espelho retorna false e o dado local continua
// valendo — o app nunca quebra por causa disso.
export const TABELAS_ESPELHO = [
  'profiles',
  'posts',
  'post_reactions',
  'comments',
  'momentos',
  'communities',
  'memberships',
  'forum_topics',
  'forum_replies',
  'service_links',
  'whatsapp_connections',
] as const;

export function payloadPerfil(
  perfil: Perfil,
  conexoes: Conexoes,
  config: Acessibilidade,
): Record<string, unknown> {
  return {
    name: perfil.nome,
    handle: perfil.usuario,
    bio: perfil.bio || null,
    whatsapp_number: conexoes.whatsapp ? conexoes.whatsapp.numeroMascarado : null,
    whatsapp_connected: Boolean(conexoes.whatsapp),
    font_size: config.tamanhoFonte < 0 ? 'small' : config.tamanhoFonte > 0 ? 'large' : 'normal',
    high_contrast: config.altoContraste,
    libras_enabled: config.libras,
  };
}

export function payloadPost(post: Post, autorRemotoId: string | null): Record<string, unknown> {
  const p: Record<string, unknown> = {
    content: post.texto,
    image_description: post.fotoDescricao || null,
    audio_description: null,
  };
  if (autorRemotoId) p.author_id = autorRemotoId;
  return p;
}

export function payloadReacao(
  postRemotoId: string | null,
  usuarioRemotoId: string | null,
  reacao: Reacao,
): Record<string, unknown> | null {
  if (!postRemotoId || !usuarioRemotoId) return null;
  return { post_id: postRemotoId, user_id: usuarioRemotoId, reaction: reacao };
}

export function payloadComentario(
  postRemotoId: string | null,
  autorRemotoId: string | null,
  texto: string,
): Record<string, unknown> | null {
  if (!postRemotoId || !autorRemotoId) return null;
  return { post_id: postRemotoId, author_id: autorRemotoId, content: texto.trim() };
}

export function payloadMomento(momento: Momento, autorRemotoId: string | null): Record<string, unknown> {
  const p: Record<string, unknown> = {
    media_url: null,
    description: momento.fotoDescricao || momento.texto || null,
  };
  if (autorRemotoId) p.author_id = autorRemotoId;
  return p;
}

export function payloadComunidade(nome: string, descricao?: string): Record<string, unknown> {
  return { name: nome, description: descricao || null };
}

export function payloadMembership(
  comunidadeRemotoId: string | null,
  usuarioRemotoId: string | null,
): Record<string, unknown> | null {
  if (!comunidadeRemotoId || !usuarioRemotoId) return null;
  return { community_id: comunidadeRemotoId, user_id: usuarioRemotoId };
}

export function payloadTopico(
  topico: Topico,
  autorRemotoId: string | null,
  comunidadeRemotoId?: string | null,
): Record<string, unknown> {
  const p: Record<string, unknown> = {
    title: topico.titulo,
    content: topico.texto,
    audio_description: topico.audiodescricao || null,
  };
  if (autorRemotoId) p.author_id = autorRemotoId;
  if (comunidadeRemotoId) p.community_id = comunidadeRemotoId;
  return p;
}

export function payloadResposta(
  topicoRemotoId: string | null,
  autorRemotoId: string | null,
  texto: string,
): Record<string, unknown> | null {
  if (!topicoRemotoId || !autorRemotoId) return null;
  return { topic_id: topicoRemotoId, author_id: autorRemotoId, content: texto.trim() };
}

export function payloadServico(link: ServicoLink, usuarioRemotoId: string | null): Record<string, unknown> {
  const p: Record<string, unknown> = { kind: link.tipo, name: link.nome, url: link.url };
  if (usuarioRemotoId) p.user_id = usuarioRemotoId;
  return p;
}

export function payloadWhatsApp(
  conexoes: Conexoes,
  usuarioRemotoId: string | null,
): Record<string, unknown> {
  const p: Record<string, unknown> = {
    phone_masked: conexoes.whatsapp ? conexoes.whatsapp.numeroMascarado : null,
  };
  if (usuarioRemotoId) p.user_id = usuarioRemotoId;
  return p;
}

// ---------- cartão de status (Perfil) ----------
export interface DescricaoStatusSupabase {
  titulo: string;
  detalhe: string;
  orientacao: string | null;
}

export function descricaoStatus(status: StatusSupabase): DescricaoStatusSupabase {
  if (!status.configurado) {
    return {
      titulo: 'Sem configuração',
      detalhe:
        'O Supabase não está configurado neste ambiente. Os dados ficam só no seu navegador — o app funciona inteiro assim.',
      orientacao:
        'Para ligar o espelho, configure NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY no painel do Render (nunca coloque os valores no repositório).',
    };
  }
  if (status.acessivel === true) {
    return {
      titulo: 'Conectado',
      detalhe: 'Leitura liberada. Os dados locais também são espelhados quando a escrita permite.',
      orientacao: null,
    };
  }
  if (status.acessivel === false) {
    return {
      titulo: 'Sem permissão',
      detalhe: status.erro || 'Sem acesso de leitura ao Supabase.',
      orientacao:
        'Rode o SQL de liberação no Supabase: o paralelo-banco.sql já cria a política leitura_publica para as 11 tabelas, ou rode o arquivo paralelo-liberar-leitura-anon.sql. Enquanto isso, os dados continuam só no seu navegador e nada se perde.',
    };
  }
  return {
    titulo: 'Não testado',
    detalhe: 'A conexão ainda não foi testada neste aparelho.',
    orientacao: 'Toque em “Testar conexão Supabase”.',
  };
}
