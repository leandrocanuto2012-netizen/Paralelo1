import { useState } from 'react';
import type { Acessibilidade, AlvoDenuncia, MotivoDenuncia, Perfil, Post, Reacao } from '../lib/types';
import { CORES_POST, REACOES, tempoRelativo } from '../lib/types';
import { descreverAteFim, pararFala } from '../lib/voz';
import Denunciar from './Denunciar';
import { lerSessaoBanco } from '../lib/banco';
import IconeRede from './IconeRede';
import VideoAudiodescricao from './VideoAudiodescricao';
import CarrosselFotos from './CarrosselFotos';
import TextoComMencoes from './TextoComMencoes';
import { normalizarFotos } from '../lib/fotos';

interface Props {
  post: Post;
  perfil: Perfil;
  config: Acessibilidade;
  // Selo Verificado: só aparece quando o laudo da pessoa foi aprovado.
  verificado?: boolean;
  onReagir: (postId: string, reacao: Reacao) => void;
  onComentar: (postId: string, texto: string) => void;
  onSalvar: (postId: string) => void;
  onExcluir: (postId: string) => void;
  onDenunciar: (alvo: { tipo: AlvoDenuncia; id: string; texto: string }, motivo: MotivoDenuncia, detalhe?: string) => void;
}

const EMOJI_REACAO: Record<Reacao, string> = {
  Amei: '❤️',
  Curti: '👍',
  'Boa ideia': '💡',
};

