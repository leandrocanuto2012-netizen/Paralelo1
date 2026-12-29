// ParaVivo — gravar vídeo instantâneo de até 30 segundos.
// Abre a câmera do aparelho, mostra a contagem na tela, para sozinho
// aos 30 segundos, mostra a prévia e publica. O vídeo fica guardado
// local no aparelho. Sem câmera, avisa honestamente em vez de fingir.
'use client';
import { useEffect, useRef, useState } from 'react';
import {
  LIMITE_PARAVIVO_SEGUNDOS,
  MENSAGEM_SEM_CAMERA,
  devePararGravacao,
  segundosRestantes,
} from '../lib/paravivo';

interface Props {
  // 'momento' = o botão publica em Momentos. 'post' = o botão devolve
  // o vídeo para o formulário do post (a pessoa publica como post).
  modo: 'momento' | 'post';
  // Devolve erro (string) quando NÃO gravou — aí nada é dado como publicado.
  aoGravar: (videoDataUrl: string, duracaoSegundos: number) => string | null | void;
  onFalar?: (texto: string) => void;
}

export default function ParaVivo({ modo, aoGravar, onFalar }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const gravadorRef = useRef<MediaRecorder | null>(null);
  const partesRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const inicioRef = useRef<number>(0);
  const [estado, setEstado] = useState<'parado' | 'gravando' | 'previa'>('parado');
  const [decorridos, setDecorridos] = useState(0);
  const [previa, setPrevia] = useState<string | null>(null);
  const [duracaoPrevia, setDuracaoPrevia] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  const [publicado, setPublicado] = useState(false);

  function pararCamera() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }

  useEffect(() => pararCamera, []);

  // Prévia DURANTE a gravação: o <video> só nasce quando o estado vira
  // 'gravando', então a câmera é ligada nele aqui (antes o stream era
  // atribuído a um elemento que ainda não existia = tela preta).
  useEffect(() => {
    if (estado === 'gravando' && streamRef.current && videoRef.current) {
      videoRef.current.srcObject = streamRef.current;
      void videoRef.current.play().catch(() => undefined);
    }
  }, [estado]);

  async function comecar() {
    setErro(null);
    setPublicado(false);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErro(MENSAGEM_SEM_CAMERA);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
      const gravador = new MediaRecorder(stream, { videoBitsPerSecond: 250_000 });
      partesRef.current = [];
      gravador.ondataavailable = (e) => {
        if (e.data.size > 0) partesRef.current.push(e.data);
      };
      gravador.onstop = () => {
        const blob = new Blob(partesRef.current, { type: gravador.mimeType || 'video/webm' });
        const leitor = new FileReader();
        leitor.onloadend = () => {
          const url = String(leitor.result || '');
          setPrevia(url);
          setDuracaoPrevia(Math.max(1, Math.round((Date.now() - inicioRef.current) / 1000)));
          setEstado('previa');
        };
        leitor.readAsDataURL(blob);
        pararCamera();
      };
      gravadorRef.current = gravador;
      inicioRef.current = Date.now();
      gravador.start(250);
      setDecorridos(0);
      setEstado('gravando');
      onFalar?.('Gravando. Você tem 30 segundos.');
      timerRef.current = setInterval(() => {
        const s = Math.floor((Date.now() - inicioRef.current) / 1000);
        setDecorridos(s);
        if (devePararGravacao(s)) parar();
      }, 250);
    } catch {
      setErro(MENSAGEM_SEM_CAMERA);
    }
  }

  function parar() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (gravadorRef.current && gravadorRef.current.state !== 'inactive') {
      gravadorRef.current.stop();
    }
  }

  function descartar() {
    setPrevia(null);
    setEstado('parado');
    setDecorridos(0);
  }

  function confirmar() {
    if (!previa) return;
    const erroGravacao = aoGravar(previa, duracaoPrevia);
    if (typeof erroGravacao === 'string' && erroGravacao) {
      // Não gravou: mantém a prévia e diz o erro — nada de "publicado".
      setErro(erroGravacao);
      return;
    }
    setErro(null);
    setPublicado(true);
    setPrevia(null);
    setEstado('parado');
    setDecorridos(0);
  }

  const restantes = segundosRestantes(decorridos);
  return (
    <section className="paravivo" aria-label="ParaVivo — gravar vídeo instantâneo">
      <h3>🎬 ParaVivo</h3>
      <p>{`Vídeo instantâneo de até ${LIMITE_PARAVIVO_SEGUNDOS} segundos. O vídeo fica guardado no seu aparelho.`}</p>
      {estado === 'gravando' && (
        <div className="paravivo-gravando">
          <video ref={videoRef} muted playsInline className="paravivo-video" />
          <p className="paravivo-contagem" role="timer">
            ● Gravando — faltam {restantes}s
          </p>
          <button type="button" className="botao" onClick={parar}>Parar</button>
        </div>
      )}
      {estado === 'parado' && (
        <div>
          <button type="button" className="botao" onClick={comecar}>▶ Gravar vídeo (até 30s)</button>
          {publicado && (
            <p role="status">
              {modo === 'momento' ? 'Vídeo guardado em Momentos neste aparelho.' : 'Vídeo pronto para o post!'}
            </p>
          )}
        </div>
      )}
      {estado === 'previa' && previa && (
        <div className="paravivo-previa">
          <video src={previa} controls playsInline className="paravivo-video" />
          <p>Prévia — {duracaoPrevia}s</p>
          <button type="button" className="botao" onClick={confirmar}>
            {modo === 'momento' ? 'Publicar em Momentos' : 'Usar este vídeo no post'}
          </button>
          <button type="button" className="botao botao-secundario" onClick={descartar}>Gravar de novo</button>
        </div>
      )}
      {erro && <p className="paravivo-erro" role="alert">{erro}</p>}
    </section>
  );
}
