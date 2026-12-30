// ParaLook — descreve UMA PESSOA QUE ESTÁ NA FRENTE da pessoa: abre a
// câmera, captura a foto e manda para /api/descrever.
// A caixa de vídeo abre numa TELA EXTRA por cima da página (tipo
// chamada), via portal no body — nunca dentro da grade das
// ferramentas, para não desregular a indentação/layout da rede.
// HONESTO: sem a chave da Meta AI, a descrição automática não funciona —
// o botão existe e funciona mesmo assim: mostra o aviso e permite
// escrever a descrição à mão (a descrição guardada é lida pela voz
// robótica de descrição).
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Acessibilidade } from '../lib/types';
import { descrever } from '../lib/voz';

interface Props {
  config: Acessibilidade;
}

export default function ParaLook({ config }: Props) {
  const [aberto, setAberto] = useState(false);
  const [cameraErro, setCameraErro] = useState<string | null>(null);
  const [foto, setFoto] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erroApi, setErroApi] = useState<string | null>(null);
  const [descricaoManual, setDescricaoManual] = useState('');
  const [descricaoGuardada, setDescricaoGuardada] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const inputArquivoRef = useRef<HTMLInputElement>(null);
  const fecharRef = useRef<HTMLButtonElement>(null);
  const geracaoCameraRef = useRef(0);

  const pararCamera = () => {
    try {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    } catch {
      /* ignora */
    }
    streamRef.current = null;
  };

  useEffect(() => {
    return () => pararCamera();
  }, []);

  // Tela extra aberta: trava a rolagem da página de trás, Esc fecha,
  // foco vai para o botão Fechar e o vídeo recebe a câmera mesmo se
  // ela abrir antes da tela montar.
  useEffect(() => {
    if (!aberto) return;
    const rolagemAntes = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    fecharRef.current?.focus();
    if (streamRef.current && videoRef.current && !videoRef.current.srcObject) {
      videoRef.current.srcObject = streamRef.current;
      void videoRef.current.play().catch(() => undefined);
    }
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') fechar();
    };
    document.addEventListener('keydown', aoTeclar);
    return () => {
      document.body.style.overflow = rolagemAntes;
      document.removeEventListener('keydown', aoTeclar);
    };
    // fechar é estável o bastante para este efeito
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto]);

  const abrirCamera = async () => {
    setCameraErro(null);
    const geracao = geracaoCameraRef.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      // Fechou enquanto a câmera abria: desliga na hora, não fica ligada.
      if (geracao !== geracaoCameraRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
    } catch {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        if (geracao !== geracaoCameraRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
      } catch {
        setCameraErro('Não consegui abrir a câmera. Libere a câmera do navegador ou escolha uma foto do aparelho.');
      }
    }
  };

  const abrir = () => {
    setAberto(true);
    setFoto(null);
    setErroApi(null);
    setDescricaoGuardada(null);
    void abrirCamera();
  };

  const fechar = () => {
    geracaoCameraRef.current += 1;
    pararCamera();
    if (videoRef.current) videoRef.current.srcObject = null;
    setAberto(false);
  };

  const capturar = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) {
      setCameraErro('A câmera ainda não está pronta. Espere um pouco e toque de novo.');
      return;
    }
    const canvas = document.createElement('canvas');
    const largura = Math.min(video.videoWidth, 800);
    canvas.width = largura;
    canvas.height = Math.round((video.videoHeight * largura) / video.videoWidth);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
    setFoto(dataUrl);
    void descreverFoto(dataUrl);
  };

  const escolherArquivo = (arquivo: File | undefined) => {
    if (!arquivo) return;
    const leitor = new FileReader();
    leitor.onload = () => {
      const dataUrl = String(leitor.result);
      setFoto(dataUrl);
      void descreverFoto(dataUrl);
    };
    leitor.readAsDataURL(arquivo);
  };

  const descreverFoto = async (dataUrl: string) => {
    setCarregando(true);
    setErroApi(null);
    try {
      const resp = await fetch('/api/descrever', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imagem: dataUrl }),
      });
      const dados = (await resp.json().catch(() => null)) as { ok?: boolean; erro?: string; descricao?: string } | null;
      if (resp.ok && dados?.descricao) {
        setDescricaoGuardada(dados.descricao);
        await descrever(dados.descricao, config);
      } else {
        setErroApi(
          dados?.erro ||
            'A descrição automática ainda não está disponível agora. Escreva a descrição da foto à mão — ela é obrigatória para acessibilidade.',
        );
      }
    } catch {
      setErroApi('Não consegui falar com o serviço de descrição. Escreva a descrição à mão.');
    } finally {
      setCarregando(false);
    }
  };

  const guardarDescricaoManual = async () => {
    if (descricaoManual.trim().length < 3) {
      setErroApi('Escreva uma descrição com pelo menos 3 letras.');
      return;
    }
    setDescricaoGuardada(descricaoManual.trim());
    setErroApi(null);
    await descrever(descricaoManual.trim(), config);
  };

  return (
    <div>
      <button
        type="button"
        className={`ferramenta-btn ${aberto ? 'ativo' : ''}`}
        onClick={aberto ? fechar : abrir}
        aria-haspopup="dialog"
        aria-expanded={aberto}
        aria-label={aberto ? 'ParaLook aberto — toque para fechar' : 'ParaLook — descrever quem está na sua frente'}
      >
        <span className="ferramenta-icone" aria-hidden="true">📷</span>
        <span className="ferramenta-nome">ParaLook</span>
        <span className="ferramenta-desc">Descreve a pessoa que está na sua frente, pela câmera.</span>
      </button>
      {aberto &&
        createPortal(
          <div className="paralook-overlay" onClick={fechar}>
            <div
              className="paralook-tela"
              role="dialog"
              aria-modal="true"
              aria-label="ParaLook — câmera para descrever quem está na sua frente"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="paralook-topo">
                <span className="paralook-titulo">📷 ParaLook</span>
                <button
                  type="button"
                  ref={fecharRef}
                  className="paralook-fechar"
                  onClick={fechar}
                  aria-label="Fechar o ParaLook e voltar para a rede"
                >
                  Fechar ✕
                </button>
              </div>
              <div className="paralook-corpo">
                <video ref={videoRef} playsInline muted className="paralook-video" />
                {cameraErro && <div className="erro paralook-espaco" role="alert">{cameraErro}</div>}
                <div className="paralook-acoes">
                  <button type="button" className="btn" onClick={capturar}>Capturar foto</button>
                  <button type="button" className="btn secundario" onClick={() => inputArquivoRef.current?.click()}>
                    Escolher uma foto
                  </button>
                  <input
                    ref={inputArquivoRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    style={{ display: 'none' }}
                    onChange={(e) => escolherArquivo(e.target.files?.[0])}
                  />
                </div>
                {foto && (
                  <div className="paralook-espaco">
                    <img src={foto} alt="Foto capturada para descrição" className="paralook-foto" />
                  </div>
                )}
                {carregando && <p className="paralook-espaco">Descrevendo a foto…</p>}
                {erroApi && (
                  <div className="aviso paralook-espaco">
                    {erroApi}
                    <div className="campo paralook-espaco">
                      <label htmlFor="paralook-desc">Descrição à mão</label>
                      <textarea
                        id="paralook-desc"
                        value={descricaoManual}
                        onChange={(e) => setDescricaoManual(e.target.value)}
                        placeholder="Ex.: Uma pessoa sorrindo, de camisa verde, na frente de uma porta."
                      />
                    </div>
                    <button type="button" className="btn" onClick={() => void guardarDescricaoManual()}>
                      Guardar descrição
                    </button>
                  </div>
                )}
                {descricaoGuardada && (
                  <div className="sucesso paralook-espaco">
                    Descrição: {descricaoGuardada}
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
