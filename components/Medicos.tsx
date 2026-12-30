// Aba Médicos / Profissionais — procurar médico/clínica real
// cadastrado e aprovado no banco, igual Amigos. Nada de cadastrar
// médico digitando nome: só localizar quem existe no banco. A lista
// guardada antes continua visível para remover, sem formulário novo.
import type { Acessibilidade, Medico } from '../lib/types';
import { descrever } from '../lib/voz';
import { useAnuncioTela } from './useAnuncio';
import BuscaAreas from './BuscaAreas';
import PainelSaude from './PainelSaude';
import type { PessoaBuscaAmigo } from '../lib/banco';

interface Props {
  medicos: Medico[];
  config: Acessibilidade;
  onAdicionar: (input: { nome: string; especialidade: string; contato?: string }) => string | null;
  onRemover: (id: string) => void;
  onConversarDirect?: (pessoa: PessoaBuscaAmigo) => void;
}

export const TEXTO_DESCRICAO_MEDICOS =
  'Tela Médicos e Profissionais. Aqui você procura médico ou clínica realmente cadastrado e aprovado no banco do ParaLelo, por nome, arroba, especialidade ou cidade. Nada aqui é inventado e não dá para cadastrar digitando nome.';

export default function Medicos({ medicos, config, onRemover, onConversarDirect }: Props) {
  useAnuncioTela(TEXTO_DESCRICAO_MEDICOS, config);
  return (
    <div>
      <BuscaAreas area="medicos" config={config} onConversarDirect={onConversarDirect} />
      <PainelSaude area="medicos" config={config} onConversarDirect={onConversarDirect} />
      {medicos.length > 0 && (
        <div className="card">
          <h3 style={{ margin: '8px 0 6px' }}>Médicos e profissionais que você guardou ({medicos.length})</h3>
          {medicos.map((m) => (
            <div key={m.id} className="lista-item">
              <div className="avatar" style={{ background: '#25D366' }} aria-hidden="true">{m.nome.trim()[0]?.toUpperCase() || '?'}</div>
              <div className="lista-item-corpo">
                <div className="lista-item-titulo">{m.nome}</div>
                <div className="lista-item-sub">{m.especialidade}{m.contato ? ` · ${m.contato}` : ''}</div>
              </div>
              <button type="button" className="btn secundario pequeno" onClick={() => void descrever(`${m.nome}, ${m.especialidade}.`, config)}>
                Ouvir
              </button>
              <button type="button" className="btn perigo pequeno" onClick={() => onRemover(m.id)}>
                Remover
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
