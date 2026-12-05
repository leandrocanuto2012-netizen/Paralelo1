// Aba Mentor — cadastrar o mentor (nome e área) e ver as orientações e
// mensagens dele. Começa vazio: nenhum mentor inventado. O usuário pode
// trocar o mentor quando quiser.
import { useState } from 'react';
import type { Acessibilidade, Mentor, OrientacaoMentor } from '../lib/types';
import { tempoRelativo } from '../lib/types';
import { descrever, falar } from '../lib/voz';
import { useAnuncioTela } from './useAnuncio';

interface Props {
  mentor: Mentor | null;
  orientacoes: OrientacaoMentor[];
  config: Acessibilidade;
  onDefinirMentor: (input: { nome: string; area: string }) => string | null;
  onRemoverMentor: () => void;
  onAdicionarOrientacao: (texto: string) => string | null;
  onRemoverOrientacao: (id: string) => void;
}

export const TEXTO_DESCRICAO_MENTOR =
  'Tela Mentor. Aqui fica a pessoa que te orienta no ParaLelo. Se ainda não tem mentor, cadastre com nome e área. Com o mentor cadastrado, você pode guardar as orientações e mensagens dele e ouvir cada uma.';

export default function MentorAba({ mentor, orientacoes, config, onDefinirMentor, onRemoverMentor, onAdicionarOrientacao, onRemoverOrientacao }: Props) {
  const [nome, setNome] = useState('');
  const [area, setArea] = useState('');
  const [orientacao, setOrientacao] = useState('');
  const [erro, setErro] = useState<string | null>(null);

  useAnuncioTela(TEXTO_DESCRICAO_MENTOR, config);

  const definir = () => {
    const msg = onDefinirMentor({ nome, area });
    if (msg) {
      setErro(msg);
      return;
    }
    setErro(null);
    setNome('');
    setArea('');
    void falar('Mentor cadastrado!', config);
  };

  const adicionarOrientacao = () => {
    const msg = onAdicionarOrientacao(orientacao);
    if (msg) {
      setErro(msg);
      return;
    }
    setErro(null);
    setOrientacao('');
    void falar('Orientação guardada!', config);
  };

  return (
    <div>
      <div className="card">
        <h2>Mentor</h2>
        <p className="card-sub">A pessoa que te orienta e acompanha no ParaLelo.</p>
        {erro && <div className="erro" role="alert">{erro}</div>}
        <button
          type="button"
          className="btn secundario pequeno"
          style={{ marginBottom: 16 }}
          onClick={() => void descrever(TEXTO_DESCRICAO_MENTOR, config)}
        >
          Ouvir esta tela
        </button>

        {!mentor && (
          <>
            <div className="vazio">
              <div className="vazio-icone">🧭</div>
              <p><strong>Você ainda não tem um mentor cadastrado.</strong></p>
              <p>Cadastre abaixo a pessoa que te orienta.</p>
            </div>
            <div className="campo">
              <label htmlFor="mentor-nome">Nome do mentor</label>
              <input id="mentor-nome" type="text" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Carlos Almeida" />
            </div>
            <div className="campo">
              <label htmlFor="mentor-area">Área</label>
              <input id="mentor-area" type="text" value={area} onChange={(e) => setArea(e.target.value)} placeholder="Ex.: Negócios, Estudos, Saúde" />
            </div>
            <button type="button" className="btn" onClick={definir}>Cadastrar mentor</button>
          </>
        )}

        {mentor && (
          <>
            <div className="lista-item">
              <div className="avatar" style={{ background: '#075E54' }}>{mentor.nome.trim()[0]?.toUpperCase() || '?'}</div>
              <div className="lista-item-corpo">
                <div className="lista-item-titulo">{mentor.nome}</div>
                <div className="lista-item-sub">{mentor.area}</div>
              </div>
              <button type="button" className="btn secundario pequeno" onClick={() => void descrever(`Mentor: ${mentor.nome}, área ${mentor.area}.`, config)}>
                Ouvir
              </button>
              <button type="button" className="btn perigo pequeno" onClick={onRemoverMentor}>
                Trocar mentor
              </button>
            </div>

            <h3 style={{ margin: '20px 0 6px' }}>Orientações do mentor ({orientacoes.length})</h3>
            <div className="campo">
              <label htmlFor="mentor-orientacao">Nova orientação ou mensagem</label>
              <textarea
                id="mentor-orientacao"
                value={orientacao}
                onChange={(e) => setOrientacao(e.target.value)}
                placeholder="Ex.: Comece pelo cliente que já te conhece."
                maxLength={500}
              />
              <div className="contador">{orientacao.length}/500</div>
            </div>
            <button type="button" className="btn" onClick={adicionarOrientacao}>Guardar orientação</button>

            {orientacoes.length === 0 && (
              <p style={{ color: 'var(--muted)', marginTop: 14 }}>
                Nenhuma orientação guardada ainda. Escreva acima a primeira orientação do seu mentor.
              </p>
            )}
            {orientacoes.map((o) => (
              <div key={o.id} className="lista-item">
                <div className="lista-item-corpo">
                  <div className="lista-item-titulo" style={{ fontWeight: 600 }}>{o.texto}</div>
                  <div className="lista-item-sub">{tempoRelativo(o.criadoEm)}</div>
                </div>
                <button type="button" className="btn secundario pequeno" onClick={() => void descrever(o.texto, config)}>
                  Ouvir
                </button>
                <button type="button" className="btn perigo pequeno" onClick={() => onRemoverOrientacao(o.id)}>
                  Remover
                </button>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
