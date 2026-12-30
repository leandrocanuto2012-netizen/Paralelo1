// Comunidades e Canais criados pela pessoa (28/12/2026).
// Comunidade: todos os membros participam e publicam. Canal:
// transmissão — só o dono e os admins publicam; os demais são
// assinantes. Começa vazio: nenhum grupo nem membro inventado.
// Convidar adiciona a pessoa como convidada (dá para mandar o convite
// pelo WhatsApp); excluir da comunidade/canal remove o membro.
// Vozes nunca misturadas: leitura da tela/itens = voz de descrição do
// aparelho (descrever); confirmação curta = voz de conversa (falar).
import { useEffect, useRef, useState } from 'react';
import type { Acessibilidade, CorPost, GrupoParaLelo, PapelMembro, PrivacidadeGrupo, TipoGrupo, TipoPublicacao, Reacao } from '../lib/types';
import { CORES_POST, REACOES } from '../lib/types';
import { descrever, falar } from '../lib/voz';
import { useAnuncioTela } from './useAnuncio';
import IconeRede from './IconeRede';
import LiveTransmissao from './LiveTransmissao';
import { buscarComunidadesBanco, entrarComunidadeBanco, type ComunidadeBanco } from '../lib/banco';

interface Props {
  tipo: TipoGrupo;
  grupos: GrupoParaLelo[];
  dono: string;
  config: Acessibilidade;
  onCriar: (input: {
    tipo: TipoGrupo;
    nome: string;
    descricao: string;
    emoji?: string;
    cor?: CorPost;
    privacidade?: PrivacidadeGrupo;
    regras?: string;
    dono: string;
  }) => string | null;
  onConvidar: (grupoId: string, input: { nome: string; contato?: string; papel?: PapelMembro }) => string | null;
  onConfirmarMembro: (grupoId: string, membroId: string) => string | null;
  onRemoverMembro: (grupoId: string, membroId: string) => string | null;
  onAlterarPapel: (grupoId: string, membroId: string, papel: PapelMembro) => string | null;
  onPublicar: (grupoId: string, input: { texto?: string; autor: string; tipo?: TipoPublicacao; titulo?: string; descricao?: string; url?: string }) => string | null;
  onExcluirGrupo: (grupoId: string) => void;
  onIniciarLive: (grupoId: string, input: { titulo: string; descricao?: string; autor: string }) => string | null;
  onEncerrarLive: (grupoId: string, salvar: boolean) => string | null;
  onEntrarLive: (grupoId: string, nome: string) => string | null;
  onSairLive: (grupoId: string, nome: string) => string | null;
  onChatLive: (grupoId: string, input: { autor: string; texto: string }) => string | null;
  onReagirLive: (grupoId: string, reacao: Reacao) => string | null;
}

const EMOJIS = ['👥', '📣', '🌻', '🎵', '⚽', '📚', '🙏', '💚', '🏠', '🎨'];

const ROTULO_PAPEL: Record<PapelMembro, string> = {
  dono: 'Dono',
  admin: 'Admin',
  membro: 'Membro',
  assinante: 'Assinante',
};

