// Barra de ferramentas de acessibilidade: três botões individuais, bem
// visíveis, um para cada ferramenta — ParaFala (falar), ParaLook
// (descrever quem está na frente) e ParaTela (descrever a tela).
// Fica visível em todas as abas do app, logo abaixo do cabeçalho.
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

export default function Ferramentas({ config, descricaoTela, onComando }: Props) {
  return (
    <div className="ferramentas" aria-label="Ferramentas de acessibilidade">
      <div className="ferramentas-grid">
        <ParaFala config={config} onComando={onComando} />
        <ParaLook config={config} />
        <ParaTela config={config} texto={descricaoTela} />
      </div>
    </div>
  );
}
