import { useEffect, useRef, useState } from 'react';
import type { Acessibilidade, AlvoDenuncia, MotivoDenuncia, Topico } from '../lib/types';
import { COMUNIDADES, tempoRelativo } from '../lib/types';
import { descrever, falar } from '../lib/voz';
import { verificarMidia } from '../lib/filtro-midia';
import IconeRede from './IconeRede';
import Denunciar from './Denunciar';
import BotaoDescricaoMeta from './BotaoDescricaoMeta';
import {
  buscarForunsBanco, entrarForumBanco, listarMuralBanco, publicarMuralBanco, excluirMuralBanco,
  type ForumBusca, type TopicoBusca, type PublicacaoMural,
} from '../lib/banco';

interface Props {
  topicos: Topico[];
  config: Acessibilidade;
  onCriarTopico: (input: { titulo: string; texto: string; comunidade: string | null; audiodescricao?: string; foto?: string; fotoDescricao?: string }) => string | null;
  onResponder: (topicoId: string, texto: string) => string | null;
  onExcluirTopico: (topicoId: string) => void;
  onDenunciar?: (alvo: { tipo: AlvoDenuncia; id: string; texto: string }, motivo: MotivoDenuncia, detalhe?: string) => void;
  onMidiaRetida?: (motivo: string) => void;
}


