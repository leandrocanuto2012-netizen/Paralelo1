// Transmissão de vídeo ao vivo da live do canal (28/12/2026).
//
// Como funciona, sem serviço novo e sem chave nova:
// - O vídeo vai direto do aparelho de quem transmite para o aparelho
//   de cada assinante (WebRTC, câmera + microfone).
// - A "sinalização" (quem entrou, oferta/resposta da conexão) viaja
//   pelo Supabase Realtime Broadcast, usando a mesma configuração
//   pública que o banco do ParaLelo já usa no Render
//   (NEXT_PUBLIC_SUPABASE_URL + NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY).
// - Cada live tem um código: quem transmite mostra o código e o
//   assinante digita em "Assistir live com código" em outro aparelho,
//   mesmo sem ter o canal guardado naquele aparelho.
// - Sem a configuração do Supabase, a tela avisa honestamente que a
//   transmissão não está configurada — nenhum sucesso é fingido.
//
// Limite honesto: como o vídeo sai direto do aparelho de quem
// transmite, cada espectador consome a internet de quem transmite.
// Por isso a live aceita até LIMITE_ESPECTADORES_LIVE espectadores
// ao mesmo tempo. Para lives grandes, o próximo passo é um serviço
// de mídia (SFU/TURN próprio) — as variáveis NEXT_PUBLIC_TURN_* já
// permitem ligar um servidor TURN quando ele existir.

export const LIMITE_ESPECTADORES_LIVE = 12;

