'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import type {
  Acessibilidade,
  Conexoes,
  Conta,
  CorPost,
  LinkExterno,
  ModoAcesso,
  Momento,
  Perfil,
  Post,
  Reacao,
  ServicoLink,
  Topico,
} from '../lib/types';
import { COMUNIDADES } from '../lib/types';
import {
  CHAVES,
  acessibilidadePadrao,
  adicionarComentario,
  adicionarLinkExterno,
  adicionarServicoLink,
  alternarMembership,
  alternarReacao,
  alternarSalvar,
  apagarTodosOsDados,
  conexoesPadrao,
  criarMomento,
  criarPost,
  criarTopico,
  excluirPost,
  excluirTopico,
  gravarJson,
  lerJson,
  membershipsPadrao,
  momentosAtivos,
  perfilPadrao,
  postsPadrao,
  responderTopico,
} from '../lib/store';
import { criarConta, verificarLogin } from '../lib/auth';
import type { AutorizacaoGravacao, ConsentimentoLGPD, ModoTermo } from '../lib/lgpd';
import {
  autorizacaoValida,
  podeEntrar,
  registrarAutorizacao,
  registrarConsentimento,
  TEXTO_TRANSICAO_METAVERSO,
} from '../lib/lgpd';
import { falarAteFim, precarregarAudios } from '../lib/voz';
import { ativarLibras, desativarLibras } from '../lib/libras';
import { espelharRegistro, testarSupabase } from '../lib/supabase';
import type { StatusSupabase } from '../lib/supabase';
import AcessibilidadeBar from '../components/AcessibilidadeBar';
import BoasVindas from '../components/BoasVindas';
import Autorizacao from '../components/Autorizacao';
import Login from '../components/Login';
import CriarPerfil from '../components/CriarPerfil';
import Saida from '../components/Saida';
import Inicio from '../components/Inicio';
import Explorar from '../components/Explorar';
import Foruns from '../components/Foruns';
import Redes from '../components/Redes';
import Servicos from '../components/Servicos';
import Salvos from '../components/Salvos';
import PerfilAba from '../components/Perfil';

type Tela = 'bemvindo' | 'autorizacao' | 'login' | 'criar-perfil' | 'app' | 'saida';
type Aba = 'inicio' | 'explorar' | 'foruns' | 'redes' | 'servicos' | 'salvos' | 'perfil';

const ABAS: { id: Aba; nome: string; icone: React.ReactNode }[] = [
  {
    id: 'inicio',
    nome: 'Início',
    icone: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z" /></svg>
    ),
  },
  {
    id: 'explorar',
    nome: 'Explorar',
    icone: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
    ),
  },
  {
    id: 'foruns',
    nome: 'Fóruns',
    icone: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-8 8H4l2-3a8 8 0 1 1 15-5z" /></svg>
    ),
  },
  {
    id: 'redes',
    nome: 'Redes',
    icone: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="6" r="2.5" /><circle cx="18" cy="18" r="2.5" /><path d="M8.2 10.8 15.8 7.2M8.2 13.2l7.6 3.6" /></svg>
    ),
  },
  {
    id: 'servicos',
    nome: 'Banco & Gov',
    icone: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 9.5 12 4l9 5.5M4 10v9m4-9v9m4-9v9m4-9v9m4-9v9M2 21h20" /></svg>
    ),
  },
  {
    id: 'salvos',
    nome: 'Salvos',
    icone: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z" /></svg>
    ),
  },
  {
    id: 'perfil',
    nome: 'Perfil',
    icone: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
    ),
  },
];

const ABAS_VALIDAS = new Set(ABAS.map((a) => a.id));

function aplicarModo(modo: ModoAcesso | null, base: Acessibilidade): Acessibilidade {
  if (modo === 'voz') return { ...base, modo, vozAtiva: true, libras: false };
  if (modo === 'libras') return { ...base, modo, libras: true, vozAtiva: false };
  if (modo === 'clique') return { ...base, modo, vozAtiva: false, libras: false };
  if (modo === 'audiodescricao') return { ...base, modo, vozAtiva: true, libras: true };
  return { ...base, modo };
}

