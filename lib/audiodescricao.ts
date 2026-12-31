// Audiodescrição de vídeo do ParaLelo (Leandro, 2026-12-30): a pessoa
// cega ouve a descrição SEM o áudio original do vídeo parar. São dois
// áudios simultâneos: modo dois fones separa vídeo num ouvido e
// audiodescrição no outro; modo misturado junta os dois para um
// fone/alto-falante. Este módulo é a lógica pura (cues com tempo,
// validação, pan e sincronia) — o player fica em
// components/VideoAudiodescricao.tsx.

import type { CueAudiodescricao } from './types';

export type { CueAudiodescricao };

export type ModoAudiodescricao = 'dois-fones' | 'misturado';
export type LadoAudiodescricao = 'video-esquerda' | 'video-direita';

export const MAX_CUES_AD = 200;
export const MAX_TEXTO_CUE_AD = 300;
// Faixa gravada guardada como data URL no banco (mesmo espírito do
// vídeo): acima disso o banco/aparelho pode não guardar — recusa
// honesta em vez de fingir que salvou.
export const TAMANHO_MAX_AUDIO_AD_BYTES = 4_000_000;

// "0:05 texto", "1:02:03 texto" ou "5 texto" (segundos) por linha.
export function analisarCuesAudiodescricao(texto: string): { cues: CueAudiodescricao[]; erro: string | null } {
  const cues: CueAudiodescricao[] = [];
  const linhas = String(texto || '').split(/\r?\n/);
  for (let i = 0; i < linhas.length; i++) {
    const linha = linhas[i].trim();
    if (!linha) continue;
    const m = linha.match(/^(?:(\d+):)?([0-5]?\d):([0-5]\d)\s+(.+)$/) || linha.match(/^(\d+(?:[.,]\d+)?)\s*(?:s|seg)?\s*[-–—:]?\s+(.+)$/i);
    if (!m) {
      return { cues: [], erro: `Linha ${i + 1} da audiodescrição sem tempo válido. Use o formato "0:05 o que acontece na tela".` };
    }
    let inicio: number;
    let fala: string;
    if (m.length === 5) {
      inicio = Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
      fala = m[4].trim();
    } else {
      inicio = Number(String(m[1]).replace(',', '.'));
      fala = m[2].trim();
    }
    if (!Number.isFinite(inicio) || inicio < 0) {
      return { cues: [], erro: `Tempo inválido na linha ${i + 1} da audiodescrição.` };
    }
    if (fala.length < 3) {
      return { cues: [], erro: `A descrição da linha ${i + 1} está curta demais (mínimo 3 caracteres).` };
    }
    if (fala.length > MAX_TEXTO_CUE_AD) {
      return { cues: [], erro: `A descrição da linha ${i + 1} passou de ${MAX_TEXTO_CUE_AD} caracteres. Divida em duas.` };
    }
    cues.push({ inicio: Math.round(inicio * 10) / 10, texto: fala });
  }
  if (cues.length > MAX_CUES_AD) {
    return { cues: [], erro: `Audiodescrição com trechos demais (máximo ${MAX_CUES_AD}).` };
  }
  cues.sort((a, b) => a.inicio - b.inicio);
  for (let i = 1; i < cues.length; i++) {
    if (cues[i].inicio === cues[i - 1].inicio) {
      return { cues: [], erro: 'Dois trechos da audiodescrição no mesmo segundo. Espalhe os tempos.' };
    }
  }
  return { cues, erro: null };
}

export function cuesParaTexto(cues: CueAudiodescricao[] | undefined): string {
  return (cues || []).map((c) => `${formatarTempoAd(c.inicio)} ${c.texto}`).join('\n');
}

export function formatarTempoAd(segundos: number): string {
  const s = Math.max(0, Math.floor(segundos));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

// Valida cues vindos do banco/formulário; devolve lista limpa ou erro.
export function validarCuesAudiodescricao(cues: unknown): { cues: CueAudiodescricao[]; erro: string | null } {
  if (cues === undefined || cues === null) return { cues: [], erro: null };
  if (!Array.isArray(cues)) return { cues: [], erro: 'Audiodescrição em formato inválido.' };
  if (cues.length > MAX_CUES_AD) return { cues: [], erro: `Audiodescrição com trechos demais (máximo ${MAX_CUES_AD}).` };
  const limpos: CueAudiodescricao[] = [];
  for (const c of cues) {
    const inicio = Number((c as CueAudiodescricao)?.inicio);
    const texto = String((c as CueAudiodescricao)?.texto || '').trim();
    if (!Number.isFinite(inicio) || inicio < 0 || texto.length < 3 || texto.length > MAX_TEXTO_CUE_AD) {
      return { cues: [], erro: 'Trecho da audiodescrição inválido (tempo ou texto).' };
    }
    limpos.push({ inicio: Math.round(inicio * 10) / 10, texto });
  }
  limpos.sort((a, b) => a.inicio - b.inicio);
  return { cues: limpos, erro: null };
}

// Faixa de áudio gravada da AD: data URL de áudio, tamanho limitado.
export function validarAudioAudiodescricao(audio: string | undefined): string | null {
  if (!audio) return null;
  if (!/^data:audio\/(mpeg|mp3|wav|x-wav|ogg|webm|mp4|aac|flac);base64,/i.test(audio)) {
    return 'A faixa de audiodescrição precisa ser um arquivo de áudio (MP3, WAV, OGG, WEBM ou M4A).';
  }
  if (audio.length > TAMANHO_MAX_AUDIO_AD_BYTES) {
    return 'Faixa de audiodescrição muito grande para guardar. Grave mais curta ou em qualidade menor.';
  }
  return null;
}

// Pan estéreo (-1 esquerda, 0 centro, 1 direita) de cada áudio.
// Dois fones: vídeo num ouvido, AD no outro, de verdade via Web Audio.
// Misturado: os dois no centro, simultâneos.
export function pansAudiodescricao(modo: ModoAudiodescricao, lado: LadoAudiodescricao): { video: number; ad: number } {
  if (modo === 'misturado') return { video: 0, ad: 0 };
  return lado === 'video-esquerda' ? { video: -1, ad: 1 } : { video: 1, ad: -1 };
}

// Trecho que deve estar falando no tempo atual do vídeo (o último que
// já começou), ou null antes do primeiro.
export function cueNoTempo(cues: CueAudiodescricao[], tempo: number): CueAudiodescricao | null {
  let atual: CueAudiodescricao | null = null;
  for (const c of cues) {
    if (c.inicio <= tempo) atual = c;
    else break;
  }
  return atual;
}

// Sincronia da faixa gravada com o vídeo: se desviou mais que a
// tolerância, realinha o relógio da AD ao do vídeo (seek), sem pausar
// nenhum dos dois. Devolve o novo tempo da AD ou null se está junto.
export function realinharAudioAd(tempoVideo: number, tempoAd: number, tolerancia = 0.35): number | null {
  if (!Number.isFinite(tempoVideo) || !Number.isFinite(tempoAd)) return null;
  return Math.abs(tempoVideo - tempoAd) > tolerancia ? tempoVideo : null;
}

export function temAudiodescricao(post: { adCues?: CueAudiodescricao[]; adAudio?: string }): boolean {
  return Boolean((post.adCues && post.adCues.length) || post.adAudio);
}
