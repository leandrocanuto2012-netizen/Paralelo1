// ParaTela — descreve A TELA: um botão que lê em voz alta (voz ROBÓTICA
// de descrição, descrever()) os elementos da tela atual — título, botões
// e conteúdos principais. O texto lido aparece na tela, para a pessoa
// acompanhar.
//
// A leitura abre numa TELA EXTRA por cima da página (tipo chamada),
// igual ao ParaLook (Leandro, 28/12) — o texto descrito mora dentro
// da tela extra, nunca na grade das ferramentas, para não
// desregular a indentação/layout da rede. Abrir já começa a ler
// (como o Look já abre a câmera); dá para ler de novo, parar a
// leitura e fechar sem mexer na rede atrás.
import { useState } from 'react';
import type { Acessibilidade } from '../lib/types';
import { descrever, pararFala } from '../lib/voz';
import TelaExtra from './TelaExtra';

interface Props {
  config: Acessibilidade;
  texto: string;
}

export default function ParaTela({ config, texto }: Props) {
  const [aberto, setAberto] = useState(false);
  const [lendo, setLendo] = useState(false);

  const ler = async () => {
    setLendo(true);
    try {
      await descrever(texto, config);
    } finally {
      setLendo(false);
    }
  };

  const abrir = () => {
    setAberto(true);
    void ler();
  };

  const fechar = () => {
    pararFala();
    setLendo(false);
    setAberto(false);
  };

  const pararLeitura = () => {
    pararFala();
    setLendo(false);
  };

  return (
    <div>
      <button
        type="button"
        className={`ferramenta-btn ${aberto ? 'ativo' : ''}`}
        onClick={aberto ? fechar : abrir}
        aria-haspopup="dialog"
        aria-expanded={aberto}
        aria-label={aberto ? 'ParaTela aberto — toque para fechar' : 'ParaTela — descrever a tela atual em voz alta'}
      >
        <span className="ferramenta-icone" aria-hidden="true">🖥️</span>
        <span className="ferramenta-nome">ParaTela</span>
        <span className="ferramenta-desc">Lê em voz alta o que tem nesta tela: título, botões e conteúdos.</span>
      </button>
      {aberto && (
        <TelaExtra
          titulo="🖥️ ParaTela"
          rotuloDialogo="ParaTela — descrição da tela atual em voz alta"
          rotuloFechar="Fechar o ParaTela e voltar para a rede"
          onFechar={fechar}
        >
          <div className={`ferramenta-extra-palco ${lendo ? 'ouvindo' : ''}`} aria-live="polite">
            <span className="ferramenta-extra-icone-grande" aria-hidden="true">🖥️</span>
            <p className="ferramenta-extra-status">
              {lendo ? 'Lendo a descrição da tela…' : 'Descrição da tela pronta. Toque em Ler de novo para ouvir outra vez.'}
            </p>
          </div>
          <p className="tela-extra-espaco ferramenta-extra-texto">{texto}</p>
          <div className="tela-extra-acoes">
            <button type="button" className="btn" onClick={() => void ler()}>
              Ler de novo
            </button>
            <button type="button" className="btn secundario" onClick={pararLeitura}>
              Parar leitura
            </button>
          </div>
        </TelaExtra>
      )}
    </div>
  );
}
