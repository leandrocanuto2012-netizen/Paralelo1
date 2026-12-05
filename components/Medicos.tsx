// Aba Médicos / Profissionais — médicos e profissionais de confiança
// (adicionar por nome, especialidade/profissão e contato, listar,
// remover). A lista começa vazia: ninguém inventado.
// Conecta com o ParaLelo Médicos: aqui o usuário guarda os médicos e
// profissionais que divulga e acompanha.
import { useState } from 'react';
import type { Acessibilidade, Medico } from '../lib/types';
import { descrever, falar } from '../lib/voz';
import { useAnuncioTela } from './useAnuncio';

interface Props {
  medicos: Medico[];
  config: Acessibilidade;
  onAdicionar: (input: { nome: string; especialidade: string; contato?: string }) => string | null;
  onRemover: (id: string) => void;
}

export const TEXTO_DESCRICAO_MEDICOS =
  'Tela Médicos e Profissionais. Aqui ficam os médicos e profissionais que você acompanha e divulga no ParaLelo. Para adicionar, escreva o nome, a especialidade ou profissão e o contato, e toque em adicionar. Se o contato for um telefone com DDD, aparece o botão para chamar no WhatsApp. Para tirar alguém da lista, toque em remover.';

const ESPECIALIDADES = [
  'Cardiologista', 'Pediatra', 'Clínico Geral', 'Dentista', 'Fisioterapeuta',
  'Psicólogo', 'Nutricionista', 'Oftalmologista', 'Dermatologista',
  'Ortopedista', 'Ginecologista', 'Advogado', 'Contador', 'Outro(a)',
];

export default function Medicos({ medicos, config, onAdicionar, onRemover }: Props) {
  const [nome, setNome] = useState('');
  const [especialidade, setEspecialidade] = useState('');
  const [contato, setContato] = useState('');
  const [erro, setErro] = useState<string | null>(null);

  useAnuncioTela(TEXTO_DESCRICAO_MEDICOS, config);

  const adicionar = () => {
    const msg = onAdicionar({ nome, especialidade, contato: contato || undefined });
    if (msg) {
      setErro(msg);
      return;
    }
    setErro(null);
    setNome('');
    setEspecialidade('');
    setContato('');
    void falar('Médico ou profissional adicionado!', config);
  };

  return (
    <div>
      <div className="card">
        <h2>Médicos / Profissionais</h2>
        <p className="card-sub">
          Seus médicos e profissionais de confiança — e os que você divulga no{' '}
          <strong>ParaLelo Médicos</strong>. Nada aqui é inventado: só entra quem você adicionar.
        </p>
        {erro && <div className="erro" role="alert">{erro}</div>}
        <button
          type="button"
          className="btn secundario pequeno"
          style={{ marginBottom: 16 }}
          onClick={() => void descrever(TEXTO_DESCRICAO_MEDICOS, config)}
        >
          Ouvir esta tela
        </button>
        <div className="campo">
          <label htmlFor="med-nome">Nome</label>
          <input id="med-nome" type="text" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Dra. Carla Mendes" />
        </div>
        <div className="campo">
          <label htmlFor="med-esp">Especialidade ou profissão</label>
          <input
            id="med-esp"
            type="text"
            value={especialidade}
            onChange={(e) => setEspecialidade(e.target.value)}
            placeholder="Ex.: Cardiologista"
            list="lista-especialidades"
          />
          <datalist id="lista-especialidades">
            {ESPECIALIDADES.map((e) => (
              <option key={e} value={e} />
            ))}
          </datalist>
        </div>
        <div className="campo">
          <label htmlFor="med-contato">Contato (opcional)</label>
          <input id="med-contato" type="text" value={contato} onChange={(e) => setContato(e.target.value)} placeholder="Telefone com DDD ou outro contato" />
        </div>
        <button type="button" className="btn" onClick={adicionar}>Adicionar</button>

        <h3 style={{ margin: '20px 0 6px' }}>Médicos e profissionais ({medicos.length})</h3>
        {medicos.length === 0 && (
          <div className="vazio">
            <div className="vazio-icone">🩺</div>
            <p><strong>Você ainda não adicionou médicos ou profissionais.</strong></p>
            <p>Preencha nome, especialidade e contato acima e toque em adicionar.</p>
          </div>
        )}
        {medicos.map((m) => {
          return (
            <div key={m.id} className="lista-item">
              <div className="avatar" style={{ background: '#25D366' }}>{m.nome.trim()[0]?.toUpperCase() || '?'}</div>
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
          );
        })}
      </div>
    </div>
  );
}
