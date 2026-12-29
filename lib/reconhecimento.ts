// Reconhecimento de voz (microfone) da tela de boas-vindas.
// O app ouve o que a pessoa fala e detecta a modalidade pela palavra usada:
// "voz"/"falar"/"ouvir" -> modo voz; "libras" -> modo Libras;
// "clique"/"toque"/"mostrar" -> modo clique; "descrição" -> audiodescrição.
// NOTA HONESTA: não há reconhecimento de sinais de Libras por câmera —
// Libras é detectada pela escolha da pessoa (cartão/botão ou palavra falada).

import type { ModoAcesso } from './types';

export function detectarModoPorPalavras(transcricao: string): ModoAcesso | null {
  const t = transcricao.toLowerCase();
  if (/(audiodescri|descriç|descrever)/.test(t)) return 'audiodescricao';
  if (/(libras|sinal|surd)/.test(t)) return 'libras';
  if (/(voz|falar|fala|ouvir|ouv)/.test(t)) return 'voz';
  if (/(clic|toque|apontar|mostrar|tocar|ver|tela)/.test(t)) return 'clique';
  return null;
}

export function reconhecimentoDisponivel(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as Record<string, unknown>;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export interface Escuta {
  parar: () => void;
}

type ConstrutorReconhecimento = new () => {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: { [i: number]: { [j: number]: { transcript: string } } } }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

function obterConstrutor(): ConstrutorReconhecimento | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition || w.webkitSpeechRecognition) as ConstrutorReconhecimento | undefined;
}

// Ouve UMA frase (pt-BR) e devolve a transcrição. Para o ParaFala:
// a pessoa fala um comando e o app responde. Não reinicia sozinho.
export function ouvirUmaVez(callbacks: {
  onTexto: (texto: string) => void;
  onErro?: (motivo: string) => void;
  onFim?: () => void;
  // Só quando o navegador confirma que o microfone abriu de verdade.
  onInicio?: () => void;
}): Escuta | null {
  const Construtor = obterConstrutor();
  if (!Construtor) {
    callbacks.onErro?.('nao-suportado');
    return null;
  }
  let parado = false;
  let rec: InstanceType<ConstrutorReconhecimento>;
  try {
    rec = new Construtor();
  } catch {
    callbacks.onErro?.('nao-iniciou');
    return null;
  }
  rec.lang = 'pt-BR';
  rec.continuous = false;
  rec.interimResults = false;
  rec.onstart = () => {
    if (!parado) callbacks.onInicio?.();
  };
  rec.onresult = (e) => {
    try {
      const texto = e.results[0][0].transcript || '';
      if (texto.trim()) callbacks.onTexto(texto);
    } catch {
      /* ignora */
    }
  };
  rec.onerror = (e) => {
    if (!parado) callbacks.onErro?.(e?.error || 'erro');
  };
  rec.onend = () => {
    callbacks.onFim?.();
  };
  try {
    rec.start();
  } catch {
    callbacks.onErro?.('nao-iniciou');
    return null;
  }
  return {
    parar: () => {
      parado = true;
      try {
        rec.stop();
      } catch {
        try {
          rec.abort();
        } catch {
          /* ignora */
        }
      }
    },
  };
}

// Começa a ouvir o microfone (pt-BR). Chama onModo quando detecta uma
// modalidade, onTexto com a transcrição, onErro quando não dá para ouvir.
export function iniciarEscuta(callbacks: {
  onModo: (modo: ModoAcesso, texto: string) => void;
  onTexto?: (texto: string) => void;
  onErro?: (motivo: string) => void;
  // Só dispara quando o navegador confirma que o microfone abriu de verdade.
  onInicio?: () => void;
}): Escuta | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as Record<string, unknown>;
  const Construtor = (w.SpeechRecognition || w.webkitSpeechRecognition) as
    | (new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: ((e: { results: { [i: number]: { [j: number]: { transcript: string } } } }) => void) | null;
        onerror: ((e: { error: string }) => void) | null;
        onend: (() => void) | null;
        onstart: (() => void) | null;
        start: () => void;
        stop: () => void;
        abort: () => void;
      })
    | undefined;
  if (!Construtor) {
    callbacks.onErro?.('nao-suportado');
    return null;
  }
  let parado = false;
  let rec: InstanceType<typeof Construtor>;
  try {
    rec = new Construtor();
  } catch {
    callbacks.onErro?.('nao-iniciou');
    return null;
  }
  rec.lang = 'pt-BR';
  rec.continuous = false;
  rec.interimResults = false;
  rec.onstart = () => {
    if (!parado) callbacks.onInicio?.();
  };
  rec.onresult = (e) => {
    try {
      const texto = e.results[0][0].transcript || '';
      callbacks.onTexto?.(texto);
      const modo = detectarModoPorPalavras(texto);
      if (modo) callbacks.onModo(modo, texto);
    } catch {
      /* ignora */
    }
  };
  rec.onerror = (e) => {
    if (!parado) callbacks.onErro?.(e?.error || 'erro');
  };
  rec.onend = () => {
    // Se parou sozinho sem detectar nada, não reinicia (evita loop de mic).
  };
  try {
    rec.start();
  } catch {
    callbacks.onErro?.('nao-iniciou');
    return null;
  }
  return {
    parar: () => {
      parado = true;
      try {
        rec.stop();
      } catch {
        try {
          rec.abort();
        } catch {
          /* ignora */
        }
      }
    },
  };
}