function App() {
  const params = useSearchParams();
  const telaParam = params.get('tela') as Tela | null;
  const abaParam = params.get('aba') as Aba | null;

  const [tela, setTela] = useState<Tela>(telaParam || 'bemvindo');
  const [aba, setAba] = useState<Aba>(abaParam && ABAS_VALIDAS.has(abaParam) ? abaParam : 'inicio');
  const [hidratado, setHidratado] = useState(false);

  const [perfil, setPerfil] = useState<Perfil>(perfilPadrao());
  const [perfilExiste, setPerfilExiste] = useState(false);
  const [posts, setPosts] = useState<Post[]>(postsPadrao());
  const [momentos, setMomentos] = useState<Momento[]>([]);
  const [memberships, setMemberships] = useState<string[]>(membershipsPadrao());
  const [topicos, setTopicos] = useState<Topico[]>([]);
  const [conexoes, setConexoes] = useState<Conexoes>(conexoesPadrao());
  const [externos, setExternos] = useState<LinkExterno[]>([]);
  const [servicos, setServicos] = useState<ServicoLink[]>([]);
  const [contas, setContas] = useState<Conta[]>([]);
  const [config, setConfig] = useState<Acessibilidade>(acessibilidadePadrao());
  const [consentimento, setConsentimento] = useState<ConsentimentoLGPD | null>(null);
  const [autorizacao, setAutorizacao] = useState<AutorizacaoGravacao | null>(null);
  const [statusSupabase, setStatusSupabase] = useState<StatusSupabase>({ configurado: false, acessivel: null });

  // Carrega o que está guardado no navegador (seed quando é a primeira vez).
  useEffect(() => {
    const p = lerJson<Perfil | null>(CHAVES.perfil, null);
    setPerfilExiste(Boolean(p));
    if (p) setPerfil(p);
    setPosts(lerJson<Post[]>(CHAVES.posts, postsPadrao()));
    setMomentos(lerJson<Momento[]>(CHAVES.momentos, []));
    setMemberships(lerJson<string[]>(CHAVES.memberships, membershipsPadrao()));
    setTopicos(lerJson<Topico[]>(CHAVES.topicos, []));
    setConexoes(lerJson<Conexoes>(CHAVES.conexoes, conexoesPadrao()));
    setExternos(lerJson<LinkExterno[]>(CHAVES.externos, []));
    setServicos(lerJson<ServicoLink[]>(CHAVES.servicos, []));
    setContas(lerJson<Conta[]>(CHAVES.contas, []));
    setConsentimento(lerJson<ConsentimentoLGPD | null>(CHAVES.lgpdConsentimento, null));
    setAutorizacao(lerJson<AutorizacaoGravacao | null>(CHAVES.lgpdAutorizacao, null));
    setConfig(lerJson<Acessibilidade>(CHAVES.acessibilidade, acessibilidadePadrao()));
    setHidratado(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Decide a tela inicial a partir do estado guardado (só depois de hidratar).
  useEffect(() => {
    if (!hidratado || telaParam) return;
    const sessao = lerJson<string | null>(CHAVES.sessao, null);
    const viuBoasVindas = lerJson<string | null>(CHAVES.boasVindasVista, null);
    if (!viuBoasVindas) {
      setTela('bemvindo');
      return;
    }
    if (!autorizacaoValida(autorizacao)) {
      setTela('autorizacao');
      return;
    }
    if (!perfilExiste) {
      setTela('criar-perfil');
      return;
    }
    setTela(sessao === 'dentro' ? 'app' : 'login');
  }, [hidratado, perfilExiste, telaParam, autorizacao]);

  // Aplica as preferências de acessibilidade no documento.
  // Sem autorização para gravar, nada é persistido (só aplicado na tela).
  useEffect(() => {
    document.body.classList.toggle('alto-contraste', config.altoContraste);
    document.body.classList.toggle('modo-clique', config.modo === 'clique');
    document.documentElement.dataset.fonte = String(config.tamanhoFonte);
    if (autorizacaoValida(autorizacao)) gravarJson(CHAVES.acessibilidade, config);
    if (config.libras) void ativarLibras();
    else desativarLibras();
  }, [config, autorizacao]);

  // Agilidade: pré-carrega os áudios do Alex e aquece as vozes do aparelho
  // na abertura, para a fala começar na hora, sem espera.
  useEffect(() => {
    precarregarAudios(config.vozKokoro);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Testa o Supabase (espelho opcional) quando o app abre.
  useEffect(() => {
    void testarSupabase().then(setStatusSupabase).catch(() => undefined);
  }, []);

  const persistir = useCallback((chave: string, valor: unknown) => {
    gravarJson(chave, valor);
  }, []);

  // ---------- espelho opcional (nunca bloqueia, nunca quebra) ----------
  const espelhar = useCallback((tabela: string, registro: Record<string, unknown>) => {
    void espelharRegistro(tabela, registro).catch(() => undefined);
  }, []);

  // ---------- fluxo de entrada ----------
  // LGPD: sem autorização para gravar E sem concordar com o termo,
  // nenhuma entrada acontece.
  const consentido = podeEntrar(consentimento);
  const autorizado = autorizacaoValida(autorizacao);

  const registrarConsentimentoAcao = useCallback(
    (modo: ModoTermo) => {
      const registro = registrarConsentimento(modo);
      setConsentimento(registro);
      persistir(CHAVES.lgpdConsentimento, registro);
      const historico = lerJson<ConsentimentoLGPD[]>(CHAVES.lgpdRegistro, []);
      persistir(CHAVES.lgpdRegistro, [...historico, registro]);
    },
    [persistir],
  );

  const apagarDados = useCallback(() => {
    apagarTodosOsDados();
    window.location.reload();
  }, []);

  const escolherModo = useCallback(
    (modo: ModoAcesso | null) => {
      // O modo é aplicado só na tela, ainda sem gravar nada: a gravação
      // só começa depois da autorização, na próxima tela.
      const novo = aplicarModo(modo, config);
      setConfig(novo);
      setTela('autorizacao');
    },
    [config],
  );

  const autorizar = useCallback(async () => {
    // A partir daqui o app pode gravar: autorização + boas-vindas + modo.
    const registro = registrarAutorizacao();
    setAutorizacao(registro);
    persistir(CHAVES.lgpdAutorizacao, registro);
    persistir(CHAVES.boasVindasVista, '1');
    persistir(CHAVES.acessibilidade, config);
    // Transição com a voz do Alex, e aí entra no app.
    await falarAteFim(TEXTO_TRANSICAO_METAVERSO, config);
    setTela(perfilExiste ? 'login' : 'criar-perfil');
  }, [config, perfilExiste, persistir]);

  const salvarPerfil = useCallback(
    (p: Perfil) => {
      setPerfil(p);
      setPerfilExiste(true);
      persistir(CHAVES.perfil, p);
      setTela('login');
    },
    [persistir],
  );

  const entrar = useCallback(
    async (usuario: string, senha: string): Promise<string | null> => {
      if (!autorizado) return 'Você precisa autorizar o ParaLelo a gravar os seus dados para entrar.';
      if (!consentido) return 'Você precisa concordar com o Termo de Uso e Privacidade para entrar.';
      const conta = await verificarLogin(contas, usuario, senha);
      if (!conta) return 'Usuário ou senha incorretos. Confira e tente de novo.';
      persistir(CHAVES.sessao, 'dentro');
      persistir(CHAVES.usuarioLogado, conta.usuario);
      setTela('app');
      return null;
    },
    [contas, persistir, consentido, autorizado],
  );

  const criarContaEEntrar = useCallback(
    async (usuario: string, senha: string, confirmar: string): Promise<string | null> => {
      if (!autorizado) return 'Você precisa autorizar o ParaLelo a gravar os seus dados para criar a conta.';
      if (!consentido) return 'Você precisa concordar com o Termo de Uso e Privacidade para criar a conta.';
      try {
        const novas = await criarConta(contas, { usuario, senha, confirmar });
        setContas(novas);
        persistir(CHAVES.contas, novas);
        persistir(CHAVES.sessao, 'dentro');
        persistir(CHAVES.usuarioLogado, usuario.trim().toLowerCase());
        setTela('app');
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : 'Não consegui criar a conta.';
      }
    },
    [contas, persistir, consentido, autorizado],
  );

  const entrarSemSenha = useCallback(() => {
    if (!autorizado || !consentido) return;
    persistir(CHAVES.sessao, 'dentro');
    setTela('app');
  }, [persistir, consentido, autorizado]);

  const pedirSaida = useCallback(() => setTela('saida'), []);

  const confirmarSaida = useCallback(
    (desconectarWhatsApp: boolean) => {
      if (desconectarWhatsApp) {
        const c = { ...conexoes, whatsapp: null };
        setConexoes(c);
        persistir(CHAVES.conexoes, c);
      }
      persistir(CHAVES.sessao, 'fora');
      persistir(CHAVES.usuarioLogado, null);
      setTela('login');
    },
    [conexoes, persistir],
  );

  // ---------- ações do app ----------
  const criarPostAcao = useCallback(
    (input: { texto: string; cor: CorPost; comunidade: string | null; foto?: string; fotoDescricao?: string }): string | null => {
      try {
        const novos = criarPost(posts, input);
        setPosts(novos);
        persistir(CHAVES.posts, novos);
        const post = novos[0];
        espelhar('posts', {
          content: post.texto,
          image_description: post.fotoDescricao || null,
          audio_description: null,
        });
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : 'Não consegui publicar.';
      }
    },
    [posts, persistir, espelhar],
  );

  const criarMomentoAcao = useCallback(
    (input: { texto?: string; foto?: string; fotoDescricao?: string }): string | null => {
      try {
        const novos = criarMomento(momentos, input);
        setMomentos(novos);
        persistir(CHAVES.momentos, novos);
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : 'Não consegui publicar o momento.';
      }
    },
    [momentos, persistir],
  );

  const reagir = useCallback(
    (postId: string, reacao: Reacao) => {
      const novos = alternarReacao(posts, postId, reacao);
      setPosts(novos);
      persistir(CHAVES.posts, novos);
    },
    [posts, persistir],
  );

  const comentar = useCallback(
    (postId: string, texto: string) => {
      const novos = adicionarComentario(posts, postId, texto);
      setPosts(novos);
      persistir(CHAVES.posts, novos);
      espelhar('comments', { content: texto.trim() });
    },
    [posts, persistir, espelhar],
  );

  const salvar = useCallback(
    (postId: string) => {
      const novos = alternarSalvar(posts, postId);
      setPosts(novos);
      persistir(CHAVES.posts, novos);
    },
    [posts, persistir],
  );

  const excluir = useCallback(
    (postId: string) => {
      const novos = excluirPost(posts, postId);
      setPosts(novos);
      persistir(CHAVES.posts, novos);
    },
    [posts, persistir],
  );

  const alternarMembershipAcao = useCallback(
    (comunidade: string) => {
      const novos = alternarMembership(memberships, comunidade);
      setMemberships(novos);
      persistir(CHAVES.memberships, novos);
    },
    [memberships, persistir],
  );

  const criarTopicoAcao = useCallback(
    (input: { titulo: string; texto: string; comunidade: string | null; audiodescricao?: string; foto?: string; fotoDescricao?: string }): string | null => {
      try {
        const novos = criarTopico(topicos, input);
        setTopicos(novos);
        persistir(CHAVES.topicos, novos);
        espelhar('forum_topics', { title: input.titulo, content: input.texto, audio_description: input.audiodescricao || null });
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : 'Não consegui publicar o tópico.';
      }
    },
    [topicos, persistir, espelhar],
  );

  const responderAcao = useCallback(
    (topicoId: string, texto: string): string | null => {
      try {
        const novos = responderTopico(topicos, topicoId, texto);
        setTopicos(novos);
        persistir(CHAVES.topicos, novos);
        espelhar('forum_replies', { content: texto.trim() });
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : 'Não consegui responder.';
      }
    },
    [topicos, persistir, espelhar],
  );

  const excluirTopicoAcao = useCallback(
    (topicoId: string) => {
      const novos = excluirTopico(topicos, topicoId);
      setTopicos(novos);
      persistir(CHAVES.topicos, novos);
    },
    [topicos, persistir],
  );

  const salvarConexoes = useCallback(
    (c: Conexoes) => {
      setConexoes(c);
      persistir(CHAVES.conexoes, c);
      if (c.whatsapp) espelhar('whatsapp_connections', { phone_masked: c.whatsapp.numeroMascarado });
    },
    [persistir, espelhar],
  );

  const adicionarExternoAcao = useCallback(
    (input: { rede: 'Facebook' | 'Instagram' | 'X'; url: string; nota?: string }): string | null => {
      try {
        const novos = adicionarLinkExterno(externos, input);
        setExternos(novos);
        persistir(CHAVES.externos, novos);
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : 'Não consegui adicionar o link.';
      }
    },
    [externos, persistir],
  );

  const removerExterno = useCallback(
    (id: string) => {
      const novos = externos.filter((l) => l.id !== id);
      setExternos(novos);
      persistir(CHAVES.externos, novos);
    },
    [externos, persistir],
  );

  const adicionarServicoAcao = useCallback(
    (input: { tipo: 'banco' | 'gov'; nome: string; url: string; nota?: string }): string | null => {
      try {
        const novos = adicionarServicoLink(servicos, input);
        setServicos(novos);
        persistir(CHAVES.servicos, novos);
        espelhar('service_links', { kind: input.tipo, name: input.nome, url: input.url });
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : 'Não consegui salvar o link.';
      }
    },
    [servicos, persistir, espelhar],
  );

  const removerServico = useCallback(
    (id: string) => {
      const novos = servicos.filter((l) => l.id !== id);
      setServicos(novos);
      persistir(CHAVES.servicos, novos);
    },
    [servicos, persistir],
  );

  const testarSupabaseAcao = useCallback(() => {
    void testarSupabase().then(setStatusSupabase).catch(() => undefined);
  }, []);

  const irParaAba = useCallback((nova: Aba) => {
    setAba(nova);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const conteudoAba = useMemo(() => {
    switch (aba) {
      case 'inicio':
        return (
          <Inicio
            perfil={perfil}
            posts={posts}
            momentos={momentos}
            config={config}
            onCriarPost={criarPostAcao}
            onCriarMomento={criarMomentoAcao}
            onReagir={reagir}
            onComentar={comentar}
            onSalvar={salvar}
            onExcluir={excluir}
          />
        );
      case 'explorar':
        return <Explorar posts={posts} memberships={memberships} config={config} onAlternarMembership={alternarMembershipAcao} />;
      case 'foruns':
        return <Foruns topicos={topicos} config={config} onCriarTopico={criarTopicoAcao} onResponder={responderAcao} onExcluirTopico={excluirTopicoAcao} />;
      case 'redes':
        return <Redes conexoes={conexoes} externos={externos} config={config} onSalvarConexoes={salvarConexoes} onAdicionarExterno={adicionarExternoAcao} onRemoverExterno={removerExterno} />;
      case 'servicos':
        return <Servicos links={servicos} config={config} onAdicionar={adicionarServicoAcao} onRemover={removerServico} />;
      case 'salvos':
        return <Salvos posts={posts} perfil={perfil} config={config} onReagir={reagir} onComentar={comentar} onSalvar={salvar} onExcluir={excluir} />;
      case 'perfil':
        return (
          <PerfilAba
            perfil={perfil}
            posts={posts}
            topicos={topicos}
            memberships={memberships}
            config={config}
            onChangeConfig={setConfig}
            onSalvarPerfil={salvarPerfil}
            onSair={pedirSaida}
            statusSupabase={statusSupabase}
            onTestarSupabase={testarSupabaseAcao}
            consentimento={consentimento}
            onApagarDados={apagarDados}
          />
        );
    }
  }, [
    aba, perfil, posts, momentos, config, memberships, topicos, conexoes, externos, servicos, statusSupabase,
    consentimento, apagarDados,
    criarPostAcao, criarMomentoAcao, reagir, comentar, salvar, excluir, alternarMembershipAcao,
    criarTopicoAcao, responderAcao, excluirTopicoAcao, salvarConexoes, adicionarExternoAcao, removerExterno,
    adicionarServicoAcao, removerServico, salvarPerfil, pedirSaida, testarSupabaseAcao,
  ]);

  // ---------- telas de primeiro acesso ----------
  if (tela === 'bemvindo') {
    return (
      <>
        <header className="header">
          <div className="header-inner">
            <span className="logo"><span className="logo-mark">P</span><span><span className="logo-nome">ParaLelo</span><span className="logo-tag" style={{ display: 'block' }}>Universo ParaLelo</span></span></span>
            <span className="header-spacer" />
            <AcessibilidadeBar config={config} onChange={setConfig} compacto />
          </div>
        </header>
        <BoasVindas config={config} onEscolher={escolherModo} />
      </>
    );
  }

  if (tela === 'criar-perfil') {
    return (
      <>
        <header className="header">
          <div className="header-inner">
            <span className="logo"><span className="logo-mark">P</span><span><span className="logo-nome">ParaLelo</span><span className="logo-tag" style={{ display: 'block' }}>Universo ParaLelo</span></span></span>
            <span className="header-spacer" />
            <AcessibilidadeBar config={config} onChange={setConfig} compacto />
          </div>
        </header>
        <CriarPerfil config={config} perfilInicial={perfil} onSalvar={salvarPerfil} />
      </>
    );
  }

  if (tela === 'autorizacao') {
    return (
      <>
        <header className="header">
          <div className="header-inner">
            <span className="logo"><span className="logo-mark">P</span><span><span className="logo-nome">ParaLelo</span><span className="logo-tag" style={{ display: 'block' }}>Universo ParaLelo</span></span></span>
            <span className="header-spacer" />
            <AcessibilidadeBar config={config} onChange={setConfig} compacto />
          </div>
        </header>
        <Autorizacao config={config} onAutorizar={autorizar} />
      </>
    );
  }

  if (tela === 'login') {
    return (
      <>
        <header className="header">
          <div className="header-inner">
            <span className="logo"><span className="logo-mark">P</span><span><span className="logo-nome">ParaLelo</span><span className="logo-tag" style={{ display: 'block' }}>Universo ParaLelo</span></span></span>
            <span className="header-spacer" />
            <AcessibilidadeBar config={config} onChange={setConfig} compacto />
          </div>
        </header>
        <Login
          config={config}
          contas={contas}
          consentido={consentido}
          onConsentir={registrarConsentimentoAcao}
          onLogin={entrar}
          onCriarConta={criarContaEEntrar}
          onEntrarWhatsApp={entrarSemSenha}
          onEntrarDireto={entrarSemSenha}
        />
      </>
    );
  }

  if (tela === 'saida') {
    return (
      <>
        <header className="header">
          <div className="header-inner">
            <span className="logo"><span className="logo-mark">P</span><span><span className="logo-nome">ParaLelo</span><span className="logo-tag" style={{ display: 'block' }}>Universo ParaLelo</span></span></span>
            <span className="header-spacer" />
            <AcessibilidadeBar config={config} onChange={setConfig} compacto />
          </div>
        </header>
        <Saida
          perfil={perfil}
          posts={posts}
          momentos={momentosAtivos(momentos)}
          topicos={topicos}
          memberships={memberships}
          config={config}
          whatsappConectado={Boolean(conexoes.whatsapp)}
          onConfirmarSaida={confirmarSaida}
          onContinuar={() => setTela('app')}
        />
      </>
    );
  }

  // ---------- app com as 7 abas ----------
  return (
    <>
      <header className="header">
        <div className="header-inner">
          <button type="button" className="logo" onClick={() => irParaAba('inicio')} aria-label="ParaLelo — ir para o Início">
            <span className="logo-mark">P</span>
            <span style={{ textAlign: 'left' }}>
              <span className="logo-nome">ParaLelo</span>
              <span className="logo-tag" style={{ display: 'block' }}>Universo ParaLelo · São José dos Pinhais</span>
            </span>
          </button>
          <span className="header-spacer" />
          <AcessibilidadeBar config={config} onChange={setConfig} />
        </div>
      </header>

      <div className="app-shell">
        <aside className="sidebar" aria-label="Navegação principal">
          <nav className="sidebar-card">
            {ABAS.map((a) => (
              <button key={a.id} type="button" className={`nav-item ${aba === a.id ? 'ativo' : ''}`} onClick={() => irParaAba(a.id)} aria-current={aba === a.id ? 'page' : undefined}>
                {a.icone}
                {a.nome}
              </button>
            ))}
          </nav>
          <div className="sidebar-card" style={{ marginTop: 16 }}>
            <h3 style={{ fontSize: '1rem', marginBottom: 4 }}>WhatsApp</h3>
            <p style={{ color: 'var(--muted)', fontSize: '0.92rem' }}>
              {conexoes.whatsapp ? `Conectado · ${conexoes.whatsapp.numeroMascarado}` : 'Não conectado'}
            </p>
          </div>
        </aside>

        <main className="main-col">{conteudoAba}</main>

        <aside className="right-rail" aria-label="Comunidades e atalhos">
          <div className="card" style={{ marginBottom: 0 }}>
            <h3 style={{ marginBottom: 10 }}>Comunidades</h3>
            {COMUNIDADES.slice(0, 4).map((c) => (
              <div key={c.nome} className="lista-item" style={{ padding: '10px 0' }}>
                <div className="lista-item-corpo">
                  <div className="lista-item-titulo" style={{ fontSize: '0.95rem' }}>{c.nome}</div>
                </div>
                <span className="chip cinza">{memberships.includes(c.nome) ? 'Participando' : 'Entrar'}</span>
              </div>
            ))}
            <button type="button" className="btn secundario btn-block" style={{ marginTop: 12 }} onClick={() => irParaAba('explorar')}>
              Ver todas as comunidades
            </button>
          </div>
          <div className="card" style={{ marginBottom: 0 }}>
            <h3 style={{ marginBottom: 6 }}>Acessibilidade</h3>
            <p style={{ color: 'var(--muted)', fontSize: '0.92rem' }}>
              {config.modo === 'voz' && 'Modo voz: o app narra tudo para você.'}
              {config.modo === 'libras' && 'Modo Libras: o conteúdo é sinalizado na tela.'}
              {config.modo === 'clique' && 'Modo clique: botões grandes e navegação visual.'}
              {config.modo === 'audiodescricao' && 'Modo audiodescrição: cada tela é descrita em voz alta.'}
              {!config.modo && 'Modo automático. Troque em Perfil → Acessibilidade.'}
            </p>
            <button type="button" className="btn secundario btn-block" style={{ marginTop: 12 }} onClick={() => irParaAba('perfil')}>
              Ajustar acessibilidade
            </button>
          </div>
        </aside>
      </div>

      <nav className="bottom-nav" aria-label="Navegação principal">
        <div className="bottom-nav-itens">
          {ABAS.map((a) => (
            <button key={a.id} type="button" className={`bottom-nav-item ${aba === a.id ? 'ativo' : ''}`} onClick={() => irParaAba(a.id)} aria-current={aba === a.id ? 'page' : undefined}>
              {a.icone}
              {a.nome}
            </button>
          ))}
        </div>
      </nav>
    </>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<div style={{ padding: 40, textAlign: 'center' }}>Carregando o ParaLelo…</div>}>
      <App />
    </Suspense>
  );
}
