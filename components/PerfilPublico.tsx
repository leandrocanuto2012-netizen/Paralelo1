// Perfil público clicável: abre qualquer perfil e mostra só as
// postagens públicas liberadas dele. Privado/invisível/bloqueado/
// retido não aparece (banco + filtro em buscarPerfilPublicoBanco).
import { useEffect, useState } from 'react';
import { buscarPerfilPublicoBanco, type PerfilPublicoBanco } from '../lib/banco';
import CarrosselFotos from './CarrosselFotos';
import TextoComMencoes from './TextoComMencoes';
import { normalizarFotos } from '../lib/fotos';

export default function PerfilPublico({ perfilId, onFechar }: { perfilId: string; onFechar: () => void }) {
  const [perfil, setPerfil] = useState<PerfilPublicoBanco | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    buscarPerfilPublicoBanco(perfilId)
      .then((r) => { if (!vivo) return; setPerfil(r.perfil); setErro(r.perfil ? null : r.mensagem || 'Esse perfil não está público.'); })
      .catch(() => { if (vivo) setErro('Não foi possível carregar esse perfil agora.'); });
    return () => { vivo = false; };
  }, [perfilId]);
  return (
    <div role="dialog" aria-modal="true" aria-label="Perfil público" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.55)', zIndex: 80, overflowY: 'auto', padding: 16 }}>
      <div className="card" style={{ maxWidth: 640, margin: '24px auto' }}>
        <button type="button" className="btn secundario pequeno" onClick={onFechar} style={{ float: 'right' }}>Fechar ✕</button>
        {!perfil && !erro && <p>Carregando perfil…</p>}
        {erro && <p role="status">{erro}</p>}
        {perfil && (
          <>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <div className="avatar" style={{ background: '#128C7E', width: 56, height: 56, fontSize: 24 }}>
                {perfil.foto ? <img src={perfil.foto} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} /> : perfil.nome.trim()[0]?.toUpperCase()}
              </div>
              <div>
                <h2 style={{ margin: 0 }}>{perfil.nome}</h2>
                {perfil.usuario && <div className="lista-item-sub">{perfil.usuario} · {perfil.tipoConta === 'empresarial' ? 'Conta empresarial/clínica' : 'Conta pessoal'}</div>}
              </div>
            </div>
            {perfil.privado ? (
              <div role="status" style={{ marginTop: 16, textAlign: 'center', padding: '20px 12px', border: '1.5px solid var(--borda-forte)', borderRadius: 16 }}>
                <p style={{ fontSize: '1.6rem', margin: 0 }} aria-hidden="true">🔒</p>
                <p><strong>Este perfil é privado.</strong></p>
                <p style={{ color: 'var(--muted)' }}>As postagens e os dados desta pessoa não aparecem para quem não tem acesso.</p>
              </div>
            ) : (<>
            {perfil.bio && <p style={{ marginTop: 12 }}>{perfil.bio}</p>}
            <h3 style={{ margin: '18px 0 8px' }}>Postagens públicas ({perfil.posts.length})</h3>
            {perfil.posts.length === 0 && <p style={{ color: 'var(--muted)' }}>Nenhuma postagem pública ainda.</p>}
            {perfil.posts.map((post) => (
              <article key={post.id} className="lista-item" style={{ display: 'block' }}>
                {post.texto && <p style={{ margin: '4px 0' }}><TextoComMencoes texto={post.texto} /></p>}
                <CarrosselFotos fotos={normalizarFotos(post.fotos, post.foto, post.fotoDescricao)} />
                <div className="lista-item-sub">{post.criadoEm ? new Date(post.criadoEm).toLocaleString('pt-BR') : ''}</div>
              </article>
            ))}
            </>)}
          </>
        )}
      </div>
    </div>
  );
}
