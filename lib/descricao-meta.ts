// Descrição automática de foto/vídeo pela Meta AI (Meta Model API,
// dev.meta.ai) — lógica pura e testável. A rota /api/descrever usa
// isto no servidor; a chave (META_AI_API_KEY) fica só no ambiente do
// Render, fora do chat e fora do navegador.
//
// Regra do Leandro: sem provedor conectado/configurado, a tela diz
// isso e a descrição manual obrigatória continua valendo. Nunca
// inventar descrição nem fingir sucesso. A sugestão da IA sempre
// passa por revisão humana antes de publicar.

import { analisarCuesAudiodescricao } from './audiodescricao';
import { assinaturaMidiaValida } from './seguranca';

export type TipoDescricaoMeta = 'foto' | 'video';

export interface EntradaDescricaoMeta {
  tipo: TipoDescricaoMeta;
  midia: string; // data URL base64
  duracaoSegundos?: number;
}

export const MODELO_META_PADRAO = 'muse-spark-1.3';
export const BASE_META_PADRAO = 'https://api.meta.ai/v1';
// Foto do ParaLelo tem teto de 2 MB; em data URL isso é ~2,8 milhões
// de caracteres. Vídeo segue o teto do filtro de mídia (6 milhões).
export const MAX_CARACTERES_FOTO_DESCRICAO = 3_000_000;
export const MAX_CARACTERES_VIDEO_DESCRICAO = 6_000_000;
export const MAX_CARACTERES_DESCRICAO_FOTO = 2000;

export interface ConfigDescricaoMeta {
  configurado: boolean;
  chave: string;
  modelo: string;
  baseUrl: string;
  faltando: string[];
  problemaBaseUrl: boolean;
}

// Lê a configuração do ambiente sem expor a chave. Aceita
// META_AI_API_KEY (nome já usado no ParaLelo) ou MODEL_API_KEY
// (nome da documentação da Meta). Modelo e base são opcionais.
export function configDescricaoMeta(env: Record<string, string | undefined>): ConfigDescricaoMeta {
  const chave = (env.META_AI_API_KEY || env.MODEL_API_KEY || '').trim();
  const modelo = (env.META_AI_MODELO || '').trim() || MODELO_META_PADRAO;
  const baseBruta = (env.META_AI_BASE_URL || '').trim() || BASE_META_PADRAO;
  let baseUrl = '';
  let problemaBaseUrl = false;
  try {
    const u = new URL(baseBruta);
    if (u.protocol !== 'https:') problemaBaseUrl = true;
    else baseUrl = u.toString().replace(/\/$/, '');
  } catch {
    problemaBaseUrl = true;
  }
  const faltando: string[] = [];
  if (!chave) faltando.push('META_AI_API_KEY');
  if (problemaBaseUrl) faltando.push('META_AI_BASE_URL (precisa ser um endereço https válido)');
  return { configurado: faltando.length === 0, chave, modelo, baseUrl, faltando, problemaBaseUrl };
}

export interface ErroDescricaoMeta {
  codigo: string;
  mensagem: string; // simples, para usuário comum
  detalheAdmin: string; // técnico sanitizado, só Admin
}

