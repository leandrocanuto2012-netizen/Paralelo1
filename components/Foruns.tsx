import { useRef, useState } from 'react';
import type { Acessibilidade, Topico } from '../lib/types';
import { COMUNIDADES, tempoRelativo } from '../lib/types';
import { descrever, falar } from '../lib/voz';
import IconeRede from './IconeRede';

interface Props {
  topicos: Topico[];
  config: Acessibilidade;
  onCriarTopico: (input: { titulo: string; texto: string; comunidade: string | null; audiodescricao?: string; foto?: string; fotoDescricao?: string }) => string | null;
  onResponder: (topicoId: string, texto: string) => string | null;
  onExcluirTopico: (topicoId: string) => void;
}

export default function Foruns({ topicos, config, onCriarTopico, onResponder, onExcluirTopico }: Props) {
  const [titulo, setTitulo] = useState('');
  const [texto, setTexto] = useState('');
  const [comunidade, setComunidade] = useState('');
  const [audiodescricao, setAudiodescricao] = useState('');
  const [foto, setFoto] = useState<string | undefined>();
  const [fotoDescricao, setFotoDescricao] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [respostas, setRespostas] = useState<Record<string, string>>({});
  const [abertos, setAbertos] = useState<Record<string, boolean>>({});
  const inputFoto = useRef<HTMLInputElement>(null);

  const escolherFoto = (arquivo: File | undefined) => {
    if (!arquivo) return;
    const leitor = new FileReader();
    leitor.onload = () => setFoto(String(leitor.result));
    leitor.readAsDataURL(arquivo);
  };

  const criar = () => {
    const msg = onCriarTopico({
      titulo,
      texto,
      comunidade: comunidade || null,
      audiodescricao: audiodescricao || undefined,
      foto,
      fotoDescricao: foto ? fotoDescricao : undefined,
    });
    if (msg) {
      setErro(msg);
      return;
    }
    setErro(null);
    setTitulo('');
    setTexto('');
    setComunidade('');
    setAudiodescricao('');
    setFoto(undefined);
    setFotoDescricao('');
    void falar('Tópico publicado no fórum!', config);
  };

  const responder = (topicoId: string) => {
    const msg = onResponder(topicoId, respostas[topicoId] || '');
    if (msg) {
      setErro(msg);
      return;
    }
    setErro(null);
    setRespostas((r) => ({ ...r, [topicoId]: '' }));
  };

  return (
    <div>
      <div className="card">
        <h2>Fóruns</h2>
        <p className="card-sub">Converse por tópicos, com audiodescrição em tudo.</p>
        {erro && <div className="erro" role="alert">{erro}</div>}
        <div className="campo">
          <label htmlFor="topico-titulo">Título do tópico</label>
          <input id="topico-titulo" type="text" value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Sobre o que você quer conversar?" />
        </div>
        <div className="campo">
          <label htmlFor="topico-texto">Texto</label>
          <textarea id="topico-texto" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Escreva o conteúdo do tópico…" />
        </div>
        <div className="campo">
          <label htmlFor="topico-comunidade">Comunidade (opcional)</label>
          <select id="topico-comunidade" value={comunidade} onChange={(e) => setComunidade(e.target.value)}>
            <option value="">Sem comunidade</option>
            {COMUNIDADES.map((c) => (
              <option key={c.nome} value={c.nome}>{c.nome}</option>
            ))}
          </select>
        </div>
        <div className="campo">
          <label htmlFor="topico-audio">Audiodescrição (opcional)</label>
          <input id="topico-audio" type="text" value={audiodescricao} onChange={(e) => setAudiodescricao(e.target.value)} placeholder="Descreva o assunto em áudio para quem ouve" />
        </div>
        <div className="campo">
          <label>Foto (opcional)</label>
          <input ref={inputFoto} type="file" accept="image/*" onChange={(e) => escolherFoto(e.target.files?.[0])} />
          {foto && (
            <>
              <img src={foto} alt="Pré-visualização da foto do tópico" style={{ marginTop: 10, borderRadius: 12, maxHeight: 200 }} />
              <div className="campo" style={{ marginTop: 10 }}>
                <label htmlFor="topico-foto-descricao">Descrição da foto (obrigatória)</label>
                <input id="topico-foto-descricao" type="text" value={fotoDescricao} onChange={(e) => setFotoDescricao(e.target.value)} placeholder="Descreva a foto para quem não pode ver" />
              </div>
            </>
          )}
        </div>
        <button type="button" className="btn" onClick={criar}>Publicar tópico</button>
      </div>

      {topicos.length === 0 && (
        <div className="card vazio">
          <div className="vazio-icone">💬</div>
          <p><strong>Nenhum tópico ainda.</strong></p>
          <p>Crie o primeiro tópico no formulário acima.</p>
        </div>
      )}

      {topicos.map((t) => (
        <article key={t.id} className="card">
          <h2>{t.titulo}</h2>
          <p className="post-meta" style={{ margin: '4px 0 10px' }}>
            {t.comunidade || 'Sem comunidade'} · {tempoRelativo(t.criadoEm)}
          </p>
          <p style={{ whiteSpace: 'pre-wrap' }}>{t.texto}</p>
          {t.audiodescricao && <p style={{ color: 'var(--muted)', marginTop: 8 }}>Audiodescrição: {t.audiodescricao}</p>}
          {t.foto && (
            <figure className="post-foto">
              <img src={t.foto} alt={t.fotoDescricao || 'Foto do tópico'} />
              {t.fotoDescricao && <figcaption>Descrição da foto: {t.fotoDescricao}</figcaption>}
            </figure>
          )}
          <div className="post-acoes">
            <button type="button" className="acao-btn" onClick={() => void descrever(t.texto, config)}>🔊 Ouvir tópico</button>
            {t.audiodescricao && (
              <button type="button" className="acao-btn" onClick={() => void descrever(t.audiodescricao!, config)}>🔊 Ouvir audiodescrição</button>
            )}
            {t.fotoDescricao && (
              <button type="button" className="acao-btn" onClick={() => void descrever(t.fotoDescricao!, config)}>🔊 Ouvir descrição da foto</button>
            )}
            <button
              type="button"
              className="acao-btn"
              onClick={() => {
                const textoW = encodeURIComponent(`${t.titulo} — ${t.texto} (via ParaLelo)`);
                window.open(`https://wa.me/?text=${textoW}`, '_blank');
              }}
            >
              <IconeRede rede="whatsapp" /> WhatsApp
            </button>
            <button type="button" className="acao-btn" onClick={() => setAbertos((a) => ({ ...a, [t.id]: !a[t.id] }))}>
              💬 Responder ({t.respostas.length})
            </button>
            <button type="button" className="acao-btn" onClick={() => onExcluirTopico(t.id)}>
              🗑 Excluir tópico
            </button>
          </div>
          {abertos[t.id] && (
            <div className="comentarios">
              {t.respostas.map((r) => (
                <div key={r.id} className="comentario">
                  <div className="comentario-corpo">
                    <div className="comentario-tempo">{tempoRelativo(r.criadoEm)}</div>
                    <div>{r.texto}</div>
                    <button type="button" className="acao-btn" onClick={() => void descrever(r.texto, config)}>🔊 Ouvir resposta</button>
                  </div>
                </div>
              ))}
              <div className="comentario-form">
                <input
                  type="text"
                  value={respostas[t.id] || ''}
                  onChange={(e) => setRespostas((r) => ({ ...r, [t.id]: e.target.value }))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') responder(t.id);
                  }}
                  placeholder="Escreva sua resposta…"
                  aria-label="Escreva sua resposta"
                />
                <button type="button" className="btn pequeno" onClick={() => responder(t.id)}>Responder</button>
              </div>
            </div>
          )}
        </article>
      ))}
    </div>
  );
}