export default function PostCard({ post, perfil, config, verificado = false, onReagir, onComentar, onSalvar, onExcluir, onDenunciar }: Props) {
  const [mostrarComentarios, setMostrarComentarios] = useState(false);
  const [comentario, setComentario] = useState('');
  const [confirmarExcluir, setConfirmarExcluir] = useState(false);
  const [ouvindo, setOuvindo] = useState(false);
  const [denunciarPost, setDenunciarPost] = useState(false);
  const [denunciarComentarioId, setDenunciarComentarioId] = useState<string | null>(null);

  const cor = CORES_POST.find((c) => c.id === post.cor) || CORES_POST[0];
  // Autor REAL do post — nunca o perfil logado no lugar de quem postou.
  const autorNome = post.autor || perfil.nome;
  const autorUsuario = post.autorOficial ? '' : post.autorUsuario || (!post.autor || post.autor === perfil.nome ? perfil.usuario : '');
  const meuId = typeof window !== 'undefined' ? lerSessaoBanco()?.usuarioId ?? null : null;
  const souDono = post.bancoId
    ? Boolean(post.autorId && meuId && post.autorId === meuId)
    : !post.autor || post.autor === perfil.nome;
  const textoDenunciaPost = post.texto.trim() || post.fotoDescricao?.trim() || (post.foto ? 'Post com foto (sem texto)' : post.video ? 'Post com vídeo (sem texto)' : 'Post sem texto');

  const ouvir = async () => {
    if (ouvindo) {
      pararFala();
      setOuvindo(false);
      return;
    }
    setOuvindo(true);
    const texto = `Post de ${autorNome}. ${post.texto}. ${
      normalizarFotos(post.fotos, post.foto, post.fotoDescricao).map((f,i,a)=>`Foto ${i+1} de ${a.length}: ${f.descricao}.`).join(' ')
    }`;
    await descreverAteFim(texto, config);
    setOuvindo(false);
  };

  const compartilhar = (rede: 'whatsapp' | 'facebook' | 'x' | 'telegram') => {
    const texto = encodeURIComponent(`${post.texto} — via ParaLelo`);
    if (rede === 'whatsapp') window.open(`https://wa.me/?text=${texto}`, '_blank');
    if (rede === 'facebook') window.open(`https://www.facebook.com/sharer/sharer.php?quote=${texto}`, '_blank');
    if (rede === 'x') window.open(`https://twitter.com/intent/tweet?text=${texto}`, '_blank');
    if (rede === 'telegram') window.open(`https://t.me/share/url?url=${encodeURIComponent(window.location.href)}&text=${texto}`, '_blank');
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
          {souDono && perfil.foto ? <img src={perfil.foto} alt="" /> : autorNome.charAt(0).toUpperCase()}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div>
            {post.autorId && !post.autorOficial ? <button type="button" className="post-autor" style={{background:'none',border:0,padding:0,cursor:'pointer',font:'inherit',color:'inherit'}} onClick={() => window.dispatchEvent(new CustomEvent('paralelo-abrir-perfil',{detail:post.autorId}))} aria-label={`Abrir perfil público de ${autorNome}`}>{autorNome}</button> : <span className="post-autor">{autorNome}</span>}
            {verificado && souDono && <span className="selo-verificado">✓ Verificado</span>}
            {autorUsuario && <span className="post-meta"> {autorUsuario}</span>}
            {post.comunidade && <span className="post-comunidade">{post.comunidade}</span>}
          </div>
          <div className="post-meta">{tempoRelativo(post.criadoEm)}</div>
        </div>
      </div>

      <p className="post-texto"><TextoComMencoes texto={post.texto} /></p>

      <CarrosselFotos fotos={normalizarFotos(post.fotos, post.foto, post.fotoDescricao)} config={config} />

      {post.video && (
        <VideoAudiodescricao video={post.video} adCues={post.adCues} adAudio={post.adAudio} config={config} />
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
          🔊 {ouvindo ? 'Lendo…' : 'Ouvir'}
        </button>
        <button type="button" className="acao-btn" onClick={() => compartilhar('whatsapp')}>
          <IconeRede rede="whatsapp" /> WhatsApp
        </button>
        <button type="button" className="acao-btn" onClick={() => compartilhar('facebook')}>
          <IconeRede rede="facebook" /> Facebook
        </button>
        <button type="button" className="acao-btn" onClick={() => compartilhar('x')}>
          <IconeRede rede="x" /> X
        </button>
        <button type="button" className="acao-btn" onClick={() => compartilhar('telegram')}>
          <IconeRede rede="telegram" /> Telegram
        </button>
        <button type="button" className="acao-btn" onClick={() => setDenunciarPost((v) => !v)}>
          🚩 Denunciar
        </button>
        {souDono && (
          <>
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
          </>
        )}
      </div>

      {denunciarPost && (
        <Denunciar
          alvoTipo="post"
          alvoTexto={textoDenunciaPost}
          onEnviar={(motivo, detalhe) => {
            onDenunciar({ tipo: 'post', id: post.id, texto: textoDenunciaPost }, motivo, detalhe);
            setDenunciarPost(false);
          }}
          onCancelar={() => setDenunciarPost(false)}
        />
      )}

      {mostrarComentarios && (
        <div className="comentarios">
          {post.comentarios.length === 0 && (
            <p style={{ color: 'var(--muted)' }}>Ainda não há comentários. Seja o primeiro!</p>
          )}
          {post.comentarios.map((c) => (
            <div key={c.id} className="comentario">
              <div className="avatar" style={{ width: 36, height: 36, fontSize: '0.95rem' }}>
                {(c.autor || perfil.nome).charAt(0).toUpperCase()}
              </div>
              <div className="comentario-corpo">
                <div>
                  <span className="comentario-autor">{c.autor || perfil.nome}</span>{' '}
                  <span className="comentario-tempo">{tempoRelativo(c.criadoEm)}</span>
                </div>
                <div><TextoComMencoes texto={c.texto} /></div>
                <button
                  type="button"
                  className="acao-btn"
                  style={{ padding: '4px 6px', fontSize: '0.85rem' }}
                  onClick={() => setDenunciarComentarioId(denunciarComentarioId === c.id ? null : c.id)}
                >
                  🚩 Denunciar comentário
                </button>
                {denunciarComentarioId === c.id && (
                  <Denunciar
                    alvoTipo="comentario"
                    alvoTexto={c.texto}
                    onEnviar={(motivo, detalhe) => {
                      onDenunciar({ tipo: 'comentario', id: `${post.id}:${c.id}`, texto: c.texto }, motivo, detalhe);
                      setDenunciarComentarioId(null);
                    }}
                    onCancelar={() => setDenunciarComentarioId(null)}
                  />
                )}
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
