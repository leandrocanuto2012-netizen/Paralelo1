import type { Acessibilidade } from '../lib/types';
import { NOVIDADES, textoDaNovidade, textoDeTodasNovidades } from '../lib/novidades';
import { descrever, pararFala } from '../lib/voz';

interface Props {
  config: Acessibilidade;
}

// Novidades — algo diferente do comum: em vez de uma lista seca, cada
// novidade é um "planeta" numa órbita que desce a tela a partir do sol
// do Universo ParaLelo (o mesmo sol do Metaverso, onde a pessoa fica no
// meio). Cartões grandes, texto simples e leitura pela voz de descrição
// (aparelho) — nunca a voz de conversa do Alex, que fica só na conversa.
export default function Novidades({ config }: Props) {
  return (
    <div className="novidades">
      <div className="card novidades-topo">
        <div className="novidades-sol" aria-hidden="true">
          <span className="novidades-sol-raios" />
          <span className="novidades-sol-centro">ParaLelo</span>
        </div>
        <h2>Novidades</h2>
        <p className="card-sub">
          O que mudou no ParaLelo, da novidade mais nova para a mais antiga.
          Cada uma é um planeta girando em volta do sol.
        </p>
        <div className="novidades-acoes">
          <button
            type="button"
            className="btn grande"
            onClick={() => void descrever(textoDeTodasNovidades(), config)}
          >
            🔊 Ouvir todas as novidades
          </button>
          <button type="button" className="btn secundario" onClick={() => pararFala()}>
            ⏹ Parar de ouvir
          </button>
        </div>
        {!config.vozAtiva && (
          <p className="novidades-aviso">
            A voz está desligada. Ligue a voz na barra de cima para ouvir as novidades.
          </p>
        )}
      </div>

      {NOVIDADES.length === 0 && (
        <div className="card vazio">
          <div className="vazio-icone" aria-hidden="true">☀</div>
          <p><strong>Ainda não tem nenhuma novidade por aqui.</strong></p>
          <p>Quando algo mudar no ParaLelo, aparece aqui primeiro.</p>
        </div>
      )}

      <ol className="nov-orbita" aria-label="Novidades, da mais nova para a mais antiga">
        {NOVIDADES.map((n, i) => (
          <li key={n.id} className={`nov-orbita-item ${i % 2 === 1 ? 'nov-orbita-item-dir' : ''}`}>
            <span className="nov-planeta" aria-hidden="true">
              <span className="nov-planeta-nome">{n.planeta}</span>
            </span>
            <article className="card novidade-cartao">
              <p className="novidade-data">{n.data}</p>
              <h3>{n.titulo}</h3>
              <p className="novidade-texto">{n.texto}</p>
              <button
                type="button"
                className="btn secundario novidade-ouvir"
                onClick={() => void descrever(textoDaNovidade(n), config)}
                aria-label={`Ouvir esta novidade: ${n.titulo}`}
              >
                🔊 Ouvir esta novidade
              </button>
            </article>
          </li>
        ))}
      </ol>
    </div>
  );
}
