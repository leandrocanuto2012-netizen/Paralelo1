import { useEffect, useRef, useState } from 'react';
import type { Acessibilidade, ModoAcesso } from '../lib/types';
import { textoBoasVindas } from '../lib/voz';
import { ativarLibras } from '../lib/libras';
import { iniciarEscuta, reconhecimentoDisponivel } from '../lib/reconhecimento';
import { useAnuncioAutomatico } from './useAnuncio';

interface Props {
  config: Acessibilidade;
  onEscolher: (modo: ModoAcesso | null) => void;
}

const MODOS: {
  id: ModoAcesso;
  titulo: string;
  descricao: string;
  icone: React.ReactNode;
}[] = [
  {
    id: 'voz',
    titulo: 'Falar',
    descricao: 'Fale com o app: ele ouve você e responde falando.',
    icone: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="9" y="2" width="6" height="12" rx="3" />
        <path d="M5 10a7 7 0 0 0 14 0M12 19v3" />
      </svg>
    ),
  },
  {
    id: 'libras',
    titulo: 'Libras',
    descricao: 'O app sinaliza tudo em Libras na tela.',
    icone: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M8 11V5.5a1.5 1.5 0 0 1 3 0V11m0-4.5v-1a1.5 1.5 0 0 1 3 0V11m0-3.5a1.5 1.5 0 0 1 3 0V12m0-2.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1.8a6 6 0 0 1-4.9-2.5L4 14.6a1.6 1.6 0 0 1 2.5-2L8 14" />
      </svg>
    ),
  },
  {
    id: 'clique',
    titulo: 'Clique / Toque',
    descricao: 'Botões grandes e navegação só visual, no seu ritmo.',
    icone: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9 11.5V5.5a1.5 1.5 0 0 1 3 0v5m0-2.5a1.5 1.5 0 0 1 3 0V12m0-2a1.5 1.5 0 0 1 3 0v4a6 6 0 0 1-6 6h-1.5a6 6 0 0 1-4.7-2.3L4.6 15a1.6 1.6 0 0 1 2.4-2.1L9 14.5" />
      </svg>
    ),
  },
  {
    id: 'audiodescricao',
    titulo: 'Ouvir descrição',
    descricao: 'O app descreve cada tela em voz alta, com detalhes.',
    icone: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M11 5 6 9H3v6h3l5 4V5zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
      </svg>
    ),
  },
];

export default function BoasVindas({ config, onEscolher }: Props) {
  const [ouvindo, setOuvindo] = useState(false);
  const [micErro, setMicErro] = useState<string | null>(null);
  const [ouvido, setOuvido] = useState('');
  const [escolhido, setEscolhido] = useState<ModoAcesso | null>(null);
  const escutaRef = useRef<{ parar: () => void } | null>(null);
  const jaEscolheu = useRef(false);

  // Anúncio automático: voz + Libras ao abrir a tela.
  useAnuncioAutomatico(textoBoasVindas(), config, true);

  useEffect(() => {
    if (config.libras) void ativarLibras();
    return () => {
      escutaRef.current?.parar();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Microfone SÓ depois de a pessoa tocar e consentir — nada de pedir
  // microfone na abertura, antes de qualquer consentimento.
  const [micPedido, setMicPedido] = useState(false);
  const pedirMicrofone = () => {
    if (micPedido) return;
    setMicPedido(true);
    if (!reconhecimentoDisponivel()) {
      setMicErro('O microfone não funciona neste navegador — toque num cartão abaixo.');
      return;
    }
    const escuta = iniciarEscuta({
      onInicio: () => setOuvindo(true),
      onModo: (modo, texto) => {
        setOuvido(texto);
        escolher(modo);
      },
      onTexto: (texto) => setOuvido(texto),
      onErro: (motivo) => {
        setOuvindo(false);
        if (motivo === 'nao-suportado') setMicErro('O microfone não funciona neste navegador — toque num cartão abaixo.');
        else if (motivo !== 'not-allowed') setMicErro('Não consegui ouvir. Toque num cartão abaixo.');
        else setMicErro('O microfone está bloqueado — toque num cartão abaixo.');
      },
    });
    escutaRef.current = escuta;
    if (!escuta) setOuvindo(false);
  };

  const escolher = (modo: ModoAcesso | null) => {
    if (jaEscolheu.current) return;
    jaEscolheu.current = true;
    escutaRef.current?.parar();
    setOuvindo(false);
    setEscolhido(modo);
    // Pequena pausa para a pessoa ver a escolha antes de avançar.
    setTimeout(() => onEscolher(modo), 600);
  };

  return (
    <div className="tela-centro">
      <div className="tela-card larga boas-vindas">
        <div className="tela-logo">
          <img className="tela-logo-img" src="/logo-paralelo.svg" alt="Universo ParaLelo — inclusão, mobilidade e acessibilidade" width={1200} height={386} />
          <h1 className="tela-titulo">Bem-vindo ao Mundo ParaLelo</h1>
          <p className="saudacao">
            {textoBoasVindas()}
          </p>
        </div>

        <div className="modos-grid" role="group" aria-label="Como você quer interagir?">
          {MODOS.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`modo-card ${escolhido === m.id ? 'selecionado' : ''}`}
              onClick={() => escolher(m.id)}
              aria-pressed={escolhido === m.id}
            >
              <span className="modo-icone" aria-hidden="true">{m.icone}</span>
              <h3>{m.titulo}</h3>
              <p>{m.descricao}</p>
            </button>
          ))}
        </div>

        {!micPedido && (
          <button type="button" className="btn secundario" onClick={pedirMicrofone}>
            🎤 Falar minha escolha (usa o microfone)
          </button>
        )}
        <p className={`mic-status ${ouvindo ? 'ouvindo' : ''}`}>
          {ouvindo
            ? 'Estou ouvindo… diga “voz”, “libras”, “clique” ou “ouvir descrição”.'
            : micErro || (micPedido ? 'Pedindo permissão do microfone… ou toque num cartão acima.' : 'Toque num cartão acima, ou use o microfone se quiser falar.')}
        </p>
        {ouvido && <p style={{ color: 'var(--muted)' }}>Você disse: “{ouvido}”</p>}
        {escolhido && (
          <p style={{ marginTop: 14, fontWeight: 700, color: 'var(--verde-escuro)' }}>
            Modo {MODOS.find((m) => m.id === escolhido)?.titulo} escolhido! Preparando o app para você…
          </p>
        )}

        <button type="button" className="btn secundario" style={{ marginTop: 20 }} onClick={() => escolher(null)}>
          Pular esta etapa
        </button>
        <p style={{ color: 'var(--muted)', fontSize: '0.9rem', marginTop: 14 }}>
          Você pode trocar o modo depois em Perfil → Acessibilidade. O app guarda a sua preferência.
        </p>
      </div>
    </div>
  );
}
