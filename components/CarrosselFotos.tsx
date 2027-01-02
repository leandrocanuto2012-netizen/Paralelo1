import { useState } from 'react';
import type { Acessibilidade, FotoPost } from '../lib/types';
import { descrever } from '../lib/voz';

// Carrossel acessível: uma foto por vez, anterior/próxima por botão
// e teclado, posição anunciada e Ouvir de cada descrição.
export default function CarrosselFotos({ fotos, config, rotulo = 'Fotos do post' }: {
  fotos: FotoPost[]; config?: Acessibilidade; rotulo?: string;
}) {
  const [indice, setIndice] = useState(0);
  if (!fotos.length) return null;
  const atual = fotos[Math.min(indice, fotos.length - 1)];
  const ir = (n: number) => setIndice(((n % fotos.length) + fotos.length) % fotos.length);
  return (
    <figure className="post-foto" role="group" aria-label={`${rotulo}: ${fotos.length} foto${fotos.length > 1 ? 's' : ''}`}>
      <img src={atual.url} alt={atual.descricao || 'Foto do post'} />
      <figcaption>
        {fotos.length > 1 && <span aria-live="polite">Foto {Math.min(indice, fotos.length - 1) + 1} de {fotos.length}. </span>}
        Descrição da foto: {atual.descricao}
      </figcaption>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
        {fotos.length > 1 && (
          <>
            <button type="button" className="btn secundario pequeno" onClick={() => ir(indice - 1)} aria-label="Foto anterior">← Anterior</button>
            <button type="button" className="btn secundario pequeno" onClick={() => ir(indice + 1)} aria-label="Próxima foto">Próxima →</button>
            {fotos.map((_, i) => (
              <button key={i} type="button" className={`chip ${i === indice ? '' : 'cinza'}`} aria-pressed={i === indice}
                aria-label={`Ir para a foto ${i + 1} de ${fotos.length}`} onClick={() => setIndice(i)}>{i + 1}</button>
            ))}
          </>
        )}
        {config && atual.descricao && (
          <button type="button" className="btn secundario pequeno"
            onClick={() => void descrever(`Foto ${Math.min(indice, fotos.length - 1) + 1} de ${fotos.length}. ${atual.descricao}`, config)}>
            🔊 Ouvir descrição
          </button>
        )}
      </div>
    </figure>
  );
}
