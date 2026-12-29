// ParaFala — ferramenta para FALAR: a pessoa toca no botão, fala um
// comando (reconhecimento de voz, Web Speech API) e o app responde
// falando com a voz de conversa (Alex — áudio pré-gerado quando existe,
// voz do aparelho como fallback). Nunca usa a voz robótica de descrição.
// Comandos: "ir para fóruns", "ler tela", "ler post", "parar", "ajuda".
//
// A conversa abre numa TELA EXTRA por cima da página (tipo chamada),
// igual ao ParaLook (Leandro, 28/12) — o ouvido, a resposta e os
// erros moram dentro da tela extra, nunca na grade das ferramentas,
// para não desregular a indentação/layout da rede. Abrir já começa
// a ouvir (como o Look já abre a câmera). Comando que navega ou lê
// conteúdo fecha a tela extra e executa atrás; ajuda, desconhecido
// e parar ficam na tela para a pessoa tentar de novo.
import { useEffect, useRef, useState } from 'react';
import type { Acessibilidade } from '../lib/types';
import { interpretarComando, type AcaoComando } from '../lib/comandos';
import { ouvirUmaVez, reconhecimentoDisponivel } from '../lib/reconhecimento';
import { falar, pararFala } from '../lib/voz';
import TelaExtra from './TelaExtra';

interface Props {
  config: Acessibilidade;
  onComando: (acao: AcaoComando) => void;
}

export default function ParaFala({ config, onComando }: Props) {
  const [aberto, setAberto] = useState(false);
  const [ouvindo, setOuvindo] = useState(false);
  const [ouvido, setOuvido] = useState('');
  const [resposta, setResposta] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const escutaRef = useRef<{ parar: () => void } | null>(null);

  const pararEscuta = () => {
    escutaRef.current?.parar();
    escutaRef.current = null;
    setOuvindo(false);
  };

  useEffect(() => {
    return () => {
      escutaRef.current?.parar();
      escutaRef.current = null;
    };
  }, []);

  const fechar = () => {
    pararEscuta();
    setAberto(false);
  };

  const ouvir = () => {
    if (ouvindo) {
      pararEscuta();
      return;
    }
    if (!reconhecimentoDisponivel()) {
      setErro('Este navegador não suporta reconhecimento de voz. Tente no Chrome do celular ou do computador.');
      return;
    }
    setErro(null);
    setOuvido('');
    setResposta('');
    // "Ouvindo" só quando o microfone abrir de verdade (onInicio).
    const escuta = ouvirUmaVez({
      onInicio: () => setOuvindo(true),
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
        // Navegar ou ler conteúdo acontece na rede, atrás da tela
        // extra: fecha para a pessoa ver/ouvir onde chegou.
        if (acao.acao === 'ir-aba' || acao.acao === 'ler-tela' || acao.acao === 'ler-post') {
          pararEscuta();
          setAberto(false);
        }
      },
      onErro: (motivo) => {
        setOuvindo(false);
        if (motivo === 'not-allowed' || motivo === 'service-not-allowed') {
          setErro('O microfone não foi permitido. Libere o microfone do navegador para usar o ParaFala.');
        } else if (motivo === 'no-speech') {
          setErro('Não ouvi nada. Toque em Falar comando e fale perto do microfone.');
        } else if (motivo !== 'nao-suportado') {
          setErro('Não consegui ouvir. Toque em Falar comando e tente outra vez.');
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

  const abrir = () => {
    setAberto(true);
    setOuvido('');
    setResposta('');
    setErro(null);
    ouvir();
  };

  return (
    <div>
      <button
        type="button"
        className={`ferramenta-btn ${aberto ? 'ativo' : ''}`}
        onClick={aberto ? fechar : abrir}
        aria-haspopup="dialog"
        aria-expanded={aberto}
        aria-label={aberto ? 'ParaFala aberto — toque para fechar' : 'ParaFala — tocar e falar um comando'}
      >
        <span className="ferramenta-icone" aria-hidden="true">🎤</span>
        <span className="ferramenta-nome">ParaFala</span>
        <span className="ferramenta-desc">
          Toque e fale: &quot;ir para fóruns&quot;, &quot;ler tela&quot;, &quot;ler post&quot;.
        </span>
      </button>
      {aberto && (
        <TelaExtra
          titulo="🎤 ParaFala"
          rotuloDialogo="ParaFala — fale um comando para a rede"
          rotuloFechar="Fechar o ParaFala e voltar para a rede"
          onFechar={fechar}
        >
          <div className={`ferramenta-extra-palco ${ouvindo ? 'ouvindo' : ''}`} aria-live="polite">
            <span className="ferramenta-extra-icone-grande" aria-hidden="true">🎤</span>
            <p className="ferramenta-extra-status">
              {ouvindo
                ? 'Ouvindo… fale o comando agora.'
                : 'Toque em Falar comando e diga, por exemplo: "ir para fóruns", "ler tela", "ler post", "ajuda".'}
            </p>
          </div>
          <div className="tela-extra-acoes">
            <button type="button" className="btn" onClick={ouvir}>
              {ouvindo ? 'Parar de ouvir' : 'Falar comando'}
            </button>
          </div>
          {ouvido && (
            <p className="tela-extra-espaco ferramenta-extra-texto">
              Você disse: <strong>“{ouvido}”</strong>
            </p>
          )}
          {resposta && (
            <p className="tela-extra-espaco ferramenta-extra-texto ferramenta-extra-resposta">{resposta}</p>
          )}
          {erro && <div className="erro tela-extra-espaco" role="alert">{erro}</div>}
        </TelaExtra>
      )}
    </div>
  );
}
