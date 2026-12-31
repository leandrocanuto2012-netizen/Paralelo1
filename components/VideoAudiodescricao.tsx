import { useEffect, useId, useRef, useState } from 'react';
import type { Acessibilidade, CueAudiodescricao } from '../lib/types';
import {
  formatarTempoAd,
  pansAudiodescricao,
  realinharAudioAd,
  type LadoAudiodescricao,
  type ModoAudiodescricao,
} from '../lib/audiodescricao';

interface Props {
  video: string;
  // Audiodescrição gravada no banco junto do post: trechos com tempo
  // (voz do aparelho) e/ou faixa de áudio gravada pelo autor.
  adCues?: CueAudiodescricao[];
  adAudio?: string;
  config: Acessibilidade;
  rotulo?: string;
}

// Player de vídeo com audiodescrição SIMULTÂNEA (Leandro, 2026-12-30):
// o áudio original nunca para para narrar. Modo dois fones separa de
// verdade via Web Audio (StereoPanner): vídeo num ouvido, AD no
// outro. Modo misturado junta os dois no centro. Volumes
// independentes; play/pause/busca/velocidade sincronizados.
//
// Limite honesto: a voz sintetizada do navegador (speechSynthesis)
// NÃO pode ser roteada para um ouvido específico — quem separa de
// verdade é a faixa gravada. Com cues de texto, o vídeo vai para um
// ouvido e a voz do aparelho fala junto, nos dois ouvidos; a tela
// avisa isso em vez de fingir separação.
export default function VideoAudiodescricao({ video, adCues, adAudio, config, rotulo = 'Vídeo do post' }: Props) {
  const idBase = useId().replace(/[^a-zA-Z0-9]/g, '');
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const grafoRef = useRef<{
    ctx: AudioContext;
    ganhoVideo: GainNode;
    panVideo: StereoPannerNode;
    ganhoAd: GainNode | null;
    panAd: StereoPannerNode | null;
  } | null>(null);
  const cueFaladoRef = useRef<number>(-1);

  const temAd = Boolean((adCues && adCues.length) || adAudio);
  const [adLigada, setAdLigada] = useState(false);
  const [modo, setModo] = useState<ModoAudiodescricao>('dois-fones');
  const [lado, setLado] = useState<LadoAudiodescricao>('video-esquerda');
  const [volVideo, setVolVideo] = useState(1);
  const [volAd, setVolAd] = useState(1);
  const [cueAtual, setCueAtual] = useState<string>('');
  const [webAudioOk, setWebAudioOk] = useState<boolean | null>(null);

  // Monta o grafo Web Audio uma vez (MediaElementSource é único por
  // elemento). Se o navegador não deixar, cai para volume do elemento
  // e a tela avisa que a separação por ouvido não está ativa.
  const montarGrafo = (): boolean => {
    if (grafoRef.current) {
      void grafoRef.current.ctx.resume().catch(() => undefined);
      return true;
    }
    const v = videoRef.current;
    if (!v || typeof window === 'undefined') return false;
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) { setWebAudioOk(false); return false; }
    try {
      const ctx = new Ctx();
      const fonteVideo = ctx.createMediaElementSource(v);
      const ganhoVideo = ctx.createGain();
      const panVideo = ctx.createStereoPanner();
      fonteVideo.connect(ganhoVideo).connect(panVideo).connect(ctx.destination);
      let ganhoAd: GainNode | null = null;
      let panAd: StereoPannerNode | null = null;
      if (audioRef.current) {
        const fonteAd = ctx.createMediaElementSource(audioRef.current);
        ganhoAd = ctx.createGain();
        panAd = ctx.createStereoPanner();
        fonteAd.connect(ganhoAd).connect(panAd).connect(ctx.destination);
      }
      grafoRef.current = { ctx, ganhoVideo, panVideo, ganhoAd, panAd };
      setWebAudioOk(true);
      return true;
    } catch {
      setWebAudioOk(false);
      return false;
    }
  };

  // Aplica modo/lado/volumes no grafo (ou no elemento, sem Web Audio).
  useEffect(() => {
    const pans = pansAudiodescricao(adLigada ? modo : 'misturado', lado);
    const g = grafoRef.current;
    if (g) {
      g.panVideo.pan.value = pans.video;
      g.ganhoVideo.gain.value = volVideo;
      if (g.panAd) g.panAd.pan.value = pans.ad;
      if (g.ganhoAd) g.ganhoAd.gain.value = adLigada ? volAd : 0;
    }
    if (videoRef.current && !g) videoRef.current.volume = volVideo;
    if (audioRef.current && !g) audioRef.current.volume = adLigada ? volAd : 0;
  }, [adLigada, modo, lado, volVideo, volAd, webAudioOk]);

  const pararVozCues = () => {
    cueFaladoRef.current = -1;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
  };

  const falarCue = (cue: CueAudiodescricao, velocidade: number) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const fala = new SpeechSynthesisUtterance(cue.texto);
    fala.lang = 'pt-BR';
    fala.rate = Math.min(2, Math.max(0.5, velocidade));
    fala.volume = volAd;
    const vozes = window.speechSynthesis.getVoices().filter((v) => v.lang && v.lang.toLowerCase().startsWith('pt'));
    if (vozes.length) fala.voice = vozes[0];
    window.speechSynthesis.speak(fala);
  };

  // Sincronia: o vídeo manda; a AD acompanha sem pausar o vídeo.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const a = audioRef.current;
    const sincronizarFaixa = () => {
      if (!a || !adAudio) return;
      a.playbackRate = v.playbackRate;
      const realinhar = realinharAudioAd(v.currentTime, a.currentTime);
      if (realinhar !== null) {
        try { a.currentTime = realinhar; } catch { /* faixa ainda carregando */ }
      }
    };
    const aoTocar = () => {
      if (!adLigada) return;
      montarGrafo();
      if (a && adAudio) { sincronizarFaixa(); void a.play().catch(() => undefined); }
    };
    const aoPausar = () => {
      if (a) a.pause();
      pararVozCues();
    };
    const aoBuscar = () => {
      pararVozCues();
      setCueAtual('');
      if (a && adAudio) {
        try { a.currentTime = v.currentTime; } catch { /* idem */ }
        if (adLigada && !v.paused) void a.play().catch(() => undefined);
      }
    };
    const aoMudarVelocidade = () => { if (a) a.playbackRate = v.playbackRate; };
    const aoPassarTempo = () => {
      if (!adLigada) return;
      if (a && adAudio && !v.paused) {
        if (a.paused) void a.play().catch(() => undefined);
        sincronizarFaixa();
      }
      if (adCues && adCues.length && !adAudio && !v.paused) {
        // Fala cada trecho quando o relógio do vídeo chega nele; o
        // vídeo continua tocando durante a fala.
        let indice = -1;
        for (let i = 0; i < adCues.length; i++) {
          if (adCues[i].inicio <= v.currentTime) indice = i;
          else break;
        }
        if (indice >= 0 && indice !== cueFaladoRef.current) {
          const cue = adCues[indice];
          // Só fala se chegou agora (não despeja trecho antigo ao
          // ligar a AD no meio do vídeo).
          if (v.currentTime - cue.inicio < 1.5) {
            cueFaladoRef.current = indice;
            setCueAtual(cue.texto);
            falarCue(cue, v.playbackRate);
          } else {
            cueFaladoRef.current = indice;
            setCueAtual(cue.texto);
          }
        }
      } else if (adCues && adCues.length && adAudio) {
        let texto = '';
        for (const c of adCues) {
          if (c.inicio <= v.currentTime) texto = c.texto;
          else break;
        }
        setCueAtual((atual) => (atual === texto ? atual : texto));
      }
    };
    const aoTerminar = () => { if (a) a.pause(); pararVozCues(); };
    v.addEventListener('play', aoTocar);
    v.addEventListener('pause', aoPausar);
    v.addEventListener('seeking', aoBuscar);
    v.addEventListener('ratechange', aoMudarVelocidade);
    v.addEventListener('timeupdate', aoPassarTempo);
    v.addEventListener('ended', aoTerminar);
    return () => {
      v.removeEventListener('play', aoTocar);
      v.removeEventListener('pause', aoPausar);
      v.removeEventListener('seeking', aoBuscar);
      v.removeEventListener('ratechange', aoMudarVelocidade);
      v.removeEventListener('timeupdate', aoPassarTempo);
      v.removeEventListener('ended', aoTerminar);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adLigada, adAudio, adCues, volAd]);

  useEffect(() => () => {
    pararVozCues();
    const g = grafoRef.current;
    if (g) void g.ctx.close().catch(() => undefined);
    grafoRef.current = null;
  }, []);

  const alternarAd = () => {
    const ligar = !adLigada;
    setAdLigada(ligar);
    const v = videoRef.current;
    const a = audioRef.current;
    if (ligar) {
      montarGrafo();
      if (a && adAudio && v && !v.paused) {
        try { a.currentTime = v.currentTime; } catch { /* idem */ }
        a.playbackRate = v.playbackRate;
        void a.play().catch(() => undefined);
      }
    } else {
      if (a) a.pause();
      pararVozCues();
      setCueAtual('');
    }
  };

  void config;
  return (
    <figure className="post-foto">
      <video ref={videoRef} src={video} controls playsInline crossOrigin="anonymous"
        style={{ maxWidth: '100%', borderRadius: 12 }} aria-label={rotulo} />
      {adAudio && <audio ref={audioRef} src={adAudio} preload="auto" crossOrigin="anonymous" aria-hidden="true" />}
      {!temAd && <figcaption>Este vídeo ainda não tem audiodescrição.</figcaption>}
      {temAd && (
        <div className="ad-controles" role="group" aria-label="Audiodescrição do vídeo">
          <button type="button" className="acao-btn" onClick={alternarAd} aria-pressed={adLigada}>
            {adLigada ? 'Desligar audiodescrição' : 'Ligar audiodescrição'}
          </button>
          <p className="ajuda" style={{ marginTop: 6 }}>
            A audiodescrição toca junto, sem parar o som do vídeo.
            {adAudio
              ? ' Faixa gravada: no modo dois fones, vídeo num ouvido e audiodescrição no outro.'
              : ' Descrição em texto lida pela voz do aparelho: ela fala junto com o vídeo, mas a voz do aparelho não pode ir para um ouvido só — quem separa de verdade nos dois fones é a faixa gravada.'}
            {webAudioOk === false && ' Neste navegador a separação por ouvido não está disponível; os dois áudios tocam misturados.'}
          </p>
          <fieldset style={{ border: 0, padding: 0, margin: '8px 0' }}>
            <legend>Como ouvir</legend>
            <label style={{ display: 'block', marginTop: 4 }}>
              <input type="radio" name={`ad-modo-${idBase}`} checked={modo === 'dois-fones'}
                onChange={() => setModo('dois-fones')} />{' '}
              Dois fones — vídeo num ouvido, audiodescrição no outro
            </label>
            <label style={{ display: 'block', marginTop: 4 }}>
              <input type="radio" name={`ad-modo-${idBase}`} checked={modo === 'misturado'}
                onChange={() => setModo('misturado')} />{' '}
              Misturado — os dois juntos (um fone ou alto-falante)
            </label>
          </fieldset>
          <fieldset style={{ border: 0, padding: 0, margin: '8px 0' }} disabled={modo === 'misturado'}>
            <legend>Lado de cada áudio</legend>
            <label style={{ display: 'block', marginTop: 4 }}>
              <input type="radio" name={`ad-lado-${idBase}`} checked={lado === 'video-esquerda'}
                onChange={() => setLado('video-esquerda')} />{' '}
              Vídeo no ouvido esquerdo, audiodescrição no direito
            </label>
            <label style={{ display: 'block', marginTop: 4 }}>
              <input type="radio" name={`ad-lado-${idBase}`} checked={lado === 'video-direita'}
                onChange={() => setLado('video-direita')} />{' '}
              Vídeo no ouvido direito, audiodescrição no esquerdo
            </label>
          </fieldset>
          <div className="campo">
            <label htmlFor={`ad-vol-video-${idBase}`}>Volume do vídeo</label>
            <input id={`ad-vol-video-${idBase}`} type="range" min={0} max={100} value={Math.round(volVideo * 100)}
              onChange={(e) => setVolVideo(Number(e.target.value) / 100)} />
          </div>
          <div className="campo">
            <label htmlFor={`ad-vol-ad-${idBase}`}>Volume da audiodescrição</label>
            <input id={`ad-vol-ad-${idBase}`} type="range" min={0} max={100} value={Math.round(volAd * 100)}
              onChange={(e) => setVolAd(Number(e.target.value) / 100)} />
          </div>
          <p aria-live="polite" style={{ minHeight: 20 }}>
            {adLigada && cueAtual ? `Audiodescrição: ${cueAtual}` : ''}
          </p>
          {adCues && adCues.length > 0 && (
            <details>
              <summary>Texto da audiodescrição com tempos</summary>
              <ol>
                {adCues.map((c, i) => (
                  <li key={i}>{formatarTempoAd(c.inicio)} — {c.texto}</li>
                ))}
              </ol>
            </details>
          )}
        </div>
      )}
    </figure>
  );
}
