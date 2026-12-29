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
import { lerSessaoBanco, sessaoBancoValida } from './banco';

export interface StatusSupabase {
  configurado: boolean;
  acessivel: boolean | null; // null = ainda não testado ou sem sessão do banco
  // SQL v2 (2026-12-29): leitura de conteúdo é só para authenticated.
  // Sem sessão não é erro de configuração nem pede SQL: é entrar.
  estado?: 'sem-sessao' | 'sessao-vencida' | 'conectado' | 'erro';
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

// Testa leitura na tabela profiles (1 linha) COM a sessão do banco.
// O SQL v2 tirou a leitura do papel anon de propósito: conteúdo só
// para quem entrou na conta do banco. Sem sessão, não chamamos leitura
// anon nenhuma (o 401 era o desenho funcionando, não erro) e o estado
// é honesto: entrar para ver o conteúdo do banco, dado local intacto.
export async function testarSupabase(): Promise<StatusSupabase> {
  const resultado = await testarSupabaseInterno();
  return { ...resultado, testadoEm: Date.now() };
}

async function testarSupabaseInterno(): Promise<StatusSupabase> {
  const cfg = base();
  if (!cfg) return { configurado: false, acessivel: null };
  const tinhaSessao = Boolean(lerSessaoBanco());
  const sessao = await sessaoBancoValida();
  if (!sessao) {
    return tinhaSessao
      ? {
          configurado: true,
          acessivel: null,
          estado: 'sessao-vencida',
          erro: 'Sua sessão do banco venceu. Entre de novo na conta do banco para ver o conteúdo gravado nele. Os dados deste aparelho continuam aqui e nada se perde.',
        }
      : { configurado: true, acessivel: null, estado: 'sem-sessao' };
  }
  try {
    const resp = await fetch(`${cfg.url}/rest/v1/profiles?select=id&limit=1`, {
      headers: {
        apikey: cfg.chave,
        Authorization: `Bearer ${sessao.accessToken}`,
        'Content-Type': 'application/json',
      },
    });
    if (resp.ok) return { configurado: true, acessivel: true, estado: 'conectado' };
    if (resp.status === 401 || resp.status === 403) {
      return {
        configurado: true,
        acessivel: false,
        estado: 'sessao-vencida',
        erro: 'Sua sessão do banco não foi aceita. Entre de novo na conta do banco para ver o conteúdo gravado nele. Os dados deste aparelho continuam aqui e nada se perde.',
      };
    }
    return {
      configurado: true,
      acessivel: false,
      estado: 'erro',
      erro: `O banco recusou a leitura (HTTP ${resp.status}). Tente de novo; os dados deste aparelho continuam aqui.`,
    };
  } catch (e) {
    return {
      configurado: true,
      acessivel: false,
      estado: 'erro',
      erro: e instanceof Error ? e.message : 'Sem conexão com o banco.',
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
  const sessao = await sessaoBancoValida();
  if (!sessao) return false; // sem sessão não tenta escrita anon (RLS v2)
  try {
    const resp = await fetch(`${cfg.url}/rest/v1/${tabela}`, {
      method: 'POST',
      headers: {
        apikey: cfg.chave,
        Authorization: `Bearer ${sessao.accessToken}`,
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
  const sessao = await sessaoBancoValida();
  if (!sessao) return null; // sem sessão não tenta escrita anon (RLS v2)
  try {
    const resp = await fetch(`${cfg.url}/rest/v1/${tabela}`, {
      method: 'POST',
      headers: {
        apikey: cfg.chave,
        Authorization: `Bearer ${sessao.accessToken}`,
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
// HONESTO: a escrita usa a sessão autenticada (o SQL v2 tirou o anon);
// sem sessão nem tentamos. Os inserts de posts,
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
        'O banco não está configurado neste ambiente. Os dados ficam só no seu navegador — o app funciona inteiro assim.',
      orientacao:
        'Para ligar o banco, configure NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY no painel do Render (nunca coloque os valores no repositório).',
    };
  }
  if (status.estado === 'sem-sessao') {
    return {
      titulo: 'Entre para ver o banco',
      detalhe:
        'O conteúdo gravado no banco só aparece para quem entrou na conta do banco. Os dados deste aparelho continuam aqui e nada se perde.',
      orientacao: 'Entre na conta do banco aqui no Perfil para ver e gravar o conteúdo do banco.',
    };
  }
  if (status.estado === 'sessao-vencida') {
    return {
      titulo: 'Sessão vencida',
      detalhe: status.erro || 'Sua sessão do banco venceu. Entre de novo na conta do banco.',
      orientacao: 'Entre de novo na conta do banco aqui no Perfil.',
    };
  }
  if (status.acessivel === true) {
    return {
      titulo: 'Conectado',
      detalhe: 'Você entrou no banco e a leitura autenticada funcionou. Os dados também são espelhados quando a escrita permite.',
      orientacao: null,
    };
  }
  if (status.acessivel === false) {
    return {
      titulo: 'Erro no banco',
      detalhe: status.erro || 'O banco recusou a leitura.',
      orientacao: 'Tente de novo. Os dados deste aparelho continuam aqui e nada se perde.',
    };
  }
  return {
    titulo: 'Não testado',
    detalhe: 'A conexão ainda não foi testada neste aparelho.',
    orientacao: 'Toque em “Testar conexão”.',
  };
}
