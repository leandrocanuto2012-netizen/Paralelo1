import type { Acessibilidade, AlvoDenuncia, MotivoDenuncia, Perfil, Post, Reacao } from '../lib/types';
import PostCard from './PostCard';

interface Props {
  posts: Post[];
  perfil: Perfil;
  config: Acessibilidade;
  onReagir: (postId: string, reacao: Reacao) => void;
  onComentar: (postId: string, texto: string) => void;
  onSalvar: (postId: string) => void;
  onExcluir: (postId: string) => void;
  onDenunciar: (alvo: { tipo: AlvoDenuncia; id: string; texto: string }, motivo: MotivoDenuncia, detalhe?: string) => void;
  // Selo Verificado do autor (laudo aprovado).
  verificado?: boolean;
}

export default function Salvos({ posts, perfil, config, onReagir, onComentar, onSalvar, onExcluir, onDenunciar, verificado = false }: Props) {
  const salvos = posts.filter((p) => p.salvo);
  return (
    <div>
      <div className="card">
        <h2>Salvos</h2>
        <p className="card-sub">Os posts que você guardou para ver depois.</p>
      </div>
      {salvos.length === 0 && (
        <div className="card vazio">
          <div className="vazio-icone">☆</div>
          <p><strong>Nenhum post salvo ainda.</strong></p>
          <p>Para salvar um post, toque em “Salvar” embaixo dele no Início. Ele aparece aqui.</p>
        </div>
      )}
      {salvos.map((p) => (
        <PostCard key={p.id} post={p} perfil={perfil} config={config} verificado={verificado} onReagir={onReagir} onComentar={onComentar} onSalvar={onSalvar} onExcluir={onExcluir} onDenunciar={onDenunciar} />
      ))}
    </div>
  );
}
