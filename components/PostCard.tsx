import { useState } from 'react';
import type { Acessibilidade, Perfil, Post, Reacao } from '../lib/types';
import { CORES_POST, REACOES, tempoRelativo } from '../lib/types';
import { descrever, pararFala } from '../lib/voz';

interface Props {
  post: Post;
  perfil: Perfil;
  config: Acessibilidade;
  onReagir: (postId: string, reacao: Reacao) => void;
  onComentar: (postId: string, texto: string) => void;
  onSalvar: (postId: string) => void;
  onExcluir: (postId: string) => void;
}

const EMOJI_REACAO: Record<Reacao, string> = {
  Amei: '❤️',
  Curti: '👍',
  'Boa ideia': '💡',
};

export default function PostCard({ post, perfil, config, onReagir, onComentar, onSalvar, onExcluir }: Props) {
  const [mostrarComentarios, setMostrarComentarios] = useState(false);
  const [comentario, setComentario] = useState('');
  const [confirmarExcluir, setConfirmarExcluir] = useState(false);
  const [ouvindo, setOuvindo] = useState(false);

  const cor = CORES_POST.find((c) => c.id === post.cor) || CORES_POST[0];

  const ouvir = async () => {
    if (ouvindo) {
      pararFala();
      setOuvindo(false);
      return;
    }
    setOuvindo(true);
    const texto = `Post de ${perfil.nome}. ${post.texto}. ${
      post.fotoDescricao ? `A foto mostra: ${post.fotoDescricao}.` : ''
    }`;
    await descrever(texto, config);
    setOuvindo(false);
  };

  const compartilhar = (rede: 'whatsapp' | 'facebook' | 'x') => {
    const texto = encodeURIComponent(`${post.texto} — via ParaLelo`);
    if (rede === 'whatsapp') window.open(`https://wa.me/?text=${texto}`, '_blank');
    if (rede === 'facebook') window.open(`https://www.facebook.com/sharer/sharer.php?quote=${texto}`, '_blank');
    if (rede === 'x') window.open(`https://twitter.com/intent/tweet?text=${texto}`, '_blank');
  };

  const enviarComentario = () => {
    if (!comentario.trim()) return;
    onComentar(post.id, comentario);
    setComentario('');
  };

  return (
    <article className="post-card" style={{ borderLeft: `4px solid ${cor.borda}` }}>
      <div className="post-head">
        <div className="avatar" aria-hidden="true">
          {perfil.foto ? <img src={perfil.foto} alt="" /> : perfil.nome.charAt(0).toUpperCase()}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div>
            <span className="post-autor">{perfil.nome}</span>
            <span className="post-meta"> {perfil.usuario}</span>
            {post.comunidade && <span className="post-comunidade">{post.comunidade}</span>}
          </div>
          <div className="post-meta">{tempoRelativo(post.criadoEm)}</div>
        </div>
      </div>

      <p className="post-texto">{post.texto}</p>

      {post.foto && (
        <figure className="post-foto">
          <img src={post.foto} alt={post.fotoDescricao || 'Foto do post'} />
          {post.fotoDescricao && <figcaption>Descrição da foto: {post.fotoDescricao}</figcaption>}
        </figure>
      )}

      <div className="reacoes" role="group" aria-label="Reações — só três opções">
        {REACOES.map((r) => (
          <button
            key={r}
            type="button"
            className={`reacao-btn ${post.minhaReacao === r ? 'ativa' : ''}`}
            onClick={() => onReagir(post.id, r)}
            aria-pressed={post.minhaReacao === r}
            aria-label={`Reagir ${r}, ${post.reacoes[r]} reações`}
          >
            {EMOJI_REACAO[r]} {r} · {post.reacoes[r]}
          </button>
        ))}
      </div>

      <div className="post-acoes">
        <button
          type="button"
          className="acao-btn"
          onClick={() => setMostrarComentarios((v) => !v)}
          aria-expanded={mostrarComentarios}
        >
          💬 Comentar ({post.comentarios.length})
        </button>
        <button
          type="button"
          className={`acao-btn ${post.salvo ? 'ativa' : ''}`}
          onClick={() => onSalvar(post.id)}
          aria-pressed={post.salvo}
        >
          {post.salvo ? '★ Salvo' : '☆ Salvar'}
        </button>
        <button type="button" className="acao-btn" onClick={ouvir} aria-label="Ouvir este post">
          🔊 {ouvindo ? 'Ouvindo…' : 'Ouvir'}
        </button>
        <button type="button" className="acao-btn" onClick={() => compartilhar('whatsapp')}>
          ↗ WhatsApp
        </button>
        <button type="button" className="acao-btn" onClick={() => compartilhar('facebook')}>
          ↗ Facebook
        </button>
        <button type="button" className="acao-btn" onClick={() => compartilhar('x')}>
          ↗ X
        </button>
        {confirmarExcluir ? (
          <>
            <button type="button" className="acao-btn" onClick={() => onExcluir(post.id)} style={{ color: '#c0392b' }}>
              Confirmar exclusão
            </button>
            <button type="button" className="acao-btn" onClick={() => setConfirmarExcluir(false)}>
              Cancelar
            </button>
          </>
        ) : (
          <button type="button" className="acao-btn" onClick={() => setConfirmarExcluir(true)}>
            🗑 Excluir
          </button>
        )}
      </div>

      {mostrarComentarios && (
        <div className="comentarios">
          {post.comentarios.length === 0 && (
            <p style={{ color: 'var(--muted)' }}>Ainda não há comentários. Seja o primeiro!</p>
          )}
          {post.comentarios.map((c) => (
            <div key={c.id} className="comentario">
              <div className="avatar" style={{ width: 36, height: 36, fontSize: '0.95rem' }}>
                {perfil.nome.charAt(0).toUpperCase()}
              </div>
              <div className="comentario-corpo">
                <div>
                  <span className="comentario-autor">{perfil.nome}</span>{' '}
                  <span className="comentario-tempo">{tempoRelativo(c.criadoEm)}</span>
                </div>
                <div>{c.texto}</div>
              </div>
            </div>
          ))}
          <div className="comentario-form">
            <input
              type="text"
              value={comentario}
              onChange={(e) => setComentario(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') enviarComentario();
              }}
              placeholder="Escreva um comentário…"
              aria-label="Escreva um comentário"
              maxLength={500}
            />
            <button type="button" className="btn pequeno" onClick={enviarComentario}>
              Enviar
            </button>
          </div>
        </div>
      )}
    </article>
  );
}
