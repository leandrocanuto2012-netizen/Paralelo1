// Três ferramentas de acessibilidade flutuantes: ParaFala (falar),
// ParaLook (descrever quem está na frente) e ParaTela (descrever a tela).
// O painel acompanha a rolagem logo abaixo do cabeçalho e pode ser
// ocultado; fica só um botão pequeno para mostrar de novo. A escolha
// fica guardada no aparelho.
import { useEffect, useState } from 'react';
import type { Acessibilidade } from '../lib/types';
import type { AcaoComando } from '../lib/comandos';
import ParaFala from './ParaFala';
import ParaLook from './ParaLook';
import ParaTela from './ParaTela';

interface Props {
  config: Acessibilidade;
  descricaoTela: string;
  onComando: (acao: AcaoComando) => void;
}

const CHAVE_OCULTAS = 'paralelo-ferramentas-ocultas';

export default function Ferramentas({ config, descricaoTela, onComando }: Props) {
  const [ocultas, setOcultas] = useState(false);

  useEffect(() => {
    try {
      try { setOcultas(window.localStorage.getItem(CHAVE_OCULTAS) === '1'); } catch { /* preferência só da sessão */ }
    } catch {
      /* sem armazenamento, começa visível */
    }
  }, []);

  const alternar = (ocultar: boolean) => {
    setOcultas(ocultar);
    try {
      try { window.localStorage.setItem(CHAVE_OCULTAS, ocultar ? '1' : '0'); } catch { /* sem espaço: vale só agora */ }
    } catch {
      /* a escolha vale nesta visita */
    }
  };

  if (ocultas) {
    return (
      <div className="ferramentas ferramentas-ocultas">
        <button
          type="button"
          className="ferramentas-mostrar"
          onClick={() => alternar(false)}
          aria-expanded={false}
          aria-label="Mostrar as ferramentas ParaFala, ParaLook e ParaTela"
        >
          Mostrar ferramentas
        </button>
      </div>
    );
  }

  return (
    <div className="ferramentas" aria-label="Ferramentas de acessibilidade">
      <div className="ferramentas-painel">
        <div className="ferramentas-topo">
          <span className="ferramentas-titulo">Ferramentas</span>
          <button
            type="button"
            className="ferramentas-ocultar"
            onClick={() => alternar(true)}
            aria-expanded={true}
            aria-label="Ocultar as ferramentas ParaFala, ParaLook e ParaTela"
          >
            Ocultar
          </button>
        </div>
        <div className="ferramentas-grid">
          <ParaFala config={config} onComando={onComando} />
          <ParaLook config={config} />
          <ParaTela config={config} texto={descricaoTela} />
        </div>
      </div>
    </div>
  );
}
