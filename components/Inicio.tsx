import { useRef, useState } from 'react';
import type { Acessibilidade, AlvoDenuncia, CorPost, DescricaoAcessibilidade, Momento, MotivoDenuncia, Perfil, Post, Reacao, VisibilidadePost } from '../lib/types';
import { COMUNIDADES, CORES_POST } from '../lib/types';
import ParaVivo from './ParaVivo';
import MinhaAcessibilidade from './MinhaAcessibilidade';
import { filtrarPosts, momentosAtivos, validarFoto } from '../lib/store';
import { validarVideo } from '../lib/paravivo';
import type { FiltroFeed, Amigo } from '../lib/types';
import PostCard from './PostCard';
import { descrever, falar } from '../lib/voz';
import { analisarCuesAudiodescricao, validarAudioAudiodescricao } from '../lib/audiodescricao';
import BotaoDescricaoMeta from './BotaoDescricaoMeta';

interface Props {
  perfil: Perfil;
  posts: Post[];
  momentos: Momento[];
  config: Acessibilidade;
  onCriarPost: (input: { texto: string; cor: CorPost; comunidade: string | null; foto?: string; fotoDescricao?: string; video?: string; adCues?: Post['adCues']; adAudio?: string; visibilidade: VisibilidadePost }) => string | null;
  onCriarMomento: (input: { texto?: string; foto?: string; fotoDescricao?: string }) => string | null;
  onReagir: (postId: string, reacao: Reacao) => void;
  onComentar: (postId: string, texto: string) => void;
  onSalvar: (postId: string) => void;
  onExcluir: (postId: string) => void;
  onDenunciar: (alvo: { tipo: AlvoDenuncia; id: string; texto: string }, motivo: MotivoDenuncia, detalhe?: string) => void;
  // Filtro do feed (Todos / Só amigos / Assuntos de interesse), salvo.
  filtroFeed: FiltroFeed;
  onMudarFiltroFeed: (f: FiltroFeed) => void;
  amigos: Amigo[];
  meuAutorId?: string | null;
  bloqueadosNomes?: string[];
  onAlternarFeedAmigos: () => void;
  // Publicar o vídeo gravado no ParaVivo (vai para Momentos).
  onPublicarParaVivo: (video: string, duracaoSegundos: number) => string | null;
  // Selo Verificado do autor (laudo aprovado) e a descrição de
  // acessibilidade (cartão compacto no Início, quando preenchida).
  verificado?: boolean;
  descricaoAcessibilidade?: DescricaoAcessibilidade | null;
  onIrPerfil?: () => void;
  meusRetidos?: Post[];
  onReenviarRetido?: (post: Post) => void;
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
  onDenunciar,
  filtroFeed,
  onMudarFiltroFeed,
  amigos,
  meuAutorId,
  bloqueadosNomes,
  onAlternarFeedAmigos,
  onPublicarParaVivo,
  verificado = false,
  descricaoAcessibilidade = null,
  onIrPerfil,
  meusRetidos = [],
  onReenviarRetido,
}: Props) {
  const [texto, setTexto] = useState('');
  const [cor, setCor] = useState<CorPost>('verde');
  const [comunidade, setComunidade] = useState<string>('');
  const [visibilidade, setVisibilidade] = useState<VisibilidadePost>('publico');
  const [foto, setFoto] = useState<string | undefined>();
  const [fotoDescricao, setFotoDescricao] = useState('');
  const [videoPost, setVideoPost] = useState<string | undefined>();
  const [adTexto, setAdTexto] = useState('');
  const [adAudio, setAdAudio] = useState<string | undefined>();
  const inputAdAudio = useRef<HTMLInputElement>(null);
  const [mostrarGravadorPost, setMostrarGravadorPost] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<string>('Tudo');
  const [momentoAberto, setMomentoAberto] = useState(false);
  const [momentoTexto, setMomentoTexto] = useState('');
  const [momentoFoto, setMomentoFoto] = useState<string | undefined>();
  const [momentoDescricao, setMomentoDescricao] = useState('');
  const [momentoSelecionado, setMomentoSelecionado] = useState<Momento | null>(null);
  const inputFoto = useRef<HTMLInputElement>(null);
  const inputMomentoFoto = useRef<HTMLInputElement>(null);
  const inputVideo = useRef<HTMLInputElement>(null);

  const ativos = momentosAtivos(momentos);
  const comunidadesDoFeed = ['Tudo', ...Array.from(new Set(posts.map((p) => p.comunidade).filter(Boolean) as string[]))];
  // Primeiro o filtro do feed (Todos / Só amigos / Assuntos de interesse),
  // depois o filtro por comunidade, se escolhido.
  const interesses = Array.isArray(perfil.interesses) ? perfil.interesses : [];
  const postsDoFiltro = filtrarPosts(posts, filtroFeed, amigos, interesses, perfil.feedAmigosAtivo !== false, { meuAutorId, bloqueadosNomes });
  const filtrados = filtro === 'Tudo' ? postsDoFiltro : postsDoFiltro.filter((p) => p.comunidade === filtro);

  const escolherFoto = async (arquivo: File | undefined, onde: 'post' | 'momento') => {
    if (!arquivo) return;
    try {
      const dataUrl = await lerArquivoComoDataUrl(arquivo);
      const erroFoto = validarFoto(dataUrl);
      if (erroFoto) { setErro(erroFoto); return; }
      if (onde === 'post') setFoto(dataUrl);
      else setMomentoFoto(dataUrl);
    } catch {
      setErro('Não consegui ler a foto. Tente outra imagem.');
    }
  };

  const escolherVideo = async (arquivo: File | undefined) => {
    if (!arquivo) return;
    try {
      const dataUrl = await lerArquivoComoDataUrl(arquivo);
      const erroVideo = validarVideo(dataUrl);
      if (erroVideo) {
        setErro(erroVideo);
        return;
      }
      setVideoPost(dataUrl);
    } catch {
      setErro('Não consegui ler o vídeo. Tente outro arquivo.');
    }
  };

  const escolherAudioAd = async (arquivo: File | undefined) => {
    if (!arquivo) return;
    try {
      const dataUrl = await lerArquivoComoDataUrl(arquivo);
      const erroAudio = validarAudioAudiodescricao(dataUrl);
      if (erroAudio) { setErro(erroAudio); return; }
      setAdAudio(dataUrl);
      setErro(null);
    } catch {
      setErro('Não consegui ler a faixa de audiodescrição. Tente outro arquivo de áudio.');
    }
  };

  const publicar = () => {
    if (visibilidade === 'comunidade' && !comunidade) {
      setErro('Escolha a comunidade para publicar só nela.');
      return;
    }
    // Audiodescrição do vídeo: trechos com tempo e/ou faixa gravada.
    // Erro de formato barra aqui, com a linha apontada, sem publicar
    // o vídeo sem a descrição que o autor escreveu.
    let adCues: Post['adCues'];
    if (videoPost && adTexto.trim()) {
      const analise = analisarCuesAudiodescricao(adTexto);
      if (analise.erro) { setErro(analise.erro); return; }
      adCues = analise.cues.length ? analise.cues : undefined;
    }
    const msg = onCriarPost({
      texto,
      cor,
      comunidade: comunidade || null,
      foto,
      fotoDescricao: foto ? fotoDescricao : undefined,
      video: videoPost,
      adCues,
      adAudio: videoPost ? adAudio : undefined,
      visibilidade,
    });
    if (msg) {
      setErro(msg);
      return;
    }
    setErro(null);
    setTexto('');
    setFoto(undefined);
    setFotoDescricao('');
    setVideoPost(undefined);
    setAdTexto('');
    setAdAudio(undefined);
    setMostrarGravadorPost(false);
    setComunidade('');
    setVisibilidade('publico');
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
                {m.video ? '▶' : m.foto ? <img src={m.foto} alt={m.fotoDescricao || 'Foto do momento'} /> : '◐'}
              </span>
              <span className="momento-nome">{m.texto ? m.texto.slice(0, 12) : m.video ? 'Vídeo' : 'Momento'}</span>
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
            <input ref={inputMomentoFoto} type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => void escolherFoto(e.target.files?.[0], 'momento')} />
            {momentoFoto && (
              <>
                <img src={momentoFoto} alt="Pré-visualização do momento" style={{ marginTop: 10, borderRadius: 12, maxHeight: 220 }} />
                <div className="campo" style={{ marginTop: 10 }}>
                  <label htmlFor="momento-descricao">Descrição da foto (obrigatória)</label>
                  <input id="momento-descricao" type="text" value={momentoDescricao} onChange={(e) => setMomentoDescricao(e.target.value)} placeholder="Descreva a foto para quem não pode ver" />
                </div>
                <BotaoDescricaoMeta tipo="foto" midia={momentoFoto} aoReceber={setMomentoDescricao} />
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
          {momentoSelecionado.video && (
            <figure className="post-foto">
              <video src={momentoSelecionado.video} controls playsInline style={{ maxWidth: '100%', borderRadius: 12 }} aria-label="Vídeo do momento" />
              {momentoSelecionado.duracao !== undefined && <figcaption>Vídeo ParaVivo — {momentoSelecionado.duracao}s</figcaption>}
            </figure>
          )}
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


      {meusRetidos.length > 0 && (
        <section className="card" aria-label="Meus posts em verificação">
          <h2>Meus posts em verificação</h2>
          <p className="card-sub">
            Foto/vídeo passa pela verificação antes de ir ao ar. Enquanto está aqui,
            ainda não foi publicado no feed — depois da aprovação ele aparece para a rede.
          </p>
          {meusRetidos.map((post) => (
            <div key={post.id} style={{ marginTop: 12 }}>
              {post.foto && <img src={post.foto} alt={post.fotoDescricao || 'Foto em verificação'} style={{ borderRadius: 12, maxHeight: 200 }} />}
              {post.video && <video src={post.video} controls playsInline style={{ borderRadius: 12, maxHeight: 200, maxWidth: '100%' }} aria-label="Vídeo em verificação" />}
              <p style={{ marginTop: 8 }}>{post.texto}</p>
              {post.fotoDescricao && <p className="ajuda">Descrição: {post.fotoDescricao}</p>}
              <p className="ajuda" role="status">
                {post.bancoId
                  ? 'Guardado no servidor, aguardando aprovação da verificação.'
                  : 'Ainda não guardou no servidor. Toque em reenviar — nada foi publicado.'}
              </p>
              {!post.bancoId && onReenviarRetido && (
                <button type="button" className="btn secundario pequeno" onClick={() => onReenviarRetido(post)}>
                  Reenviar para verificação
                </button>
              )}
            </div>
          ))}
        </section>
      )}

      <ParaVivo modo="momento" aoGravar={onPublicarParaVivo} onFalar={(t) => void falar(t, config)} />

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
            <BotaoDescricaoMeta tipo="foto" midia={foto} aoReceber={setFotoDescricao} />{' '}
            <button type="button" className="btn secundario pequeno" onClick={() => { setFoto(undefined); setFotoDescricao(''); }}>
              Remover foto
            </button>
          </div>
        )}
        {videoPost && (
          <div style={{ marginTop: 12 }}>
            <video src={videoPost} controls playsInline style={{ borderRadius: 12, maxHeight: 240, maxWidth: '100%' }} aria-label="Pré-visualização do vídeo do post" />
            <p className="ajuda">Vídeo guardado no seu aparelho. A descrição do post é obrigatória (mínimo 3 caracteres).</p>
            <div className="campo" style={{ marginTop: 10 }}>
              <label htmlFor="ad-texto">Audiodescrição do vídeo em texto com tempos (opcional)</label>
              <textarea
                id="ad-texto"
                value={adTexto}
                onChange={(e) => setAdTexto(e.target.value)}
                rows={4}
                placeholder={'Uma descrição por linha, com o tempo do vídeo:\n0:00 Uma pessoa entra na sala\n0:07 Ela acena para a câmera'}
                aria-describedby="ad-ajuda"
              />
              <p className="ajuda" id="ad-ajuda">
                Quem é cego ouve a descrição junto com o som do vídeo, sem o vídeo parar.
                No modo dois fones, o vídeo vai num ouvido e a audiodescrição no outro.
              </p>
              <BotaoDescricaoMeta tipo="video" midia={videoPost} aoReceber={setAdTexto} />
              <p className="ajuda">A sugestão da Meta AI entra no campo acima com os tempos. Confira e corrija antes de publicar.</p>
            </div>
            <div className="campo" style={{ marginTop: 10 }}>
              <label htmlFor="ad-audio">Faixa de audiodescrição gravada (opcional)</label>
              <input
                id="ad-audio"
                ref={inputAdAudio}
                type="file"
                accept="audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/webm,audio/mp4,audio/aac"
                onChange={(e) => void escolherAudioAd(e.target.files?.[0])}
              />
              <p className="ajuda">
                Grave a descrição com a sua voz, no ritmo do vídeo. É a faixa gravada que separa
                de verdade nos dois fones: vídeo num ouvido, audiodescrição no outro.
              </p>
              {adAudio && (
                <>
                  <audio src={adAudio} controls aria-label="Pré-visualização da faixa de audiodescrição" />
                  <button type="button" className="btn secundario pequeno" onClick={() => setAdAudio(undefined)}>
                    Remover faixa de audiodescrição
                  </button>
                </>
              )}
            </div>
            <button type="button" className="btn secundario pequeno" onClick={() => { setVideoPost(undefined); setAdTexto(''); setAdAudio(undefined); }}>
              Remover vídeo
            </button>
          </div>
        )}
        {mostrarGravadorPost && (
          <div style={{ marginTop: 12 }}>
            <ParaVivo
              modo="post"
              aoGravar={(v) => {
                setVideoPost(v);
                setMostrarGravadorPost(false);
              }}
              onFalar={(t) => void falar(t, config)}
            />
          </div>
        )}
        <div className="composer-acoes">
          <input ref={inputFoto} type="file" accept="image/png,image/jpeg,image/webp,image/gif" style={{ display: 'none' }} onChange={(e) => void escolherFoto(e.target.files?.[0], 'post')} />
          <button type="button" className="btn secundario" onClick={() => inputFoto.current?.click()}>
            📷 Foto
          </button>
          <input ref={inputVideo} type="file" accept="video/mp4,video/webm,video/ogg,video/quicktime" style={{ display: 'none' }} onChange={(e) => void escolherVideo(e.target.files?.[0])} />
          <button type="button" className="btn secundario" onClick={() => inputVideo.current?.click()}>
            🎬 Vídeo
          </button>
          <button type="button" className="btn secundario" onClick={() => setMostrarGravadorPost((v) => !v)}>
            ▶ Gravar vídeo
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
          <select className="select-comunidade" value={visibilidade} onChange={(e) => setVisibilidade(e.target.value as VisibilidadePost)} aria-label="Quem pode ver o post">
            <option value="publico">Público — todos no feed</option>
            <option value="amigos">Só amigos</option>
            <option value="comunidade">Só a comunidade escolhida</option>
            <option value="so-eu">Só eu</option>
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

      <div className="card" role="group" aria-label="Filtro do feed">
        <h2 style={{ marginBottom: 6 }}>Feed</h2>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {(
            [
              ['todos', 'Todos'],
              ['amigos', 'Só amigos'],
              ['interesses', 'Assuntos de interesse'],
            ] as [FiltroFeed, string][]
          ).map(([valor, rotulo]) => (
            <button
              key={valor}
              type="button"
              className={`chip ${filtroFeed === valor ? '' : 'cinza'}`}
              onClick={() => onMudarFiltroFeed(valor)}
              aria-pressed={filtroFeed === valor}
            >
              {rotulo}
            </button>
          ))}
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, cursor: 'pointer' }}>
          <input type="checkbox" checked={perfil.feedAmigosAtivo} onChange={onAlternarFeedAmigos} />
          Feed de amigos {perfil.feedAmigosAtivo ? 'ligado' : 'desligado'}
        </label>
        <p className="ajuda" style={{ marginTop: 6 }}>
          {interesses.length === 0
            ? 'Você ainda não marcou nenhum assunto de interesse. Marque seus assuntos na aba Explorar.'
            : `Seus assuntos de interesse: ${interesses.join(', ')} (marque ou desmarque na aba Explorar).`}
        </p>
      </div>

      {descricaoAcessibilidade && (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <MinhaAcessibilidade nome={perfil.nome} descricao={descricaoAcessibilidade} compacto onIrPerfil={onIrPerfil} />
        </div>
      )}

      <section aria-label="Feed">
        {filtrados.length === 0 && (
          <div className="card vazio">
            <div className="vazio-icone">🌱</div>
            {filtroFeed === 'amigos' && !perfil.feedAmigosAtivo ? (
              <>
                <p><strong>O feed de amigos está desligado.</strong></p>
                <p>Ligue o interruptor acima para ver os posts dos seus amigos.</p>
              </>
            ) : filtroFeed === 'amigos' ? (
              <>
                <p><strong>Nenhum post dos seus amigos ainda.</strong></p>
                <p>Seus amigos ainda não postaram no ParaLelo.</p>
              </>
            ) : filtroFeed === 'interesses' && interesses.length === 0 ? (
              <>
                <p><strong>Você ainda não marcou nenhum assunto de interesse.</strong></p>
                <p>Marque seus assuntos na aba Explorar e o feed mostra só sobre eles.</p>
              </>
            ) : filtroFeed === 'interesses' ? (
              <>
                <p><strong>Nenhum post sobre os seus assuntos de interesse ainda.</strong></p>
                <p>Quando alguém postar sobre {interesses.join(', ')}, aparece aqui.</p>
              </>
            ) : (
              <>
                <p><strong>Nenhum post público por aqui ainda.</strong></p>
                <p>Quando alguém visível no ParaLelo publicar, aparece aqui — amigos primeiro. Você também pode escrever o primeiro post acima.</p>
              </>
            )}
          </div>
        )}
        {filtrados.map((p) => (
          <PostCard key={p.id} post={p} perfil={perfil} config={config} verificado={verificado} onReagir={onReagir} onComentar={onComentar} onSalvar={onSalvar} onExcluir={onExcluir} onDenunciar={onDenunciar} />
        ))}
      </section>
    </div>
  );
}
