// LiveTransmissao — vídeo ao vivo de verdade dentro da live do canal.
//
// Quem transmite (dono/admin): abre câmera + microfone e manda o
// vídeo direto para cada assinante (WebRTC). Quem assiste: recebe o
// vídeo no aparelho. A sinalização passa pelo Supabase Realtime
// (lib/live-transmissao.ts) usando o código da live — por isso dá
// para assistir de outro aparelho digitando o código em Canais,
// mesmo sem o canal guardado naquele aparelho.
//
// Honesto: sem configuração do Supabase, sem câmera ou sem caminho
// entre as redes, a tela avisa o erro real. Nada de "ao vivo" falso:
// o estado "transmitindo" só aparece depois da sala conectada, e
// "assistindo" só depois que o vídeo chega.
'use client';
import { useEffect, useRef, useState } from 'react';
import {
  LIMITE_ESPECTADORES_LIVE,
  SinalizacaoLive,
  codigoLiveValido,
  normalizarCodigoLive,
  servidoresIce,
  transmissaoConfigurada,
  type SinalLive,
} from '../lib/live-transmissao';

interface Props {
  // Código da live (id da live aberta no canal).
  codigo: string;
  // true = dono/admin, pode transmitir. false = assinante, assiste.
  podeTransmitir: boolean;
  nome: string;
  tituloLive?: string;
  onFalar?: (texto: string) => void;
}

type Estado =
  | 'parado'
  | 'conectando'
  | 'transmitindo'
  | 'esperando-host'
  | 'assistindo'
  | 'encerrada'
  | 'erro';