export function validarEntradaDescricaoMeta(entrada: Partial<EntradaDescricaoMeta>): ErroDescricaoMeta | null {
  if (entrada.tipo !== 'foto' && entrada.tipo !== 'video') {
    return {
      codigo: 'tipo-invalido',
      mensagem: 'Escolha uma foto ou um vídeo para descrever.',
      detalheAdmin: 'Pedido de descrição sem tipo foto/video.',
    };
  }
  const midia = typeof entrada.midia === 'string' ? entrada.midia : '';
  if (!midia) {
    return {
      codigo: 'sem-midia',
      mensagem: 'Escolha a foto ou o vídeo antes de pedir a descrição automática.',
      detalheAdmin: 'Pedido de descrição sem mídia no corpo (o botão antigo nem enviava a foto).',
    };
  }
  const teto = entrada.tipo === 'foto' ? MAX_CARACTERES_FOTO_DESCRICAO : MAX_CARACTERES_VIDEO_DESCRICAO;
  if (midia.length > teto) {
    return {
      codigo: 'midia-grande',
      mensagem: entrada.tipo === 'foto'
        ? 'Esta foto é grande demais para a descrição automática. Escreva a descrição à mão ou escolha uma foto menor.'
        : 'Este vídeo é grande demais para a descrição automática. Escreva a audiodescrição à mão ou escolha um vídeo mais curto.',
      detalheAdmin: `Mídia com ${midia.length} caracteres passou do teto de ${teto} para descrição automática.`,
    };
  }
  if (!assinaturaMidiaValida(midia, entrada.tipo)) {
    return {
      codigo: 'assinatura-invalida',
      mensagem: entrada.tipo === 'foto'
        ? 'Este arquivo não é uma foto válida (use PNG, JPG, WEBP ou GIF).'
        : 'Este arquivo não é um vídeo válido (use MP4, WEBM, OGG ou MOV).',
      detalheAdmin: 'Assinatura da mídia não confere com o tipo declarado.',
    };
  }
  // A Meta Model API lê vídeo em MP4 (documentação dev.meta.ai).
  // WEBM/OGG/MOV continuam publicáveis com descrição manual.
  if (entrada.tipo === 'video' && !/^data:video\/mp4[;,]/i.test(midia.trim())) {
    return {
      codigo: 'formato-video-nao-suportado',
      mensagem: 'A descrição automática de vídeo só lê MP4. Escreva a audiodescrição à mão ou envie o vídeo em MP4.',
      detalheAdmin: 'Vídeo fora de MP4 recusado para descrição automática (Meta Model API: video/mp4).',
    };
  }
  return null;
}

export function promptDescricaoMeta(entrada: EntradaDescricaoMeta): string {
  if (entrada.tipo === 'foto') {
    return [
      'Descreva esta foto em português do Brasil para uma pessoa cega, como texto alternativo de acessibilidade.',
      'Diga o que aparece de verdade: pessoas (sem tentar identificar quem são), ações, objetos, lugar, cores importantes e qualquer texto legível na imagem.',
      'Seja direto, em 2 a 4 frases, sem começar com "a imagem mostra" e sem inventar nada que não dá para ver.',
      'Responda só com a descrição, sem título e sem comentários.',
    ].join(' ');
  }
  const duracao = entrada.duracaoSegundos && entrada.duracaoSegundos > 0
    ? ` O vídeo tem cerca de ${Math.round(entrada.duracaoSegundos)} segundos.`
    : '';
  return [
    'Você vai escrever a audiodescrição deste vídeo em português do Brasil para uma pessoa cega ouvir junto com o som original, sem o vídeo parar.' + duracao,
    'Responda SOMENTE com linhas no formato "0:05 o que acontece na tela", uma descrição por linha, com o tempo em minutos:segundos em que cada coisa acontece.',
    'Descreva só o que aparece de verdade (ações, pessoas sem identificar quem são, objetos, lugar, texto na tela), sem repetir o que já se ouve no áudio e sem inventar.',
    'Cada linha com no máximo 200 caracteres, tempos crescentes, sem título, sem comentários e sem numeração.',
  ].join(' ');
}

// Corpo da Responses API da Meta (dev.meta.ai/docs/media-understanding):
// input_image com image_url (data URL) / input_video com video_url.
export function montarPedidoMeta(entrada: EntradaDescricaoMeta, modelo: string): Record<string, unknown> {
  const blocoMidia = entrada.tipo === 'foto'
    ? { type: 'input_image', image_url: entrada.midia }
    : { type: 'input_video', video_url: entrada.midia };
  return {
    model: modelo,
    max_output_tokens: 4000,
    input: [
      {
        type: 'message',
        role: 'user',
        content: [
          { type: 'input_text', text: promptDescricaoMeta(entrada) },
          blocoMidia,
        ],
      },
    ],
  };
}

// Extrai o texto da resposta da Meta sem confiar no formato: aceita
// output_text direto ou output[].content[].text.
export function extrairTextoRespostaMeta(dados: unknown): string {
  if (!dados || typeof dados !== 'object') return '';
  const d = dados as Record<string, unknown>;
  if (typeof d.output_text === 'string' && d.output_text.trim()) return d.output_text.trim();
  const saida = Array.isArray(d.output) ? d.output : [];
  const partes: string[] = [];
  for (const item of saida) {
    if (!item || typeof item !== 'object') continue;
    const conteudo = (item as Record<string, unknown>).content;
    if (!Array.isArray(conteudo)) continue;
    for (const parte of conteudo) {
      if (!parte || typeof parte !== 'object') continue;
      const p = parte as Record<string, unknown>;
      if (typeof p.text === 'string' && p.text.trim()) partes.push(p.text.trim());
    }
  }
  return partes.join('\n').trim();
}

