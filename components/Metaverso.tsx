// Aba Metaverso — visão sistema solar: no MEIO fica o usuário como um
// SOL — sempre colorido, radiante, com brilho e raios (a foto dele
// dentro do sol é preta e branca por padrão e fica colorida quando ele
// clica no centro estando conectado). Ao redor, as redes conectadas
// orbitam como planetas coloridos, em VÁRIOS sentidos (horário e
// anti-horário, velocidades e inclinações diferentes). Redes não
// conectadas ficam cinzentas, apagadas, numa órbita externa, com a
// opção Conectar. Clicar no CENTRO abre a rede social (aba Início).
// Clicar num planeta navega para aquela rede, com a acessibilidade
// configurada no perfil. Foto real ou iniciais — nunca foto inventada.
import type { Acessibilidade, Conexoes, Perfil, Privacidade } from '../lib/types';
import {
  ORBITA_DESCONECTADAS,
  distribuirOrbitas,
  posicaoPlaneta,
  redesDoMetaverso,
  type ChaveRede,
} from '../lib/metaverso';
import { visibilidadeEfetiva } from '../lib/store';
import { descrever } from '../lib/voz';
import { useAnuncioTela } from './useAnuncio';
import IconeRede from './IconeRede';

interface Props {
  perfil: Perfil;
  conexoes: Conexoes;
  privacidade: Privacidade;
  config: Acessibilidade;
  fotoColorida: boolean;
  onNavegar: (rede: ChaveRede) => void;
  onCentro: () => void;
}

export const TEXTO_DESCRICAO_METAVERSO =
  'Tela Metaverso. No meio do sistema solar fica você, como um sol radiante, com o nome ParaLelo. Ao redor giram as suas redes como planetas: WhatsApp, Facebook, Instagram, LinkedIn e X — cada órbita gira num sentido e numa velocidade. As redes conectadas giram coloridas na órbita; as que ainda não estão conectadas aparecem cinzentas, fora da órbita, com o botão conectar. Toque no sol, no meio, para abrir a rede social. Toque num planeta para abrir aquela rede.';