export default function Grupos({
  tipo,
  grupos,
  dono,
  config,
  onCriar,
  onConvidar,
  onConfirmarMembro,
  onRemoverMembro,
  onAlterarPapel,
  onPublicar,
  onExcluirGrupo,
  onIniciarLive,
  onEncerrarLive,
  onEntrarLive,
  onSairLive,
  onChatLive,
  onReagirLive,
}: Props) {
  const canal = tipo === 'canal';
  const titulo = canal ? 'Canais' : 'Comunidades';
  const singular = canal ? 'canal' : 'comunidade';
  const descricao = canal
    ? 'Tela Canais. Canal é transmissão: só o dono e os admins publicam, e os assinantes acompanham. Para criar, escreva o nome, a descrição, escolha a foto, a cor, se é público ou privado e as regras. Dentro do canal, você convida assinantes e admins, exclui quem quiser e publica mensagem, vídeo e podcast para os assinantes verem e ouvirem.'
    : 'Tela Comunidades. Na comunidade, todos os membros participam e publicam. Para criar, escreva o nome, a descrição, escolha a foto, a cor, se é pública ou privada e as regras. Dentro da comunidade, você convida membros, exclui quem quiser e publica para todos.';

  const [nome, setNome] = useState('');
  const [desc, setDesc] = useState('');
  const [emoji, setEmoji] = useState(canal ? '📣' : '👥');
  const [cor, setCor] = useState<CorPost>('verde');
  const [privacidade, setPrivacidade] = useState<PrivacidadeGrupo>('publica');
  const [regras, setRegras] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [abertoId, setAbertoId] = useState<string | null>(null);
  const [convidadoNome, setConvidadoNome] = useState('');
  const [convidadoContato, setConvidadoContato] = useState('');
  const [convidadoPapel, setConvidadoPapel] = useState<PapelMembro>(canal ? 'assinante' : 'membro');
  const [publicacao, setPublicacao] = useState('');
  const [tipoPub, setTipoPub] = useState<TipoPublicacao>('mensagem');
  const [pubTitulo, setPubTitulo] = useState('');
  const [pubDescricao, setPubDescricao] = useState('');
  const [pubUrl, setPubUrl] = useState('');
  const [pubArquivoNome, setPubArquivoNome] = useState('');
  const [liveTitulo, setLiveTitulo] = useState('');
  const [liveDescricao, setLiveDescricao] = useState('');
  const [chatTexto, setChatTexto] = useState('');
  // Assistir live de outro aparelho pelo código que quem transmite passa.
  const [codigoAssistir, setCodigoAssistir] = useState('');
  const [termoBuscaComunidade, setTermoBuscaComunidade] = useState('');
  const [resultadosComunidades, setResultadosComunidades] = useState<ComunidadeBanco[] | null>(null);
  const [avisoBuscaComunidades, setAvisoBuscaComunidades] = useState<string | null>(null);
  const [buscandoComunidades, setBuscandoComunidades] = useState(false);
  const buscarComunidades = async () => {
    setBuscandoComunidades(true);
    const r = await buscarComunidadesBanco(termoBuscaComunidade);
    setBuscandoComunidades(false);
    if (r.estado === 'sem-sessao') { setResultadosComunidades(null); setAvisoBuscaComunidades('Entre na conta ParaLelo para buscar comunidades de verdade.'); return; }
    if (r.estado === 'erro') { setResultadosComunidades(null); setAvisoBuscaComunidades(r.mensagem || 'Não foi possível concluir agora a busca agora.'); return; }
    setResultadosComunidades(r.comunidades);
    setAvisoBuscaComunidades(r.comunidades.length ? null : 'Nenhuma comunidade pública encontrada com esse nome ou tema. A busca não cria comunidade.');
  };
  const entrarComunidade = async (c: ComunidadeBanco) => {
    const r = await entrarComunidadeBanco(c.id);
    setAvisoBuscaComunidades(r.mensagem);
    if (r.ok) setResultadosComunidades((atual) => (atual || []).map((x) => x.id === c.id ? { ...x, jaMembro: true, membros: x.membros + 1 } : x));
  };
  const [assistindoCodigo, setAssistindoCodigo] = useState<string | null>(null);
  // Erro da live fica junto do botão da live (não no topo da tela,
  // onde no celular parecia que o botão não fez nada).
  const [erroLive, setErroLive] = useState<{ grupoId: string; msg: string } | null>(null);
  const abertoRef = useRef<HTMLDivElement | null>(null);
  const liveRef = useRef<HTMLDivElement | null>(null);
  const liveTituloRef = useRef<HTMLInputElement | null>(null);
  // Para onde rolar quando o detalhe abrir: o canal ou direto a live.
  const rolarParaRef = useRef<'grupo' | 'live' | null>(null);

  // O detalhe é desenhado embaixo do formulário + lista: sem rolar,
  // no celular nada muda na parte visível e parece que não abriu.
  useEffect(() => {
    if (!abertoId || !rolarParaRef.current) return;
    const alvo = rolarParaRef.current === 'live' ? liveRef.current : abertoRef.current;
    rolarParaRef.current = null;
    if (!alvo) return;
    const reduzido =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    alvo.scrollIntoView({ behavior: reduzido ? 'auto' : 'smooth', block: 'start' });
  }, [abertoId]);

  useAnuncioTela(descricao, config);

  const meus = grupos.filter((g) => g.tipo === tipo);
  const aberto = meus.find((g) => g.id === abertoId) || null;

  const criar = () => {
    const msg = onCriar({ tipo, nome, descricao: desc, emoji, cor, privacidade, regras, dono });
    if (msg) {
      setErro(msg);
      return;
    }
    setErro(null);
    setNome('');
    setDesc('');
    setRegras('');
    void falar(canal ? 'Canal criado!' : 'Comunidade criada!', config);
  };

  const convidar = () => {
    if (!aberto) return;
    const msg = onConvidar(aberto.id, {
      nome: convidadoNome,
      contato: convidadoContato || undefined,
      papel: convidadoPapel,
    });
    if (msg) {
      setErro(msg);
      return;
    }
    setErro(null);
    setConvidadoNome('');
    setConvidadoContato('');
    void falar('Convite guardado! Mande o convite pelo WhatsApp.', config);
  };

  const conviteWhatsApp = (grupo: GrupoParaLelo, contato?: string) => {
    const texto = encodeURIComponent(
      `Olá! Quero te convidar para ${canal ? 'o canal' : 'a comunidade'} ${grupo.nome} no ParaLelo. ${grupo.descricao}`,
    );
    const digitos = (contato || '').replace(/\D/g, '');
    const destino = digitos.length >= 10 ? `55${digitos.replace(/^55/, '')}` : '';
    window.open(`https://wa.me/${destino}?text=${texto}`, '_blank');
  };

  const escolherArquivo = (arquivo: File | undefined) => {
    if (!arquivo) return;
    if (arquivo.size > 4 * 1024 * 1024) {
      setErro('Arquivo grande demais para guardar no aparelho. Cole o link do vídeo ou do podcast.');
      return;
    }
    const leitor = new FileReader();
    leitor.onload = () => {
      setPubUrl(String(leitor.result || ''));
      setPubArquivoNome(arquivo.name);
      setErro(null);
    };
    leitor.onerror = () => setErro('Não consegui ler o arquivo. Cole o link.');
    leitor.readAsDataURL(arquivo);
  };

  const publicar = () => {
    if (!aberto) return;
    const msg = onPublicar(aberto.id, {
      texto: publicacao,
      autor: dono,
      tipo: canal ? tipoPub : 'mensagem',
      titulo: pubTitulo,
      descricao: pubDescricao,
      url: pubUrl,
    });
    if (msg) {
      setErro(msg);
      return;
    }
    setErro(null);
    setPublicacao('');
    setPubTitulo('');
    setPubDescricao('');
    setPubUrl('');
    setPubArquivoNome('');
    void falar(
      canal
        ? tipoPub === 'video'
          ? 'Vídeo publicado no canal!'
          : tipoPub === 'podcast'
            ? 'Podcast publicado no canal!'
            : 'Mensagem transmitida no canal!'
        : 'Publicado na comunidade!',
      config,
    );
  };

  const corDoGrupo = (g: GrupoParaLelo) => CORES_POST.find((c) => c.id === g.cor) || CORES_POST[0];

  const abrirGrupo = (grupoId: string, paraLive = false) => {
    rolarParaRef.current = paraLive ? 'live' : 'grupo';
    if (abertoId === grupoId) {
      // Já aberto: rola direto (o efeito só roda quando o id muda).
      const alvo = paraLive ? liveRef.current : abertoRef.current;
      rolarParaRef.current = null;
      alvo?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    setAbertoId(grupoId);
  };

  // Um toque abre a live: título vazio usa o padrão da store
  // ("Live no canal …"). Erro aparece junto do botão, com foco no
  // campo do título quando ele está na tela.
  const iniciarLive = (grupo: GrupoParaLelo) => {
    const msg = onIniciarLive(grupo.id, {
      titulo: abertoId === grupo.id ? liveTitulo : '',
      descricao: abertoId === grupo.id ? liveDescricao : '',
      autor: dono,
    });
    if (msg) {
      setErroLive({ grupoId: grupo.id, msg });
      abrirGrupo(grupo.id, true);
      window.setTimeout(() => liveTituloRef.current?.focus(), 350);
      return;
    }
    setErroLive(null);
    setErro(null);
    setLiveTitulo('');
    setLiveDescricao('');
    abrirGrupo(grupo.id, true);
    void falar('Live aberta no canal! Chat e presença funcionando.', config);
  };

  return (
    <div>
      <div className="card">
        <h2>{titulo}</h2>
        <p className="card-sub">
          {canal
            ? 'Canal é transmissão: só você (dono) e os admins publicam; os assinantes acompanham. Crie o seu canal e convide quem quiser.'
            : 'Na comunidade, todos os membros participam e publicam juntos. Crie a sua comunidade e convide quem quiser.'}
        </p>
        {erro && <div className="erro" role="alert">{erro}</div>}
        <button
          type="button"
          className="btn secundario pequeno"
          style={{ marginBottom: 16 }}
          onClick={() => void descrever(descricao, config)}
        >
          Ouvir esta tela
        </button>

        {!canal && (
          <div className="card" style={{ marginBottom: 16 }}>
            <h3 style={{ margin: '4px 0 10px' }}>🔎 Buscar comunidades</h3>
            <p className="card-sub">Comunidades públicas reais do ParaLelo, por nome, tema ou descrição. Comunidade privada não aparece na busca.</p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input
                value={termoBuscaComunidade}
                onChange={(e) => setTermoBuscaComunidade(e.target.value)}
                placeholder="Ex.: acessibilidade, mães, esporte…"
                aria-label="Buscar comunidades por nome, tema ou descrição"
                style={{ flex: '1 1 220px', minHeight: 48 }}
              />
              <button type="button" className="btn" disabled={buscandoComunidades} onClick={() => void buscarComunidades()}>
                {buscandoComunidades ? 'Buscando…' : 'Buscar'}
              </button>
            </div>
            {avisoBuscaComunidades && <p className="card-sub" role="status" style={{ marginTop: 10 }}>{avisoBuscaComunidades}</p>}
            {(resultadosComunidades || []).map((c) => (
              <div key={c.id} className="lista-item">
                <div className="avatar" style={{ background: '#25D366' }} aria-hidden="true">👥</div>
                <div className="lista-item-corpo">
                  <div className="lista-item-titulo">{c.nome}</div>
                  <div className="lista-item-sub">
                    {[c.tema, c.descricao, `${c.membros} ${c.membros === 1 ? 'membro' : 'membros'}`].filter(Boolean).join(' · ')}
                  </div>
                </div>
                {c.jaMembro ? (
                  <span className="selo-verificado">✓ Você participa</span>
                ) : c.solicitacaoPendente ? (
                  <span className="selo-verificado">⏳ Solicitação pendente</span>
                ) : (
                  <button type="button" className="btn pequeno" onClick={() => void entrarComunidade(c)}>Entrar</button>
                )}
              </div>
            ))}
          </div>
        )}

        {canal && (
          <div className="card" style={{ marginBottom: 16 }}>
            <h3 style={{ margin: '4px 0 10px' }}>🔴 Assistir live com código</h3>
            <p className="card-sub">
              Recebeu o código de uma live de um canal? Digite aqui para assistir o vídeo ao vivo
              neste aparelho, mesmo sem o canal guardado aqui.
            </p>
            <div className="campo">
              <label htmlFor="live-codigo-assistir">Código da live</label>
              <input
                id="live-codigo-assistir"
                type="text"
                value={codigoAssistir}
                onChange={(e) => setCodigoAssistir(e.target.value)}
                placeholder="Ex.: a1b2c3d4e5"
                autoComplete="off"
              />
            </div>
            {assistindoCodigo ? (
              <>
                <LiveTransmissao
                  key={assistindoCodigo}
                  codigo={assistindoCodigo}
                  podeTransmitir={false}
                  nome={dono}
                  onFalar={(t) => void falar(t, config)}
                />
                <button
                  type="button"
                  className="btn secundario"
                  style={{ marginTop: 8 }}
                  onClick={() => setAssistindoCodigo(null)}
                >
                  Fechar live do código
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn"
                style={{ minHeight: 56 }}
                onClick={() => {
                  const codigo = codigoAssistir.toLowerCase().replace(/[^a-z0-9]/g, '');
                  if (codigo.length < 6) {
                    setErro('Confira o código da live: ele tem letras e números, sem espaço.');
                    return;
                  }
                  setErro(null);
                  setAssistindoCodigo(codigo);
                }}
              >
                ▶ Entrar na live pelo código
              </button>
            )}
          </div>
        )}

        <h3 style={{ margin: '4px 0 10px' }}>Criar {canal ? 'um canal' : 'uma comunidade'}</h3>
        <div className="campo">
          <label htmlFor={`grupo-${tipo}-nome`}>Nome {canal ? 'do canal' : 'da comunidade'}</label>
          <input id={`grupo-${tipo}-nome`} type="text" value={nome} onChange={(e) => setNome(e.target.value)} placeholder={canal ? 'Ex.: Avisos do bairro' : 'Ex.: Vizinhos da rua'} />
        </div>
        <div className="campo">
          <label htmlFor={`grupo-${tipo}-descricao`}>Descrição</label>
          <input id={`grupo-${tipo}-descricao`} type="text" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Para que serve, em uma frase" />
        </div>
        <div className="campo">
          <label>Foto {canal ? 'do canal' : 'da comunidade'} (desenho)</label>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }} role="group" aria-label="Escolher desenho">
            {EMOJIS.map((e) => (
              <button
                key={e}
                type="button"
                className={`btn pequeno ${emoji === e ? '' : 'secundario'}`}
                aria-pressed={emoji === e}
                onClick={() => setEmoji(e)}
                style={{ minWidth: 52, fontSize: '1.3rem' }}
              >
                {e}
              </button>
            ))}
          </div>
        </div>
        <div className="campo">
          <label htmlFor={`grupo-${tipo}-cor`}>Cor da capa</label>
          <select id={`grupo-${tipo}-cor`} value={cor} onChange={(e) => setCor(e.target.value as CorPost)}>
            {CORES_POST.map((c) => (
              <option key={c.id} value={c.id}>{c.nome}</option>
            ))}
          </select>
        </div>
        <div className="campo">
          <label htmlFor={`grupo-${tipo}-privacidade`}>Privacidade</label>
          <select
            id={`grupo-${tipo}-privacidade`}
            value={privacidade}
            onChange={(e) => setPrivacidade(e.target.value as PrivacidadeGrupo)}
          >
            <option value="publica">{canal ? 'Público — qualquer pessoa pode acompanhar' : 'Pública — qualquer pessoa pode entrar'}</option>
            <option value="privada">{canal ? 'Privado — só quem você convidar' : 'Privada — só quem você convidar'}</option>
          </select>
        </div>
        <div className="campo">
          <label htmlFor={`grupo-${tipo}-regras`}>Regras (opcional)</label>
          <input id={`grupo-${tipo}-regras`} type="text" value={regras} onChange={(e) => setRegras(e.target.value)} placeholder="Ex.: Respeito sempre, nada de spam" />
        </div>
        <button type="button" className="btn" onClick={criar}>
          Criar {canal ? 'canal' : 'comunidade'}
        </button>

        <h3 style={{ margin: '24px 0 6px' }}>
          {`${canal ? 'Canais que você criou' : 'Comunidades que você criou'} (${meus.length})`}
        </h3>
        {meus.length === 0 && (
          <div className="vazio">
            <div className="vazio-icone">{canal ? '📣' : '👥'}</div>
            <p><strong>Você ainda não criou {canal ? 'canais' : 'comunidades'}.</strong></p>
            <p>Preencha nome e descrição acima e toque em criar. Depois é só convidar as pessoas.</p>
          </div>
        )}
        {meus.map((g) => {
          const c = corDoGrupo(g);
          const ativos = g.membros.filter((m) => m.status === 'ativo').length;
          const convidados = g.membros.filter((m) => m.status === 'convidado').length;
          return (
            <div key={g.id} className="lista-item" style={{ background: c.fundo, borderColor: c.borda }}>
              <div className="avatar" style={{ background: '#25D366', fontSize: '1.3rem' }} aria-hidden="true">{g.emoji}</div>
              <div className="lista-item-corpo">
                <div className="lista-item-titulo">{g.nome}</div>
                <div className="lista-item-sub">
                  {g.descricao} · {g.privacidade === 'publica' ? (canal ? 'Público' : 'Pública') : (canal ? 'Privado' : 'Privada')} ·{' '}
                  {ativos} {canal ? 'assinante(s)' : 'membro(s)'}
                  {convidados > 0 ? ` · ${convidados} convidado(s)` : ''}
                </div>
              </div>
              <button
                type="button"
                className="btn pequeno"
                aria-expanded={abertoId === g.id}
                onClick={() => (abertoId === g.id ? setAbertoId(null) : abrirGrupo(g.id))}
              >
                {abertoId === g.id ? 'Fechar' : 'Abrir'}
              </button>
              {canal &&
                (g.live?.ativa ? (
                  <button
                    type="button"
                    className="btn pequeno"
                    style={{ minHeight: 52 }}
                    onClick={() => abrirGrupo(g.id, true)}
                  >
                    🔴 Ver live ao vivo
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn pequeno"
                    style={{ minHeight: 52 }}
                    onClick={() => iniciarLive(g)}
                  >
                    🔴 Iniciar live
                  </button>
                ))}
              {canal && erroLive?.grupoId === g.id && abertoId !== g.id && (
                <div className="erro" role="alert">{erroLive.msg}</div>
              )}
              <button
                type="button"
                className="btn secundario pequeno"
                onClick={() =>
                  void descrever(
                    `${g.nome}. ${g.descricao}. ${ativos} ${canal ? 'assinantes' : 'membros'} ativos${convidados ? ` e ${convidados} convidados` : ''}.${g.regras ? ` Regras: ${g.regras}.` : ''}`,
                    config,
                  )
                }
              >
                Ouvir
              </button>
            </div>
          );
        })}
      </div>

      {aberto && (
        <div className="card" ref={abertoRef} style={{ scrollMarginTop: 16 }}>
          <h2>{aberto.emoji} {aberto.nome}</h2>
          <p className="card-sub">
            {aberto.descricao}
            {aberto.regras ? <> · <strong>Regras:</strong> {aberto.regras}</> : null}
          </p>
          {canal && (
            <div className="aviso" role="note">
              Canal de transmissão: só o dono e os admins publicam aqui. Assinantes acompanham e ouvem os avisos.
            </div>
          )}

          {canal && (
            <div className="card" ref={liveRef} style={{ marginBottom: 16, scrollMarginTop: 16 }}>
              <h3 style={{ margin: '4px 0 10px' }}>🔴 Live do canal</h3>
              {erroLive?.grupoId === aberto.id && (
                <div className="erro" role="alert">{erroLive.msg}</div>
              )}
              {!aberto.live?.ativa ? (
                <>
                  <p className="card-sub">
                    O dono ou admin inicia a live aqui dentro do canal. Os membros entram, veem quem
                    está online, conversam no chat e reagem com Amei, Curti e Boa ideia.
                  </p>
                  <div className="aviso" role="note">
                    Transmissão de vídeo conectada: depois de iniciar a live, toque em
                    “Transmitir vídeo ao vivo” para abrir câmera e microfone. Os assinantes
                    assistem aqui no canal ou de outro aparelho com o código da live.
                  </div>
                  <div className="campo">
                    <label htmlFor="live-titulo">Título da live (opcional — vazio abre com “Live no canal {aberto.nome}”)</label>
                    <input id="live-titulo" ref={liveTituloRef} type="text" value={liveTitulo} onChange={(e) => setLiveTitulo(e.target.value)} placeholder="Ex.: Conversa ao vivo com o bairro" />
                  </div>
                  <div className="campo">
                    <label htmlFor="live-descricao">Descrição da live</label>
                    <input id="live-descricao" type="text" value={liveDescricao} onChange={(e) => setLiveDescricao(e.target.value)} placeholder="Sobre o que vai ser a live" />
                  </div>
                  <button
                    type="button"
                    className="btn"
                    style={{ minHeight: 56 }}
                    onClick={() => iniciarLive(aberto)}
                  >
                    🔴 Iniciar live
                  </button>
                  {aberto.live && !aberto.live.ativa && (
                    <p style={{ color: 'var(--muted)', marginTop: 10 }}>
                      Última live: “{aberto.live.titulo}” — encerrada, com {aberto.live.chat.length} mensagem(ns) no chat.
                    </p>
                  )}
                </>
              ) : (
                <>
                  <p style={{ fontWeight: 800, fontSize: '1.15rem', margin: '4px 0' }}>
                    🔴 AO VIVO — {aberto.live.titulo}
                  </p>
                  {aberto.live.descricao && <p className="card-sub">{aberto.live.descricao}</p>}
                  <LiveTransmissao
                    key={aberto.live.id}
                    codigo={aberto.live.id}
                    podeTransmitir={
                      aberto.dono === dono ||
                      aberto.membros.some(
                        (m) => m.nome === dono && m.status === 'ativo' && (m.papel === 'dono' || m.papel === 'admin'),
                      )
                    }
                    nome={dono}
                    tituloLive={aberto.live.titulo}
                    onFalar={(t) => void falar(t, config)}
                  />
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '10px 0' }}>
                    <button
                      type="button"
                      className="btn secundario"
                      onClick={() =>
                        void descrever(
                          `Live ${aberto.live?.titulo}. ${aberto.live?.presentes.length || 0} pessoas online: ${(aberto.live?.presentes || []).map((p) => p.nome).join(', ')}. Chat com ${aberto.live?.chat.length || 0} mensagens.`,
                          config,
                        )
                      }
                    >
                      Ouvir a live
                    </button>
                  </div>
                  <p style={{ fontWeight: 700 }}>
                    Online agora ({aberto.live.presentes.length}):{' '}
                    {aberto.live.presentes.map((p) => p.nome).join(', ') || 'ninguém ainda'}
                  </p>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '10px 0' }}>
                    <button
                      type="button"
                      className="btn pequeno"
                      onClick={() => {
                        const msg = onEntrarLive(aberto.id, dono);
                        if (msg) setErroLive({ grupoId: aberto.id, msg });
                      }}
                    >
                      Entrar na live
                    </button>
                    <button
                      type="button"
                      className="btn secundario pequeno"
                      onClick={() => {
                        const msg = onSairLive(aberto.id, dono);
                        if (msg) setErroLive({ grupoId: aberto.id, msg });
                      }}
                    >
                      Sair da live
                    </button>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '10px 0' }} role="group" aria-label="Reagir na live">
                    {REACOES.map((r) => (
                      <button
                        key={r}
                        type="button"
                        className="btn secundario"
                        style={{ minHeight: 52, flex: '1 1 100px' }}
                        onClick={() => {
                          const msg = onReagirLive(aberto.id, r);
                          if (msg) setErroLive({ grupoId: aberto.id, msg });
                        }}
                      >
                        {r} ({aberto.live?.reacoes[r] || 0})
                      </button>
                    ))}
                  </div>
                  <h4 style={{ margin: '16px 0 8px' }}>Chat da live</h4>
                  {aberto.live.chat.length === 0 ? (
                    <p style={{ color: 'var(--muted)' }}>Ainda não tem mensagem no chat. Mande a primeira!</p>
                  ) : (
                    aberto.live.chat.map((m) => (
                      <div key={m.id} className="lista-item">
                        <div className="lista-item-corpo">
                          <div className="lista-item-titulo">{m.autor}</div>
                          <div className="lista-item-sub">{m.texto}</div>
                        </div>
                        <button type="button" className="btn secundario pequeno" onClick={() => void descrever(`${m.autor} disse no chat: ${m.texto}`, config)}>
                          Ouvir
                        </button>
                      </div>
                    ))
                  )}
                  <div className="campo" style={{ marginTop: 12 }}>
                    <label htmlFor="live-chat">Sua mensagem no chat</label>
                    <input
                      id="live-chat"
                      type="text"
                      value={chatTexto}
                      onChange={(e) => setChatTexto(e.target.value)}
                      placeholder="Escreva para quem está na live"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          const msg = onChatLive(aberto.id, { autor: dono, texto: chatTexto });
                          if (msg) setErroLive({ grupoId: aberto.id, msg });
                          else { setErroLive(null); setChatTexto(''); }
                        }
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      const msg = onChatLive(aberto.id, { autor: dono, texto: chatTexto });
                      if (msg) setErroLive({ grupoId: aberto.id, msg });
                      else { setErroLive(null); setChatTexto(''); }
                    }}
                  >
                    Enviar no chat
                  </button>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 16 }}>
                    <button
                      type="button"
                      className="btn"
                      style={{ minHeight: 56, flex: '1 1 200px' }}
                      onClick={() => {
                        const msg = onEncerrarLive(aberto.id, true);
                        if (msg) setErroLive({ grupoId: aberto.id, msg });
                        else void falar('Live encerrada e salva no canal.', config);
                      }}
                    >
                      Encerrar e salvar no canal
                    </button>
                    <button
                      type="button"
                      className="btn perigo"
                      style={{ minHeight: 56, flex: '1 1 200px' }}
                      onClick={() => {
                        const msg = onEncerrarLive(aberto.id, false);
                        if (msg) setErroLive({ grupoId: aberto.id, msg });
                        else void falar('Live encerrada e descartada.', config);
                      }}
                    >
                      Encerrar e descartar
                    </button>
                  </div>
                  <p style={{ color: 'var(--muted)', marginTop: 8 }}>
                    Salvar guarda a live no canal (título, descrição, chat e reações) para os
                    assinantes verem depois. Descartar apaga a live e o chat.
                  </p>
                </>
              )}
            </div>
          )}

          <h3 style={{ margin: '8px 0 10px' }}>
            {canal ? 'Publicar no canal' : 'Publicar na comunidade'}
          </h3>
          {canal && (
            <div className="campo">
              <label>O que você quer publicar?</label>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }} role="group" aria-label="Tipo de publicação do canal">
                {(
                  [
                    ['mensagem', '💬 Mensagem'],
                    ['video', '🎬 Vídeo'],
                    ['podcast', '🎙️ Podcast'],
                  ] as [TipoPublicacao, string][]
                ).map(([valor, rotulo]) => (
                  <button
                    key={valor}
                    type="button"
                    className={`btn pequeno ${tipoPub === valor ? '' : 'secundario'}`}
                    aria-pressed={tipoPub === valor}
                    onClick={() => setTipoPub(valor)}
                    style={{ minHeight: 52 }}
                  >
                    {rotulo}
                  </button>
                ))}
              </div>
            </div>
          )}
          {canal && tipoPub !== 'mensagem' ? (
            <>
              <div className="campo">
                <label htmlFor={`grupo-${tipo}-pub-titulo`}>
                  Título do {tipoPub === 'video' ? 'vídeo' : 'podcast'}
                </label>
                <input id={`grupo-${tipo}-pub-titulo`} type="text" value={pubTitulo} onChange={(e) => setPubTitulo(e.target.value)} placeholder={tipoPub === 'video' ? 'Ex.: Passeio na praça' : 'Ex.: Conversa da semana'} />
              </div>
              <div className="campo">
                <label htmlFor={`grupo-${tipo}-pub-descricao`}>Descrição (a voz do aparelho lê para quem não vê)</label>
                <input id={`grupo-${tipo}-pub-descricao`} type="text" value={pubDescricao} onChange={(e) => setPubDescricao(e.target.value)} placeholder="Conte em uma frase o que tem no conteúdo" />
              </div>
              <div className="campo">
                <label htmlFor={`grupo-${tipo}-pub-url`}>Link do {tipoPub === 'video' ? 'vídeo' : 'podcast/áudio'}</label>
                <input id={`grupo-${tipo}-pub-url`} type="url" value={pubUrl.startsWith('data:') ? '' : pubUrl} onChange={(e) => { setPubUrl(e.target.value); setPubArquivoNome(''); }} placeholder="Cole o link aqui" />
              </div>
              <div className="campo">
                <label htmlFor={`grupo-${tipo}-pub-arquivo`}>
                  Ou escolha o arquivo {pubArquivoNome ? `(escolhido: ${pubArquivoNome})` : '(fica guardado neste aparelho)'}
                </label>
                <input
                  id={`grupo-${tipo}-pub-arquivo`}
                  type="file"
                  accept={tipoPub === 'video' ? 'video/*' : 'audio/*'}
                  onChange={(e) => escolherArquivo(e.target.files?.[0])}
                />
              </div>
            </>
          ) : (
            <div className="campo">
              <label htmlFor={`grupo-${tipo}-publicacao`}>{canal ? 'Mensagem do canal' : 'Sua publicação'}</label>
              <input
                id={`grupo-${tipo}-publicacao`}
                type="text"
                value={publicacao}
                onChange={(e) => setPublicacao(e.target.value)}
                placeholder={canal ? 'Ex.: Amanhã tem encontro na praça' : 'Ex.: Bom dia, pessoal!'}
              />
            </div>
          )}
          <button type="button" className="btn" onClick={publicar}>
            {canal ? 'Publicar no canal' : 'Publicar'}
          </button>
          {aberto.publicacoes.length === 0 ? (
            <p style={{ color: 'var(--muted)', marginTop: 12 }}>
              Ainda não tem {canal ? 'nenhuma publicação' : 'nenhuma publicação'} aqui.
              {canal ? ' Publique a primeira mensagem, vídeo ou podcast acima.' : ''}
            </p>
          ) : (
            aberto.publicacoes.map((pub) => (
              <div key={pub.id} className="card" style={{ marginTop: 12 }}>
                <div className="lista-item-titulo">
                  {pub.tipo === 'video' ? '🎬 ' : pub.tipo === 'podcast' ? '🎙️ ' : pub.tipo === 'live' ? '🔴 ' : '💬 '}
                  {pub.titulo || pub.texto}
                </div>
                <div className="lista-item-sub">
                  {pub.autor}
                  {pub.tipo === 'video' ? ' · Vídeo' : pub.tipo === 'podcast' ? ' · Podcast' : pub.tipo === 'live' ? ' · Live salva' : ' · Mensagem'}
                </div>
                {pub.descricao && <p style={{ margin: '8px 0' }}>{pub.descricao}</p>}
                {pub.tipo === 'video' && pub.url && (
                  <video controls src={pub.url} style={{ width: '100%', maxWidth: 560, borderRadius: 12, background: '#000' }} aria-label={pub.titulo || 'Vídeo do canal'} />
                )}
                {pub.tipo === 'podcast' && pub.url && (
                  <audio controls src={pub.url} style={{ width: '100%', maxWidth: 560 }} aria-label={pub.titulo || 'Podcast do canal'} />
                )}
                <div style={{ marginTop: 8 }}>
                  <button
                    type="button"
                    className="btn secundario pequeno"
                    onClick={() =>
                      void descrever(
                        `${pub.autor} publicou ${pub.tipo === 'video' ? 'um vídeo' : pub.tipo === 'podcast' ? 'um podcast' : 'uma mensagem'}: ${pub.titulo || pub.texto}.${pub.descricao ? ` ${pub.descricao}` : ''}`,
                        config,
                      )
                    }
                  >
                    Ouvir descrição
                  </button>
                </div>
              </div>
            ))
          )}

          <h3 style={{ margin: '24px 0 10px' }}>
            Convidar para {canal ? 'o canal' : 'a comunidade'}
          </h3>
          <div className="campo">
            <label htmlFor={`grupo-${tipo}-convidado`}>Nome de quem você quer convidar</label>
            <input id={`grupo-${tipo}-convidado`} type="text" value={convidadoNome} onChange={(e) => setConvidadoNome(e.target.value)} placeholder="Ex.: Maria Silva" />
          </div>
          <div className="campo">
            <label htmlFor={`grupo-${tipo}-contato`}>WhatsApp com DDD (opcional)</label>
            <input id={`grupo-${tipo}-contato`} type="text" value={convidadoContato} onChange={(e) => setConvidadoContato(e.target.value)} placeholder="Ex.: 41 99999-0000" />
          </div>
          <div className="campo">
            <label htmlFor={`grupo-${tipo}-papel`}>Papel da pessoa</label>
            <select
              id={`grupo-${tipo}-papel`}
              value={convidadoPapel}
              onChange={(e) => setConvidadoPapel(e.target.value as PapelMembro)}
            >
              <option value={canal ? 'assinante' : 'membro'}>{canal ? 'Assinante — acompanha os avisos' : 'Membro — participa e publica'}</option>
              <option value="admin">Admin — ajuda a cuidar{canal ? ' e transmite' : ''}</option>
            </select>
          </div>
          <button type="button" className="btn" onClick={convidar}>
            Convidar
          </button>

          <h3 style={{ margin: '24px 0 6px' }}>
            {canal ? 'Assinantes e admins' : 'Membros'} ({aberto.membros.length})
          </h3>
          {aberto.membros.map((m) => (
            <div key={m.id} className="lista-item">
              <div className="avatar" style={{ background: '#25D366' }} aria-hidden="true">
                {m.nome.trim()[0]?.toUpperCase() || '?'}
              </div>
              <div className="lista-item-corpo">
                <div className="lista-item-titulo">{m.nome}</div>
                <div className="lista-item-sub">
                  {ROTULO_PAPEL[m.papel]} · {m.status === 'ativo' ? 'Ativo' : 'Convidado, aguardando'}
                  {m.contato ? ` · ${m.contato}` : ''}
                </div>
              </div>
              {m.status === 'convidado' && (
                <>
                  <button type="button" className="btn secundario pequeno" onClick={() => conviteWhatsApp(aberto, m.contato)}>
                    <IconeRede rede="whatsapp" /> Mandar convite no WhatsApp
                  </button>
                  <button
                    type="button"
                    className="btn pequeno"
                    onClick={() => {
                      const msg = onConfirmarMembro(aberto.id, m.id);
                      if (msg) setErro(msg);
                      else void falar(`${m.nome} entrou!`, config);
                    }}
                  >
                    Marcar como entrou
                  </button>
                </>
              )}
              {m.papel !== 'dono' && (
                <>
                  <button
                    type="button"
                    className="btn secundario pequeno"
                    onClick={() => {
                      const novoPapel: PapelMembro = m.papel === 'admin' ? (canal ? 'assinante' : 'membro') : 'admin';
                      const msg = onAlterarPapel(aberto.id, m.id, novoPapel);
                      if (msg) setErro(msg);
                    }}
                  >
                    {m.papel === 'admin' ? 'Tirar admin' : 'Tornar admin'}
                  </button>
                  <button
                    type="button"
                    className="btn perigo pequeno"
                    onClick={() => {
                      const msg = onRemoverMembro(aberto.id, m.id);
                      if (msg) setErro(msg);
                      else void falar(`${m.nome} saiu ${canal ? 'do canal' : 'da comunidade'}.`, config);
                    }}
                  >
                    Excluir {canal ? 'do canal' : 'da comunidade'}
                  </button>
                </>
              )}
            </div>
          ))}

          <button
            type="button"
            className="btn perigo"
            style={{ marginTop: 20 }}
            onClick={() => {
              onExcluirGrupo(aberto.id);
              setAbertoId(null);
              void falar(canal ? 'Canal excluído.' : 'Comunidade excluída.', config);
            }}
          >
            Excluir {canal ? 'este canal' : 'esta comunidade'}
          </button>
          <p style={{ color: 'var(--muted)', marginTop: 8 }}>
            Excluir {singular === 'canal' ? 'o canal' : 'a comunidade'} apaga a lista de membros e as publicações deste aparelho.
          </p>
        </div>
      )}
    </div>
  );
}