// Código da live: só letras e números, em minúsculas, para a pessoa
// digitar sem errar (sem hífen, sem espaço, sem maiúscula).
export function normalizarCodigoLive(codigo: string): string {
  return (codigo || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function codigoLiveValido(codigo: string): boolean {
  const c = normalizarCodigoLive(codigo);
  return c.length >= 6 && c.length <= 40;
}

// Tópico do Realtime desta live. O código é o segredo da sala:
// só quem tem o código entra na sinalização daquela live.
export function topicoLive(codigo: string): string {
  return `realtime:paralelo-live-${normalizarCodigoLive(codigo)}`;
}

export interface ConfigTransmissao {
  url: string;
  chave: string;
}

export function configTransmissao(): ConfigTransmissao | null {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
  const chave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
  if (!url || !chave) return null;
  return { url, chave };
}

export function transmissaoConfigurada(): boolean {
  return configTransmissao() !== null;
}

// Endereço WebSocket do Realtime a partir da URL https do projeto.
export function urlRealtime(cfg: ConfigTransmissao): string {
  const ws = cfg.url.replace(/^https:/, 'wss:').replace(/^http:/, 'ws:');
  return `${ws}/realtime/v1/websocket?apikey=${encodeURIComponent(cfg.chave)}&vsn=1.0.0`;
}

// Servidores ICE: STUN público para achar o caminho entre aparelhos.
// TURN é opcional e só entra se configurado no Render
// (NEXT_PUBLIC_TURN_URL / _USERNAME / _CREDENTIAL) — sem ele, redes
// muito fechadas podem não conectar, e a tela avisa isso.
export function servidoresIce(): RTCIceServer[] {
  const servidores: RTCIceServer[] = [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  ];
  const turnUrl = process.env.NEXT_PUBLIC_TURN_URL || '';
  if (turnUrl) {
    servidores.push({
      urls: turnUrl.split(',').map((u) => u.trim()).filter(Boolean),
      username: process.env.NEXT_PUBLIC_TURN_USERNAME || undefined,
      credential: process.env.NEXT_PUBLIC_TURN_CREDENTIAL || undefined,
    });
  }
  return servidores;
}

// Mensagens de sinalização trocadas na sala da live.
export type SinalLive =
  | { tipo: 'host-pronto'; de: string; nome: string }
  | { tipo: 'quero-assistir'; de: string; nome: string }
  | { tipo: 'oferta'; de: string; para: string; sdp: string }
  | { tipo: 'resposta'; de: string; para: string; sdp: string }
  | { tipo: 'candidato'; de: string; para: string; candidato: RTCIceCandidateInit }
  | { tipo: 'live-cheia'; de: string; para: string }
  | { tipo: 'live-encerrada'; de: string }
  | { tipo: 'espectador-saiu'; de: string };

export function sinalValido(valor: unknown): valor is SinalLive {
  if (!valor || typeof valor !== 'object') return false;
  const s = valor as Record<string, unknown>;
  if (typeof s.de !== 'string' || !s.de) return false;
  switch (s.tipo) {
    case 'host-pronto':
    case 'quero-assistir':
      return typeof s.nome === 'string';
    case 'oferta':
    case 'resposta':
      return typeof s.para === 'string' && typeof s.sdp === 'string' && s.sdp.length > 0;
    case 'candidato':
      return typeof s.para === 'string' && !!s.candidato && typeof s.candidato === 'object';
    case 'live-cheia':
      return typeof s.para === 'string';
    case 'live-encerrada':
    case 'espectador-saiu':
      return true;
    default:
      return false;
  }
}

// Canal de sinalização pelo Supabase Realtime Broadcast (protocolo
// Phoenix, direto no WebSocket — sem SDK novo, igual ao resto do app
// que fala REST direto com o Supabase).
export class SinalizacaoLive {
  private ws: WebSocket | null = null;
  private topico: string;
  private ref = 0;
  private heartbeat: ReturnType<typeof setInterval> | null = null;
  private fechado = false;
  aoReceber: ((sinal: SinalLive) => void) | null = null;
  aoCair: (() => void) | null = null;

  constructor(codigo: string) {
    this.topico = topicoLive(codigo);
  }

  // Abre a sala. Resolve quando o Realtime confirma a entrada;
  // rejeita com mensagem honesta se não der para conectar.
  conectar(): Promise<void> {
    const cfg = configTransmissao();
    if (!cfg) {
      return Promise.reject(
        new Error(
          'A transmissão ao vivo ainda não está configurada neste ambiente (falta a configuração do Supabase no Render).',
        ),
      );
    }
    if (typeof WebSocket === 'undefined') {
      return Promise.reject(new Error('Este navegador não suporta transmissão ao vivo.'));
    }
    return new Promise((resolve, reject) => {
      let resolvido = false;
      const ws = new WebSocket(urlRealtime(cfg));
      this.ws = ws;
      const limite = setTimeout(() => {
        if (!resolvido) {
          resolvido = true;
          try { ws.close(); } catch { /* já fechado */ }
          reject(new Error('A sala da live demorou para responder. Confira a internet e tente de novo.'));
        }
      }, 15000);

      ws.onopen = () => {
        this.enviarBruto({
          topic: this.topico,
          event: 'phx_join',
          payload: {
            config: {
              broadcast: { ack: false, self: false },
              presence: { key: '' },
              private: false,
            },
          },
          ref: String(++this.ref),
        });
      };

      ws.onmessage = (ev) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
        } catch {
          return;
        }
        const payload = (msg.payload || {}) as Record<string, unknown>;
        if (msg.event === 'phx_reply' && msg.topic === this.topico) {
          if (payload.status === 'ok' && !resolvido) {
            resolvido = true;
            clearTimeout(limite);
            this.heartbeat = setInterval(() => {
              this.enviarBruto({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(++this.ref) });
            }, 25000);
            resolve();
          } else if (payload.status === 'error' && !resolvido) {
            resolvido = true;
            clearTimeout(limite);
            reject(new Error('O serviço de transmissão recusou a entrada na sala da live. Tente de novo.'));
          }
          return;
        }
        if (msg.event === 'broadcast' && msg.topic === this.topico) {
          const sinal = payload.payload;
          if (sinalValido(sinal)) this.aoReceber?.(sinal);
        }
      };

      ws.onerror = () => {
        if (!resolvido) {
          resolvido = true;
          clearTimeout(limite);
          reject(new Error('Não consegui conectar no serviço de transmissão. Confira a internet e tente de novo.'));
        }
      };

      ws.onclose = () => {
        if (this.heartbeat) clearInterval(this.heartbeat);
        this.heartbeat = null;
        if (!this.fechado && resolvido) this.aoCair?.();
      };
    });
  }

  enviar(sinal: SinalLive): void {
    this.enviarBruto({
      topic: this.topico,
      event: 'broadcast',
      payload: { type: 'broadcast', event: 'sinal', payload: sinal },
      ref: String(++this.ref),
    });
  }

  private enviarBruto(msg: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  fechar(): void {
    this.fechado = true;
    if (this.heartbeat) clearInterval(this.heartbeat);
    this.heartbeat = null;
    try {
      this.enviarBruto({ topic: this.topico, event: 'phx_leave', payload: {}, ref: String(++this.ref) });
      this.ws?.close();
    } catch {
      /* já fechado */
    }
    this.ws = null;
  }
}