export default function Metaverso({ perfil, conexoes, privacidade, config, fotoColorida, onNavegar, onCentro }: Props) {
  useAnuncioTela(TEXTO_DESCRICAO_METAVERSO, config);

  const planetas = redesDoMetaverso(conexoes);
  const conectados = planetas.filter((p) => p.conectado);
  const desconectados = planetas.filter((p) => !p.conectado);
  const perfilPrivado = visibilidadeEfetiva(privacidade, 'verPerfil') === 'so-eu';
  const iniciais = (perfil.nome.trim()[0] || 'P').toUpperCase();
  const orbitas = distribuirOrbitas(conectados);

  const abrirRede = (rede: ChaveRede, nome: string) => {
    void descrever(`Abrindo ${nome}. Suas preferências de acessibilidade continuam valendo.`, config);
    onNavegar(rede);
  };

  return (
    <div>
      <div className="card">
        <h2>Metaverso</h2>
        <p className="card-sub">
          Você no centro do seu universo — como um sol — e as suas redes girando ao redor, como planetas.
        </p>
        {perfilPrivado && (
          <div className="aviso">
            🔒 <strong>Perfil privado:</strong> só você vê o seu Metaverso. Para mostrar para outras pessoas, mude em Perfil → Privacidade e Segurança.
          </div>
        )}
        <button
          type="button"
          className="btn secundario pequeno"
          style={{ marginBottom: 16 }}
          onClick={() => void descrever(TEXTO_DESCRICAO_METAVERSO, config)}
        >
          Ouvir esta tela
        </button>

        <div className="sistema-solar" aria-label={`Metaverso de ${perfil.nome}: ${conectados.length} redes conectadas orbitando`}>
          <div className="sol-raios" aria-hidden="true" />
          {orbitas.map(({ orbita, itens }) => (
            <div
              key={orbita.id}
              className="orbita-tilt"
              style={{ transform: `translate(-50%, -50%) rotateX(${orbita.inclinacaoGraus}deg)` }}
            >
              <div
                className={`orbita orbita-${orbita.id}`}
                style={{ animationDuration: `${orbita.duracaoSeg}s`, animationDirection: orbita.reverso ? 'reverse' : 'normal' }}
              >
                {itens.map((p, i) => (
                  <button
                    key={p.chave}
                    type="button"
                    className={`planeta planeta-icone ${posicaoPlaneta(i)}${p.confirmado ? ' planeta-confirmado' : ''}`}
                    title={p.nome}
                    aria-label={`${p.nome} — ${p.detalhe}. Toque para abrir.`}
                    onClick={() => abrirRede(p.chave, p.nome)}
                  >
                    <span
                      className="planeta-conteudo"
                      style={{ animationDuration: `${orbita.duracaoSeg}s`, animationDirection: orbita.reverso ? 'reverse' : 'normal' }}
                    >
                      <IconeRede rede={p.chave} className="icone-rede-planeta" />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}
          {desconectados.length > 0 && (
            <div
              className="orbita-tilt"
              style={{ transform: `translate(-50%, -50%) rotateX(${ORBITA_DESCONECTADAS.inclinacaoGraus}deg)` }}
            >
              <div
                className="orbita orbita-4 orbita-apagada"
                style={{ animationDuration: `${ORBITA_DESCONECTADAS.duracaoSeg}s`, animationDirection: 'reverse' }}
              >
                {desconectados.map((p, i) => (
                  <button
                    key={p.chave}
                    type="button"
                    className={`planeta planeta-icone planeta-apagado ${posicaoPlaneta(i)}`}
                    title={p.nome}
                    aria-label={`${p.nome} — ${p.detalhe}. Toque para conectar.`}
                    onClick={() => abrirRede(p.chave, p.nome)}
                  >
                    <span
                      className="planeta-conteudo"
                      style={{ animationDuration: `${ORBITA_DESCONECTADAS.duracaoSeg}s`, animationDirection: 'reverse' }}
                    >
                      <IconeRede rede={p.chave} className="icone-rede-planeta" />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <button
            type="button"
            className="sol-centro"
            onClick={onCentro}
            aria-label="ParaLelo — tocar para abrir a rede social (Início). A sua foto fica colorida quando você está conectado."
          >
            <span className={`sol-avatar ${fotoColorida ? 'colorida' : ''}`} aria-hidden="true">
              {perfil.foto ? <img src={perfil.foto} alt="" /> : iniciais}
            </span>
            <span className="sol-nome">{perfil.nome}</span>
            <span className="sol-tag">ParaLelo · {perfil.usuario}</span>
            <span className="sol-dica">Toque no sol para entrar na rede ☀️</span>
          </button>
        </div>

        <h3 style={{ margin: '20px 0 6px' }}>{`Minhas redes (${conectados.length} ${conectados.length === 1 ? 'conectada' : 'conectadas'})`}</h3>
        {conectados.length === 0 && (
          <p style={{ color: 'var(--muted)' }}>Nenhuma rede conectada ainda — conecte uma na aba Redes para ela entrar na órbita.</p>
        )}
        {conectados.map((p) => (
          <div key={p.chave} className="lista-item">
            <div className={`avatar avatar-rede${p.confirmado ? ' avatar-confirmado' : ''}`}><IconeRede rede={p.chave} className="icone-rede-lista" /></div>
            <div className="lista-item-corpo">
              <div className="lista-item-titulo">
                {p.nome} {p.confirmado && <span className="selo-verificado">✓ Confirmado</span>}
              </div>
              <div className="lista-item-sub">{p.detalhe}</div>
            </div>
            <button type="button" className="btn pequeno" onClick={() => abrirRede(p.chave, p.nome)}>
              <IconeRede rede={p.chave} /> Abrir {p.nome} ↗
            </button>
          </div>
        ))}

        {desconectados.length > 0 && (
          <>
            <h3 style={{ margin: '20px 0 6px' }}>Fora da órbita — conectar</h3>
            <p style={{ color: 'var(--muted)', fontSize: '0.95rem', marginBottom: 8 }}>
              Estas redes ainda não estão conectadas. Conecte para elas entrarem na órbita.
            </p>
            {desconectados.map((p) => (
              <div key={p.chave} className="lista-item">
                <div className="avatar avatar-rede planeta-apagado"><IconeRede rede={p.chave} className="icone-rede-lista" /></div>
                <div className="lista-item-corpo">
                  <div className="lista-item-titulo">{p.nome}</div>
                  <div className="lista-item-sub">{p.detalhe}</div>
                </div>
                <button type="button" className="btn secundario pequeno" onClick={() => abrirRede(p.chave, p.nome)}>
                  <IconeRede rede={p.chave} /> Conectar
                </button>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
