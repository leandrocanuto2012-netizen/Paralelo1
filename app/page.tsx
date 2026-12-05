'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import type {
  Acessibilidade,
  AlertaAdmin,
  AlvoDenuncia,
  Amigo,
  Conexoes,
  Conta,
  ContaAdmin,
  ConviteAmizade,
  CorPost,
  Denuncia,
  Encontro,
  EventoConvite,
  Familiar,
  FiltroFeed,
  LinkExterno,
  MarcoUsuarios,
  Medico,
  Mentor,
  ModoAcesso,
  Momento,
  MotivoDenuncia,
  OrientacaoMentor,
  Perfil,
  Post,
  Privacidade,
  Reacao,
  RegistroAcesso,
  ServicoLink,
  Topico,
  UsuarioBloqueado,
} from '../lib/types';
import { COMUNIDADES } from '../lib/types';
import {
  CHAVES,
  acessibilidadePadrao,
  aceitarConviteAmizade,
  adicionarAmigo,
  adicionarComentario,
  adicionarFamiliar,
  adicionarLinkExterno,
  adicionarMedico,
  adicionarOrientacaoMentor,
  adicionarServicoLink,
  agendarEncontroAmigo,
  alternarInteresse,
  alternarMembership,
  alternarReacao,
  alternarSalvar,
  apagarTodosOsDados,
  aplicarModoMestre,
  bloquearUsuario,
  calcularNumerosRede,
  calcularTotaisRede,
  cancelarConviteEnviado,
  conexoesPadrao,
  criarAlertaAdmin,
  criarDenuncia,
  criarMomento,
  criarPost,
  criarTopico,
  definirMentor,
  desbloquearUsuario,
  desfazerUltimaAcao,
  editarLugarAmigo,
  editarLugarFamiliar,
  editarParentesco,
  empilharDesfazer,
  enviarConviteAmizade,
  estaBloqueado,
  excluirComentario,
  excluirPost,
  excluirTopico,
  gravarJson,
  lerJson,
  marcarAlertasLidos,
  mencionaPerseguicao,
  membershipsPadrao,
  momentosAtivos,
  novosMarcos,
  perfilPadrao,
  postsPadrao,
  privacidadePadrao,
  recusarConviteAmizade,
  registrarAcesso,
  registrarEventoConvite,
  removerAmigo,
  removerFamiliar,
  removerMedico,
  removerOrientacaoMentor,
  resolverDenuncia,
  responderTopico,
  TEXTO_MARCO_USUARIOS,
} from '../lib/store';
import type { EstadoAmizade } from '../lib/store';
import { criarConta, criarContaAdmin, trocarSenha, trocarSenhaAdmin, verificarContaAdmin, verificarLogin } from '../lib/auth';
import { falarAteFim, descrever, falar, pararFala, precarregarAudios } from '../lib/voz';
import { interpretarComando } from '../lib/comandos';
import type { AcaoComando } from '../lib/comandos';
import { descricaoDaAba } from '../lib/telas';
import type { ChaveRede } from '../lib/metaverso';
import { publicarParaVivo } from '../lib/paravivo';
import type { AutorizacaoGravacao, ConsentimentoLGPD, ModoTermo } from '../lib/lgpd';
import {
  autorizacaoValida,
  podeEntrar,
  registrarAutorizacao,
  registrarConsentimento,
  TEXTO_TRANSICAO_METAVERSO,
} from '../lib/lgpd';
import { ativarLibras, desativarLibras } from '../lib/libras';
import { espelharRegistro, testarSupabase, payloadMomento, payloadPost, payloadServico, payloadTopico, payloadWhatsApp } from '../lib/supabase';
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
import Amigos from '../components/Amigos';
import Familia from '../components/Familia';
import Medicos from '../components/Medicos';
import MentorAba from '../components/Mentor';
import Metaverso from '../components/Metaverso';
import Admin from '../components/Admin';
import Ferramentas from '../components/Ferramentas';

