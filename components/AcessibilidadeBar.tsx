import { useEffect, useState } from 'react';
import type { Acessibilidade } from '../lib/types';
import { descrever, pararFala, vozesAparelhoPtBr } from '../lib/voz';

interface Props {
  config: Acessibilidade;
  onChange: (c: Acessibilidade) => void;
  compacto?: boolean;
}

export default function AcessibilidadeBar({ config, onChange, compacto }: Props) {
  const [ouvindo, setOuvindo] = useState(false);
  const [, setTick] = useState(0);

  useEffect(() => {
    // As vozes do aparelho carregam de forma assíncrona.
    const atualizar = () => setTick((t) => t + 1);
    try {
      window.speechSynthesis?.addEventListener?.('voiceschanged', atualizar);
    } catch {
      /* ignora */
    }
    return () => {
      try {
        window.speechSynthesis?.removeEventListener?.('voiceschanged', atualizar);
      } catch {
        /* ignora */
      }
    };
  }, []);

  const ouvirPagina = async () => {
    const texto =
      'Você está na Rede Social ParaLelo. Use as abas no menu para navegar: ' +
      'Início, Explorar, Fóruns, Redes, Banco e Governo, Salvos e Perfil.';
    setOuvindo(true);
    await descrever(texto, config);
    setOuvindo(false);
  };

  return (
    <div className="acess-bar" role="group" aria-label="Acessibilidade rápida">
      <button type="button" className="acess-btn" onClick={ouvirPagina} aria-label="Ouvir esta página">
        {ouvindo ? 'Ouvindo…' : 'Ouvir'}
      </button>
      <button type="button" className="acess-btn" onClick={() => pararFala()} aria-label="Parar a voz">
        Parar
      </button>
      <button
        type="button"
        className="acess-btn"
        onClick={() =>
          onChange({
            ...config,
            tamanhoFonte: (Math.max(-1, config.tamanhoFonte - 1) as Acessibilidade['tamanhoFonte']),
          })
        }
        aria-label="Diminuir o tamanho da letra"
      >
        A−
      </button>
      <button
        type="button"
        className="acess-btn"
        onClick={() =>
          onChange({
            ...config,
            tamanhoFonte: (Math.min(2, config.tamanhoFonte + 1) as Acessibilidade['tamanhoFonte']),
          })
        }
        aria-label="Aumentar o tamanho da letra"
      >
        A+
      </button>
      <button
        type="button"
        className={`acess-btn ${config.altoContraste ? 'ativo' : ''}`}
        onClick={() => onChange({ ...config, altoContraste: !config.altoContraste })}
        aria-label="Alto contraste"
        aria-pressed={config.altoContraste}
      >
        Contraste
      </button>
      <button
        type="button"
        className={`acess-btn ${config.vozAtiva ? 'ativo' : ''}`}
        onClick={() => onChange({ ...config, vozAtiva: !config.vozAtiva })}
        aria-label="Voz ligada ou desligada"
        aria-pressed={config.vozAtiva}
      >
        {config.vozAtiva ? 'Voz ligada' : 'Voz desligada'}
      </button>
      <button
        type="button"
        className={`acess-btn ${config.libras ? 'ativo' : ''}`}
        onClick={() => onChange({ ...config, libras: !config.libras })}
        aria-label="Libras ligada ou desligada"
        aria-pressed={config.libras}
      >
        Libras
      </button>
      {!compacto && (
        <span style={{ color: '#fff', opacity: 0.85, fontSize: '0.85rem' }}>
          {config.vozEngine === 'kokoro'
            ? config.vozKokoro === 'pm_alex' ? 'Voz Alex' : 'Voz Dora'
            : 'Voz do aparelho'}
        </span>
      )}
    </div>
  );
}
