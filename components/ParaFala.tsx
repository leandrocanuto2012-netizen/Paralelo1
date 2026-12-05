// ParaFala — ferramenta para FALAR: a pessoa toca no botão, fala um
// comando (reconhecimento de voz, Web Speech API) e o app responde
// falando com a voz de conversa (Alex — áudio pré-gerado quando existe,
// voz do aparelho como fallback). Nunca usa a voz robótica de descrição.
// Comandos: "ir para fóruns", "ler tela", "ler post", "parar", "ajuda".
import { useRef, useState } from 'react';
import type { Acessibilidade } from '../lib/types';
import { interpretarComando, type AcaoComando } from '../lib/comandos';
import { ouvirUmaVez, reconhecimentoDisponivel } from '../lib/reconhecimento';
import { falar, pararFala } from '../lib/voz';

interface Props {
  config: Acessibilidade;
  onComando: (acao: AcaoComando) => void;
}

export default function ParaFala({ config, onComando }: Props) {
  const [ouvindo, setOuvindo] = useState(false);
  const [ouvido, setOuvido] = useState('');
  const [resposta, setResposta] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const escutaRef = useRef<{ parar: () => void } | null>(null);

  const parar = () => {
    escutaRef.current?.parar();
    escutaRef.current = null;
    setOuvindo(false);
  };

  const iniciar = () => {
    if (ouvindo) {
      parar();
      return;
    }
    if (!reconhecimentoDisponivel()) {
      setErro('Este navegador não suporta reconhecimento de voz. Tente no Chrome do celular ou do computador.');
      return;
    }
    setErro(null);
    setOuvido('');
    setResposta('');
    setOuvindo(true);
    const escuta = ouvirUmaVez({
      onTexto: (texto) => {
        setOuvido(texto);
        const acao = interpretarComando(texto);
        setResposta(acao.resposta);
        if (acao.acao === 'parar') {
          pararFala();
        } else {
          void falar(acao.resposta, config);
        }
        onComando(acao);
      },
      onErro: (motivo) => {
        setOuvindo(false);
        if (motivo === 'not-allowed' || motivo === 'service-not-allowed') {
          setErro('O microfone não foi permitido. Libere o microfone do navegador para usar o ParaFala.');
        } else if (motivo === 'no-speech') {
          setErro('Não ouvi nada. Toque de novo e fale perto do microfone.');
        } else if (motivo !== 'nao-suportado') {
          setErro('Não consegui ouvir. Toque de novo e tente outra vez.');
        }
      },
      onFim: () => setOuvindo(false),
    });
    if (!escuta) {
      setOuvindo(false);
      setErro('Não consegui ligar o microfone neste navegador.');
      return;
    }
    escutaRef.current = escuta;
  };

  return (
    <div>
      <button
        type="button"
        className={`ferramenta-btn ${ouvindo ? 'ativo' : ''}`}
        onClick={iniciar}
        aria-label={ouvindo ? 'ParaFala ouvindo — toque para parar' : 'ParaFala — tocar e falar um comando'}
      >
        <span className="ferramenta-icone" aria-hidden="true">🎤</span>
        <span className="ferramenta-nome">ParaFala</span>
        <span className="ferramenta-desc">
          {ouvindo ? 'Ouvindo… fale o comando, ou toque para parar.' : 'Toque e fale: "ir para fóruns", "ler tela", "ler post".'}
        </span>
      </button>
      {ouvido && (
        <p style={{ marginTop: 8, fontSize: '0.95rem' }}>
          Você disse: <strong>“{ouvido}”</strong>
        </p>
      )}
      {resposta && (
        <p style={{ marginTop: 4, fontSize: '0.95rem', color: 'var(--verde-escuro)' }}>{resposta}</p>
      )}
      {erro && <div className="erro" role="alert" style={{ marginTop: 8 }}>{erro}</div>}
    </div>
  );
}