type Tela = 'bemvindo' | 'autorizacao' | 'login' | 'criar-perfil' | 'app' | 'saida';
type Aba = 'inicio' | 'explorar' | 'foruns' | 'redes' | 'amigos' | 'familia' | 'medicos' | 'mentor' | 'metaverso' | 'servicos' | 'salvos' | 'perfil' | 'admin';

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
    id: 'amigos',
    nome: 'Amigos',
    icone: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M17.5 14.5a6.5 6.5 0 0 1 4 5.5" /></svg>
    ),
  },
  {
    id: 'familia',
    nome: 'Família',
    icone: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z" /><path d="M12 21v-6" /></svg>
    ),
  },
  {
    id: 'medicos',
    nome: 'Médicos',
    icone: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 8v8M8 12h8" /></svg>
    ),
  },
  {
    id: 'mentor',
    nome: 'Mentor',
    icone: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="m15.5 8.5-2 5-5 2 2-5z" /></svg>
    ),
  },
  {
    id: 'metaverso',
    nome: 'Metaverso',
    icone: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3" /><circle cx="12" cy="12" r="8" strokeDasharray="3 3" /><circle cx="19" cy="7" r="1.6" fill="currentColor" /></svg>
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
  {
    id: 'admin',
    nome: 'Admin',
    icone: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5z" /><path d="m9 12 2 2 4-4" /></svg>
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
  const [amigos, setAmigos] = useState<Amigo[]>([]);
  const [familiares, setFamiliares] = useState<Familiar[]>([]);
  const [medicos, setMedicos] = useState<Medico[]>([]);
  const [mentor, setMentor] = useState<Mentor | null>(null);
  const [orientacoesMentor, setOrientacoesMentor] = useState<OrientacaoMentor[]>([]);
  const [contas, setContas] = useState<Conta[]>([]);
  const [config, setConfig] = useState<Acessibilidade>(acessibilidadePadrao());
  const [consentimento, setConsentimento] = useState<ConsentimentoLGPD | null>(null);
  const [autorizacao, setAutorizacao] = useState<AutorizacaoGravacao | null>(null);
  const [statusSupabase, setStatusSupabase] = useState<StatusSupabase>({ configurado: false, acessivel: null });
  // Amigos: convites, histórico e pilha de desfazer.
  const [convites, setConvites] = useState<ConviteAmizade[]>([]);
  const [historicoConvites, setHistoricoConvites] = useState<EventoConvite[]>([]);
  const [pilhaDesfazer, setPilhaDesfazer] = useState<EstadoAmizade[]>([]);
  // Privacidade e Segurança (Perfil) + filtro do feed (Início).
  const [privacidade, setPrivacidade] = useState<Privacidade>(privacidadePadrao());
  const [filtroFeed, setFiltroFeed] = useState<FiltroFeed>('todos');
  // Moderação e Admin.
  const [denuncias, setDenuncias] = useState<Denuncia[]>([]);
  const [alertasAdmin, setAlertasAdmin] = useState<AlertaAdmin[]>([]);
  const [acessos, setAcessos] = useState<RegistroAcesso[]>([]);
  const [bloqueados, setBloqueados] = useState<UsuarioBloqueado[]>([]);
  const [adminConta, setAdminConta] = useState<ContaAdmin | null>(null);
  const [adminAutenticado, setAdminAutenticado] = useState(false);
  const [ultimoBloqueio, setUltimoBloqueio] = useState<string | null>(null);
  const [marcos, setMarcos] = useState<MarcoUsuarios[]>([]);
  const [sessaoInicio, setSessaoInicio] = useState<number | null>(null);
  const [usuarioLogado, setUsuarioLogado] = useState<string | null>(null);
  // Aviso de comemoração a cada 100 usuários (mostra uma vez por marca).
  const [anuncioMarco, setAnuncioMarco] = useState<string | null>(null);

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
    setAmigos(lerJson<Amigo[]>(CHAVES.amigos, []));
    setFamiliares(lerJson<Familiar[]>(CHAVES.familiares, []));
    setMedicos(lerJson<Medico[]>(CHAVES.medicos, []));
    setMentor(lerJson<Mentor | null>(CHAVES.mentor, null));
    setOrientacoesMentor(lerJson<OrientacaoMentor[]>(CHAVES.orientacoesMentor, []));
    setContas(lerJson<Conta[]>(CHAVES.contas, []));
    setConsentimento(lerJson<ConsentimentoLGPD | null>(CHAVES.lgpdConsentimento, null));
    setAutorizacao(lerJson<AutorizacaoGravacao | null>(CHAVES.lgpdAutorizacao, null));
    setConfig(lerJson<Acessibilidade>(CHAVES.acessibilidade, acessibilidadePadrao()));
    setConvites(lerJson<ConviteAmizade[]>(CHAVES.convites, []));
    setHistoricoConvites(lerJson<EventoConvite[]>(CHAVES.historicoConvites, []));
    setPrivacidade(lerJson<Privacidade>(CHAVES.privacidade, privacidadePadrao()));
    setFiltroFeed(lerJson<FiltroFeed>(CHAVES.filtroFeed, 'todos'));
    setDenuncias(lerJson<Denuncia[]>(CHAVES.denuncias, []));
    setAlertasAdmin(lerJson<AlertaAdmin[]>(CHAVES.alertasAdmin, []));
    setAcessos(lerJson<RegistroAcesso[]>(CHAVES.acessos, []));
    setBloqueados(lerJson<UsuarioBloqueado[]>(CHAVES.bloqueados, []));
    setAdminConta(lerJson<ContaAdmin | null>(CHAVES.admin, null));
    setMarcos(lerJson<MarcoUsuarios[]>(CHAVES.marcos, []));
    setSessaoInicio(lerJson<number | null>(CHAVES.sessaoInicio, null));
    setUsuarioLogado(lerJson<string | null>(CHAVES.usuarioLogado, null));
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

  // ---------- registro de acessos + marcos de 100 usuários ----------
  // Cada entrada vira um registro de acesso (quem, quando). Quando a
  // rede cruza uma marca de 100 usuários, o aviso de comemoração é
  // criado uma única vez para aquela marca.
  const registrarAcessoAcao = useCallback(
    (usuario: string, acao: string) => {
      const novos = registrarAcesso(acessos, usuario, acao);
      setAcessos(novos);
      persistir(CHAVES.acessos, novos);
      const usuariosUnicos = [...new Set(novos.map((a) => a.usuario))];
      const lista = novosMarcos(usuariosUnicos.length, marcos);
      if (lista.length > 0) {
        const atualizados = [...marcos, ...lista.map((m) => ({ marco: m, criadoEm: Date.now() }))];
        setMarcos(atualizados);
        persistir(CHAVES.marcos, atualizados);
        setAnuncioMarco(TEXTO_MARCO_USUARIOS(lista[lista.length - 1]));
      }
    },
    [acessos, marcos, persistir],
  );

  // Marca o início da sessão deste aparelho (para a seção de segurança
  // do Perfil) e registra o acesso.
  const iniciarSessao = useCallback(
    (usuario: string) => {
      const agora = Date.now();
      setSessaoInicio(agora);
      setUsuarioLogado(usuario);
      persistir(CHAVES.sessaoInicio, agora);
      persistir(CHAVES.usuarioLogado, usuario);
      registrarAcessoAcao(usuario, 'entrou no app');
    },
    [persistir, registrarAcessoAcao],
  );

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
      iniciarSessao(conta.usuario);
      setTela('app');
      return null;
    },
    [contas, persistir, consentido, autorizado, iniciarSessao],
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
        iniciarSessao(usuario.trim().toLowerCase());
        setTela('app');
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : 'Não consegui criar a conta.';
      }
    },
    [contas, persistir, consentido, autorizado, iniciarSessao],
  );

  const entrarSemSenha = useCallback(() => {
    if (!autorizado || !consentido) return;
    persistir(CHAVES.sessao, 'dentro');
    iniciarSessao(usuarioLogado || perfil.usuario);
    setTela('app');
  }, [persistir, consentido, autorizado, iniciarSessao, usuarioLogado, perfil.usuario]);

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
  // Alerta ao admin quando um texto menciona perseguição.
  const alertarPerseguicao = useCallback(
    (texto: string) => {
      if (!mencionaPerseguicao(texto)) return;
      const novos = criarAlertaAdmin(alertasAdmin, 'perseguicao', 'Menção de perseguição detectada num post ou comentário.');
      setAlertasAdmin(novos);
      persistir(CHAVES.alertasAdmin, novos);
    },
    [alertasAdmin, persistir],
  );

  const criarPostAcao = useCallback(
    (input: { texto: string; cor: CorPost; comunidade: string | null; foto?: string; fotoDescricao?: string; video?: string }): string | null => {
      try {
        const novos = criarPost(posts, { ...input, autor: perfil.nome });
        setPosts(novos);
        persistir(CHAVES.posts, novos);
        const post = novos[0];
        espelhar('posts', payloadPost(post, null));
        alertarPerseguicao(post.texto);
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : 'Não consegui publicar.';
      }
    },
    [posts, perfil.nome, persistir, espelhar, alertarPerseguicao],
  );

  const criarMomentoAcao = useCallback(
    (input: { texto?: string; foto?: string; fotoDescricao?: string }): string | null => {
      try {
        const novos = criarMomento(momentos, input);
        setMomentos(novos);
        persistir(CHAVES.momentos, novos);
        espelhar('momentos', payloadMomento(novos[0], null));
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : 'Não consegui publicar o momento.';
      }
    },
    [momentos, persistir, espelhar],
  );

  // Publica o vídeo gravado no ParaVivo: ele aparece em Momentos.
  const publicarParaVivoAcao = useCallback(
    (video: string, duracaoSegundos: number) => {
      try {
        const novos = publicarParaVivo(momentos, { video, duracaoSegundos });
        setMomentos(novos);
        persistir(CHAVES.momentos, novos);
        espelhar('momentos', payloadMomento(novos[0], null));
      } catch {
        // O componente ParaVivo já valida antes; aqui só não quebra.
      }
    },
    [momentos, persistir, espelhar],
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
      alertarPerseguicao(texto);
    },
    [posts, persistir, espelhar, alertarPerseguicao],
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
        espelhar('forum_topics', payloadTopico(novos[0], null));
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
      if (c.whatsapp) espelhar('whatsapp_connections', payloadWhatsApp(c, null));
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
        espelhar('service_links', payloadServico(novos[0], null));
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

  // ---------- Amigos, Família, Médicos, Mentor ----------
  // Guarda o estado antes de cada ação de amizade, para o Desfazer.
  const empilharAmizade = useCallback(() => {
    setPilhaDesfazer((p) => empilharDesfazer(p, { amigos, convites }));
  }, [amigos, convites]);

  const registrarEvento = useCallback(
    (conviteId: string, nome: string, tipo: EventoConvite['tipo'], encontro?: Encontro) => {
      const novos = registrarEventoConvite(historicoConvites, { conviteId, nome, tipo, encontro });
      setHistoricoConvites(novos);
      persistir(CHAVES.historicoConvites, novos);
    },
    [historicoConvites, persistir],
  );

  const adicionarAmigoAcao = useCallback(
    (input: { nome: string; lugar?: string }): string | null => {
      try {
        empilharAmizade();
        const novos = adicionarAmigo(amigos, input);
        setAmigos(novos);
        persistir(CHAVES.amigos, novos);
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : 'Não consegui adicionar o amigo.';
      }
    },
    [amigos, persistir, empilharAmizade],
  );

  const removerAmigoAcao = useCallback(
    (id: string) => {
      empilharAmizade();
      const novos = removerAmigo(amigos, id);
      setAmigos(novos);
      persistir(CHAVES.amigos, novos);
    },
    [amigos, persistir, empilharAmizade],
  );

  const enviarConviteAcao = useCallback(
    (input: { nome: string; contato?: string; encontro?: Encontro }): string | null => {
      try {
        empilharAmizade();
        const novos = enviarConviteAmizade(convites, input);
        setConvites(novos);
        persistir(CHAVES.convites, novos);
        registrarEvento(novos[0].id, input.nome.trim(), 'enviado', input.encontro);
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : 'Não consegui enviar o convite.';
      }
    },
    [convites, persistir, empilharAmizade, registrarEvento],
  );

  const aceitarConviteAcao = useCallback(
    (id: string, encontro?: Encontro): string | null => {
      try {
        empilharAmizade();
        const { convites: novosConvites, amigos: novosAmigos } = aceitarConviteAmizade(convites, amigos, id, encontro);
        setConvites(novosConvites);
        setAmigos(novosAmigos);
        persistir(CHAVES.convites, novosConvites);
        persistir(CHAVES.amigos, novosAmigos);
        const convite = novosConvites.find((c) => c.id === id);
        registrarEvento(id, convite?.nome || '', 'aceito', convite?.encontro);
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : 'Não consegui aceitar o convite.';
      }
    },
    [convites, amigos, persistir, empilharAmizade, registrarEvento],
  );

  const recusarConviteAcao = useCallback(
    (id: string): string | null => {
      try {
        empilharAmizade();
        const convite = convites.find((c) => c.id === id);
        const novos = recusarConviteAmizade(convites, id);
        setConvites(novos);
        persistir(CHAVES.convites, novos);
        registrarEvento(id, convite?.nome || '', 'recusado');
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : 'Não consegui recusar o convite.';
      }
    },
    [convites, persistir, empilharAmizade, registrarEvento],
  );

  const cancelarConviteAcao = useCallback(
    (id: string): string | null => {
      try {
        empilharAmizade();
        const novos = cancelarConviteEnviado(convites, id);
        setConvites(novos);
        persistir(CHAVES.convites, novos);
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : 'Não consegui cancelar o convite.';
      }
    },
    [convites, persistir, empilharAmizade],
  );

  // Desfaz a última ação de amizade (aceitar, enviar, remover...) e
  // registra o desfazer no histórico.
  const desfazerAcao = useCallback(() => {
    const { anterior, pilha } = desfazerUltimaAcao(pilhaDesfazer);
    if (!anterior) return;
    setPilhaDesfazer(pilha);
    setAmigos(anterior.amigos);
    setConvites(anterior.convites);
    persistir(CHAVES.amigos, anterior.amigos);
    persistir(CHAVES.convites, anterior.convites);
    const ultimo = historicoConvites[0];
    if (ultimo) registrarEvento(ultimo.conviteId, ultimo.nome, 'desfeito');
  }, [pilhaDesfazer, historicoConvites, persistir, registrarEvento]);

  const agendarEncontroAcao = useCallback(
    (amigoId: string, encontro: Encontro): string | null => {
      try {
        const novos = agendarEncontroAmigo(amigos, amigoId, encontro);
        setAmigos(novos);
        persistir(CHAVES.amigos, novos);
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : 'Não consegui marcar o encontro.';
      }
    },
    [amigos, persistir],
  );

  const editarLugarAmigoAcao = useCallback(
    (amigoId: string, lugar: string) => {
      const novos = editarLugarAmigo(amigos, amigoId, lugar);
      setAmigos(novos);
      persistir(CHAVES.amigos, novos);
    },
    [amigos, persistir],
  );

  const adicionarFamiliarAcao = useCallback(
    (input: { nome: string; parentesco: string; lugar?: string }): string | null => {
      try {
        const novos = adicionarFamiliar(familiares, input);
        setFamiliares(novos);
        persistir(CHAVES.familiares, novos);
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : 'Não consegui adicionar o familiar.';
      }
    },
    [familiares, persistir],
  );

  const removerFamiliarAcao = useCallback(
    (id: string) => {
      const novos = removerFamiliar(familiares, id);
      setFamiliares(novos);
      persistir(CHAVES.familiares, novos);
    },
    [familiares, persistir],
  );

  const editarParentescoAcao = useCallback(
    (id: string, parentesco: string): string | null => {
      try {
        const novos = editarParentesco(familiares, id, parentesco);
        setFamiliares(novos);
        persistir(CHAVES.familiares, novos);
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : 'Não consegui trocar o parentesco.';
      }
    },
    [familiares, persistir],
  );

  const editarLugarFamiliarAcao = useCallback(
    (id: string, lugar: string) => {
      const novos = editarLugarFamiliar(familiares, id, lugar);
      setFamiliares(novos);
      persistir(CHAVES.familiares, novos);
    },
    [familiares, persistir],
  );

  const adicionarMedicoAcao = useCallback(
    (input: { nome: string; especialidade: string; contato?: string }): string | null => {
      try {
        const novos = adicionarMedico(medicos, input);
        setMedicos(novos);
        persistir(CHAVES.medicos, novos);
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : 'Não consegui adicionar.';
      }
    },
    [medicos, persistir],
  );

  const removerMedicoAcao = useCallback(
    (id: string) => {
      const novos = removerMedico(medicos, id);
      setMedicos(novos);
      persistir(CHAVES.medicos, novos);
    },
    [medicos, persistir],
  );

  const definirMentorAcao = useCallback(
    (input: { nome: string; area: string }): string | null => {
      try {
        const m = definirMentor(input);
        setMentor(m);
        persistir(CHAVES.mentor, m);
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : 'Não consegui cadastrar o mentor.';
      }
    },
    [persistir],
  );

  const removerMentorAcao = useCallback(() => {
    setMentor(null);
    setOrientacoesMentor([]);
    persistir(CHAVES.mentor, null);
    persistir(CHAVES.orientacoesMentor, []);
  }, [persistir]);

  const adicionarOrientacaoAcao = useCallback(
    (texto: string): string | null => {
      try {
        const novos = adicionarOrientacaoMentor(orientacoesMentor, texto);
        setOrientacoesMentor(novos);
        persistir(CHAVES.orientacoesMentor, novos);
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : 'Não consegui guardar a orientação.';
      }
    },
    [orientacoesMentor, persistir],
  );

  const removerOrientacaoAcao = useCallback(
    (id: string) => {
      const novos = removerOrientacaoMentor(orientacoesMentor, id);
      setOrientacoesMentor(novos);
      persistir(CHAVES.orientacoesMentor, novos);
    },
    [orientacoesMentor, persistir],
  );

  const irParaAba = useCallback((nova: Aba) => {
    setAba(nova);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // ---------- Privacidade e Segurança + filtro do feed ----------
  const salvarPrivacidadeAcao = useCallback(
    (p: Privacidade) => {
      setPrivacidade(p);
      persistir(CHAVES.privacidade, p);
    },
    [persistir],
  );

  const aplicarModoMestreAcao = useCallback(
    (modo: 'tudo-publico' | 'tudo-privado') => {
      const nova = aplicarModoMestre(privacidade, modo);
      setPrivacidade(nova);
      persistir(CHAVES.privacidade, nova);
    },
    [privacidade, persistir],
  );

  const mudarFiltroFeedAcao = useCallback(
    (f: FiltroFeed) => {
      setFiltroFeed(f);
      persistir(CHAVES.filtroFeed, f);
    },
    [persistir],
  );

  // Interruptor do feed de amigos (fica salvo no perfil).
  const alternarFeedAmigosAcao = useCallback(() => {
    const novo = { ...perfil, feedAmigosAtivo: !perfil.feedAmigosAtivo };
    setPerfil(novo);
    persistir(CHAVES.perfil, novo);
  }, [perfil, persistir]);

  // Marca/desmarca um assunto como interesse (fica salvo no perfil).
  const alternarInteresseAcao = useCallback(
    (assunto: string) => {
      const novo = { ...perfil, interesses: alternarInteresse(perfil.interesses, assunto) };
      setPerfil(novo);
      persistir(CHAVES.perfil, novo);
    },
    [perfil, persistir],
  );

  // Troca a senha da conta (pede a senha atual, com confirmação).
  const trocarSenhaAcao = useCallback(
    async (input: { senhaAtual: string; novaSenha: string; confirmar: string }): Promise<string | null> => {
      const usuario = usuarioLogado || perfil.usuario;
      try {
        const novas = await trocarSenha(contas, { usuario, ...input });
        setContas(novas);
        persistir(CHAVES.contas, novas);
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : 'Não consegui trocar a senha.';
      }
    },
    [contas, usuarioLogado, perfil.usuario, persistir],
  );

  // ---------- Denúncia e moderação ----------
  const denunciarAcao = useCallback(
    (alvo: { tipo: AlvoDenuncia; id: string; texto: string }, motivo: MotivoDenuncia, detalhe?: string) => {
      try {
        const novas = criarDenuncia(denuncias, { alvoTipo: alvo.tipo, alvoId: alvo.id, alvoTexto: alvo.texto, motivo, detalhe });
        setDenuncias(novas);
        persistir(CHAVES.denuncias, novas);
        // Hater (ódio/perseguição) gera alerta destacado para o admin.
        const tipoAlerta = motivo === 'odio' ? 'hater' as const : 'denuncia' as const;
        const novosAlertas = criarAlertaAdmin(
          alertasAdmin,
          tipoAlerta,
          motivo === 'odio'
            ? `Denúncia de ódio/perseguição: ${alvo.texto.slice(0, 120)}`
            : `Nova denúncia (${motivo}): ${alvo.texto.slice(0, 120)}`,
        );
        setAlertasAdmin(novosAlertas);
        persistir(CHAVES.alertasAdmin, novosAlertas);
      } catch {
        // Denúncia inválida: o componente mostra o erro; aqui não quebra.
      }
    },
    [denuncias, alertasAdmin, persistir],
  );

  const resolverDenunciaAcao = useCallback(
    (id: string, resolucao: 'manter' | 'apagar' | 'bloquear') => {
      const denuncia = denuncias.find((d) => d.id === id);
      if (!denuncia) return;
      try {
        const novas = resolverDenuncia(denuncias, id, resolucao);
        setDenuncias(novas);
        persistir(CHAVES.denuncias, novas);
        if (resolucao === 'apagar') {
          if (denuncia.alvoTipo === 'post') {
            const novosPosts = excluirPost(posts, denuncia.alvoId);
            setPosts(novosPosts);
            persistir(CHAVES.posts, novosPosts);
          } else if (denuncia.alvoTipo === 'comentario') {
            const [postId, comentarioId] = denuncia.alvoId.split(':');
            const novosPosts = excluirComentario(posts, postId, comentarioId);
            setPosts(novosPosts);
            persistir(CHAVES.posts, novosPosts);
          } else if (denuncia.alvoTipo === 'usuario') {
            const novosAmigos = amigos.filter((a) => a.id !== denuncia.alvoId);
            setAmigos(novosAmigos);
            persistir(CHAVES.amigos, novosAmigos);
            const novosFamiliares = familiares.filter((f) => f.id !== denuncia.alvoId);
            setFamiliares(novosFamiliares);
            persistir(CHAVES.familiares, novosFamiliares);
          }
        }
        if (resolucao === 'bloquear' && denuncia.alvoTipo === 'usuario') {
          const novosBloqueados = bloquearUsuario(bloqueados, denuncia.alvoTexto, 'Denúncia resolvida pelo admin');
          setBloqueados(novosBloqueados);
          persistir(CHAVES.bloqueados, novosBloqueados);
          setUltimoBloqueio(denuncia.alvoTexto);
        }
      } catch {
        // Denúncia já resolvida: nada a fazer.
      }
    },
    [denuncias, posts, amigos, familiares, bloqueados, persistir],
  );

  const apagarPostAdminAcao = useCallback(
    (postId: string) => {
      const novos = excluirPost(posts, postId);
      setPosts(novos);
      persistir(CHAVES.posts, novos);
    },
    [posts, persistir],
  );

  const apagarComentarioAdminAcao = useCallback(
    (postId: string, comentarioId: string) => {
      const novos = excluirComentario(posts, postId, comentarioId);
      setPosts(novos);
      persistir(CHAVES.posts, novos);
    },
    [posts, persistir],
  );

  const removerPessoaAdminAcao = useCallback(
    (tipo: 'amigo' | 'familiar', id: string) => {
      if (tipo === 'amigo') {
        const novos = removerAmigo(amigos, id);
        setAmigos(novos);
        persistir(CHAVES.amigos, novos);
      } else {
        const novos = removerFamiliar(familiares, id);
        setFamiliares(novos);
        persistir(CHAVES.familiares, novos);
      }
    },
    [amigos, familiares, persistir],
  );

  const bloquearUsuarioAcao = useCallback(
    (usuario: string, motivo: string): string | null => {
      try {
        const novos = bloquearUsuario(bloqueados, usuario, motivo);
        setBloqueados(novos);
        persistir(CHAVES.bloqueados, novos);
        setUltimoBloqueio(usuario.trim());
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : 'Não consegui bloquear.';
      }
    },
    [bloqueados, persistir],
  );

  const desbloquearUsuarioAcao = useCallback(
    (usuario: string) => {
      const novos = desbloquearUsuario(bloqueados, usuario);
      setBloqueados(novos);
      persistir(CHAVES.bloqueados, novos);
      setUltimoBloqueio((u) => (u && u.toLowerCase() === usuario.trim().toLowerCase() ? null : u));
    },
    [bloqueados, persistir],
  );

  const desfazerBloqueioAcao = useCallback(() => {
    if (!ultimoBloqueio) return;
    desbloquearUsuarioAcao(ultimoBloqueio);
  }, [ultimoBloqueio, desbloquearUsuarioAcao]);

  const marcarAlertasLidosAcao = useCallback(() => {
    const novos = marcarAlertasLidos(alertasAdmin);
    setAlertasAdmin(novos);
    persistir(CHAVES.alertasAdmin, novos);
  }, [alertasAdmin, persistir]);

  // ---------- Conta do admin (só o Leandro) ----------
  const criarContaAdminAcao = useCallback(
    async (input: { usuario: string; senha: string; confirmar: string }): Promise<string | null> => {
      try {
        const conta = await criarContaAdmin(adminConta, input);
        setAdminConta(conta);
        persistir(CHAVES.admin, conta);
        setAdminAutenticado(true);
        registrarAcessoAcao(conta.usuario, 'criou a conta do admin');
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : 'Não consegui criar a conta do admin.';
      }
    },
    [adminConta, persistir, registrarAcessoAcao],
  );

  const loginAdminAcao = useCallback(
    async (usuario: string, senha: string): Promise<string | null> => {
      const conta = await verificarContaAdmin(adminConta, usuario, senha);
      if (!conta) return 'Usuário ou senha do admin incorretos.';
      setAdminAutenticado(true);
      registrarAcessoAcao(conta.usuario, 'entrou na área Admin');
      return null;
    },
    [adminConta, registrarAcessoAcao],
  );

  const sairAdminAcao = useCallback(() => setAdminAutenticado(false), []);

  const trocarSenhaAdminAcao = useCallback(
    async (input: { senhaAtual: string; novaSenha: string; confirmar: string }): Promise<string | null> => {
      if (!adminConta) return 'Não há conta do admin criada.';
      try {
        const conta = await trocarSenhaAdmin(adminConta, input);
        setAdminConta(conta);
        persistir(CHAVES.admin, conta);
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : 'Não consegui trocar a senha do admin.';
      }
    },
    [adminConta, persistir],
  );

  // ---------- Metaverso e ferramentas de voz ----------
  // Clicar num planeta navega para aquela rede (o planeta WhatsApp leva
  // para a área de WhatsApp existente, na aba Redes). As preferências
  // de acessibilidade salvas continuam valendo na navegação.
  const navegarRedeAcao = useCallback(
    (_rede: ChaveRede) => {
      irParaAba('redes');
    },
    [irParaAba],
  );

  // Descrição da tela atual, para o ParaTela ler com a voz robótica.
  const descricaoTelaAtual = useMemo(
    () =>
      descricaoDaAba(aba, {
        posts: posts.length,
        topicos: topicos.length,
        amigos: amigos.length,
        familiares: familiares.length,
        medicos: medicos.length,
        mentor: mentor?.nome || null,
        salvos: posts.filter((p) => p.salvo).length,
        comunidades: COMUNIDADES.length,
        redesConectadas:
          (conexoes.whatsapp ? 1 : 0) +
          externos.filter((e) => e.rede === 'Facebook').length +
          externos.filter((e) => e.rede === 'Instagram').length +
          externos.filter((e) => e.rede === 'X').length,
      }),
    [aba, posts, topicos, amigos, familiares, medicos, mentor, conexoes, externos],
  );

  // Executa o comando de voz do ParaFala. A resposta falada é a voz de
  // conversa (Alex); só a leitura da tela/post usa a voz robótica.
  const executarComandoAcao = useCallback(
    (acao: AcaoComando) => {
      if (acao.acao === 'ir-aba') {
        void falar(acao.resposta, config);
        irParaAba(acao.aba);
        return;
      }
      if (acao.acao === 'ler-tela') {
        void falar(acao.resposta, config);
        void descrever(descricaoTelaAtual, config);
        return;
      }
      if (acao.acao === 'ler-post') {
        void falar(acao.resposta, config);
        const primeiro = posts[0];
        void descrever(
          primeiro ? `Primeiro post do feed: ${primeiro.texto}` : 'Ainda não há nenhum post no feed.',
          config,
        );
        return;
      }
      if (acao.acao === 'parar') {
        pararFala();
        return;
      }
      void falar(acao.resposta, config);
    },
    [config, irParaAba, descricaoTelaAtual, posts],
  );

  const testarSupabaseAcao = useCallback(() => {
    void testarSupabase().then(setStatusSupabase).catch(() => undefined);
  }, []);

  // Listas sem usuários bloqueados (o Admin vê as listas completas).
  const amigosVisiveis = useMemo(
    () => amigos.filter((a) => !estaBloqueado(bloqueados, a.nome)),
    [amigos, bloqueados],
  );
  const familiaresVisiveis = useMemo(
    () => familiares.filter((f) => !estaBloqueado(bloqueados, f.nome)),
    [familiares, bloqueados],
  );

  // Números do Admin: só dados reais (registro de acessos e posts).
  const numerosRede = useMemo(
    () => calcularNumerosRede({ acessos, posts, autorPosts: perfil.nome }),
    [acessos, posts, perfil.nome],
  );
  const totaisRede = useMemo(
    () =>
      calcularTotaisRede({
        usuarios: [...new Set(acessos.map((a) => a.usuario))],
        posts,
        acessos,
        amigos,
        familiares,
        comunidades: memberships.length,
        denuncias,
      }),
    [acessos, posts, amigos, familiares, memberships, denuncias],
  );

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
            onDenunciar={denunciarAcao}
            filtroFeed={filtroFeed}
            onMudarFiltroFeed={mudarFiltroFeedAcao}
            amigos={amigosVisiveis}
            onAlternarFeedAmigos={alternarFeedAmigosAcao}
            onPublicarParaVivo={publicarParaVivoAcao}
          />
        );
      case 'explorar':
        return (
          <Explorar
            posts={posts}
            memberships={memberships}
            config={config}
            onAlternarMembership={alternarMembershipAcao}
            interesses={perfil.interesses}
            onAlternarInteresse={alternarInteresseAcao}
          />
        );
      case 'foruns':
        return <Foruns topicos={topicos} config={config} onCriarTopico={criarTopicoAcao} onResponder={responderAcao} onExcluirTopico={excluirTopicoAcao} />;
      case 'redes':
        return (
          <Redes
            conexoes={conexoes}
            externos={externos}
            config={config}
            onSalvarConexoes={salvarConexoes}
            onAdicionarExterno={adicionarExternoAcao}
            onRemoverExterno={removerExterno}
          />
        );
      case 'amigos':
        return (
          <Amigos
            amigos={amigosVisiveis}
            convites={convites}
            historico={historicoConvites}
            podeDesfazer={pilhaDesfazer.length > 0}
            remetente={perfil.nome}
            privacidade={privacidade}
            config={config}
            onAdicionar={adicionarAmigoAcao}
            onRemover={removerAmigoAcao}
            onEnviarConvite={enviarConviteAcao}
            onAceitarConvite={aceitarConviteAcao}
            onRecusarConvite={recusarConviteAcao}
            onCancelarConvite={cancelarConviteAcao}
            onDesfazer={desfazerAcao}
            onAgendarEncontro={agendarEncontroAcao}
            onEditarLugar={editarLugarAmigoAcao}
            onDenunciar={denunciarAcao}
          />
        );
      case 'familia':
        return (
          <Familia
            familiares={familiaresVisiveis}
            privacidade={privacidade}
            config={config}
            onAdicionar={adicionarFamiliarAcao}
            onRemover={removerFamiliarAcao}
            onEditarParentesco={editarParentescoAcao}
            onEditarLugar={editarLugarFamiliarAcao}
            onDenunciar={denunciarAcao}
          />
        );
      case 'medicos':
        return <Medicos medicos={medicos} config={config} onAdicionar={adicionarMedicoAcao} onRemover={removerMedicoAcao} />;
      case 'mentor':
        return (
          <MentorAba
            mentor={mentor}
            orientacoes={orientacoesMentor}
            config={config}
            onDefinirMentor={definirMentorAcao}
            onRemoverMentor={removerMentorAcao}
            onAdicionarOrientacao={adicionarOrientacaoAcao}
            onRemoverOrientacao={removerOrientacaoAcao}
          />
        );
      case 'metaverso':
        return (
          <Metaverso
            perfil={perfil}
            conexoes={conexoes}
            privacidade={privacidade}
            config={config}
            onNavegar={navegarRedeAcao}
          />
        );
      case 'servicos':
        return <Servicos links={servicos} config={config} onAdicionar={adicionarServicoAcao} onRemover={removerServico} />;
      case 'salvos':
        return <Salvos posts={posts} perfil={perfil} config={config} onReagir={reagir} onComentar={comentar} onSalvar={salvar} onExcluir={excluir} onDenunciar={denunciarAcao} />;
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
            privacidade={privacidade}
            onSalvarPrivacidade={salvarPrivacidadeAcao}
            onAplicarModoMestre={aplicarModoMestreAcao}
            sessaoInicio={sessaoInicio}
            usuarioLogado={usuarioLogado}
            onTrocarSenha={trocarSenhaAcao}
          />
        );
      case 'admin':
        return (
          <Admin
            admin={adminConta}
            autenticado={adminAutenticado}
            alertas={alertasAdmin}
            denuncias={denuncias}
            acessos={acessos}
            bloqueados={bloqueados}
            posts={posts}
            amigos={amigos}
            familiares={familiares}
            convites={convites}
            historico={historicoConvites}
            ultimoBloqueio={ultimoBloqueio}
            numeros={numerosRede}
            totais={totaisRede}
            marcos={marcos}
            onCriarAdmin={criarContaAdminAcao}
            onLoginAdmin={loginAdminAcao}
            onSairAdmin={sairAdminAcao}
            onResolver={resolverDenunciaAcao}
            onApagarPost={apagarPostAdminAcao}
            onApagarComentario={apagarComentarioAdminAcao}
            onRemoverPessoa={removerPessoaAdminAcao}
            onBloquear={bloquearUsuarioAcao}
            onDesbloquear={desbloquearUsuarioAcao}
            onDesfazerBloqueio={desfazerBloqueioAcao}
            onCancelarConvite={cancelarConviteAcao}
            onMarcarAlertasLidos={marcarAlertasLidosAcao}
            onTrocarSenhaAdmin={trocarSenhaAdminAcao}
          />
        );
    }
  }, [
    aba, perfil, posts, momentos, config, memberships, topicos, conexoes, externos, servicos, statusSupabase,
    consentimento, apagarDados, amigos, familiares, medicos, mentor, orientacoesMentor,
    criarPostAcao, criarMomentoAcao, reagir, comentar, salvar, excluir, alternarMembershipAcao,
    criarTopicoAcao, responderAcao, excluirTopicoAcao, salvarConexoes, adicionarExternoAcao, removerExterno,
    adicionarServicoAcao, removerServico, salvarPerfil, pedirSaida, testarSupabaseAcao,
    adicionarAmigoAcao, removerAmigoAcao,
    adicionarFamiliarAcao, removerFamiliarAcao, adicionarMedicoAcao, removerMedicoAcao,
    definirMentorAcao, removerMentorAcao, adicionarOrientacaoAcao, removerOrientacaoAcao,
    convites, historicoConvites, pilhaDesfazer, privacidade, filtroFeed,
    amigosVisiveis, familiaresVisiveis, numerosRede, totaisRede, marcos,
    denunciarAcao, mudarFiltroFeedAcao, alternarFeedAmigosAcao, publicarParaVivoAcao,
    alternarInteresseAcao, enviarConviteAcao, aceitarConviteAcao, recusarConviteAcao,
    cancelarConviteAcao, desfazerAcao, agendarEncontroAcao, editarLugarAmigoAcao,
    editarParentescoAcao, editarLugarFamiliarAcao, navegarRedeAcao,
    salvarPrivacidadeAcao, aplicarModoMestreAcao, sessaoInicio, usuarioLogado, trocarSenhaAcao,
    adminConta, adminAutenticado, alertasAdmin, denuncias, acessos, bloqueados, ultimoBloqueio,
    criarContaAdminAcao, loginAdminAcao, sairAdminAcao, resolverDenunciaAcao,
    apagarPostAdminAcao, apagarComentarioAdminAcao, removerPessoaAdminAcao,
    bloquearUsuarioAcao, desbloquearUsuarioAcao, desfazerBloqueioAcao,
    marcarAlertasLidosAcao, trocarSenhaAdminAcao,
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

  // ---------- app com as 13 abas ----------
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

      <Ferramentas config={config} descricaoTela={descricaoTelaAtual} onComando={executarComandoAcao} />

      {anuncioMarco && (
        <div className="card" role="status" style={{ margin: '16px auto 0', maxWidth: 1100, textAlign: 'center' }}>
          <strong>🎉 {anuncioMarco}</strong>
          <button type="button" className="btn secundario pequeno" style={{ marginLeft: 12 }} onClick={() => setAnuncioMarco(null)}>
            Fechar
          </button>
        </div>
      )}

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
            <button type="button" className="btn secundario btn-block" style={{ marginTop: 12 }} onClick={() => irParaAba('redes')}>
              Falar com alguém no WhatsApp
            </button>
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