function BuscaForuns({ config }: { config: Acessibilidade }) {
  const [termo, setTermo] = useState('');
  const [foruns, setForuns] = useState<ForumBusca[]>([]);
  const [topicos, setTopicos] = useState<TopicoBusca[]>([]);
  const [estado, setEstado] = useState<'buscando' | 'sem-sessao' | 'vazio' | 'erro' | 'ok'>('buscando');
  const [msg, setMsg] = useState<string | null>(null);
  const [abertoId, setAbertoId] = useState<string | null>(null);
  const seq = useRef(0);
  const procurar = async (busca: string) => {
    const minhaSeq = ++seq.current;
    setEstado('buscando');
    const r = await buscarForunsBanco(busca).catch(() => ({ estado: 'erro' as const, foruns: [], topicos: [], mensagem: 'Sem conexão agora para buscar.' }));
    if (minhaSeq !== seq.current) return;
    setForuns(r.foruns); setTopicos(r.topicos);
    if (r.estado === 'sem-sessao') {
      setEstado('sem-sessao');
      setMsg('Entre na sua conta ParaLelo (Perfil → Conta ParaLelo) para procurar fóruns cadastrados. Sem entrar, nenhuma busca é fingida.');
    } else if (r.estado === 'erro') {
      setEstado('erro'); setMsg(r.mensagem || 'Não foi possível concluir agora a busca agora. Tente de novo.');
    } else if (!r.foruns.length && !r.topicos.length) {
      setEstado('vazio'); setMsg('Nenhum fórum ou tópico cadastrado encontrado com essa busca.');
    } else { setEstado('ok'); setMsg(null); }
  };
  useEffect(() => {
    const t = setTimeout(() => void procurar(termo), 450);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [termo]);
  const entrar = async (f: ForumBusca) => {
    const r = await entrarForumBanco(f.id).catch(() => ({ ok: false, mensagem: 'Sem conexão agora. Nada foi fingido.' }));
    setMsg(r.mensagem); setEstado(r.ok ? 'ok' : 'erro');
    if (r.ok) void falar(r.mensagem, config);
  };
  return (
    <div className="card">
      <h3 style={{ margin: '8px 0 6px' }}>Procurar fórum / Localizar fórum</h3>
      <p style={{ color: 'var(--muted)', fontSize: '0.95rem', marginBottom: 12 }}>
        Só aparece fórum e tópico realmente cadastrado do ParaLelo. A busca não cria fórum nenhum.
      </p>
      <div className="campo">
        <label htmlFor="procurar-forum">Nome ou tema do fórum</label>
        <input id="procurar-forum" type="search" value={termo} onChange={(e) => setTermo(e.target.value)}
          placeholder="Ex.: acessibilidade, saúde, São José" autoComplete="off" />
      </div>
      <button type="button" className="btn" onClick={() => void procurar(termo)} disabled={estado === 'buscando'}>
        {estado === 'buscando' ? 'Procurando…' : 'Procurar fórum'}
      </button>
      {msg && <p className="ajuda" role="status" style={{ marginTop: 12 }}>{msg}</p>}
      {foruns.map((f) => (
        <div key={f.id} className="lista-item" style={{ flexWrap: 'wrap', marginTop: 10 }}>
          <div className="avatar" style={{ background: '#128C7E' }} aria-hidden="true">{f.nome.trim()[0]?.toUpperCase() || '?'}</div>
          <div className="lista-item-corpo">
            <div className="lista-item-titulo">{f.nome}</div>
            {f.descricao && <div className="lista-item-sub">{f.descricao}</div>}
          </div>
          <button type="button" className="btn secundario pequeno"
            onClick={() => void descrever(`Fórum ${f.nome}. ${f.descricao || ''}`, config)}>Ouvir</button>
          <button type="button" className="btn pequeno" onClick={() => void entrar(f)}>Entrar no fórum</button>
        </div>
      ))}
      {topicos.map((t) => (
        <div key={t.id} className="lista-item" style={{ flexWrap: 'wrap', marginTop: 10 }}>
          <div className="lista-item-corpo">
            <div className="lista-item-titulo">{t.titulo}</div>
            <div className="lista-item-sub">{[t.comunidade, t.autor, tempoRelativo(t.criadoEm)].filter(Boolean).join(' · ')}</div>
            {abertoId === t.id && <div className="lista-item-sub" style={{ whiteSpace: 'pre-wrap' }}>{t.texto}</div>}
          </div>
          <button type="button" className="btn secundario pequeno"
            onClick={() => void descrever(`${t.titulo}. ${t.texto}`, config)}>Ouvir tópico</button>
          <button type="button" className="btn pequeno" onClick={() => setAbertoId(abertoId === t.id ? null : t.id)}>
            {abertoId === t.id ? 'Fechar tópico' : 'Abrir tópico'}
          </button>
        </div>
      ))}
    </div>
  );
}

function MuralForuns({ config, onDenunciar, onMidiaRetida }: { config: Acessibilidade; onDenunciar?: Props['onDenunciar']; onMidiaRetida?: Props['onMidiaRetida'] }) {
  const [publicacoes, setPublicacoes] = useState<PublicacaoMural[]>([]);
  const [estado, setEstado] = useState<'carregando' | 'sem-sessao' | 'vazio' | 'erro' | 'ok'>('carregando');
  const [msg, setMsg] = useState<string | null>(null);
  const [titulo, setTitulo] = useState('');
  const [texto, setTexto] = useState('');
  const [foto, setFoto] = useState<string | undefined>();
  const [fotoDescricao, setFotoDescricao] = useState('');
  const [publicando, setPublicando] = useState(false);
  const [denunciarId, setDenunciarId] = useState<string | null>(null);
  const inputFoto = useRef<HTMLInputElement>(null);

  const carregar = async () => {
    const r = await listarMuralBanco().catch(() => ({ estado: 'erro' as const, publicacoes: [], mensagem: 'Sem conexão agora para abrir o mural.' }));
    setPublicacoes(r.publicacoes);
    if (r.estado === 'sem-sessao') {
      setEstado('sem-sessao');
      setMsg('Entre na sua conta ParaLelo (Perfil → Conta ParaLelo) para ver e publicar no mural. Sem entrar, nenhum mural é fingido.');
    } else if (r.estado === 'erro') {
      setEstado('erro'); setMsg(r.mensagem || 'Não foi possível concluir agora abrir o mural agora.');
    } else if (!r.publicacoes.length) {
      setEstado('vazio'); setMsg('Nenhum aviso no mural ainda. Publique o primeiro aviso abaixo.');
    } else { setEstado('ok'); setMsg(null); }
  };
  useEffect(() => { void carregar(); }, []);

  const escolherFoto = (arquivo: File | undefined) => {
    if (!arquivo) return;
    const leitor = new FileReader();
    leitor.onload = () => setFoto(String(leitor.result));
    leitor.readAsDataURL(arquivo);
  };
  const publicar = async () => {
    setPublicando(true);
    try {
      if (foto) {
        const filtro = await verificarMidia({ tipo: 'foto', contexto: 'mural', descricao: fotoDescricao, texto, midia: foto }).catch(() => null);
        if (filtro?.decisao === 'bloquear') {
          onMidiaRetida?.(filtro.motivo);
          setMsg(filtro.mensagem);
          setPublicando(false);
          return;
        }
        if (!filtro || filtro.decisao !== 'liberar') {
          // Retido GRAVA no banco: Admin aprova e republica de verdade.
          const r = await publicarMuralBanco({ titulo, texto, foto, fotoDescricao, statusModeracao: 'retido' })
            .catch(() => ({ ok: false, mensagem: 'Sem conexão agora. Nada foi fingido.' }));
          onMidiaRetida?.(filtro?.motivo || 'erro-filtro-retem');
          setMsg(r.mensagem);
          if (r.ok) { setTitulo(''); setTexto(''); setFoto(undefined); setFotoDescricao(''); await carregar(); }
          setPublicando(false);
          return;
        }
      }
    const r = await publicarMuralBanco({ titulo, texto, foto, fotoDescricao }).catch(() => ({ ok: false, mensagem: 'Sem conexão agora. Nada foi fingido.' }));
      setMsg(r.mensagem); setEstado(r.ok ? 'ok' : 'erro');
      if (r.ok) {
        setTitulo(''); setTexto(''); setFoto(undefined); setFotoDescricao('');
        void falar(r.mensagem, config);
        await carregar();
      }
    } finally { setPublicando(false); }
  };
  const apagar = async (pub: PublicacaoMural) => {
    const okApagar = await excluirMuralBanco(pub.id).catch(() => false);
    if (!okApagar) {
      setEstado('erro');
      setMsg('Esta publicação não foi apagada (só o dono ou o administrador apaga).');
      return;
    }
    setMsg('Publicação apagada do mural no ParaLelo.');
    await carregar();
  };

  return (
    <div className="card">
      <h3 style={{ margin: '8px 0 6px' }}>Mural de avisos dos Fóruns</h3>
      <p style={{ color: 'var(--muted)', fontSize: '0.95rem', marginBottom: 12 }}>
        Avisos e publicações gravados no ParaLelo, com autor real. Publicar só aparece
        como publicado depois que o banco confirma.
      </p>
      {msg && <p className="ajuda" role="status" style={{ marginBottom: 12 }}>{msg}</p>}
      {estado === 'carregando' && <p className="ajuda">Carregando o mural do ParaLelo…</p>}
      {publicacoes.map((pub) => (
        <article key={pub.id} className="lista-item" style={{ flexWrap: 'wrap', marginTop: 10 }}>
          <div className="lista-item-corpo">
            <div className="lista-item-titulo">{pub.titulo || 'Aviso no mural'}{pub.moderacao === 'retido' ? ' · aguardando aprovação' : ''}</div>
            <div className="lista-item-sub">
              {pub.autor}{pub.autorUsuario ? ` · ${pub.autorUsuario}` : ''} · {tempoRelativo(pub.criadoEm)}
            </div>
            <div style={{ whiteSpace: 'pre-wrap', marginTop: 6 }}>{pub.texto}</div>
            {pub.foto && (
              <figure className="post-foto">
                <img src={pub.foto} alt={pub.fotoDescricao || 'Foto do aviso do mural'} />
                {pub.fotoDescricao && <figcaption>Descrição da foto: {pub.fotoDescricao}</figcaption>}
              </figure>
            )}
          </div>
          <button type="button" className="btn secundario pequeno"
            onClick={() => void descrever(`${pub.titulo || 'Aviso no mural'}. ${pub.texto}. ${pub.fotoDescricao || ''}`, config)}>
            Ouvir aviso
          </button>
          {pub.meu && (
            <button type="button" className="btn perigo pequeno" onClick={() => void apagar(pub)}>
              Apagar do mural
            </button>
          )}
          {onDenunciar && !pub.meu && (
            <button type="button" className="btn secundario pequeno" onClick={() => setDenunciarId(denunciarId === pub.id ? null : pub.id)}>
              Denunciar
            </button>
          )}
          {onDenunciar && denunciarId === pub.id && (
            <Denunciar
              alvoTipo="mural"
              alvoTexto={pub.titulo ? `${pub.titulo} — ${pub.texto}` : pub.texto}
              onEnviar={(motivo, detalhe) => {
                onDenunciar({ tipo: 'mural', id: pub.id, texto: pub.titulo ? `${pub.titulo} — ${pub.texto}` : pub.texto }, motivo, detalhe);
                setDenunciarId(null);
                setMsg('Denúncia registrada para a moderação.');
              }}
              onCancelar={() => setDenunciarId(null)}
            />
          )}
        </article>
      ))}

      <h4 style={{ margin: '18px 0 6px' }}>Publicar no mural</h4>
      <div className="campo">
        <label htmlFor="mural-titulo">Título do aviso (opcional)</label>
        <input id="mural-titulo" type="text" value={titulo} onChange={(e) => setTitulo(e.target.value)}
          placeholder="Ex.: Encontro de sábado" />
      </div>
      <div className="campo">
        <label htmlFor="mural-texto">Aviso</label>
        <textarea id="mural-texto" value={texto} onChange={(e) => setTexto(e.target.value)}
          placeholder="Escreva o aviso para o mural dos Fóruns…" />
      </div>
      <div className="campo">
        <label>Foto (opcional)</label>
        <input ref={inputFoto} type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => escolherFoto(e.target.files?.[0])} />
        {foto && (
          <>
            <img src={foto} alt="Pré-visualização da foto do aviso" style={{ marginTop: 10, borderRadius: 12, maxHeight: 200 }} />
            <div className="campo" style={{ marginTop: 10 }}>
              <label htmlFor="mural-foto-descricao">Descrição da foto (obrigatória)</label>
              <input id="mural-foto-descricao" type="text" value={fotoDescricao}
                onChange={(e) => setFotoDescricao(e.target.value)}
                placeholder="Descreva a foto para quem não pode ver" />
            </div>
            <BotaoDescricaoMeta tipo="foto" midia={foto} aoReceber={setFotoDescricao} />
          </>
        )}
      </div>
      <button type="button" className="btn" onClick={() => void publicar()} disabled={publicando}>
        {publicando ? 'Publicando…' : 'Publicar no mural'}
      </button>
    </div>
  );
}

export default function Foruns({ topicos, config, onCriarTopico, onResponder, onExcluirTopico, onDenunciar, onMidiaRetida }: Props) {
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
      <BuscaForuns config={config} />
      <MuralForuns config={config} onDenunciar={onDenunciar} onMidiaRetida={onMidiaRetida} />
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
          <input ref={inputFoto} type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => escolherFoto(e.target.files?.[0])} />
          {foto && (
            <>
              <img src={foto} alt="Pré-visualização da foto do tópico" style={{ marginTop: 10, borderRadius: 12, maxHeight: 200 }} />
              <div className="campo" style={{ marginTop: 10 }}>
                <label htmlFor="topico-foto-descricao">Descrição da foto (obrigatória)</label>
                <input id="topico-foto-descricao" type="text" value={fotoDescricao} onChange={(e) => setFotoDescricao(e.target.value)} placeholder="Descreva a foto para quem não pode ver" />
              </div>
              <BotaoDescricaoMeta tipo="foto" midia={foto} aoReceber={setFotoDescricao} />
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