function novoIdAparelho(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

export default function LiveTransmissao({ codigo, podeTransmitir, nome, tituloLive, onFalar }: Props) {
  const codigoLimpo = normalizarCodigoLive(codigo);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sinalRef = useRef<SinalizacaoLive | null>(null);
  const paresRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const meuIdRef = useRef<string>(novoIdAparelho());
  const repeticaoRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const estadoRef = useRef<Estado>('parado');

  const [estado, setEstado] = useState<Estado>('parado');
  const [erro, setErro] = useState<string | null>(null);
  const [espectadores, setEspectadores] = useState(0);
  const [microfoneLigado, setMicrofoneLigado] = useState(true);
  const [cameraLigada, setCameraLigada] = useState(true);
  const [somLigado, setSomLigado] = useState(false);
  const [copiado, setCopiado] = useState(false);

  const mudarEstado = (e: Estado) => {
    estadoRef.current = e;
    setEstado(e);
  };

  const pararTudo = (avisar: boolean) => {
    if (repeticaoRef.current) {
      clearInterval(repeticaoRef.current);
      repeticaoRef.current = null;
    }
    if (avisar && sinalRef.current) {
      if (podeTransmitir) sinalRef.current.enviar({ tipo: 'live-encerrada', de: meuIdRef.current });
      else sinalRef.current.enviar({ tipo: 'espectador-saiu', de: meuIdRef.current });
    }
    paresRef.current.forEach((pc) => {
      try { pc.close(); } catch { /* já fechado */ }
    });
    paresRef.current.clear();
    setEspectadores(0);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    sinalRef.current?.fechar();
    sinalRef.current = null;
  };

  // Ao sair da tela ou encerrar a live no canal, a transmissão para
  // junto: câmera/microfone desligam e a sala fecha.
  useEffect(() => {
    return () => pararTudo(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const criarPar = (outroId: string): RTCPeerConnection => {
    const pc = new RTCPeerConnection({ iceServers: servidoresIce() });
    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        sinalRef.current?.enviar({
          tipo: 'candidato',
          de: meuIdRef.current,
          para: outroId,
          candidato: ev.candidate.toJSON(),
        });
      }
    };
    pc.onconnectionstatechange = () => {
      if (['failed', 'closed', 'disconnected'].includes(pc.connectionState)) {
        if (paresRef.current.get(outroId) === pc) {
          paresRef.current.delete(outroId);
          setEspectadores(paresRef.current.size);
        }
        if (!podeTransmitir && pc.connectionState === 'failed' && estadoRef.current !== 'parado') {
          setErro(
            'A conexão de vídeo com quem transmite caiu. Pode ser a rede de um dos aparelhos. Toque em Assistir para tentar de novo.',
          );
          mudarEstado('erro');
        }
      }
    };
    paresRef.current.set(outroId, pc);
    return pc;
  };

  // ---- quem transmite: um par novo para cada espectador ----
  const atenderEspectador = async (espectadorId: string) => {
    const stream = streamRef.current;
    if (!stream || paresRef.current.has(espectadorId)) return;
    if (paresRef.current.size >= LIMITE_ESPECTADORES_LIVE) {
      sinalRef.current?.enviar({ tipo: 'live-cheia', de: meuIdRef.current, para: espectadorId });
      return;
    }
    const pc = criarPar(espectadorId);
    stream.getTracks().forEach((trilha) => pc.addTrack(trilha, stream));
    // Teto de qualidade: protege a internet de quem transmite quando
    // vários assinantes assistem ao mesmo tempo.
    pc.getSenders().forEach((sender) => {
      if (sender.track?.kind !== 'video') return;
      const params = sender.getParameters();
      if (!params.encodings || params.encodings.length === 0) params.encodings = [{}];
      params.encodings[0].maxBitrate = 800_000;
      void sender.setParameters(params).catch(() => undefined);
    });
    const oferta = await pc.createOffer();
    await pc.setLocalDescription(oferta);
    sinalRef.current?.enviar({
      tipo: 'oferta',
      de: meuIdRef.current,
      para: espectadorId,
      sdp: oferta.sdp || '',
    });
    setEspectadores(paresRef.current.size);
  };

  const receberComoHost = (sinal: SinalLive) => {
    if (sinal.de === meuIdRef.current) return;
    if (sinal.tipo === 'quero-assistir') {
      void atenderEspectador(sinal.de).catch(() => undefined);
    } else if (sinal.tipo === 'resposta' && sinal.para === meuIdRef.current) {
      const pc = paresRef.current.get(sinal.de);
      if (pc && !pc.remoteDescription) {
        void pc.setRemoteDescription({ type: 'answer', sdp: sinal.sdp }).catch(() => undefined);
      }
    } else if (sinal.tipo === 'candidato' && sinal.para === meuIdRef.current) {
      const pc = paresRef.current.get(sinal.de);
      if (pc) void pc.addIceCandidate(sinal.candidato).catch(() => undefined);
    } else if (sinal.tipo === 'espectador-saiu') {
      const pc = paresRef.current.get(sinal.de);
      if (pc) {
        try { pc.close(); } catch { /* já fechado */ }
        paresRef.current.delete(sinal.de);
        setEspectadores(paresRef.current.size);
      }
    }
  };

  const transmitir = async () => {
    setErro(null);
    setCopiado(false);
    if (!codigoLiveValido(codigoLimpo)) {
      setErro('Esta live está sem código válido para transmitir.');
      mudarEstado('erro');
      return;
    }
    if (!transmissaoConfigurada()) {
      setErro(
        'A transmissão ao vivo ainda não está configurada neste ambiente (falta a configuração do Supabase no Render). A live, o chat e as reações funcionam; o vídeo ainda não sai deste aparelho.',
      );
      mudarEstado('erro');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === 'undefined') {
      setErro('Este navegador ou aparelho não suporta câmera para transmissão ao vivo.');
      mudarEstado('erro');
      return;
    }
    mudarEstado('conectando');
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 854 }, height: { ideal: 480 }, facingMode: 'user' },
        audio: true,
      });
    } catch {
      try {
        // Sem microfone permitido, transmite só o vídeo e avisa.
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        setMicrofoneLigado(false);
        setErro('Microfone não permitido: transmitindo só o vídeo, sem som.');
      } catch {
        setErro('Não consegui abrir a câmera neste aparelho. Verifique a permissão da câmera e tente de novo.');
        mudarEstado('erro');
        return;
      }
    }
    streamRef.current = stream;
    setCameraLigada(true);
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
      videoRef.current.muted = true;
      await videoRef.current.play().catch(() => undefined);
    }
    const sinal = new SinalizacaoLive(codigoLimpo);
    sinal.aoReceber = receberComoHost;
    sinal.aoCair = () => {
      if (estadoRef.current === 'transmitindo') {
        setErro('A sala da live caiu (internet?). Toque em Transmitir para reconectar.');
        mudarEstado('erro');
      }
    };
    sinalRef.current = sinal;
    try {
      await sinal.conectar();
    } catch (e) {
      pararTudo(false);
      setErro(e instanceof Error ? e.message : 'Não consegui conectar no serviço de transmissão.');
      mudarEstado('erro');
      return;
    }
    sinal.enviar({ tipo: 'host-pronto', de: meuIdRef.current, nome });
    mudarEstado('transmitindo');
    onFalar?.('Você está transmitindo ao vivo. Passe o código da live para os assinantes assistirem.');
  };

  // ---- quem assiste: pede a transmissão e recebe o vídeo ----
  const receberComoEspectador = (sinal: SinalLive) => {
    if (sinal.de === meuIdRef.current) return;
    if (sinal.tipo === 'host-pronto' && estadoRef.current === 'esperando-host') {
      sinalRef.current?.enviar({ tipo: 'quero-assistir', de: meuIdRef.current, nome });
    } else if (sinal.tipo === 'oferta' && sinal.para === meuIdRef.current) {
      void (async () => {
        let pc = paresRef.current.get(sinal.de);
        if (!pc) {
          pc = criarPar(sinal.de);
          pc.ontrack = (ev) => {
            const stream = ev.streams[0];
            if (stream && videoRef.current) {
              videoRef.current.srcObject = stream;
              videoRef.current.muted = !somLigado;
              void videoRef.current.play().catch(() => undefined);
            }
            if (repeticaoRef.current) {
              clearInterval(repeticaoRef.current);
              repeticaoRef.current = null;
            }
            mudarEstado('assistindo');
            onFalar?.('Você está assistindo a live.');
          };
        }
        await pc.setRemoteDescription({ type: 'offer', sdp: sinal.sdp });
        const resposta = await pc.createAnswer();
        await pc.setLocalDescription(resposta);
        sinalRef.current?.enviar({
          tipo: 'resposta',
          de: meuIdRef.current,
          para: sinal.de,
          sdp: resposta.sdp || '',
        });
      })().catch(() => {
        setErro('Não consegui montar a conexão de vídeo. Toque em Assistir para tentar de novo.');
        mudarEstado('erro');
      });
    } else if (sinal.tipo === 'candidato' && sinal.para === meuIdRef.current) {
      const pc = paresRef.current.get(sinal.de);
      if (pc) void pc.addIceCandidate(sinal.candidato).catch(() => undefined);
    } else if (sinal.tipo === 'live-cheia' && sinal.para === meuIdRef.current) {
      pararTudo(false);
      setErro(
        `Esta live já está com ${LIMITE_ESPECTADORES_LIVE} espectadores, que é o limite para o vídeo sair direto do aparelho de quem transmite. Tente de novo daqui a pouco.`,
      );
      mudarEstado('erro');
    } else if (sinal.tipo === 'live-encerrada') {
      pararTudo(false);
      mudarEstado('encerrada');
      onFalar?.('A live foi encerrada por quem estava transmitindo.');
    }
  };

  const assistir = async () => {
    setErro(null);
    if (!codigoLiveValido(codigoLimpo)) {
      setErro('Confira o código da live: ele tem letras e números, sem espaço.');
      mudarEstado('erro');
      return;
    }
    if (!transmissaoConfigurada()) {
      setErro(
        'A transmissão ao vivo ainda não está configurada neste ambiente (falta a configuração do Supabase no Render).',
      );
      mudarEstado('erro');
      return;
    }
    if (typeof RTCPeerConnection === 'undefined') {
      setErro('Este navegador ou aparelho não suporta vídeo ao vivo.');
      mudarEstado('erro');
      return;
    }
    mudarEstado('conectando');
    const sinal = new SinalizacaoLive(codigoLimpo);
    sinal.aoReceber = receberComoEspectador;
    sinal.aoCair = () => {
      if (estadoRef.current === 'assistindo' || estadoRef.current === 'esperando-host') {
        setErro('A sala da live caiu (internet?). Toque em Assistir para reconectar.');
        mudarEstado('erro');
      }
    };
    sinalRef.current = sinal;
    try {
      await sinal.conectar();
    } catch (e) {
      pararTudo(false);
      setErro(e instanceof Error ? e.message : 'Não consegui conectar no serviço de transmissão.');
      mudarEstado('erro');
      return;
    }
    mudarEstado('esperando-host');
    sinal.enviar({ tipo: 'quero-assistir', de: meuIdRef.current, nome });
    // Quem transmite pode entrar depois: repete o pedido até o vídeo
    // chegar (para sozinho quando o vídeo entra ou ao sair).
    repeticaoRef.current = setInterval(() => {
      if (estadoRef.current === 'esperando-host') {
        sinalRef.current?.enviar({ tipo: 'quero-assistir', de: meuIdRef.current, nome });
      }
    }, 4000);
  };

  const parar = () => {
    pararTudo(true);
    mudarEstado('parado');
    setErro(null);
    onFalar?.(podeTransmitir ? 'Transmissão parada.' : 'Você saiu da transmissão.');
  };

  const alternarMicrofone = () => {
    const trilhas = streamRef.current?.getAudioTracks() || [];
    if (trilhas.length === 0) return;
    const novo = !microfoneLigado;
    trilhas.forEach((t) => { t.enabled = novo; });
    setMicrofoneLigado(novo);
  };

  const alternarCamera = () => {
    const trilhas = streamRef.current?.getVideoTracks() || [];
    if (trilhas.length === 0) return;
    const novo = !cameraLigada;
    trilhas.forEach((t) => { t.enabled = novo; });
    setCameraLigada(novo);
  };

  const alternarSom = () => {
    const novo = !somLigado;
    setSomLigado(novo);
    if (videoRef.current && !podeTransmitir) {
      videoRef.current.muted = !novo;
      if (novo) void videoRef.current.play().catch(() => undefined);
    }
  };

  const copiarCodigo = async () => {
    try {
      await navigator.clipboard.writeText(codigoLimpo);
      setCopiado(true);
    } catch {
      setCopiado(false);
      setErro(`Não consegui copiar sozinho. O código da live é: ${codigoLimpo}`);
    }
  };

  const ativo = estado === 'transmitindo' || estado === 'assistindo' || estado === 'esperando-host';
  const statusTexto =
    estado === 'conectando'
      ? 'Conectando na sala da live…'
      : estado === 'transmitindo'
        ? `🔴 Transmitindo ao vivo — ${espectadores} espectador(es) conectado(s).`
        : estado === 'esperando-host'
          ? 'Esperando quem transmite entrar… Se a live já começou, confira se o código é o mesmo.'
          : estado === 'assistindo'
            ? '🔴 Assistindo ao vivo.'
            : estado === 'encerrada'
              ? 'A live foi encerrada por quem estava transmitindo.'
              : '';

  return (
    <section className="live-transmissao" aria-label="Transmissão de vídeo da live">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={podeTransmitir || !somLigado}
        className="live-transmissao-video"
        style={{ display: ativo || estado === 'conectando' ? 'block' : 'none' }}
        aria-label={
          podeTransmitir
            ? 'Sua câmera transmitindo ao vivo'
            : `Vídeo ao vivo${tituloLive ? ` da live ${tituloLive}` : ''}`
        }
      />
      {statusTexto && (
        <p role="status" aria-live="polite" style={{ fontWeight: 700, margin: '8px 0' }}>
          {statusTexto}
        </p>
      )}
      {erro && (
        <div className="erro" role="alert">
          {erro}
        </div>
      )}

      {podeTransmitir && estado !== 'transmitindo' && estado !== 'conectando' && (
        <div>
          <p className="card-sub">
            Toque em Transmitir para abrir sua câmera e microfone e mandar o vídeo ao vivo para os
            assinantes (até {LIMITE_ESPECTADORES_LIVE} ao mesmo tempo, direto do seu aparelho).
            Passe o código da live para quem for assistir de outro aparelho.
          </p>
          <button type="button" className="btn" style={{ minHeight: 56 }} onClick={() => void transmitir()}>
            🔴 Transmitir vídeo ao vivo
          </button>
        </div>
      )}

      {!podeTransmitir && !ativo && estado !== 'conectando' && (
        <div>
          <p className="card-sub">
            Toque em Assistir para receber o vídeo ao vivo de quem está transmitindo neste canal.
          </p>
          <button type="button" className="btn" style={{ minHeight: 56 }} onClick={() => void assistir()}>
            ▶ Assistir transmissão ao vivo
          </button>
        </div>
      )}

      {estado === 'conectando' && (
        <button type="button" className="btn secundario" onClick={parar}>
          Cancelar
        </button>
      )}

      {ativo && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '10px 0' }}>
          {podeTransmitir && estado === 'transmitindo' && (
            <>
              <button type="button" className="btn secundario" aria-pressed={!microfoneLigado} onClick={alternarMicrofone}>
                {microfoneLigado ? '🎙️ Desligar microfone' : '🎙️ Ligar microfone'}
              </button>
              <button type="button" className="btn secundario" aria-pressed={!cameraLigada} onClick={alternarCamera}>
                {cameraLigada ? '🎥 Desligar câmera' : '🎥 Ligar câmera'}
              </button>
            </>
          )}
          {!podeTransmitir && estado === 'assistindo' && (
            <button type="button" className="btn secundario" aria-pressed={somLigado} onClick={alternarSom}>
              {somLigado ? '🔊 Desligar som' : '🔊 Ativar som'}
            </button>
          )}
          <button type="button" className="btn perigo" onClick={parar}>
            {podeTransmitir ? 'Parar transmissão' : 'Sair da transmissão'}
          </button>
        </div>
      )}

      {podeTransmitir && (
        <div className="live-codigo" role="note">
          <p style={{ margin: '4px 0' }}>
            Código da live para os assinantes assistirem de outro aparelho:{' '}
            <strong style={{ fontSize: '1.15rem', letterSpacing: 1 }}>{codigoLimpo}</strong>
          </p>
          <button type="button" className="btn secundario pequeno" onClick={() => void copiarCodigo()}>
            {copiado ? 'Código copiado!' : 'Copiar código da live'}
          </button>
          <p className="card-sub" style={{ marginTop: 6 }}>
            No outro aparelho: Canais → “Assistir live com código” → digitar este código.
          </p>
        </div>
      )}
    </section>
  );
}
