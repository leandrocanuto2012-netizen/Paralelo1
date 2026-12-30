// Denunciar — formulário compartilhado (post, comentário ou usuário).
// Motivo: ódio/perseguição, ofensa, spam ou outro. A denúncia vai para
// a fila de moderação e o admin é alertado. A rede não terá hater.
import { useState } from 'react';
import type { AlvoDenuncia, MotivoDenuncia } from '../lib/types';
import { ROTULOS_MOTIVO_DENUNCIA } from '../lib/types';

interface Props {
  alvoTipo: AlvoDenuncia;
  alvoTexto: string;
  onEnviar: (motivo: MotivoDenuncia, detalhe?: string) => void;
  onCancelar: () => void;
}

const ROTULO_ALVO: Record<AlvoDenuncia, string> = {
  post: 'este post',
  comentario: 'este comentário',
  usuario: 'esta pessoa',
  'direct-mensagem': 'esta mensagem do Direct',
  'direct-conversa': 'esta conversa do Direct',
  mural: 'esta publicação do mural',
};

export default function Denunciar({ alvoTipo, alvoTexto, onEnviar, onCancelar }: Props) {
  const [motivo, setMotivo] = useState<MotivoDenuncia>('ofensa');
  const [detalhe, setDetalhe] = useState('');

  return (
    <div style={{ background: 'var(--bg)', border: '1px solid var(--borda)', borderRadius: 12, padding: 14, marginTop: 10 }}>
      <p style={{ fontWeight: 700, marginBottom: 4 }}>Denunciar {ROTULO_ALVO[alvoTipo]}</p>
      <p style={{ color: 'var(--muted)', fontSize: '0.92rem', marginBottom: 12 }}>
        “{alvoTexto.length > 80 ? `${alvoTexto.slice(0, 80)}…` : alvoTexto}”
        <br />
        A denúncia vai para a fila de moderação e o admin é alertado. A rede não terá hater.
      </p>
      <div className="campo">
        <label htmlFor="denuncia-motivo">Motivo</label>
        <select
          id="denuncia-motivo"
          value={motivo}
          onChange={(e) => setMotivo(e.target.value as MotivoDenuncia)}
        >
          {(Object.keys(ROTULOS_MOTIVO_DENUNCIA) as MotivoDenuncia[]).map((m) => (
            <option key={m} value={m}>{ROTULOS_MOTIVO_DENUNCIA[m]}</option>
          ))}
        </select>
      </div>
      <div className="campo">
        <label htmlFor="denuncia-detalhe">Detalhe (opcional)</label>
        <input
          id="denuncia-detalhe"
          type="text"
          value={detalhe}
          onChange={(e) => setDetalhe(e.target.value)}
          placeholder="O que aconteceu?"
        />
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="btn pequeno" onClick={() => onEnviar(motivo, detalhe || undefined)}>
          Enviar denúncia
        </button>
        <button type="button" className="btn secundario pequeno" onClick={onCancelar}>
          Cancelar
        </button>
      </div>
    </div>
  );
}
