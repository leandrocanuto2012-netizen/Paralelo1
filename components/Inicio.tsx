import { useRef, useState } from 'react';
import type { Acessibilidade, CorPost, Momento, Perfil, Post, Reacao } from '../lib/types';
import { COMUNIDADES, CORES_POST } from '../lib/types';
import { momentosAtivos } from '../lib/store';
import PostCard from './PostCard';
import { descrever, falar } from '../lib/voz';

interface Props {
  perfil: Perfil;
  posts: Post[];
  momentos: Momento[];
  config: Acessibilidade;
  onCriarPost: (input: { texto: string; cor: CorPost; comunidade: string | null; foto?: string; fotoDescricao?: string }) => string | null;
  onCriarMomento: (input: { texto?: string; foto?: string; fotoDescricao?: string }) => string | null;
  onReagir: (postId: string, reacao: Reacao) => void;
  onComentar: (postId: string, texto: string) => void;
  onSalvar: (postId: string) => void;
  onExcluir: (postId: string) => void;
}

function lerArquivoComoDataUrl(arquivo: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(String(leitor.result));
    leitor.onerror = () => reject(new Error('Não consegui ler a foto.'));
    leitor.readAsDataURL(arquivo);
  });
}

export default function Inicio({
  perfil,
  posts,
  momentos,
  config,
  onCriarPost,
  onCriarMomento,
  onReagir,
  onComentar,
  onSalvar,
  onExcluir,
}: Props) {
  const [texto, setTexto] = useState('');
  const [cor, setCor] = useState<CorPost>('verde');
  const [comunidade, setComunidade] = useState<string>('');
  const [foto, setFoto] = useState<string | undefined>();
  const [fotoDescricao, setFotoDescricao] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [descrevendo, setDescrevendo] = useState(false);
  const [filtro, setFiltro] = useState<string>('Tudo');
  const [momentoAberto, setMomentoAberto] = useState(false);
  const [momentoTexto, setMomentoTexto] = useState('');
  const [momentoFoto, setMomentoFoto] = useState<string | undefined>();
  const [momentoDescricao, setMomentoDescricao] = useState('');
  const [momentoSelecionado, setMomentoSelecionado] = useState<Momento | null>(null);
  const inputFoto = useRef<HTMLInputElement>(null);
  const inputMomentoFoto = useRef<HTMLInputElement>(null);

  const ativos = momentosAtivos(momentos);
  const comunidadesDoFeed = ['Tudo', ...Array.from(new Set(posts.map((p) => p.comunidade).filter(Boolean) as string[]))];
  const filtrados = filtro === 'Tudo' ? posts : posts.filter((p) => p.comunidade === filtro);

  const escolherFoto = async (arquivo: File | undefined, onde: 'post' | 'momento') => {
    if (!arquivo) return;
    try {
      const dataUrl = await lerArquivoComoDataUrl(arquivo);
      if (onde === 'post') setFoto(dataUrl);
      else setMomentoFoto(dataUrl);
    } catch {
      setErro('Não consegui ler a foto. Tente outra imagem.');
    }
  };

  const descreverComMetaAI = async () => {
    if (!foto) return;
    setDescrevendo(true);
    try {
      const resp = await fetch('/api/descrever', { method: 'POST' });
      const dados = await resp.json();
      if (!resp.ok) {
        setErro(dados.erro || 'A descrição automática não está disponível agora.');
      }
    } catch {
      setErro('Não consegui falar com a descrição automática agora. Escreva a descrição à mão.');
    } finally {
      setDescrevendo(false);
    }
  };

  const publicar = () => {
    const msg = onCriarPost({
      texto,
      cor,
      comunidade: comunidade || null,
      foto,
      fotoDescricao: foto ? fotoDescricao : undefined,
    });
    if (msg) {
      setErro(msg);
      return;
    }
    setErro(null);
    setTexto('');
    setFoto(undefined);
    setFotoDescricao('');
    setComunidade('');
    void falar('Post publicado!', config);
  };

  const publicarMomento = () => {
    const msg = onCriarMomento({ texto: momentoTexto, foto: momentoFoto, fotoDescricao: momentoFoto ? momentoDescricao : undefined });
    if (msg) {
      setErro(msg);
      return;
    }
    setErro(null);
    setMomentoAberto(false);
    setMomentoTexto('');
    setMomentoFoto(undefined);
    setMomentoDescricao('');
    void falar('Momento publicado! Ele fica no ar por 24 horas.', config);
  };

  return (
    <div>
      <section aria-label="Momentos">
        <div className="momentos">
          <button type="button" className="momento" onClick={() => setMomentoAberto((v) => !v)}>
            <span className="momento-circulo" aria-hidden="true">＋</span>
            <span className="momento-nome">Novo momento</span>
          </button>
          {ativos.map((m) => (
            <button key={m.id} type="button" className="momento" onClick={() => setMomentoSelecionado(m)}>
              <span className="momento-circulo" aria-hidden="true">
                {m.foto ? <img src={m.foto} alt={m.fotoDescricao || 'Foto do momento'} /> : '◐'}
              </span>
              <span className="momento-nome">{m.texto ? m.texto.slice(0, 12) : 'Momento'}</span>
            </button>
          ))}
        </div>
        {ativos.length === 0 && !momentoAberto && (
          <p className="momento-vazio">Nenhum momento agora. Toque em “Novo momento” para publicar um — ele fica no ar por 24 horas.</p>
        )}
      </section>

      {momentoAberto && (
        <div className="card">
          <h2>Novo momento</h2>
          <p className="card-sub">Uma foto ou um recado rápido, válido por 24 horas.</p>
          {erro && <div className="erro" role="alert">{erro}</div>}
          <div className="campo">
            <label htmlFor="momento-texto">Texto do momento (opcional)</label>
            <input id="momento-texto" type="text" value={momentoTexto} onChange={(e) => setMomentoTexto(e.target.value)} maxLength={140} placeholder="O que está rolando?" />
          </div>
          <div className="campo">
            <label>Foto (opcional)</label>
            <input ref={inputMomentoFoto} type="file" accept="image/*" onChange={(e) => void escolherFoto(e.target.files?.[0], 'momento')} />
            {momentoFoto && (
              <>
                <img src={momentoFoto} alt="Pré-visualização do momento" style={{ marginTop: 10, borderRadius: 12, maxHeight: 220 }} />
                <div className="campo" style={{ marginTop: 10 }}>
                  <label htmlFor="momento-descricao">Descrição da foto (obrigatória)</label>
                  <input id="momento-descricao" type="text" value={momentoDescricao} onChange={(e) => setMomentoDescricao(e.target.value)} placeholder="Descreva a foto para quem não pode ver" />
                </div>
              </>
            )}
          </div>
          <button type="button" className="btn" onClick={publicarMomento}>Publicar momento</button>{' '}
          <button type="button" className="btn secundario" onClick={() => setMomentoAberto(false)}>Cancelar</button>
        </div>
      )}

      {momentoSelecionado && (
        <div className="card" role="dialog" aria-label="Momento">
          <h2>Momento</h2>
          {momentoSelecionado.texto && <p style={{ margin: '10px 0' }}>{momentoSelecionado.texto}</p>}
          {momentoSelecionado.foto && (
            <figure className="post-foto">
              <img src={momentoSelecionado.foto} alt={momentoSelecionado.fotoDescricao || 'Foto do momento'} />
              {momentoSelecionado.fotoDescricao && <figcaption>Descrição da foto: {momentoSelecionado.fotoDescricao}</figcaption>}
            </figure>
          )}
          <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
            <button type="button" className="btn secundario" onClick={() => void descrever(momentoSelecionado.fotoDescricao || momentoSelecionado.texto || 'Momento sem descrição.', config)}>Ouvir descrição</button>
            <button type="button" className="btn secundario" onClick={() => setMomentoSelecionado(null)}>Fechar</button>
          </div>
        </div>
      )}

      <section className="composer" aria-label="Criar post">
        <label htmlFor="composer-texto" style={{ fontWeight: 800 }}>O que está acontecendo no seu mundo?</label>
        <textarea
          id="composer-texto"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          maxLength={500}
          placeholder="Conte para a sua rede…"
          aria-label="O que está acontecendo no seu mundo?"
        />
        <div className="contador">{texto.length}/500</div>
        {erro && <div className="erro" role="alert">{erro}</div>}
        {foto && (
          <div style={{ marginTop: 12 }}>
            <img src={foto} alt="Pré-visualização da foto do post" style={{ borderRadius: 12, maxHeight: 240 }} />
            <div className="campo" style={{ marginTop: 10 }}>
              <label htmlFor="foto-descricao">Descrição da foto (obrigatória)</label>
              <input
                id="foto-descricao"
                type="text"
                value={fotoDescricao}
                onChange={(e) => setFotoDescricao(e.target.value)}
                placeholder="Descreva a foto para quem não pode ver"
              />
              <p className="ajuda">A descrição é obrigatória por acessibilidade. Mínimo de 3 caracteres.</p>
            </div>
            <button type="button" className="btn secundario pequeno" onClick={descreverComMetaAI} disabled={descrevendo}>
              {descrevendo ? 'Descrevendo…' : 'Descrever com Meta AI'}
            </button>{' '}
            <button type="button" className="btn secundario pequeno" onClick={() => { setFoto(undefined); setFotoDescricao(''); }}>
              Remover foto
            </button>
          </div>
        )}
        <div className="composer-acoes">
          <input ref={inputFoto} type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => void escolherFoto(e.target.files?.[0], 'post')} />
          <button type="button" className="btn secundario" onClick={() => inputFoto.current?.click()}>
            📷 Foto
          </button>
          <div className="cores" role="group" aria-label="Cor do post">
            {CORES_POST.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`cor-dot ${cor === c.id ? 'selecionada' : ''}`}
                style={{ background: c.fundo, borderColor: c.borda }}
                title={c.nome}
                aria-label={`Cor ${c.nome}`}
                aria-pressed={cor === c.id}
                onClick={() => setCor(c.id)}
              />
            ))}
          </div>
          <select className="select-comunidade" value={comunidade} onChange={(e) => setComunidade(e.target.value)} aria-label="Comunidade do post">
            <option value="">Sem comunidade</option>
            {COMUNIDADES.map((c) => (
              <option key={c.nome} value={c.nome}>{c.nome}</option>
            ))}
          </select>
          <span style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={publicar}>Publicar</button>
        </div>
      </section>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }} role="group" aria-label="Filtrar por comunidade">
        {comunidadesDoFeed.map((c) => (
          <button key={c} type="button" className={`chip ${filtro === c ? '' : 'cinza'}`} onClick={() => setFiltro(c)} aria-pressed={filtro === c}>
            {c}
          </button>
        ))}
      </div>

      <section aria-label="Feed">
        {filtrados.length === 0 && (
          <div className="card vazio">
            <div className="vazio-icone">🌱</div>
            <p><strong>Nenhum post por aqui ainda.</strong></p>
            <p>Escreva o primeiro post no compositor acima.</p>
          </div>
        )}
        {filtrados.map((p) => (
          <PostCard key={p.id} post={p} perfil={perfil} config={config} onReagir={onReagir} onComentar={onComentar} onSalvar={onSalvar} onExcluir={onExcluir} />
        ))}
      </section>
    </div>
  );
}
