import { useState } from 'react';
import type { Acessibilidade, Post } from '../lib/types';
import { COMUNIDADES } from '../lib/types';
import { descrever, falar } from '../lib/voz';
import IconeRede from './IconeRede';

interface Props {
  posts: Post[];
  memberships: string[];
  config: Acessibilidade;
  onAlternarMembership: (comunidade: string) => void;
  // Assuntos de interesse marcados pela pessoa (salvos no perfil).
  interesses: string[];
  onAlternarInteresse: (assunto: string) => void;
}

export default function Explorar({ posts, memberships, config, onAlternarMembership, interesses: interessesProp, onAlternarInteresse }: Props) {
  const [busca, setBusca] = useState('');
  const interesses = Array.isArray(interessesProp) ? interessesProp : [];

  const termo = busca.trim().toLowerCase();
  const resultados = termo
    ? posts.filter(
        (p) =>
          (p.texto || '').toLowerCase().includes(termo) ||
          (p.comunidade || '').toLowerCase().includes(termo),
      )
    : [];

  const chamarWhatsApp = (comunidade: string) => {
    const texto = encodeURIComponent(`Olá! Quero participar da comunidade ${comunidade} no ParaLelo.`);
    window.open(`https://wa.me/?text=${texto}`, '_blank');
  };

  return (
    <div>
      <div className="card">
        <h2>Explorar</h2>
        <p className="card-sub">Busque nos seus posts e descubra as comunidades do ParaLelo.</p>
        <div className="campo">
          <label htmlFor="busca-posts">Buscar nos seus posts</label>
          <input
            id="busca-posts"
            type="text"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Digite uma palavra…"
          />
        </div>
        {termo && (
          <div>
            <p style={{ fontWeight: 700, marginBottom: 8 }}>
              {`${resultados.length} ${resultados.length === 1 ? 'resultado' : 'resultados'} para “${busca}”`}
            </p>
            {resultados.length === 0 && <p style={{ color: 'var(--muted)' }}>Nenhum post com essa palavra.</p>}
            {resultados.map((p) => (
              <div key={p.id} className="lista-item">
                <div className="lista-item-corpo">
                  <div className="lista-item-titulo">{p.texto}</div>
                  <div className="lista-item-sub">{p.comunidade || 'Sem comunidade'}</div>
                </div>
                <button type="button" className="btn secundario pequeno" onClick={() => void descrever(p.texto, config)}>
                  Ouvir
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card">
        <h2>Comunidades</h2>
        <p className="card-sub">Entre para acompanhar e participar. {`Você já participa de ${memberships.length}.`} Marque com ★ os assuntos que são do seu interesse — o feed “Assuntos de interesse” mostra só posts sobre eles.</p>
        {COMUNIDADES.map((c) => {
          const participando = memberships.includes(c.nome);
          const ehInteresse = interesses.includes(c.nome);
          return (
            <div key={c.nome} className="lista-item">
              <div className="avatar" aria-hidden="true" style={{ width: 44, height: 44, fontSize: '1rem' }}>
                {c.nome.charAt(0)}
              </div>
              <div className="lista-item-corpo">
                <div className="lista-item-titulo">{c.nome}</div>
                <div className="lista-item-sub">{c.descricao}</div>
              </div>
              <button
                type="button"
                className={`btn pequeno ${participando ? 'secundario' : ''}`}
                onClick={() => onAlternarMembership(c.nome)}
                aria-pressed={participando}
              >
                {participando ? 'Participando ✓' : 'Entrar'}
              </button>
              <button
                type="button"
                className={`btn pequeno ${ehInteresse ? '' : 'secundario'}`}
                onClick={() => onAlternarInteresse(c.nome)}
                aria-pressed={ehInteresse}
                aria-label={`Marcar ${c.nome} como assunto de interesse`}
              >
                {ehInteresse ? '★ Interesse' : '☆ Interesse'}
              </button>
              <button type="button" className="btn secundario pequeno" onClick={() => chamarWhatsApp(c.nome)}>
                <IconeRede rede="whatsapp" /> Chamar no WhatsApp
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