export type ResultadoTextoDescricao =
  | { ok: true; descricao: string }
  | { ok: false; erro: ErroDescricaoMeta };

// Limpa e valida o que a IA devolveu. Foto: texto curto de alt.
// Vídeo: precisa virar cues com tempos válidos do ParaLelo; se não
// der, recusa honesto em vez de publicar audiodescrição quebrada.
export function limparTextoDescricaoMeta(textoBruto: string, tipo: TipoDescricaoMeta): ResultadoTextoDescricao {
  const texto = String(textoBruto || '')
    .replace(/^```[a-z]*\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  if (texto.length < 3) {
    return {
      ok: false,
      erro: {
        codigo: 'resposta-vazia',
        mensagem: 'A descrição automática não conseguiu descrever agora. Escreva a descrição à mão.',
        detalheAdmin: 'Meta respondeu sem texto aproveitável (vazio ou curto demais).',
      },
    };
  }
  if (tipo === 'foto') {
    const descricao = texto.replace(/\s+/g, ' ').slice(0, MAX_CARACTERES_DESCRICAO_FOTO).trim();
    return { ok: true, descricao };
  }
  const analise = analisarCuesAudiodescricao(texto);
  if (analise.erro || analise.cues.length === 0) {
    return {
      ok: false,
      erro: {
        codigo: 'cues-invalidos',
        mensagem: 'A descrição automática do vídeo não veio com os tempos certos. Escreva a audiodescrição à mão ou tente de novo.',
        detalheAdmin: `Cues da Meta recusados pela validação do ParaLelo: ${analise.erro || 'nenhum cue válido'}`,
      },
    };
  }
  const descricao = analise.cues
    .map((c) => {
      const m = Math.floor(c.inicio / 60);
      const s = Math.floor(c.inicio % 60);
      return `${m}:${String(s).padStart(2, '0')} ${c.texto}`;
    })
    .join('\n');
  return { ok: true, descricao };
}

// Classifica o erro do provedor sem vazar corpo, chave ou mídia.
export function classificarErroProvedorMeta(status: number): ErroDescricaoMeta {
  if (status === 401 || status === 403) {
    return {
      codigo: 'chave-recusada',
      mensagem: 'A descrição automática não está disponível agora. Escreva a descrição à mão.',
      detalheAdmin: `Meta recusou a chave (HTTP ${status}). Confira META_AI_API_KEY no Environment do Render e se a chave está ativa em dev.meta.ai.`,
    };
  }
  if (status === 429) {
    return {
      codigo: 'limite-provedor',
      mensagem: 'A descrição automática está com muitas pedidos agora. Espere um pouco ou escreva a descrição à mão.',
      detalheAdmin: 'Meta respondeu HTTP 429 (limite de uso/cota da chave).',
    };
  }
  if (status === 400 || status === 404 || status === 422) {
    return {
      codigo: 'pedido-recusado',
      mensagem: 'A descrição automática não conseguiu ler esta foto/vídeo. Escreva a descrição à mão.',
      detalheAdmin: `Meta recusou o pedido (HTTP ${status}). Confira modelo (META_AI_MODELO) e formato/tamanho da mídia.`,
    };
  }
  return {
    codigo: 'erro-provedor',
    mensagem: 'A descrição automática falhou agora. Escreva a descrição à mão ou tente de novo em instantes.',
    detalheAdmin: `Meta respondeu HTTP ${status} ao pedir descrição.`,
  };
}

export function erroNaoConfiguradoMeta(config: ConfigDescricaoMeta): ErroDescricaoMeta {
  return {
    codigo: 'nao-configurado',
    mensagem: 'A descrição automática pela Meta ainda não está conectada. Escreva a descrição à mão — ela é obrigatória para acessibilidade.',
    detalheAdmin:
      `Descrição Meta não configurada: falta ${config.faltando.join(', ') || 'configuração'} no Environment do serviço paralelo1 no Render. ` +
      'Passo: criar a chave em dev.meta.ai (Meta Model API), colar como META_AI_API_KEY no Render (nunca no chat), salvar e aguardar o deploy; depois testar em Área Admin → Descrição automática (Meta AI).',
  };
}
