// Aba Metaverso — visão sistema solar: no MEIO fica o usuário (foto de
// perfil real, ou o avatar com as iniciais — nunca foto inventada de
// outra pessoa), com o nome ParaLelo. Ao redor, orbitando, as redes
// conectadas como planetas. Redes não conectadas aparecem apagadas, fora
// da órbita, com a opção Conectar. Clicar numa rede navega para ela
// (aba Redes) já com a acessibilidade configurada no perfil.
import type { Acessibilidade, Conexoes, Perfil, Privacidade } from '../lib/types';
import { redesDoMetaverso, type ChaveRede } from '../lib/metaverso';
import { visibilidadeEfetiva } from '../lib/store';
import { descrever } from '../lib/voz';
import { useAnuncioTela } from './useAnuncio';

interface Props {
  perfil: Perfil;
  conexoes: Conexoes;
  privacidade: Privacidade;
  config: Acessibilidade;
  onNavegar: (rede: ChaveRede) => void;
}

export const TEXTO_DESCRICAO_METAVERSO =
  'Tela Metaverso. No meio do sistema solar fica você, com o nome ParaLelo. Ao redor giram as suas redes como planetas: WhatsApp, Facebook, Instagram e X. As redes conectadas giram na órbita; as que ainda não estão conectadas aparecem apagadas, fora da órbita, com o botão conectar. Toque num planeta para abrir aquela rede.';

export default function Metaverso({ perfil, conexoes, privacidade, config, onNavegar }: Props) {
  useAnuncioTela(TEXTO_DESCRICAO_METAVERSO, config);

  const planetas = redesDoMetaverso(conexoes);
  const conectados = planetas.filter((p) => p.conectado);
  const desconectados = planetas.filter((p) => !p.conectado);
  const perfilPrivado = visibilidadeEfetiva(privacidade, 'verPerfil') === 'so-eu';
  const iniciais = (perfil.nome.trim()[0] || 'P').toUpperCase();

  // Órbita 1 (menor): os 2 primeiros conectados; órbita 2 (maior): os demais.
  const orbita1 = conectados.slice(0, 2);
  const orbita2 = conectados.slice(2);

  const abrirRede = (rede: ChaveRede, nome: string) => {
    void descrever(`Abrindo ${nome}. Suas preferências de acessibilidade continuam valendo.`, config);
    onNavegar(rede);
  };

  return (
    <div>
      <div className="card">
        <h2>Metaverso</h2>
        <p className="card-sub">
          Você no centro do seu universo — e as suas redes girando ao redor, como planetas.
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

        <div className="sistema-solar" role="img" aria-label={`Metaverso de ${perfil.nome}: ${conectados.length} redes conectadas orbitando`}>
          {orbita1.length > 0 && (
            <div className="orbita orbita-1" aria-hidden="true">
              {orbita1.map((p, i) => (
                <button
                  key={p.chave}
                  type="button"
                  className={`planeta ${i === 1 ? 'base' : 'topo'}`}
                  style={{ background: p.cor }}
                  title={p.nome}
                  aria-label={`${p.nome} — ${p.detalhe}. Toque para abrir.`}
                  onClick={() => abrirRede(p.chave, p.nome)}
                >
                  <span className="planeta-conteudo">{p.letra}</span>
                </button>
              ))}
            </div>
          )}
          {orbita2.length > 0 && (
            <div className="orbita orbita-2" aria-hidden="true">
              {orbita2.map((p, i) => (
                <button
                  key={p.chave}
                  type="button"
                  className={`planeta ${i === 1 ? 'base' : 'topo'}`}
                  style={{ background: p.cor }}
                  title={p.nome}
                  aria-label={`${p.nome} — ${p.detalhe}. Toque para abrir.`}
                  onClick={() => abrirRede(p.chave, p.nome)}
                >
                  <span className="planeta-conteudo">{p.letra}</span>
                </button>
              ))}
            </div>
          )}
          <div className="sol-centro">
            <div className="sol-avatar" aria-hidden="true">
              {perfil.foto ? <img src={perfil.foto} alt="" /> : iniciais}
            </div>
            <div className="sol-nome">{perfil.nome}</div>
            <div className="sol-tag">ParaLelo · {perfil.usuario}</div>
          </div>
        </div>

        <h3 style={{ margin: '20px 0 6px' }}>Minhas redes ({conectados.length} conectadas)</h3>
        {conectados.length === 0 && (
          <p style={{ color: 'var(--muted)' }}>Nenhuma rede conectada ainda — conecte uma na aba Redes para ela entrar na órbita.</p>
        )}
        {planetas.filter((p) => p.conectado).map((p) => (
          <div key={p.chave} className="lista-item">
            <div className="avatar" style={{ background: p.cor }}>{p.letra}</div>
            <div className="lista-item-corpo">
              <div className="lista-item-titulo">{p.nome}</div>
              <div className="lista-item-sub">{p.detalhe}</div>
            </div>
            <button type="button" className="btn pequeno" onClick={() => abrirRede(p.chave, p.nome)}>
              Abrir {p.nome} ↗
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
                <div className="avatar planeta-apagado" style={{ background: p.cor }}>{p.letra}</div>
                <div className="lista-item-corpo">
                  <div className="lista-item-titulo">{p.nome}</div>
                  <div className="lista-item-sub">{p.detalhe}</div>
                </div>
                <button type="button" className="btn secundario pequeno" onClick={() => abrirRede(p.chave, p.nome)}>
                  Conectar
                </button>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
