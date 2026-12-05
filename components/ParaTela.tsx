// ParaTela — descreve A TELA: um botão que lê em voz alta (voz ROBÓTICA
// de descrição, descrever()) os elementos da tela atual — título, botões
// e conteúdos principais. O texto lido aparece na tela, para a pessoa
// acompanhar.
import { useState } from 'react';
import type { Acessibilidade } from '../lib/types';
import { descrever } from '../lib/voz';

interface Props {
  config: Acessibilidade;
  texto: string;
}

export default function ParaTela({ config, texto }: Props) {
  const [lido, setLido] = useState(false);

  const ler = async () => {
    setLido(true);
    await descrever(texto, config);
  };

  return (
    <div>
      <button
        type="button"
        className="ferramenta-btn"
        onClick={() => void ler()}
        aria-label="ParaTela — descrever a tela atual em voz alta"
      >
        <span className="ferramenta-icone" aria-hidden="true">🖥️</span>
        <span className="ferramenta-nome">ParaTela</span>
        <span className="ferramenta-desc">Lê em voz alta o que tem nesta tela: título, botões e conteúdos.</span>
      </button>
      {lido && (
        <p style={{ marginTop: 8, fontSize: '0.95rem', color: 'var(--muted)' }}>{texto}</p>
      )}
    </div>
  );
}
