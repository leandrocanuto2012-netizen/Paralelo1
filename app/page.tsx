'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import type {
  Acessibilidade,
  AlertaAdmin,
  AlvoDenuncia,
  Amigo,
  Carimbo,
  Conexoes,
  Conta,
  ConvenioParceiro,
  ConviteAmizade,
  ConviteLink,
  CorPost,
  Denuncia,
  DescricaoAcessibilidade,
  Encontro,
  EventoConvite,
  Familiar,
  GrupoParaLelo,
  FiltroFeed,
  Laudo,
  LinkExterno,
  MarcoUsuarios,
  Medico,
  RegistroSaude,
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
import { ABA_ABERTURA, COMUNIDADES, TEXTO_RODAPE } from '../lib/types';
import {
  CHAVES,
  DURACAO_CONVITE_MS,
  acessibilidadePadrao,
  aceitarConviteAmizade,
  adicionarAmigo,
  adicionarComentario,
  adicionarFamiliar,
  adicionarLinkExterno,
  adicionarConvenioParceiro,
  adicionarMedico,
  adicionarRegistroSaude,
  adicionarOrientacaoMentor,
  adicionarServicoLink,
  agendarEncontroAmigo,
  alternarInteresse,
  alternarMembership,
  alternarReacao,
  alternarSalvar,
  anexarLaudo,
  apagarTodosOsDados,
  aplicarAceitesServidor,
  aplicarEstadosConvitesServidor,
  aplicarModoMestre,
  bloquearUsuario,
  calcularNumerosRede,
  calcularTotaisRede,
  cancelarConviteEnviado,
  cancelarEncontroAmigo,
  confirmarMembroGrupo,
  iniciarLiveCanal,
  encerrarLiveCanal,
  entrarLiveCanal,
  sairLiveCanal,
  enviarChatLive,
  reagirLiveCanal,
  convidarMembroGrupo,
  criarGrupo,
  alterarPapelMembroGrupo,
  excluirGrupo,
  publicarNoGrupo,
  removerMembroGrupo,
  conexoesPadrao,
  criarAlertaAdmin,
  criarDenuncia,
  criarMomento,
  criarPost,
  criarTopico,
  definirMentor,
  desbloquearUsuario,
  desfazerUltimaAcao,
  descricaoAcessibilidadePadrao,
  editarLugarAmigo,
  editarLugarFamiliar,
  editarParentesco,
  empilharDesfazer,
  enviarConviteAmizade,
  estaBloqueado,
  estadoConviteLink,
  excluirComentario,
  excluirPost,
  excluirTopico,
  exportarLegadoSensivelLocal,
  gravarJson,
  legadoSensivelLocal,
  limparStorageSensivel,
  lerJson,
  marcarAlertasLidos,
  mencionaPerseguicao,
  membershipsPadrao,
  mesclarPostsBanco,
  momentosAtivos,
  normalizarGrupos,
  novosMarcos,
  perfilPadrao,
  pontuacaoConvidador,
  privacidadePadrao,
  recusarConviteAmizade,
  registrarAcesso,
  registrarConviteLinkAssinado,
  registrarEventoConvite,
  registrarUsoConvite,
  removerAmigo,
  removerFamiliar,
  removerConvenioParceiro,
  removerMedico,
  removerRegistroSaude,
  removerOrientacaoMentor,
  resolverDenuncia,
  resolverLaudo,
  responderTopico,
  revogarConviteLink,
  temLaudoAprovado,
  validarDescricaoAcessibilidade,
  TEXTO_MARCO_USUARIOS,
} from '../lib/store';
import type { AreaSaude, EstadoAmizade, EstadoConvite, PontuacaoConvidador } from '../lib/store';
import { abaAdminVisivel, criarConta, podeCriarContaAgora, trocarSenha, verificarLogin } from '../lib/auth';
import { falarAteFim, descrever, falar, pararFala, precarregarAudios } from '../lib/voz';
import { interpretarComando } from '../lib/comandos';
import type { AcaoComando } from '../lib/comandos';
import { descricaoDaAba } from '../lib/telas';
import { MENSAGEM_ADMIN_SO_ADMIN, abaDestinoSessao, filtrarAbasSessao } from '../lib/admin-sessao';
import { centroFicaColorido, conexoesComSessaoBanco, redesDoMetaverso } from '../lib/metaverso';
import type { SessaoRedesBanco } from '../lib/metaverso';
import type { ChaveRede } from '../lib/metaverso';
import { configOAuth } from '../lib/oauth';
import type { ConfigOAuth } from '../lib/oauth';
import {
  CHAVE_ESTADO_OAUTH,
  CHAVE_REDE_OAUTH,
  CHAVE_VERIFIER_OAUTH,
  redirectUriOAuth,
} from '../lib/oauth';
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
import { espelharRegistro, payloadMomento, payloadPost, payloadServico, payloadTopico, payloadWhatsApp } from '../lib/supabase';
import {
  bloquearUsuarioBanco,
  capturarSessaoBancoDaUrl,
  buscarPostsBanco,
  buscarMomentosBanco,
  buscarTopicosBanco,
  buscarRetidosModeracaoBanco,
  decidirModeracaoBanco,
  comentarPostBanco,
  excluirComentarioBanco,
  excluirMensagemDirectBanco,
  excluirMuralBanco,
  excluirPostBanco,
  lerSessaoBanco,
  reagirPostBanco,
  buscarValidacaoEmpresaBanco,
  desbloquearUsuarioBanco,
  entrarAdminBanco,
  listarEmpresasBanco,
  listarFilasAdminBanco,
  marcarAlertasLidosBanco,
  publicarMomentoBanco,
  publicarPostBanco,
  registrarAcessoBanco,
  registrarAlertaBanco,
  registrarDenunciaBanco,
  resolverDenunciaBanco,
  resolverValidacaoEmpresaBanco,
  entrarComProvedorBanco,
  resolverVoltaLoginBanco,
  sairBanco,
  sessaoBancoValida,
  temSessaoBancoParaRestaurar,
  sincronizarPerfilBanco,
  sincronizarPerfilBancoConfirmado,
  buscarPerfilBanco,
  criarTopicoBanco,
  trocarSenhaAdminBanco,
  criarContaBanco,
  entrarBanco,
  recuperacaoSenhaPendente,
  AUTOR_OFICIAL_PARALELO,
  NOME_AUTOR_OFICIAL,
  MENSAGEM_ADMIN_SEM_PERFIL,
} from '../lib/banco';
import type { EmpresaBanco, PerfilBanco, PublicacaoMural } from '../lib/banco';
import {
  empresaPodeUsarRede,
  resolverValidacaoEmpresa,
  statusValidacaoEmpresa,
  validacaoAoSalvarPerfil,
} from '../lib/cadastro';
import {
  anexarHashesConvite,
  criarConviteAssinado,
  mensagemMotivoConvite,
  registrarAceiteServidor,
  registrarAceiteServidorDetalhado,
  revogarConviteServidor,
  recusarConviteServidor,
  sincronizarConvitesServidor as sincronizarConvitesBanco,
  validarConviteServidor,
} from '../lib/convites-cliente';
import type { ResultadoValidacaoConvite } from '../lib/convite-servidor';
import AcessibilidadeBar from '../components/AcessibilidadeBar';
import BoasVindas from '../components/BoasVindas';
import ConfigurarPermissoes from '../components/ConfigurarPermissoes';
import { deveOferecerPermissoes, registroPermissoes, type ResultadoPermissoes } from '../lib/permissoes';
import Autorizacao from '../components/Autorizacao';
import Login from '../components/Login';
import PerfilPublico from '../components/PerfilPublico';
import RecuperarSenha from '../components/RecuperarSenha';
import CriarPerfil from '../components/CriarPerfil';
import { mensagemUsuario } from '../lib/mensagens-usuario';
import { EVENTO_STORAGE_REDE_PROIBIDO, ErroStorageRedeProibido } from '../lib/guarda-storage';
import { reconciliarVisivelNaRede } from '../lib/visibilidade-rede';
import { avaliarMidiaLocal, verificarMidia, type ContextoMidia } from '../lib/filtro-midia';
import { avaliarGateBanco, type EstadoGateBanco } from '../lib/gate-banco';
import { decidirTelaInicial } from '../lib/volta-login';
import ContaBanco from '../components/ContaBanco';
import Saida from '../components/Saida';
import Inicio from '../components/Inicio';
import Novidades from '../components/Novidades';
import Explorar from '../components/Explorar';
import Grupos from '../components/Grupos';
import Foruns from '../components/Foruns';
import Redes from '../components/Redes';
import Servicos from '../components/Servicos';
import Salvos from '../components/Salvos';
import PerfilAba from '../components/Perfil';
import Amigos from '../components/Amigos';
import Direct from '../components/Direct';
import Familia from '../components/Familia';
import Medicos from '../components/Medicos';
import { Clinicas, DicasPersonalizadas, Farmacias, Receituario, Terapias } from '../components/Saude';
import Convenios from '../components/Convenios';
import MentorAba from '../components/Mentor';
import Metaverso from '../components/Metaverso';
import MinhaAcessibilidade from '../components/MinhaAcessibilidade';
import Admin from '../components/Admin';
import Ferramentas from '../components/Ferramentas';
import IconeRede from '../components/IconeRede';

type Tela = 'bemvindo' | 'permissoes' | 'autorizacao' | 'login' | 'criar-perfil' | 'aguardando-validacao' | 'app' | 'saida';
type Aba = 'inicio' | 'novidades' | 'explorar' | 'comunidades' | 'canais' | 'foruns' | 'redes' | 'amigos' | 'direct' | 'familia' | 'medicos' | 'farmacias' | 'clinicas' | 'terapias' | 'receituario' | 'dicas' | 'convenios' | 'mentor' | 'metaverso' | 'servicos' | 'salvos' | 'perfil' | 'admin';

const ABAS: { id: Aba; nome: string; icone: React.ReactNode }[] = [
  {
    id: 'inicio',
    nome: 'Início',
    icone: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z" /></svg>
    ),
  },
  {
    id: 'novidades',
    nome: 'Novidades',
    icone: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4" /></svg>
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
    id: 'comunidades',
    nome: 'Comunidades',
    icone: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="3.2" /><circle cx="16.5" cy="9.5" r="2.6" /><path d="M2.5 20a5.8 5.8 0 0 1 11 0M14.5 15.2a5 5 0 0 1 7 4.8" /></svg>
    ),
  },
  {
    id: 'canais',
    nome: 'Canais',
    icone: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m3 11 14-6v14L3 13z" /><path d="M7 13v6a2 2 0 0 0 4 0v-4.5M20 9a4 4 0 0 1 0 6" /></svg>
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
    id: 'direct',
    nome: 'Direct',
    icone: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M22 2 11 13M22 2l-7 20-4-9-9-4z" /></svg>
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
    id: 'farmacias',
    nome: 'Farmácias',
    icone: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m10.5 3.5 10 10a4.24 4.24 0 0 1-6 6l-10-10a4.24 4.24 0 0 1 6-6z" /><path d="m8.5 8.5 7 7" /></svg>
    ),
  },
  {
    id: 'clinicas',
    nome: 'Clínicas',
    icone: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M2 21h20M12 7v6M9 10h6" /></svg>
    ),
  },
  {
    id: 'terapias',
    nome: 'Terapias',
    icone: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.5-9A5.4 5.4 0 0 1 12 6.5 5.4 5.4 0 0 1 21.5 12c-2 4.4-9.5 9-9.5 9z" /></svg>
    ),
  },
  {
    id: 'receituario',
    nome: 'Receituário',
    icone: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 2h9l5 5v15H6z" /><path d="M14 2v6h6M9 13h6M9 17h6" /></svg>
    ),
  },
  {
    id: 'dicas',
    nome: 'Dicas personalizadas',
    icone: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 18h6M10 22h4" /><path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.4 1 2.3h6c0-.9.4-1.8 1-2.3A7 7 0 0 0 12 2z" /></svg>
    ),
  },
  {
    id: 'convenios',
    nome: 'Convênios e Parceiros',
    icone: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m8 12-4.5 4.5a2.1 2.1 0 0 0 3 3L11 15M16 12l4.5 4.5a2.1 2.1 0 0 1-3 3L13 15" /><path d="M8 7 5 4H2v5l3 3M16 7l3-3h3v5l-3 3" /></svg>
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
  // Convite por link (?convite=<token>) ou guardado na sessão do
  // aparelho antes do redirect Google/Facebook (caso Tanko: token
  // não pode se perder no login social).
  const conviteToken = params.get('convite') || (() => {
    try { return typeof window !== 'undefined' ? window.sessionStorage.getItem('paralelo-convite-pendente') : null; }
    catch { return null; }
  })();

  const [tela, setTela] = useState<Tela>(telaParam || 'bemvindo');
  const [perfilPublicoId, setPerfilPublicoId] = useState<string | null>(null);
  const [mostrarRecuperarSenha, setMostrarRecuperarSenha] = useState(false);
  useEffect(() => {
    const abrir = (e: Event) => { const id = (e as CustomEvent).detail; if (typeof id === 'string' && id) setPerfilPublicoId(id); };
    window.addEventListener('paralelo-abrir-perfil', abrir);
    const t = window.setTimeout(() => { if (recuperacaoSenhaPendente()) setMostrarRecuperarSenha(true); }, 600);
    return () => { window.removeEventListener('paralelo-abrir-perfil', abrir); window.clearTimeout(t); };
  }, []);
  // Abertura do app: depois de entrar, abre direto no Metaverso.
  const [aba, setAba] = useState<Aba>(abaParam && ABAS_VALIDAS.has(abaParam) ? abaParam : ABA_ABERTURA);
  const [hidratado, setHidratado] = useState(false);
  // F5/reabrir: enquanto a sessão do banco está sendo conferida, a
  // tela inicial NÃO decide login/cadastro por estado local apagado.
  const [restaurandoSessao, setRestaurandoSessao] = useState(true);
  const [falhaRestauracao, setFalhaRestauracao] = useState<string | null>(null);
  const [mostrarSaidaRestauracao, setMostrarSaidaRestauracao] = useState(false);
  const [cicloRestauracao, setCicloRestauracao] = useState(0);
  // Para onde voltar depois da tela de permissões (quem já usa o app
  // vê a configuração uma vez na abertura e segue para onde iria).
  const [voltarAposPermissoes, setVoltarAposPermissoes] = useState<Tela | null>(null);

  const [perfil, setPerfil] = useState<Perfil>(perfilPadrao());
  const [perfilExiste, setPerfilExiste] = useState(false);
  // Opção empresarial sem convite escolhida na tela de cadastro/login.
  const [cadastroEmpresarial, setCadastroEmpresarial] = useState(false);
  const [perfilCadastroInicial, setPerfilCadastroInicial] = useState<Perfil | null>(null);
  const [tentativaVoltaLogin, setTentativaVoltaLogin] = useState(0);
  const [posts, setPosts] = useState<Post[]>([]);
  const [momentos, setMomentos] = useState<Momento[]>([]);
  const [memberships, setMemberships] = useState<string[]>(membershipsPadrao());
  const [grupos, setGrupos] = useState<GrupoParaLelo[]>([]);
  const [topicos, setTopicos] = useState<Topico[]>([]);
  const [muralRetidos, setMuralRetidos] = useState<PublicacaoMural[]>([]);
  const [conexoes, setConexoes] = useState<Conexoes>(conexoesPadrao());
  const [sessaoRedesBanco, setSessaoRedesBanco] = useState<SessaoRedesBanco | null>(null);
  const [externos, setExternos] = useState<LinkExterno[]>([]);
  const [servicos, setServicos] = useState<ServicoLink[]>([]);
  const [amigos, setAmigos] = useState<Amigo[]>([]);
  const [familiares, setFamiliares] = useState<Familiar[]>([]);
  const [medicos, setMedicos] = useState<Medico[]>([]);
  const [farmacias, setFarmacias] = useState<RegistroSaude[]>([]);
  const [terapias, setTerapias] = useState<RegistroSaude[]>([]);
  const [receituario, setReceituario] = useState<RegistroSaude[]>([]);
  const [dicas, setDicas] = useState<RegistroSaude[]>([]);
  const [convenios, setConvenios] = useState<ConvenioParceiro[]>([]);
  const [mentor, setMentor] = useState<Mentor | null>(null);
  const [orientacoesMentor, setOrientacoesMentor] = useState<OrientacaoMentor[]>([]);
  const [contas, setContas] = useState<Conta[]>([]);
  const [config, setConfig] = useState<Acessibilidade>(acessibilidadePadrao());
  const [consentimento, setConsentimento] = useState<ConsentimentoLGPD | null>(null);
  const [autorizacao, setAutorizacao] = useState<AutorizacaoGravacao | null>(null);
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
  const [adminEmail, setAdminEmail] = useState<string | null>(null);
  const [adminAutenticado, setAdminAutenticado] = useState(false);
  // Gate banco-real: storage não é rede.
  const [gateBanco, setGateBanco] = useState<EstadoGateBanco>('conferindo');
  const [gateMensagem, setGateMensagem] = useState('Conferindo seu cadastro…');
  const conferirGateBanco = useCallback(async () => {
    const sessao = lerSessaoBanco();
    if (!sessao) {
      const g = avaliarGateBanco({ temSessao: false, perfil: null });
      setGateBanco(g.estado); setGateMensagem(g.mensagem); return g;
    }
    const r = await buscarPerfilBanco().catch(() => null);
    const g = avaliarGateBanco({
      temSessao: true,
      erroLeitura: Boolean(r?.erro),
      perfil: r?.perfil ? {
        nome: r.perfil.nome, usuario: r.perfil.usuario, tipoConta: r.perfil.tipoConta,
        visivelNaRede: r.perfil.visivelNaRede, statusEmpresa: r.perfil.statusEmpresa,
      } : null,
    });
    setGateBanco(g.estado); setGateMensagem(g.mensagem);
    if (g.estado === 'liberado') limparStorageSensivel();
    return g;
  }, []);
  const [ultimoBloqueio, setUltimoBloqueio] = useState<string | null>(null);
  const [marcos, setMarcos] = useState<MarcoUsuarios[]>([]);
  const [sessaoInicio, setSessaoInicio] = useState<number | null>(null);
  const [usuarioLogado, setUsuarioLogado] = useState<string | null>(null);
  // Aviso de comemoração a cada 100 usuários (mostra uma vez por marca).
  const [anuncioMarco, setAnuncioMarco] = useState<string | null>(null);
  const [avisoErro, setAvisoErro] = useState<string | null>(null);
  // Minha acessibilidade + laudo + foto colorida do sol (Metaverso).
  const [descricaoAcessibilidade, setDescricaoAcessibilidade] = useState<DescricaoAcessibilidade>(descricaoAcessibilidadePadrao());
  const [laudo, setLaudo] = useState<Laudo | null>(null);
  const [fotoColorida, setFotoColorida] = useState(false);
  // Convites por link (Passaporte ParaLelo) + carimbos + pontuação.
  const [convitesLink, setConvitesLink] = useState<ConviteLink[]>([]);
  const [carimbos, setCarimbos] = useState<Carimbo[]>([]);
  // Veredicto do ParaLelo sobre o link da URL (?convite=<token>), quando
  // a rota /api/convite-validar responde. null = ainda não verificado
  // ou sem resposta (vale a validação local).
  const [veredictoServidor, setVeredictoServidor] = useState<ResultadoValidacaoConvite | null>(null);
  // Conferência do convite: 'verificando' enquanto o ParaLelo não
  // responde (link válido NÃO pode aparecer barrado nessa espera) e
  // 'falha' quando a rota não respondeu (não é convite inválido).
  const [conferenciaConvite, setConferenciaConvite] = useState<'sem-token' | 'verificando' | 'pronto' | 'falha'>('sem-token');
  const [tentativaConvite, setTentativaConvite] = useState(0);
  const [pessoaDirectInicial, setPessoaDirectInicial] = useState<{ id: string; nome: string; usuario?: string } | null>(null);
  // Fila de validação empresarial gravada (Admin).
  const [empresasBanco, setEmpresasBanco] = useState<EmpresaBanco[]>([]);
  const [erroEmpresasBanco, setErroEmpresasBanco] = useState<string | null>(null);
  const [avisoValidacao, setAvisoValidacao] = useState<string | null>(null);
  // Retorno do login OAuth (aviso que aparece no topo do app).
  const [avisoLoginRede, setAvisoLoginRede] = useState<string | null>(null);
  const oauthProcessado = useRef(false);
  const voltaLoginProcessada = useRef(false);
  const tentativaRestauracaoEmCurso = useRef<number | null>(null);
  const destinoAposAutorizacao = useRef<Tela | null>(null);
  // Config do OAuth (IDs públicos — NEXT_PUBLIC_*; sem chaves, "a configurar").
  const oauthConfig: ConfigOAuth = useMemo(
    () =>
      configOAuth({
        NEXT_PUBLIC_META_APP_ID: process.env.NEXT_PUBLIC_META_APP_ID,
        NEXT_PUBLIC_X_CLIENT_ID: process.env.NEXT_PUBLIC_X_CLIENT_ID,
        NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
      }),
    [],
  );

  // Conexões efetivas: o que está salvo no aparelho + entrada confirmada
  // da sessão da conta. Facebook/Instagram só aparecem conectados
  // se a sessão Meta comprovar — nunca pelo nome salvo à mão.
  const conexoesEfetivas = useMemo(
    () => conexoesComSessaoBanco(conexoes, sessaoRedesBanco),
    [conexoes, sessaoRedesBanco],
  );

  // Carrega preferências/estado permitido; rede e identidade vêm do banco.
  useEffect(() => {
    const p = lerJson<Perfil | null>(CHAVES.perfil, null);
    setPerfilExiste(Boolean(p));
    // Perfil guardado em versão antiga pode não ter interesses/
    // feedAmigosAtivo: mescla com o padrão para Início e Explorar
    // não quebrarem ao abrir.
    if (p) {
      setPerfil({
        ...perfilPadrao(),
        ...p,
        interesses: Array.isArray(p.interesses) ? p.interesses : [],
        feedAmigosAtivo: p.feedAmigosAtivo !== false,
      });
    }
    // Feed é banco-real: seed/post local antigo não entra como se
    // fosse post existente da rede. Posts chegam de buscarPostsBanco.
    setPosts([]);
    setMomentos(lerJson<Momento[]>(CHAVES.momentos, []));
    setMemberships(lerJson<string[]>(CHAVES.memberships, membershipsPadrao()));
    // Grupo guardado em versão antiga pode vir sem membros/publicações/
    // live: normaliza para o canal abrir sem quebrar.
    setGrupos(normalizarGrupos(lerJson<unknown>(CHAVES.grupos, [])));
    setTopicos(lerJson<Topico[]>(CHAVES.topicos, []));
    setConexoes({ ...conexoesPadrao(), ...lerJson<Partial<Conexoes>>(CHAVES.conexoes, {}) });
    setExternos(lerJson<LinkExterno[]>(CHAVES.externos, []));
    setServicos(lerJson<ServicoLink[]>(CHAVES.servicos, []));
    setAmigos(lerJson<Amigo[]>(CHAVES.amigos, []));
    setFamiliares(lerJson<Familiar[]>(CHAVES.familiares, []));
    setMedicos(lerJson<Medico[]>(CHAVES.medicos, []));
    setFarmacias(lerJson<RegistroSaude[]>(CHAVES.farmacias, []));
    setTerapias(lerJson<RegistroSaude[]>(CHAVES.terapias, []));
    setReceituario(lerJson<RegistroSaude[]>(CHAVES.receituario, []));
    setDicas(lerJson<RegistroSaude[]>(CHAVES.dicas, []));
    setConvenios(lerJson<ConvenioParceiro[]>(CHAVES.convenios, []));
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
    setMarcos(lerJson<MarcoUsuarios[]>(CHAVES.marcos, []));
    setDescricaoAcessibilidade(lerJson<DescricaoAcessibilidade>(CHAVES.descricaoAcessibilidade, descricaoAcessibilidadePadrao()));
    setLaudo(lerJson<Laudo | null>(CHAVES.laudo, null));
    setFotoColorida(lerJson<boolean>(CHAVES.fotoColorida, false));
    setConvitesLink(lerJson<ConviteLink[]>(CHAVES.convitesLink, []));
    setCarimbos(lerJson<Carimbo[]>(CHAVES.carimbos, []));
    setSessaoInicio(lerJson<number | null>(CHAVES.sessaoInicio, null));
    setUsuarioLogado(lerJson<string | null>(CHAVES.usuarioLogado, null));
    setHidratado(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // F5/reabrir: relê o perfil gravado e reconcilia visibilidade.
  // Sem registro, avisa pendente (não branco silencioso); erro/timeout
  // mantém o último estado conhecido, sem desmarcar nem recarregar.
  const releuPerfilGravado = useRef(false);
  useEffect(() => {
    if (!hidratado || releuPerfilGravado.current) return;
    releuPerfilGravado.current = true;
    if (!lerSessaoBanco()) return;
    buscarPerfilBanco()
      .then((r) => {
        if (r.perfil) {
          setPerfil((atual) => {
            const novo = {
              ...atual,
              visivelNaRede: reconciliarVisivelNaRede(atual.visivelNaRede, r.perfil!.visivelNaRede),
            };
            manterEstadoRede(CHAVES.perfil, novo);
            return novo;
          });
        } else if (r.sessao && perfilExiste) {
          setAvisoErro('Seu cadastro ainda está pendente de confirmação. Abra o cadastro e toque em salvar para concluir.');
        } else if (r.erro) {
          setAvisoErro('Não foi possível conferir agora. Sua escolha anterior foi mantida.');
        }
      })
      .catch(() => setAvisoErro('Não foi possível conferir agora. Sua escolha anterior foi mantida.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hidratado]);

  useEffect(() => {
    if (hidratado && tela === 'app') void conferirGateBanco();
  }, [hidratado, tela, adminAutenticado, conferirGateBanco]);

  // ---------- valores derivados (v3) ----------
  // Convite por link: o token autocontido da URL vale em qualquer aparelho
  // (a lista local só serve para os links antigos, cv_ + aleatório).
  // O veredicto do ParaLelo (quando há) manda sobre o local: revogado,
  // forjado ou expirado no ParaLelo anula o convite; válido no ParaLelo
  // confirma. Sem resposta do ParaLelo, vale a validação local.
  const conviteAtivo = useMemo(() => {
    if (!conviteToken) return null;
    // Só convite ASSINADO e válido no ParaLelo libera conta pessoal.
    // Token sem assinatura (cv1) ou sem veredicto do ParaLelo não
    // libera — validação local de token forjável era o grave.
    if (!((veredictoServidor?.estado === 'valido' || veredictoServidor?.estado === 'aceito') && veredictoServidor.assinado)) {
      return null;
    }
    // Convite assinado (cv2) válido no ParaLelo: no aparelho do
    // convidado ele não está na lista local nem decodifica como cv1,
    // então monta o convite a partir do veredicto do ParaLelo — sem
    // isto, convite válido de verdade não liberava o cadastro.
    if ((veredictoServidor?.estado === 'valido' || veredictoServidor?.estado === 'aceito') && veredictoServidor.expiraEm) {
      return {
        id: `servidor-${conviteToken.slice(0, 24)}`,
        token: conviteToken,
        apresentacao: veredictoServidor.apresentacao || '',
        convidadorNome: veredictoServidor.convidadorNome || 'Alguém do ParaLelo',
        convidadorUsuario: veredictoServidor.convidadorUsuario || '',
        convidadorFoto: undefined,
        criadoEm: veredictoServidor.criadoEm ?? veredictoServidor.expiraEm - DURACAO_CONVITE_MS,
        expiraEm: veredictoServidor.expiraEm,
        revogado: false,
        usos: 0,
      };
    }
    return null;
  }, [convitesLink, conviteToken, veredictoServidor]);
  const conviteEstado: EstadoConvite = useMemo(() => {
    if (conviteToken && conferenciaConvite === 'verificando') return 'verificando';
    if (conviteToken && conferenciaConvite === 'falha') return 'nao-validado';
    if (veredictoServidor) {
      if (veredictoServidor.estado === 'recusado') return 'recusado';
      if (veredictoServidor.estado === 'revogado') return 'revogado';
      if (veredictoServidor.estado === 'expirado') return 'expirado';
      // Forjado no ParaLelo = link inválido (não existe convite de verdade).
      if (veredictoServidor.estado === 'forjado') return 'inexistente';
      if (veredictoServidor.estado === 'valido' || veredictoServidor.estado === 'aceito') return 'valido';
    }
    return estadoConviteLink(convitesLink, conviteToken || '');
  }, [convitesLink, conviteToken, veredictoServidor, conferenciaConvite]);

  // Quando há link na URL, pergunta ao ParaLelo o veredicto dele.
  useEffect(() => {
    let vivo = true;
    if (!conviteToken) {
      setVeredictoServidor(null);
      setConferenciaConvite('sem-token');
      return;
    }
    setConferenciaConvite('verificando');
    validarConviteServidor(conviteToken, lerSessaoBanco()?.email || perfil.email || perfil.usuario.replace(/^@/, ''))
      .then((r) => {
        if (!vivo) return;
        setVeredictoServidor(r);
        // Sem veredicto a rota não respondeu/não está disponível:
        // isso NÃO é convite inválido, é conferência que falhou.
        setConferenciaConvite(r ? 'pronto' : 'falha');
      })
      .catch(() => {
        if (vivo) setConferenciaConvite('falha');
      });
    return () => {
      vivo = false;
    };
  }, [conviteToken, tentativaConvite]);

  // Admin confirmado: aba/botão só aparecem para quem o
  // banco reconheceu como administrador (is_admin).
  const adminVisivel = abaAdminVisivel({ autenticado: adminAutenticado });
  // ADM só Admin (Leandro, 30/12): não é só sem perfil/ícone — na
  // sessão Admin só existem as funções de Admin. Sem feed social,
  // perfil, amigos, Direct, família, comunidades/fóruns como usuário,
  // momentos, receituário, busca social, reagir/comentar como pessoa.
  // Post oficial e convite oficial nascem dentro da Área Admin.
  const abasVisiveis = useMemo(
    () => filtrarAbasSessao(ABAS, { adminAutenticado, adminVisivel }),
    [adminVisivel, adminAutenticado],
  );
  const abaEfetiva: Aba = adminAutenticado ? 'admin' : aba;
  // Selo Verificado (laudo aprovado) e pontuação do convidador.
  const verificado = temLaudoAprovado(laudo);
  // Conta empresarial abre aguardando o administrador validar a
  // veracidade: sem aprovação, não usa a rede (tela de aguardando).
  const statusEmpresa = perfilExiste ? statusValidacaoEmpresa(perfil) : null;
  const empresaBloqueada = perfilExiste && !empresaPodeUsarRede(perfil);
  const pontuacao: PontuacaoConvidador = useMemo(
    () => pontuacaoConvidador(convitesLink, carimbos),
    [convitesLink, carimbos],
  );

  // A conferência de entrada nunca prende a pessoa: em poucos
  // segundos aparecem Tentar novamente/Sair mesmo carregando e, no
  // prazo total, o carregando vira falha recuperável. Se a resposta
  // chegar depois, ela ainda é aplicada e limpa a falha.
  useEffect(() => {
    if (!restaurandoSessao) {
      setMostrarSaidaRestauracao(false);
      return;
    }
    const mostrar = setTimeout(() => setMostrarSaidaRestauracao(true), 3000);
    const prazo = setTimeout(() => {
      setFalhaRestauracao('Não foi possível conferir sua entrada agora. Sua conta não foi fechada; toque em Tentar novamente.');
      setRestaurandoSessao(false);
      setMostrarSaidaRestauracao(true);
    }, 8000);
    return () => { clearTimeout(mostrar); clearTimeout(prazo); };
  }, [restaurandoSessao, tentativaVoltaLogin, cicloRestauracao]);

  // Decide a tela inicial a partir do estado guardado (só depois de hidratar).
  useEffect(() => {
    if (!hidratado || telaParam || restaurandoSessao || falhaRestauracao) return;
    const sessao = lerJson<string | null>(CHAVES.sessao, null);
    const viuBoasVindas = lerJson<string | null>(CHAVES.boasVindasVista, null);
    if (!viuBoasVindas && !adminAutenticado) {
      setTela('bemvindo');
      return;
    }
    // Admin validado no banco tem prioridade: sem perfil local
    // neste aparelho ele NÃO cai em cadastro/convite (print 30/12
    // 21:29 — aviso "Área Admin aberta" sobre a tela de cadastro).
    const destino: Tela = decidirTelaInicial({
      adminAutenticado,
      autorizacaoOk: autorizacaoValida(autorizacao),
      perfilExiste,
      sessaoDentro: sessao === 'dentro',
      empresaBloqueada,
    });
    // Permissões do aparelho: oferecer uma vez na abertura (quem já
    // usa o app também), sem travar — negar/pular segue para o destino.
    if (!adminAutenticado && deveOferecerPermissoes(lerJson<unknown>(CHAVES.permissoesConfig, null))) {
      setVoltarAposPermissoes(destino);
      setTela('permissoes');
      return;
    }
    setTela(destino);
  }, [hidratado, perfilExiste, telaParam, autorizacao, empresaBloqueada, restaurandoSessao, falhaRestauracao, adminAutenticado]);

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


  // Banco de verdade: feed, momentos, tópicos e (Admin) fila de
  // moderação relidos do banco — F5/outro aparelho não depende do
  // estado local. Retido do banco entra no estado para a fila do
  // Admin, fora do feed público (filtro por status nas telas).
  useEffect(() => {
    if (!hidratado || restaurandoSessao) return;
    void Promise.all([
      buscarPostsBanco().catch(() => []),
      buscarMomentosBanco().catch(() => []),
      buscarTopicosBanco().catch(() => []),
      adminAutenticado ? buscarRetidosModeracaoBanco().catch(() => null) : Promise.resolve(null),
    ]).then(([remotos, momentosBanco, topicosBanco, retidos]) => {
      if (remotos.length || retidos?.posts.length) {
        setPosts((locais) => {
          const base = remotos.length ? mesclarPostsBanco(locais, remotos) : locais;
          const ids = new Set(base.map((x) => x.bancoId).filter(Boolean));
          const fila = (retidos?.posts || []).filter((x) => !ids.has(x.bancoId));
          return [...fila, ...base];
        });
      }
      if (momentosBanco.length) {
        setMomentos((locais) => {
          const ids = new Set(momentosBanco.map((x) => x.bancoId).filter(Boolean));
          return [...momentosBanco, ...locais.filter((x) => !x.bancoId && x.moderacao?.status === 'retido' && !ids.has(x.bancoId))];
        });
      }
      if (topicosBanco.length) {
        setTopicos((locais) => {
          const ids = new Set(topicosBanco.map((x) => x.bancoId).filter(Boolean));
          return [...topicosBanco, ...locais.filter((x) => !x.bancoId && x.moderacao?.status === 'retido' && !ids.has(x.bancoId))];
        });
      }
      if (retidos) setMuralRetidos(retidos.mural);
    }).catch(() => undefined);
  }, [hidratado, tela, adminAutenticado, restaurandoSessao, falhaRestauracao]);

  // Persistir aqui é só preferência do aparelho. Chave da rede é
  // no-op silencioso (verdade é o banco); preferência sem espaço
  // fica em memória. Nunca mostra erro de armazenamento nem
  // bloqueia Direct/perfil/postagem/amigo/comunidade.
  const persistir = useCallback((chave: string, valor: unknown): boolean => {
    try {
      gravarJson(chave, valor);
      return true;
    } catch (e) {
      if (e instanceof ErroStorageRedeProibido) setAvisoErro(e.mensagemUsuario);
      else setAvisoErro('Não salvou neste aparelho. Tente novamente.');
      return false;
    }
  }, []);
  // Estado da rede vive em memória da tela até o banco confirmar;
  // chamar storage para ele é proibido pela guarda dura.
  const manterEstadoRede = useCallback((_chave: string, _valor: unknown): boolean => false, []);
  useEffect(() => {
    const aoProibir = () => setAvisoErro('Não salvou neste aparelho. A rede só salva na sua conta; tente novamente.');
    window.addEventListener(EVENTO_STORAGE_REDE_PROIBIDO, aoProibir);
    return () => window.removeEventListener(EVENTO_STORAGE_REDE_PROIBIDO, aoProibir);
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
      manterEstadoRede(CHAVES.acessos, novos);
      void registrarAcessoBanco(usuario, acao).catch(() => undefined);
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
      manterEstadoRede(CHAVES.usuarioLogado, usuario);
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
      // Primeira abertura: depois do modo, configurar as permissões
      // do aparelho (com consentimento) e só então a autorização.
      setVoltarAposPermissoes('autorizacao');
      setTela('permissoes');
    },
    [config],
  );

  const concluirPermissoes = useCallback(
    (resultado: ResultadoPermissoes | null, pulou: boolean) => {
      // Guarda neste aparelho que já foi oferecida/feita (ou pulada),
      // para não pedir em toda abertura. Refazer: Perfil → Acessibilidade.
      persistir(CHAVES.permissoesConfig, registroPermissoes(resultado, pulou));
      setTela(voltarAposPermissoes || 'autorizacao');
      setVoltarAposPermissoes(null);
    },
    [persistir, voltarAposPermissoes],
  );

  const autorizar = useCallback(async () => {
    // A partir daqui o app pode gravar: autorização + boas-vindas + modo.
    const registro = registrarAutorizacao();
    setAutorizacao(registro);
    persistir(CHAVES.lgpdAutorizacao, registro);
    persistir(CHAVES.boasVindasVista, '1');
    persistir(CHAVES.acessibilidade, config);
    // Transição com a voz do Alex, e aí entra no app.
    await Promise.race([falarAteFim(TEXTO_TRANSICAO_METAVERSO, config), new Promise((r) => setTimeout(r, 1500))]);
    const pendente = destinoAposAutorizacao.current;
    destinoAposAutorizacao.current = null;
    if (adminAutenticado) {
      persistir(CHAVES.sessao, 'dentro');
      setTela('app');
    } else if (pendente && podeEntrar(consentimento)) {
      persistir(CHAVES.sessao, 'dentro');
      setTela(pendente);
    } else {
      setTela(perfilExiste ? 'login' : 'criar-perfil');
    }
  }, [config, perfilExiste, persistir, consentimento, adminAutenticado]);

  const salvarPerfil = useCallback(
    async (p: Perfil, senhaCadastro?: string) => {
      // Cadastro NOVO pessoal só salva com convite válido; o
      // EMPRESARIAL/clínica abre SEM convite (regra do Leandro,
      // 2026-12-28), com o cadastro completo e exigente — mas nasce
      // AGUARDANDO o administrador validar a veracidade dos dados;
      // o uso da rede só é liberado depois da aprovação. Rejeitada
      // que corrige volta para a fila; aprovada que troca
      // CNPJ/razão social/registro é revalidada.
      if (!perfilExiste && !conviteAtivo && p.tipoConta !== 'empresarial') {
        const aceiteExistente = conviteToken
          ? await registrarAceiteServidorDetalhado(conviteToken, { nome: p.nome, usuario: p.usuario.replace(/^@/, '') }).catch(() => ({ ok: false }))
          : { ok: false };
        if (!aceiteExistente.ok) {
          const motivo = conferenciaConvite === 'falha' ? 'nao-configurado' : veredictoServidor?.estado || (conviteToken ? 'inexistente' : 'sem-token');
          setAvisoLoginRede(`${mensagemMotivoConvite(motivo)} Seu login e cadastro parcial foram mantidos.`);
          setPerfilCadastroInicial(p);
          setTela('criar-perfil');
          return;
        }
      }
      const anterior = perfilExiste ? perfil : null;
      const validacaoEmpresa = validacaoAoSalvarPerfil(anterior, p);
      // Foto nova de perfil/saúde passa pelo filtro antes de ir ao ar:
      // retida, a foto antiga continua e o Admin decide.
      const fotoNova = p.foto && p.foto !== anterior?.foto ? p.foto : null;
      const avaliacaoFoto = fotoNova
        ? avaliarMidiaLocal({ tipo: 'foto', contexto: p.tipoConta === 'empresarial' ? 'saude' : 'perfil', descricao: p.bio, texto: p.nome })
        : null;
      const novo: Perfil = {
        ...p,
        validacaoEmpresa,
        foto: avaliacaoFoto ? anterior?.foto : p.foto,
        fotoModeracao: fotoNova && avaliacaoFoto && avaliacaoFoto.decisao !== 'bloquear'
          ? { foto: fotoNova, status: 'retido' as const, motivo: avaliacaoFoto.motivo, criadoEm: Date.now() }
          : p.fotoModeracao,
      };
      if (avaliacaoFoto?.decisao === 'bloquear') setAvisoErro(avaliacaoFoto.mensagem);
      else if (fotoNova) setAvisoErro('Foto enviada para verificação. Ela só aparece depois da aprovação.');
      const entrouNaFila =
        validacaoEmpresa?.status === 'pendente' &&
        (!anterior || statusValidacaoEmpresa(anterior) !== 'pendente' || anterior.tipoConta !== 'empresarial');
      setPerfil(novo);
      setPerfilExiste(true);
      manterEstadoRede(CHAVES.perfil, novo);
      if (entrouNaFila) {
        const novosAlertas = criarAlertaAdmin(
          alertasAdmin,
          'empresa',
          `Conta empresarial aguardando validação: ${novo.nome} (${novo.usuario})${novo.empresa?.cnpj ? ` · CNPJ ${novo.empresa.cnpj}` : ''}. Confira a veracidade na área Admin e aprove ou rejeite.`,
        );
        setAlertasAdmin(novosAlertas);
        manterEstadoRede(CHAVES.alertasAdmin, novosAlertas);
      }
      // Envia o cadastro para a fila de validação quando já há conta no
      // banco neste aparelho (sem conta ParaLelo, fica só local e a
      // tela de aguardando orienta a criar/entrar no ParaLelo).
      // Salvo só após escrita + leitura de volta confirmadas. Falha/
      // timeout avisa que não salvou e mantém a tentativa local.
      let sessaoAtual = await sessaoBancoValida().catch(() => null);
      // Empresa/clínica/médico/farmácia/terapias sem convite: cria a
      // conta no banco com e-mail+senha do cadastro (ou entra se já
      // existe) ANTES de gravar o perfil pendente. Sem conta, nada
      // é dado como salvo na rede.
      if (!sessaoAtual && p.tipoConta === 'empresarial' && senhaCadastro) {
        const criada = await criarContaBanco(p.email || '', senhaCadastro).catch(() => null);
        if (criada?.sessao) sessaoAtual = criada.sessao;
        else if (criada && /já tem conta/i.test(criada.mensagem)) {
          const entrada = await entrarBanco(p.email || '', senhaCadastro).catch(() => null);
          if (entrada?.sessao) sessaoAtual = entrada.sessao;
          else {
            setAvisoErro('Esse e-mail já tem conta e a senha não confere. Use Esqueci minha senha no login e depois volte ao cadastro.');
            setPerfilCadastroInicial(p); setTela('login'); return;
          }
        } else if (criada?.ok) {
          setAvisoErro(criada.mensagem + ' Depois entre com e-mail e senha para concluir o cadastro empresarial.');
          setPerfilCadastroInicial(p); setTela('login'); return;
        } else {
          setAvisoErro(criada?.mensagem || 'Não foi possível criar a conta agora. Confira e-mail e senha e tente de novo.');
          setPerfilCadastroInicial(p); setTela('criar-perfil'); return;
        }
      }
      const resultadoPerfil = sessaoAtual
        ? await sincronizarPerfilBancoConfirmado(novo).catch(() => ({ ok: false, semConta: false, mensagem: 'Não salvou agora. Sua tentativa ficou aqui; toque em salvar de novo.' }))
        : null;
      if (resultadoPerfil && !resultadoPerfil.ok) setAvisoErro(resultadoPerfil.mensagem);
      if (resultadoPerfil?.ok) void conferirGateBanco();
      if (fotoNova && avaliacaoFoto && avaliacaoFoto.decisao !== 'bloquear') {
        void verificarMidia({ tipo: 'foto', contexto: novo.tipoConta === 'empresarial' ? 'saude' : 'perfil', descricao: novo.bio, texto: novo.nome, midia: fotoNova })
          .then((r) => {
            if (r.decisao === 'liberar') {
              setPerfil((atual) => {
                const liberado = { ...atual, foto: fotoNova, fotoModeracao: undefined };
                manterEstadoRede(CHAVES.perfil, liberado);
                void sincronizarPerfilBancoConfirmado(liberado).catch(() => undefined);
                return liberado;
              });
            } else if (r.decisao === 'bloquear') {
              setPerfil((atual) => ({ ...atual, fotoModeracao: undefined }));
              setAvisoErro(r.mensagem);
            }
          })
          .catch(() => undefined);
      }
      // Aceite do convite também no fluxo social (Google/Facebook):
      // antes só o cadastro usuário+senha registrava, e quem entrava
      // pelo Gmail não contabilizava no passaporte de quem convidou.
      // Servidor é idempotente: reabrir/logar de novo não duplica.
      if (!anterior && conviteAtivo && novo.tipoConta !== 'empresarial') {
        const aceite = await registrarAceiteServidorDetalhado(conviteAtivo.token, {
          nome: novo.nome,
          usuario: novo.usuario.replace(/^@/, ''),
        }).catch(() => ({ ok: false, mensagem: mensagemMotivoConvite('falha-gravacao') }));
        if (aceite.ok) {
          try { window.sessionStorage.removeItem('paralelo-convite-pendente'); } catch { /* ok */ }
        } else {
          setAvisoErro(aceite.mensagem || 'Seu aceite ainda não foi confirmado. Reabra o link do convite para concluir.');
        }
      }
      // Editar perfil JÁ DENTRO do app não joga para o login: continua
      // dentro. Só cadastro novo (fora do app) vai para o login.
      if (tela === 'app') {
        setTela('app');
      } else if (sessaoAtual && resultadoPerfil?.ok) {
        // Gmail/Facebook/link já autenticado não cai em login local
        // sem senha: perfil confirmado entra ou aguarda validação.
        persistir(CHAVES.sessao, 'dentro');
        iniciarSessao(novo.usuario || sessaoAtual.email);
        setTela(empresaPodeUsarRede(novo) ? 'app' : 'aguardando-validacao');
      } else if (sessaoAtual) {
        // Login existe, perfil ainda não confirmou: fica no cadastro
        // com a tentativa e o motivo simples para salvar de novo.
        setPerfilCadastroInicial(novo);
        setTela('criar-perfil');
      } else {
        setAvisoLoginRede('Cadastro preenchido. Entre com o mesmo e-mail ou pelo Google/Facebook para vincular e concluir.');
        setTela('login');
      }
    },
    [persistir, perfilExiste, conviteAtivo, perfil, alertasAdmin, tela, conferirGateBanco, iniciarSessao],
  );

  const entrar = useCallback(
    async (usuario: string, senha: string): Promise<string | null> => {
      if (!autorizado) return 'Você precisa autorizar o ParaLelo a gravar os seus dados para entrar.';
      if (!consentido) return 'Você precisa concordar com o Termo de Uso e Privacidade para entrar.';
      const conta = await verificarLogin(contas, usuario, senha);
      if (!conta) {
        // E-mail + senha na tela de login (print 29/12): valida o
        // ADMINISTRADOR no ParaLelo e abre a área Admin direto, sem
        // precisar entrar na rede e caçar a entrada no Perfil.
        // Sem linha em admins / SQL v2 não rodado, devolve o erro
        // real do ParaLelo — nada de sucesso fingido.
        if (usuario.trim().includes('@')) {
          const r = await entrarAdminBanco(usuario, senha);
          if (!r.admin) return r.erro || 'Usuário ou senha incorretos. Confira e tente de novo.';
          setAdminEmail(r.admin.email);
          setAdminAutenticado(true);
          persistir(CHAVES.sessao, 'dentro');
          iniciarSessao(r.admin.email);
          setAba('admin');
          setTela('app');
          return null;
        }
        return 'Usuário ou senha incorretos. Confira e tente de novo.';
      }
      persistir(CHAVES.sessao, 'dentro');
      iniciarSessao(conta.usuario);
      setAba(ABA_ABERTURA);
      // Empresarial sem aprovação: conta aberta, uso aguardando o
      // administrador liberar.
      setTela(empresaBloqueada ? 'aguardando-validacao' : 'app');
      return null;
    },
    [contas, persistir, consentido, autorizado, iniciarSessao, empresaBloqueada, perfil.usuario],
  );

  const criarContaEEntrar = useCallback(
    async (usuario: string, senha: string, confirmar: string): Promise<string | null> => {
      if (!autorizado) return 'Você precisa autorizar o ParaLelo a gravar os seus dados para criar a conta.';
      if (!consentido) return 'Você precisa concordar com o Termo de Uso e Privacidade para criar a conta.';
      // Conta pessoal nova exige convite válido; a EMPRESARIAL/clínica
      // (perfil empresarial já cadastrado neste aparelho) cria o
      // usuário+senha sem convite.
      // O token é autocontido (quem convidou + validade real na URL),
      // então vale no aparelho do convidado sem a lista local. A validação
      // no ParaLelo (/api/convite-validar) manda sobre a local quando
      // responde: revogado, forjado ou expirado no ParaLelo recusa o
      // cadastro. Sem resposta do ParaLelo, vale a validação local.
      // Sem exceção: nem a primeira conta do aparelho abre sem convite
      // (regra do Leandro, 2026-12-28). Quem já está dentro gera o
      // convite no Passaporte; quem já tem conta entra normalmente.
      let conviteValido = false;
      let veredictoFresco: ResultadoValidacaoConvite | null = null;
      // O servidor valida SEMPRE que há token — inclusive aparelho novo
      // sem contas (antes ele era pulado e convite revogado/forjado
      // passava na validação local do primeiro cadastro).
      if (conviteToken) {
        const veredicto = await validarConviteServidor(conviteToken, usuario.trim().toLowerCase());
        veredictoFresco = veredicto;
        if (veredicto) {
          if (
            veredicto.estado === 'revogado' ||
            veredicto.estado === 'recusado' ||
            veredicto.estado === 'forjado' ||
            veredicto.estado === 'expirado'
          ) {
            conviteValido = false;
          } else if ((veredicto.estado === 'valido' || veredicto.estado === 'aceito') && veredicto.assinado) {
            conviteValido = true;
          }
          // Qualquer outro estado (incl. sem assinatura ou servidor
          // não configurado) NÃO libera conta pessoal.
        }
      }
      const empresarial = perfilExiste && perfil.tipoConta === 'empresarial';
      if (!podeCriarContaAgora({ totalContas: contas.length, conviteValido, empresarial })) {
        if (veredictoFresco?.estado === 'revogado') {
          return 'Este convite foi revogado por quem convidou. Peça um convite novo.';
        }
        if (veredictoFresco?.estado === 'recusado') {
          return 'Este convite foi recusado. Peça um convite novo.';
        }
        if (veredictoFresco?.estado === 'expirado') {
          return 'Este convite expirou — cada link novo vale 12 horas. Peça um convite novo.';
        }
        if (veredictoFresco?.estado === 'forjado' || veredictoFresco?.estado === 'inexistente') {
          return 'Este convite não é válido. Peça um convite novo assinado para alguém que já está no ParaLelo.';
        }
        if (conviteToken) {
          return 'Não consegui conferir o seu convite no ParaLelo agora. Ele não foi recusado — tente de novo em instantes pelo mesmo link.';
        }
        return 'Conta pessoal só abre com link de convite válido do ParaLelo. Empresa ou clínica pode criar a conta empresarial sem convite.';
      }
      try {
        const novas = await criarConta(contas, { usuario, senha, confirmar });
        setContas(novas);
        manterEstadoRede(CHAVES.contas, novas);
        // O cadastro com o link carimba o passaporte de quem convidou.
        // (Num link
        // autocontido — convidado em outro aparelho — o carimbo fica
        // guardado neste aparelho como "remoto" e chega ao passaporte
        // de quem convidou quando o aceite é registrado no ParaLelo.)
        if (conviteToken) {
          try {
            const uso = registrarUsoConvite(convitesLink, carimbos, conviteToken, usuario.trim().toLowerCase());
            setConvitesLink(uso.convites);
            setCarimbos(uso.carimbos);
            manterEstadoRede(CHAVES.convitesLink, uso.convites);
            manterEstadoRede(CHAVES.carimbos, uso.carimbos);
          } catch {
            // O carimbo não impede a entrada; a conta já foi criada.
          }
          // Aceite no ParaLelo (melhor esforço): é isto que faz o
          // carimbo aparecer no passaporte de quem convidou.
          void registrarAceiteServidor(conviteToken, {
            nome: usuario.trim().toLowerCase(),
            usuario: usuario.trim().toLowerCase(),
          }).catch(() => undefined);
        }
        persistir(CHAVES.sessao, 'dentro');
        iniciarSessao(usuario.trim().toLowerCase());
        setAba(ABA_ABERTURA);
        setTela(empresaBloqueada ? 'aguardando-validacao' : 'app');
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : 'Não consegui criar a conta.';
      }
    },
    [contas, persistir, consentido, autorizado, iniciarSessao, conviteToken, convitesLink, carimbos, veredictoServidor, perfilExiste, perfil.tipoConta, empresaBloqueada],
  );

  const entrarSemSenha = useCallback(() => {
    if (!autorizado || !consentido) return;
    // Entrar direto/WhatsApp é para quem JÁ tem perfil guardado neste
    // aparelho (membro voltando). Aparelho novo sem perfil e sem
    // convite não entra por aqui — cadastro só com convite válido.
    if (!perfilExiste) {
      setTela('criar-perfil');
      return;
    }
    // Perfil guardado no aparelho NÃO entra direto sem senha: é
    // preciso ter conta criada e já ter entrado com ela neste
    // aparelho (usuarioLogado conhecido). Sem isso, login com senha.
    const jaEntrouComConta = Boolean(
      usuarioLogado && contas.some((c) => c.usuario === usuarioLogado),
    );
    if (!jaEntrouComConta) {
      setAvisoErro('Para entrar, digite seu usuário e senha. Perfil guardado no aparelho, sozinho, não abre a conta.');
      setTela('login');
      return;
    }
    persistir(CHAVES.sessao, 'dentro');
    iniciarSessao(usuarioLogado || perfil.usuario);
    setAba(ABA_ABERTURA);
    setTela(empresaBloqueada ? 'aguardando-validacao' : 'app');
  }, [persistir, consentido, autorizado, iniciarSessao, usuarioLogado, perfil.usuario, perfilExiste, empresaBloqueada, contas]);

  const pedirSaida = useCallback(() => setTela('saida'), []);

  const confirmarSaida = useCallback(
    (desconectarWhatsApp: boolean) => {
      if (desconectarWhatsApp) {
        const c = { ...conexoes, whatsapp: null };
        setConexoes(c);
        manterEstadoRede(CHAVES.conexoes, c);
      }
      setAdminAutenticado(false);
      setSessaoRedesBanco(null);
      void sairBanco().catch(() => undefined);
      try { localStorage.removeItem('paralelo-ultima-aba'); sessionStorage.removeItem('paralelo-ultima-aba'); } catch { /* ok */ }
      persistir(CHAVES.sessao, 'fora');
      manterEstadoRede(CHAVES.usuarioLogado, null);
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
      manterEstadoRede(CHAVES.alertasAdmin, novos);
    },
    [alertasAdmin, persistir],
  );

  // Filtro de foto/vídeo: retido não vai ao ar nem espelha; provedor
  // liberando depois publica; bloqueando remove e registra.
  const registrarMidia = useCallback((contexto: ContextoMidia, motivo: string) => {
    setAlertasAdmin((atuais) => {
      const novos = criarAlertaAdmin(atuais, 'midia', `Foto/vídeo em verificação (${contexto}): ${motivo}. Autor: ${perfil.nome}.`);
      manterEstadoRede(CHAVES.alertasAdmin, novos);
      return novos;
    });
  }, [perfil.nome]);

  const criarPostAcao = useCallback(
    (input: { texto: string; cor: CorPost; comunidade: string | null; foto?: string; fotoDescricao?: string; video?: string; adCues?: Post['adCues']; adAudio?: string; visibilidade: Post['visibilidade'] }): string | null => {
      if (gateBanco !== 'liberado' && !adminAutenticado) return gateMensagem;
      try {
        const temMidia = Boolean(input.foto || input.video);
        const avaliacao = temMidia
          ? avaliarMidiaLocal({ tipo: input.video ? 'video' : 'foto', contexto: input.comunidade ? 'comunidade' : 'post', descricao: input.fotoDescricao, texto: input.texto })
          : null;
        if (avaliacao?.decisao === 'bloquear') { registrarMidia('post', avaliacao.motivo); return avaliacao.mensagem; }
        const moderacao = avaliacao ? { status: 'retido' as const, motivo: avaliacao.motivo, criadoEm: Date.now() } : undefined;
        const novos = criarPost(posts, {
          ...input,
          visibilidade: adminAutenticado ? 'publico' : input.visibilidade,
          comunidade: adminAutenticado ? null : input.comunidade,
          autor: adminAutenticado ? NOME_AUTOR_OFICIAL : perfil.nome,
          autorId: adminAutenticado ? AUTOR_OFICIAL_PARALELO : sessaoRedesBanco?.usuarioId || undefined,
          autorOficial: adminAutenticado || undefined,
          moderacao,
        });
        setPosts(novos);
        const post = novos[0];
        if (moderacao) {
          registrarMidia(input.comunidade ? 'comunidade' : 'post', moderacao.motivo);
          setAvisoErro('Foto/vídeo guardando para verificação. Ele só aparece no feed depois da aprovação — acompanhe em “Meus posts em verificação”.');
          // Retido GRAVA no banco já (foto/vídeo+descrição+status):
          // Admin aprova de qualquer aparelho e F5 não some.
          void (async () => {
            const gravado = await publicarPostBanco(post, perfil, 'retido').catch(() => null);
            if (!gravado) {
              setAvisoErro(adminAutenticado
                ? 'Não consegui guardar no servidor. Nada foi publicado; confira o Diagnóstico do banco na Área Admin.'
                : 'Não consegui guardar a foto/vídeo para verificação agora. Nada foi publicado; tente de novo.');
              return;
            }
            setPosts((atuais) => atuais.map((x) => x.id === post.id ? { ...x, bancoId: gravado.bancoId, autorId: gravado.autorId } : x));
            const r = await verificarMidia({ tipo: input.video ? 'video' : 'foto', contexto: input.comunidade ? 'comunidade' : 'post', descricao: input.fotoDescricao, texto: input.texto, midia: input.foto || input.video }).catch(() => null);
            if (r?.decisao === 'liberar') {
              const ok = await decidirModeracaoBanco('post', gravado.bancoId, 'aprovar').catch(() => false);
              if (ok) setPosts((atuais) => atuais.map((x) => x.bancoId === gravado.bancoId ? { ...x, moderacao: { status: 'liberado' as const, motivo: r.motivo, criadoEm: moderacao.criadoEm, decididoEm: Date.now() } } : x));
              else setAvisoErro('A foto/vídeo continua em verificação. Nada foi publicado ainda.');
            } else if (r?.decisao === 'bloquear') {
              await decidirModeracaoBanco('post', gravado.bancoId, 'rejeitar').catch(() => false);
              setPosts((atuais) => atuais.filter((x) => x.bancoId !== gravado.bancoId));
              setAvisoErro(r.mensagem);
            }
          })();
          alertarPerseguicao(post.texto);
          return null;
        }
        // Sem mídia: só entra no feed após gravar e ler de volta.
        setPosts(posts);
        void publicarPostBanco(post, perfil).then((gravado) => {
          if (gravado) {
            setPosts((atuais) => {
              const ligados = [{ ...post, bancoId: gravado.bancoId, autorId: gravado.autorId }, ...atuais.filter((p) => p.id !== post.id)];
              manterEstadoRede(CHAVES.posts, ligados);
              return ligados;
            });
          } else {
            setAvisoErro('Não foi publicado agora. Tente novamente.');
          }
        }).catch(() => setAvisoErro('Não foi publicado agora. Tente novamente.'));
        alertarPerseguicao(post.texto);
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : 'Não consegui publicar.';
      }
    },
    [posts, perfil, persistir, espelhar, alertarPerseguicao, registrarMidia, sessaoRedesBanco, gateBanco, gateMensagem, adminAutenticado],
  );

  const criarMomentoAcao = useCallback(
    (input: { texto?: string; foto?: string; fotoDescricao?: string }): string | null => {
      if (adminAutenticado) return MENSAGEM_ADMIN_SEM_PERFIL;
      if (gateBanco !== 'liberado') return gateMensagem;
      try {
        const avaliacao = input.foto ? avaliarMidiaLocal({ tipo: 'foto', contexto: 'momento', descricao: input.fotoDescricao, texto: input.texto }) : null;
        if (avaliacao?.decisao === 'bloquear') { registrarMidia('momento', avaliacao.motivo); return avaliacao.mensagem; }
        const moderacao = avaliacao ? { status: 'retido' as const, motivo: avaliacao.motivo, criadoEm: Date.now() } : undefined;
        const novos = criarMomento(momentos, { ...input, moderacao });
        setMomentos(novos);
        if (moderacao) {
          registrarMidia('momento', moderacao.motivo);
          setAvisoErro('Foto enviada para verificação. Ela só aparece depois da aprovação.');
          const momento = novos[0];
          void (async () => {
            const gravado = await publicarMomentoBanco(momento, perfil, 'retido').catch(() => null);
            if (!gravado) { setAvisoErro('Não consegui guardar a foto para verificação agora. Nada foi publicado; tente de novo.'); return; }
            setMomentos((atuais) => atuais.map((x) => x.id === momento.id ? { ...x, bancoId: gravado.bancoId, autorId: gravado.autorId } : x));
            const r = await verificarMidia({ tipo: 'foto', contexto: 'momento', descricao: input.fotoDescricao, texto: input.texto, midia: input.foto }).catch(() => null);
            if (r?.decisao === 'liberar') {
              const ok = await decidirModeracaoBanco('momento', gravado.bancoId, 'aprovar').catch(() => false);
              if (ok) setMomentos((atuais) => atuais.map((x) => x.bancoId === gravado.bancoId ? { ...x, moderacao: { status: 'liberado' as const, motivo: r.motivo, criadoEm: moderacao.criadoEm, decididoEm: Date.now() } } : x));
            } else if (r?.decisao === 'bloquear') {
              await decidirModeracaoBanco('momento', gravado.bancoId, 'rejeitar').catch(() => false);
              setMomentos((atuais) => atuais.filter((x) => x.bancoId !== gravado.bancoId));
              setAvisoErro(r.mensagem);
            }
          })();
          return null;
        }
        setMomentos(momentos);
        void publicarMomentoBanco(novos[0], perfil).then((gravado) => {
          if (gravado) setMomentos((atuais) => { const f = [{ ...novos[0], bancoId: gravado.bancoId, autorId: gravado.autorId }, ...atuais]; manterEstadoRede(CHAVES.momentos, f); return f; });
          else setAvisoErro('Não foi publicado agora. Tente novamente.');
        }).catch(() => setAvisoErro('Não foi publicado agora. Tente novamente.'));
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : 'Não consegui publicar o momento.';
      }
    },
    [momentos, persistir, espelhar],
  );

  // Publica o vídeo gravado no ParaVivo: ele aparece em Momentos.
  const publicarParaVivoAcao = useCallback(
    (video: string, duracaoSegundos: number): string | null => {
      if (adminAutenticado) return MENSAGEM_ADMIN_SEM_PERFIL;
      if (gateBanco !== 'liberado') return gateMensagem;
      try {
        const moderacao = { status: 'retido' as const, motivo: 'sem-provedor-moderacao', criadoEm: Date.now() };
        const novos = publicarParaVivo(momentos, { video, duracaoSegundos, moderacao });
        setMomentos(novos);
        registrarMidia('momento', moderacao.motivo);
        setAvisoErro('Vídeo enviado para verificação. Ele só aparece depois da aprovação.');
        const momento = novos[0];
        void (async () => {
          const gravado = await publicarMomentoBanco(momento, perfil, 'retido').catch(() => null);
          if (!gravado) { setAvisoErro('Não consegui guardar o vídeo para verificação agora. Nada foi publicado; tente de novo.'); return; }
          setMomentos((atuais) => atuais.map((x) => x.id === momento.id ? { ...x, bancoId: gravado.bancoId, autorId: gravado.autorId } : x));
          const r = await verificarMidia({ tipo: 'video', contexto: 'momento', midia: video }).catch(() => null);
          if (r?.decisao === 'liberar') {
            const ok = await decidirModeracaoBanco('momento', gravado.bancoId, 'aprovar').catch(() => false);
            if (ok) setMomentos((atuais) => atuais.map((x) => x.bancoId === gravado.bancoId ? { ...x, moderacao: { status: 'liberado' as const, motivo: r.motivo, criadoEm: moderacao.criadoEm, decididoEm: Date.now() } } : x));
          } else if (r?.decisao === 'bloquear') {
            await decidirModeracaoBanco('momento', gravado.bancoId, 'rejeitar').catch(() => false);
            setMomentos((atuais) => atuais.filter((x) => x.bancoId !== gravado.bancoId));
            setAvisoErro(r.mensagem);
          }
        })();
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : 'Não consegui guardar o vídeo.';
      }
    },
    [momentos, persistir, espelhar],
  );


  // Reenvia post retido que não guardou no servidor (foto/vídeo):
  // mesma mídia/descrição, sem duplicar o que já tem bancoId.
  const reenviarRetidoAcao = useCallback((post: Post) => {
    if (post.bancoId) return;
    setAvisoErro('Reenviando para verificação…');
    void publicarPostBanco(post, perfil, 'retido').then((gravado) => {
      if (gravado) {
        setPosts((atuais) => atuais.map((x) => x.id === post.id ? { ...x, bancoId: gravado.bancoId, autorId: gravado.autorId } : x));
        setAvisoErro('Guardado no servidor, aguardando aprovação da verificação.');
      } else {
        setAvisoErro('Não consegui guardar no servidor agora. Nada foi publicado; tente de novo em instantes.');
      }
    }).catch(() => setAvisoErro('Não consegui guardar no servidor agora. Nada foi publicado; tente de novo em instantes.'));
  }, [perfil]);

  const reagir = useCallback(
    (postId: string, reacao: Reacao) => {
      if (adminAutenticado) { setAvisoErro(MENSAGEM_ADMIN_SO_ADMIN); return; }
      const post = posts.find((p) => p.id === postId);
      if (!post) return;
      const novos = alternarReacao(posts, postId, reacao);
      const minhaNova = novos.find((p) => p.id === postId)?.minhaReacao ?? null;
      if (post.bancoId) {
        // Post do ParaLelo: reação só vale quando o banco confirma.
        void reagirPostBanco(post.bancoId, minhaNova).then((ok) => {
          if (ok) { setPosts(novos); manterEstadoRede(CHAVES.posts, novos); }
          else setAvisoErro('A reação NÃO foi gravada (sem login no ParaLelo ou sem conexão). Nada mudou.');
        }).catch(() => setAvisoErro('A reação NÃO foi gravada. Nada mudou.'));
        return;
      }
      setPosts(novos);
      manterEstadoRede(CHAVES.posts, novos);
    },
    [posts, persistir, adminAutenticado],
  );

  const comentar = useCallback(
    (postId: string, texto: string) => {
      if (adminAutenticado) { setAvisoErro(MENSAGEM_ADMIN_SO_ADMIN); return; }
      const post = posts.find((p) => p.id === postId);
      if (!post || !texto.trim()) return;
      if (post.bancoId) {
        void comentarPostBanco(post.bancoId, texto).then((gravado) => {
          if (!gravado) {
            setAvisoErro('O comentário NÃO foi gravado (sem login no ParaLelo ou sem conexão). Ele não foi publicado.');
            return;
          }
          const novos = posts.map((p) => p.id === postId
            ? { ...p, comentarios: [...p.comentarios, { id: `banco-${gravado.bancoId}`, bancoId: gravado.bancoId, autorId: gravado.autorId, autor: perfil.nome, texto: texto.trim(), criadoEm: Date.now() }] }
            : p);
          setPosts(novos);
          manterEstadoRede(CHAVES.posts, novos);
          alertarPerseguicao(texto);
        }).catch(() => setAvisoErro('O comentário NÃO foi gravado. Ele não foi publicado.'));
        return;
      }
      const novos = adicionarComentario(posts, postId, texto);
      setPosts(novos);
      manterEstadoRede(CHAVES.posts, novos);
      alertarPerseguicao(texto);
    },
    [posts, perfil.nome, persistir, alertarPerseguicao],
  );

  const salvar = useCallback(
    (postId: string) => {
      if (adminAutenticado) { setAvisoErro(MENSAGEM_ADMIN_SO_ADMIN); return; }
      const novos = alternarSalvar(posts, postId);
      setPosts(novos);
      manterEstadoRede(CHAVES.posts, novos);
    },
    [posts, persistir],
  );

  const excluir = useCallback(
    (postId: string) => {
      const post = posts.find((p) => p.id === postId);
      if (!post) return;
      const meuId = lerSessaoBanco()?.usuarioId ?? null;
      let novos: typeof posts;
      try {
        novos = excluirPost(posts, postId, meuId);
      } catch (e) {
        setAvisoErro(e instanceof Error ? e.message : 'Não consegui excluir.');
        return;
      }
      if (post.bancoId) {
        // Excluir de verdade: primeiro o banco confirma, depois sai
        // da tela. Sem confirmação, fica — nada de ressuscitar.
        void excluirPostBanco(post.bancoId).then((ok) => {
          if (ok) { setPosts(novos); manterEstadoRede(CHAVES.posts, novos); }
          else setAvisoErro('O post NÃO foi excluído no ParaLelo (sem login do dono ou sem conexão). Ele continua publicado.');
        }).catch(() => setAvisoErro('O post NÃO foi excluído no ParaLelo. Ele continua publicado.'));
        return;
      }
      setPosts(novos);
      manterEstadoRede(CHAVES.posts, novos);
    },
    [posts, persistir],
  );

  const alternarMembershipAcao = useCallback(
    (comunidade: string) => {
      if (adminAutenticado) { setAvisoErro(MENSAGEM_ADMIN_SO_ADMIN); return; }
      const novos = alternarMembership(memberships, comunidade);
      setMemberships(novos);
      manterEstadoRede(CHAVES.memberships, novos);
    },
    [memberships, persistir],
  );

  // Comunidades e Canais criados pela pessoa.
  const aplicarGrupos = useCallback(
    (fn: () => GrupoParaLelo[]): string | null => {
      if (adminAutenticado) return MENSAGEM_ADMIN_SO_ADMIN;
      try {
        const novos = fn();
        setGrupos(novos);
        manterEstadoRede(CHAVES.grupos, novos);
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : 'Não consegui guardar.';
      }
    },
    [persistir],
  );
  const criarGrupoAcao = useCallback(
    (input: Parameters<typeof criarGrupo>[1]) => aplicarGrupos(() => criarGrupo(grupos, input)),
    [grupos, aplicarGrupos],
  );
  const convidarMembroAcao = useCallback(
    (grupoId: string, input: Parameters<typeof convidarMembroGrupo>[2]) =>
      aplicarGrupos(() => convidarMembroGrupo(grupos, grupoId, input)),
    [grupos, aplicarGrupos],
  );
  const confirmarMembroAcao = useCallback(
    (grupoId: string, membroId: string) => aplicarGrupos(() => confirmarMembroGrupo(grupos, grupoId, membroId)),
    [grupos, aplicarGrupos],
  );
  const removerMembroAcao = useCallback(
    (grupoId: string, membroId: string) => aplicarGrupos(() => removerMembroGrupo(grupos, grupoId, membroId)),
    [grupos, aplicarGrupos],
  );
  const alterarPapelAcao = useCallback(
    (grupoId: string, membroId: string, papel: Parameters<typeof alterarPapelMembroGrupo>[3]) =>
      aplicarGrupos(() => alterarPapelMembroGrupo(grupos, grupoId, membroId, papel)),
    [grupos, aplicarGrupos],
  );
  const publicarGrupoAcao = useCallback(
    (grupoId: string, input: Parameters<typeof publicarNoGrupo>[2]) => {
      if (input.tipo === 'video' && input.url) {
        const avaliacao = avaliarMidiaLocal({ tipo: 'video', contexto: 'canal', descricao: input.descricao, texto: `${input.titulo || ''} ${input.texto || ''}` });
        if (avaliacao.decisao === 'bloquear') { registrarMidia('canal', avaliacao.motivo); setAvisoErro(avaliacao.mensagem); return avaliacao.mensagem; }
        const moderacao = { status: 'retido' as const, motivo: avaliacao.motivo, criadoEm: Date.now() };
        const erro = aplicarGrupos(() => publicarNoGrupo(grupos, grupoId, { ...input, moderacao }));
        if (!erro) {
          registrarMidia('canal', moderacao.motivo);
          setAvisoErro('Vídeo enviado para verificação. Ele só aparece depois da aprovação.');
          void verificarMidia({ tipo: 'video', contexto: 'canal', descricao: input.descricao, texto: input.titulo, midia: input.url })
            .then((r) => {
              if (r.decisao === 'liberar') setGrupos((atuais) => { const f = atuais.map((g) => g.id === grupoId ? { ...g, publicacoes: g.publicacoes.map((pub) => pub.moderacao?.criadoEm === moderacao.criadoEm ? { ...pub, moderacao: { status: 'liberado' as const, motivo: r.motivo, criadoEm: moderacao.criadoEm, decididoEm: Date.now() } } : pub) } : g); manterEstadoRede(CHAVES.grupos, f); return f; });
              else if (r.decisao === 'bloquear') setAvisoErro(r.mensagem);
            }).catch(() => undefined);
        }
        return erro;
      }
      return aplicarGrupos(() => publicarNoGrupo(grupos, grupoId, input));
    },
    [grupos, aplicarGrupos, registrarMidia],
  );
  const iniciarLiveAcao = useCallback(
    (grupoId: string, input: Parameters<typeof iniciarLiveCanal>[2]) =>
      aplicarGrupos(() => iniciarLiveCanal(grupos, grupoId, input)),
    [grupos, aplicarGrupos],
  );
  const encerrarLiveAcao = useCallback(
    (grupoId: string, salvar: boolean) =>
      aplicarGrupos(() => encerrarLiveCanal(grupos, grupoId, salvar)),
    [grupos, aplicarGrupos],
  );
  const entrarLiveAcao = useCallback(
    (grupoId: string, nome: string) => aplicarGrupos(() => entrarLiveCanal(grupos, grupoId, nome)),
    [grupos, aplicarGrupos],
  );
  const sairLiveAcao = useCallback(
    (grupoId: string, nome: string) => aplicarGrupos(() => sairLiveCanal(grupos, grupoId, nome)),
    [grupos, aplicarGrupos],
  );
  const chatLiveAcao = useCallback(
    (grupoId: string, input: Parameters<typeof enviarChatLive>[2]) =>
      aplicarGrupos(() => enviarChatLive(grupos, grupoId, input)),
    [grupos, aplicarGrupos],
  );
  const reagirLiveAcao = useCallback(
    (grupoId: string, reacao: Parameters<typeof reagirLiveCanal>[2]) =>
      aplicarGrupos(() => reagirLiveCanal(grupos, grupoId, reacao)),
    [grupos, aplicarGrupos],
  );
  const excluirGrupoAcao = useCallback(
    (grupoId: string) => {
      aplicarGrupos(() => excluirGrupo(grupos, grupoId));
    },
    [grupos, aplicarGrupos],
  );

  const criarTopicoAcao = useCallback(
    (input: { titulo: string; texto: string; comunidade: string | null; audiodescricao?: string; foto?: string; fotoDescricao?: string }): string | null => {
      if (adminAutenticado) return MENSAGEM_ADMIN_SO_ADMIN;
      if (gateBanco !== 'liberado') return gateMensagem;
      try {
        const avaliacao = input.foto ? avaliarMidiaLocal({ tipo: 'foto', contexto: 'comunidade', descricao: input.fotoDescricao, texto: `${input.titulo} ${input.texto}` }) : null;
        if (avaliacao?.decisao === 'bloquear') { registrarMidia('comunidade', avaliacao.motivo); return avaliacao.mensagem; }
        const moderacao = avaliacao ? { status: 'retido' as const, motivo: avaliacao.motivo, criadoEm: Date.now() } : undefined;
        const novos = criarTopico(topicos, { ...input, moderacao });
        setTopicos(novos);
        manterEstadoRede(CHAVES.topicos, novos);
        if (moderacao) {
          registrarMidia('comunidade', moderacao.motivo);
          setAvisoErro('Foto enviada para verificação. Ela só aparece depois da aprovação.');
          const topico = novos[0];
          void (async () => {
            const gravado = await criarTopicoBanco({ titulo: input.titulo, texto: input.texto, foto: input.foto, fotoDescricao: input.fotoDescricao, statusModeracao: 'retido' }).catch(() => null);
            if (!gravado?.ok || !gravado.id) { setAvisoErro(gravado?.mensagem || 'Não consegui guardar a foto para verificação agora. Nada foi publicado; tente de novo.'); return; }
            setTopicos((atuais) => atuais.map((x) => x.id === topico.id ? { ...x, bancoId: gravado.id } : x));
            const r = await verificarMidia({ tipo: 'foto', contexto: 'comunidade', descricao: input.fotoDescricao, texto: input.texto, midia: input.foto }).catch(() => null);
            if (r?.decisao === 'liberar') {
              const ok = await decidirModeracaoBanco('topico', gravado.id, 'aprovar').catch(() => false);
              if (ok) setTopicos((atuais) => atuais.map((x) => x.bancoId === gravado.id ? { ...x, moderacao: { status: 'liberado' as const, motivo: r.motivo, criadoEm: moderacao.criadoEm, decididoEm: Date.now() } } : x));
            } else if (r?.decisao === 'bloquear') {
              await decidirModeracaoBanco('topico', gravado.id, 'rejeitar').catch(() => false);
              setTopicos((atuais) => atuais.filter((x) => x.bancoId !== gravado.id));
              setAvisoErro(r.mensagem);
            }
          })();
          return null;
        }
        setTopicos(topicos);
        void criarTopicoBanco({ titulo: input.titulo, texto: input.texto, fotoDescricao: input.fotoDescricao })
          .then((r) => {
            if (r.ok) setTopicos((atuais) => { const f = [{ ...novos[0], bancoId: r.id }, ...atuais]; manterEstadoRede(CHAVES.topicos, f); return f; });
            else setAvisoErro(r.mensagem);
          })
          .catch(() => setAvisoErro('Não foi publicado agora. Tente novamente.'));
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : 'Não consegui publicar o tópico.';
      }
    },
    [topicos, persistir, espelhar],
  );

  const responderAcao = useCallback(
    (topicoId: string, texto: string): string | null => {
      if (adminAutenticado) return MENSAGEM_ADMIN_SO_ADMIN;
      try {
        const novos = responderTopico(topicos, topicoId, texto);
        setTopicos(novos);
        manterEstadoRede(CHAVES.topicos, novos);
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
      manterEstadoRede(CHAVES.topicos, novos);
    },
    [topicos, persistir],
  );

  const salvarConexoes = useCallback(
    (c: Conexoes) => {
      // A conexão derivada da sessão Meta não vira registro local
      // permanente: se sair da conta ParaLelo, ela some da órbita.
      const provedores = new Set((sessaoRedesBanco?.provedores || []).map((p) => p.toLowerCase()));
      const paraSalvar: Conexoes = { ...c };
      if (provedores.has('facebook') || provedores.has('meta') || provedores.has('instagram')) {
        if (!(conexoes.facebook?.origem === 'oauth' && conexoes.facebook.confirmado)) paraSalvar.facebook = conexoes.facebook;
        if (!(conexoes.instagram?.origem === 'oauth' && conexoes.instagram.confirmado)) paraSalvar.instagram = conexoes.instagram;
      }
      if (provedores.has('linkedin_oidc') || provedores.has('linkedin')) {
        if (!(conexoes.linkedin?.origem === 'oauth' && conexoes.linkedin.confirmado)) paraSalvar.linkedin = conexoes.linkedin;
      }
      setConexoes(paraSalvar);
      manterEstadoRede(CHAVES.conexoes, paraSalvar);
      if (paraSalvar.whatsapp) espelhar('whatsapp_connections', payloadWhatsApp(paraSalvar, null));
    },
    [persistir, espelhar, conexoes, sessaoRedesBanco],
  );

  // ---------- Minha acessibilidade + laudo ----------
  const salvarDescricaoAcao = useCallback(
    (d: DescricaoAcessibilidade): string | null => {
      const erro = validarDescricaoAcessibilidade(d);
      if (erro) return erro;
      setDescricaoAcessibilidade(d);
      manterEstadoRede(CHAVES.descricaoAcessibilidade, d);
      return null;
    },
    [persistir],
  );

  const anexarLaudoAcao = useCallback(
    (input: { nomeArquivo: string; tipo: string; dados: string }): string | null => {
      try {
        const novo = anexarLaudo(laudo, input);
        setLaudo(novo);
        manterEstadoRede(CHAVES.laudo, novo);
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : 'Não consegui anexar o laudo.';
      }
    },
    [laudo, persistir],
  );

  const resolverLaudoAcao = useCallback(
    (decisao: 'aprovar' | 'rejeitar') => {
      if (!laudo) return;
      try {
        const novo = resolverLaudo(laudo, decisao);
        setLaudo(novo);
        manterEstadoRede(CHAVES.laudo, novo);
      } catch {
        // O laudo já foi resolvido; nada a fazer.
      }
    },
    [laudo, persistir],
  );

  // ---------- Convites por link (Passaporte ParaLelo) ----------
  // Tenta o link ASSINADO no ParaLelo (cv2, HMAC). Sem segredo no
  // Render ou sem resposta, cai para o link simples local (cv1) — o
  // convite continua funcionando, só sem assinatura.
  const criarConviteLinkAcao = useCallback(
    async (apresentacao: string): Promise<string | null> => {
      // Admin gera com um toque: apresentação tem padrão oficial.
      const texto = apresentacao.trim() || (adminAutenticado ? 'Convite oficial do ParaLelo — rede social acessível' : '');
      if (texto.length < 3) return 'Escreva uma apresentação curta para o convite (mínimo 3 caracteres).';
      if (texto.length > 200) return 'A apresentação pode ter no máximo 200 caracteres.';
      // Convite oficial do Admin nasce dentro da Área Admin, como
      // ParaLelo · Admin, sem perfil de pessoa. Comum convida como ela.
      const nomeConvidador = adminAutenticado ? NOME_AUTOR_OFICIAL : perfil.nome;
      const usuarioConvidador = adminAutenticado ? '' : perfil.usuario;
      if (!nomeConvidador.trim()) return 'Não consegui identificar quem está convidando.';
      // Só convite assinado, com sessão da conta e registro no ParaLelo.
      // Sem isso, erro honesto — nenhum link simples é criado.
      const assinado = await criarConviteAssinado({
        apresentacao: texto,
        convidadorNome: nomeConvidador,
        convidadorUsuario: usuarioConvidador,
      }).catch(() => ({ erro: 'sem-resposta', mensagem: undefined }));
      if ('erro' in assinado) {
        return (
          assinado.mensagem ||
          (assinado.erro === 'sem-sessao-banco'
            ? 'Para criar convite, entre na sua conta ParaLelo (Perfil → Conta ParaLelo) e tente de novo.'
            : 'Não consegui criar o convite assinado agora. Nenhum convite foi criado; tente de novo.')
        );
      }
      const novos = registrarConviteLinkAssinado(convitesLink, {
        token: assinado.token,
        criadoEm: assinado.criadoEm,
        expiraEm: assinado.expiraEm,
        apresentacao: texto,
        convidadorNome: nomeConvidador,
        convidadorUsuario: usuarioConvidador,
        convidadorFoto: adminAutenticado ? undefined : perfil.foto,
      });
      setConvitesLink(novos);
      manterEstadoRede(CHAVES.convitesLink, novos);
      // Aviso (ex.: lista em outro aparelho depende do SQL 22) volta
      // como mensagem de sucesso prefixada, sem fingir lista do banco.
      return 'aviso' in assinado && assinado.aviso ? `Convite oficial criado. ${assinado.aviso}` : null;
    },
    [convitesLink, perfil.nome, perfil.usuario, perfil.foto, persistir, adminAutenticado],
  );

  const recusarConviteRecebidoAcao = useCallback(async (): Promise<string | null> => {
    if (!conviteToken) return 'Não encontrei o convite para recusar.';
    const r = await recusarConviteServidor(conviteToken, lerSessaoBanco()?.email || perfil.email || perfil.usuario.replace(/^@/, ''));
    if (!r.ok) return r.mensagem || 'Não consegui gravar a recusa agora. Tente de novo.';
    setVeredictoServidor((atual) => atual ? { ...atual, estado: 'recusado' } : atual);
    return null;
  }, [conviteToken, perfil.email, perfil.usuario]);

  const revogarConviteLinkAcao = useCallback(
    async (id: string): Promise<string | null> => {
      const alvo = convitesLink.find((c) => c.id === id);
      if (!alvo) return 'Convite não encontrado.';
      if (alvo.revogado) return null;
      // Cancelar/revogar de verdade: salva PRIMEIRO (vale
      // também para link expirado). Só marca cancelado na tela depois
      // da confirmação — falha do ParaLelo volta honesta, sem sucesso falso.
      const gravou = await revogarConviteServidor(alvo.token).catch(() => ({
        ok: false,
        mensagem: 'Não consegui gravar o cancelamento no ParaLelo agora. Tente de novo.',
      }));
      if (!gravou.ok) {
        return gravou.mensagem || 'Não consegui gravar o cancelamento no ParaLelo agora. Tente de novo.';
      }
      const novos = revogarConviteLink(convitesLink, id);
      setConvitesLink(novos);
      manterEstadoRede(CHAVES.convitesLink, novos);
      return null;
    },
    [convitesLink, persistir],
  );

  // Sincroniza os aceites do ParaLelo: quem entrou com os meus links
  // sobe os usos e vira carimbo no meu passaporte. Roda na abertura do
  // app e quando abro a aba Amigos (no máximo 1 vez por minuto).
  const ultimaSincronizacaoConvites = useRef(0);
  const sincronizarConvitesServidor = useCallback(async () => {
    const usuario = perfil.usuario.trim();
    // Admin não tem perfil: sincroniza mesmo sem @, senão o convite
    // oficial nunca atualiza aceite/estado na tela do Admin.
    if (!usuario && !adminAutenticado) return;
    const agora = Date.now();
    if (agora - ultimaSincronizacaoConvites.current < 60 * 1000) return;
    ultimaSincronizacaoConvites.current = agora;
    try {
      const comHash = await anexarHashesConvite(convitesLink);
      const hashes = comHash.map((c) => c.tokenHash).filter((h): h is string => Boolean(h));
      if (comHash.some((c, i) => c.tokenHash !== convitesLink[i]?.tokenHash)) {
        setConvitesLink(comHash);
        manterEstadoRede(CHAVES.convitesLink, comHash);
      }
      if (hashes.length === 0) return;
      const sincronizado = await sincronizarConvitesBanco(hashes);
      if (!sincronizado) return;
      const mergedAceites = aplicarAceitesServidor(comHash, carimbos, sincronizado.aceites);
      const merged = { ...mergedAceites, convites: aplicarEstadosConvitesServidor(mergedAceites.convites, sincronizado.estados) };
      if (merged.novosCarimbos > 0 || JSON.stringify(merged.convites) !== JSON.stringify(comHash)) {
        setConvitesLink(merged.convites);
        setCarimbos(merged.carimbos);
        manterEstadoRede(CHAVES.convitesLink, merged.convites);
        manterEstadoRede(CHAVES.carimbos, merged.carimbos);
      }
    } catch {
      /* sem rede ou sem Supabase: os carimbos locais continuam valendo */
    }
  }, [perfil.usuario, convitesLink, carimbos, persistir, adminAutenticado]);

  // Sincroniza os aceites dos meus links quando o app abre e quando
  // abro a aba Amigos (a função já limita a 1 vez por minuto).
  useEffect(() => {
    if (!hidratado || tela !== 'app') return;
    void sincronizarConvitesServidor();
  }, [hidratado, tela, sincronizarConvitesServidor]);
  useEffect(() => {
    if (!hidratado || tela !== 'app' || aba !== 'amigos') return;
    void sincronizarConvitesServidor();
  }, [hidratado, tela, aba, sincronizarConvitesServidor]);

  const adicionarExternoAcao = useCallback(
    (input: { rede: LinkExterno['rede']; url: string; nota?: string }): string | null => {
      try {
        const novos = adicionarLinkExterno(externos, input);
        setExternos(novos);
        manterEstadoRede(CHAVES.externos, novos);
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
      manterEstadoRede(CHAVES.externos, novos);
    },
    [externos, persistir],
  );

  const adicionarServicoAcao = useCallback(
    (input: { tipo: 'banco' | 'gov'; nome: string; url: string; nota?: string }): string | null => {
      try {
        const novos = adicionarServicoLink(servicos, input);
        setServicos(novos);
        manterEstadoRede(CHAVES.servicos, novos);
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
      manterEstadoRede(CHAVES.servicos, novos);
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
      manterEstadoRede(CHAVES.historicoConvites, novos);
    },
    [historicoConvites, persistir],
  );

  const adicionarAmigoAcao = useCallback(
    (input: { nome: string; lugar?: string }): string | null => {
      if (adminAutenticado) return MENSAGEM_ADMIN_SO_ADMIN;
      try {
        empilharAmizade();
        const novos = adicionarAmigo(amigos, input);
        setAmigos(novos);
        manterEstadoRede(CHAVES.amigos, novos);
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
      manterEstadoRede(CHAVES.amigos, novos);
    },
    [amigos, persistir, empilharAmizade],
  );

  const enviarConviteAcao = useCallback(
    (input: { nome: string; contato?: string; encontro?: Encontro }): string | null => {
      try {
        empilharAmizade();
        const novos = enviarConviteAmizade(convites, input);
        setConvites(novos);
        manterEstadoRede(CHAVES.convites, novos);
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
        manterEstadoRede(CHAVES.convites, novosConvites);
        manterEstadoRede(CHAVES.amigos, novosAmigos);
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
        manterEstadoRede(CHAVES.convites, novos);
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
        manterEstadoRede(CHAVES.convites, novos);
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
    manterEstadoRede(CHAVES.amigos, anterior.amigos);
    manterEstadoRede(CHAVES.convites, anterior.convites);
    const ultimo = historicoConvites[0];
    if (ultimo) registrarEvento(ultimo.conviteId, ultimo.nome, 'desfeito');
  }, [pilhaDesfazer, historicoConvites, persistir, registrarEvento]);

  const agendarEncontroAcao = useCallback(
    (amigoId: string, encontro: Encontro): string | null => {
      try {
        const novos = agendarEncontroAmigo(amigos, amigoId, encontro);
        setAmigos(novos);
        manterEstadoRede(CHAVES.amigos, novos);
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : 'Não consegui marcar o encontro.';
      }
    },
    [amigos, persistir],
  );

  const cancelarEncontroAcao = useCallback(
    (amigoId: string) => {
      try {
        const novos = cancelarEncontroAmigo(amigos, amigoId);
        setAmigos(novos);
        manterEstadoRede(CHAVES.amigos, novos);
      } catch {
        // Sem encontro para cancelar; nada a fazer.
      }
    },
    [amigos, persistir],
  );

  const editarLugarAmigoAcao = useCallback(
    (amigoId: string, lugar: string) => {
      const novos = editarLugarAmigo(amigos, amigoId, lugar);
      setAmigos(novos);
      manterEstadoRede(CHAVES.amigos, novos);
    },
    [amigos, persistir],
  );

  const adicionarFamiliarAcao = useCallback(
    (input: { nome: string; parentesco: string; lugar?: string }): string | null => {
      try {
        const novos = adicionarFamiliar(familiares, input);
        setFamiliares(novos);
        manterEstadoRede(CHAVES.familiares, novos);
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
      manterEstadoRede(CHAVES.familiares, novos);
    },
    [familiares, persistir],
  );

  const editarParentescoAcao = useCallback(
    (id: string, parentesco: string): string | null => {
      try {
        const novos = editarParentesco(familiares, id, parentesco);
        setFamiliares(novos);
        manterEstadoRede(CHAVES.familiares, novos);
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
      manterEstadoRede(CHAVES.familiares, novos);
    },
    [familiares, persistir],
  );

  const adicionarMedicoAcao = useCallback(
    (input: { nome: string; especialidade: string; contato?: string }): string | null => {
      try {
        const novos = adicionarMedico(medicos, input);
        setMedicos(novos);
        manterEstadoRede(CHAVES.medicos, novos);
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
      manterEstadoRede(CHAVES.medicos, novos);
    },
    [medicos, persistir],
  );

  // Saúde abaixo de Médicos: Farmácias, Terapias, Receituário e Dicas.
  const listasSaude: Record<AreaSaude, { itens: RegistroSaude[]; aplicar: (novos: RegistroSaude[]) => void; chave: string }> = {
    farmacias: { itens: farmacias, aplicar: setFarmacias, chave: CHAVES.farmacias },
    terapias: { itens: terapias, aplicar: setTerapias, chave: CHAVES.terapias },
    receituario: { itens: receituario, aplicar: setReceituario, chave: CHAVES.receituario },
    dicas: { itens: dicas, aplicar: setDicas, chave: CHAVES.dicas },
  };

  const adicionarSaudeAcao = useCallback(
    (area: AreaSaude) =>
      (input: { titulo: string; detalhe: string; contato?: string }): string | null => {
        try {
          const { itens, aplicar, chave } = listasSaude[area];
          const novos = adicionarRegistroSaude(area, itens, input);
          aplicar(novos);
          persistir(chave, novos);
          return null;
        } catch (e) {
          return e instanceof Error ? e.message : 'Não consegui adicionar.';
        }
      },
    // listasSaude é montado a cada render com os estados atuais.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [farmacias, terapias, receituario, dicas, persistir],
  );

  const removerSaudeAcao = useCallback(
    (area: AreaSaude) => (id: string) => {
      const { itens, aplicar, chave } = listasSaude[area];
      const novos = removerRegistroSaude(itens, id);
      aplicar(novos);
      persistir(chave, novos);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [farmacias, terapias, receituario, dicas, persistir],
  );

  const adicionarConvenioAcao = useCallback(
    (input: Parameters<typeof adicionarConvenioParceiro>[1]): string | null => {
      try {
        const novos = adicionarConvenioParceiro(convenios, input);
        setConvenios(novos);
        manterEstadoRede(CHAVES.convenios, novos);
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : 'Não consegui cadastrar.';
      }
    },
    [convenios, persistir],
  );
  const removerConvenioAcao = useCallback(
    (id: string) => {
      const novos = removerConvenioParceiro(convenios, id);
      setConvenios(novos);
      manterEstadoRede(CHAVES.convenios, novos);
    },
    [convenios, persistir],
  );

  const definirMentorAcao = useCallback(
    (input: { nome: string; area: string }): string | null => {
      try {
        const m = definirMentor(input);
        setMentor(m);
        manterEstadoRede(CHAVES.mentor, m);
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
    manterEstadoRede(CHAVES.mentor, null);
    manterEstadoRede(CHAVES.orientacoesMentor, []);
  }, [persistir]);

  const adicionarOrientacaoAcao = useCallback(
    (texto: string): string | null => {
      try {
        const novos = adicionarOrientacaoMentor(orientacoesMentor, texto);
        setOrientacoesMentor(novos);
        manterEstadoRede(CHAVES.orientacoesMentor, novos);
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
      manterEstadoRede(CHAVES.orientacoesMentor, novos);
    },
    [orientacoesMentor, persistir],
  );

  const irParaAba = useCallback((novaPedida: Aba) => {
    // ADM só Admin: qualquer caminho (menu, logo, voz, Metaverso,
    // link) tentando aba social volta para o Admin com aviso honesto.
    const nova: Aba = adminAutenticado && novaPedida !== 'admin' ? 'admin' : novaPedida;
    if (nova !== novaPedida) setAvisoErro(MENSAGEM_ADMIN_SO_ADMIN);
    setAba(nova);
    // Recarregar a página volta para esta aba (sessionStorage: só nesta
    // sessão do navegador; abertura nova continua no Metaverso).
    try { localStorage.setItem('paralelo-ultima-aba', nova); sessionStorage.setItem('paralelo-ultima-aba', nova); } catch { /* sem storage, segue */ }
    const reduzMovimento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduzMovimento ? 'auto' : 'smooth' });
  }, [adminAutenticado]);

  // F5/reabrir já dentro do app: volta à última aba. Admin só volta
  // depois que o banco valida o administrador (efeito da volta).
  useEffect(() => {
    if (abaParam) return;
    try {
      const salva = (localStorage.getItem('paralelo-ultima-aba') || sessionStorage.getItem('paralelo-ultima-aba')) as Aba | null;
      if (salva && ABAS_VALIDAS.has(salva) && salva !== 'admin') setAba(salva);
    } catch { /* sem storage, abre no Metaverso */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Celular: o menu inferior rola na horizontal — a aba ativa tem que
  // ficar visível nele, mesmo chegando por outro caminho (link, voz).
  useEffect(() => {
    if (tela !== 'app') return;
    const ativa = document.querySelector('.bottom-nav-item.ativo');
    ativa?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'auto' });
  }, [aba, tela]);

  // Clicar no centro do Metaverso (o sol): se estiver conectado, a foto
  // fica colorida (e continua colorida depois); se não estiver, fica
  // preta e branca. Nos dois casos, abre a rede social (Início).
  const aoClicarCentro = useCallback(() => {
    const online = typeof navigator !== 'undefined' ? navigator.onLine : true;
    const colorida = centroFicaColorido(online, fotoColorida);
    setFotoColorida(colorida);
    persistir(CHAVES.fotoColorida, colorida);
    irParaAba('inicio');
  }, [fotoColorida, persistir, irParaAba]);

  // Guarda da validação empresarial: sem aprovação do administrador,
  // a empresa não fica no app por nenhum caminho (link, voltar etc.).
  useEffect(() => {
    if (tela === 'app' && empresaBloqueada) setTela('aguardando-validacao');
  }, [tela, empresaBloqueada]);

  // Guarda da aba Admin: usuário convencional nunca fica nela — se
  // cair aqui sem is_admin confirmado (URL, voz, estado
  // salvo), sai com aviso honesto e nunca abre o painel.
  // E o inverso: Admin confirmado nunca fica em aba social (F5 com
  // última aba salva, ?aba=, estado antigo) — volta e fica no Admin.
  useEffect(() => {
    if (tela !== 'app') return;
    if (adminAutenticado && aba !== 'admin') {
      setAba('admin');
      try { localStorage.setItem('paralelo-ultima-aba', 'admin'); sessionStorage.setItem('paralelo-ultima-aba', 'admin'); } catch { /* ok */ }
      return;
    }
    if (aba === 'admin' && !adminVisivel) {
      setAvisoLoginRede('A área do administrador é só para quem é confirmado como administrador.');
      irParaAba(ABA_ABERTURA);
    }
  }, [tela, aba, adminVisivel, adminAutenticado, irParaAba]);
  // Perfil público social não abre na sessão Admin.
  useEffect(() => {
    if (adminAutenticado && perfilPublicoId) setPerfilPublicoId(null);
  }, [adminAutenticado, perfilPublicoId]);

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
    manterEstadoRede(CHAVES.perfil, novo);
  }, [perfil, persistir]);

  // Marca/desmarca um assunto como interesse (fica salvo no perfil).
  const alternarInteresseAcao = useCallback(
    (assunto: string) => {
      const novo = { ...perfil, interesses: alternarInteresse(perfil.interesses, assunto) };
      setPerfil(novo);
      manterEstadoRede(CHAVES.perfil, novo);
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
        manterEstadoRede(CHAVES.contas, novas);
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
        manterEstadoRede(CHAVES.denuncias, novas);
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
        manterEstadoRede(CHAVES.alertasAdmin, novosAlertas);
        // Banco real: denúncia e alerta gravam no Supabase (fila do
        // Admin em qualquer aparelho). Sem login no ParaLelo, fica o
        // registro deste aparelho e nada é fingido.
        void registrarDenunciaBanco(novas[0]).catch(() => undefined);
        void registrarAlertaBanco(novosAlertas[0]).catch(() => undefined);
      } catch (e) {
        // Denúncia recusada (duplicada/inválida) aparece para a pessoa —
        // nunca some em silêncio.
        setAvisoErro(e instanceof Error ? e.message : 'Não consegui registrar a denúncia.');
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
        manterEstadoRede(CHAVES.denuncias, novas);
        void resolverDenunciaBanco(id, resolucao).catch(() => undefined);
        if (resolucao === 'apagar') {
          if (denuncia.alvoTipo === 'post') {
            const alvo = posts.find((p) => p.id === denuncia.alvoId);
            const novosPosts = posts.filter((p) => p.id !== denuncia.alvoId);
            setPosts(novosPosts);
            manterEstadoRede(CHAVES.posts, novosPosts);
            if (alvo?.bancoId) {
              void excluirPostBanco(alvo.bancoId).then((ok) => {
                if (!ok) setAvisoErro('Não foi possível concluir agora. Tente novamente.');
              }).catch(() => undefined);
            }
          } else if (denuncia.alvoTipo === 'comentario') {
            const [postId, comentarioId] = denuncia.alvoId.split(':');
            const postAlvo = posts.find((p) => p.id === postId);
            const comentarioAlvo = postAlvo?.comentarios.find((c) => c.id === comentarioId);
            const novosPosts = excluirComentario(posts, postId, comentarioId);
            setPosts(novosPosts);
            manterEstadoRede(CHAVES.posts, novosPosts);
            if (comentarioAlvo?.bancoId) {
              void excluirComentarioBanco(comentarioAlvo.bancoId).then((ok) => {
                if (!ok) setAvisoErro('Não foi possível concluir agora. Tente novamente.');
              }).catch(() => undefined);
            }
          } else if (denuncia.alvoTipo === 'mural') {
            void excluirMuralBanco(denuncia.alvoId).then((ok) => {
              if (!ok) setAvisoErro('Não foi possível concluir agora. Tente novamente.');
            }).catch(() => undefined);
          } else if (denuncia.alvoTipo === 'direct-mensagem') {
            void excluirMensagemDirectBanco(denuncia.alvoId).then((ok) => {
              if (!ok) setAvisoErro('Não foi possível concluir agora. Tente novamente.');
            }).catch(() => undefined);
          } else if (denuncia.alvoTipo === 'usuario') {
            const novosAmigos = amigos.filter((a) => a.id !== denuncia.alvoId);
            setAmigos(novosAmigos);
            manterEstadoRede(CHAVES.amigos, novosAmigos);
            const novosFamiliares = familiares.filter((f) => f.id !== denuncia.alvoId);
            setFamiliares(novosFamiliares);
            manterEstadoRede(CHAVES.familiares, novosFamiliares);
          }
        }
        if (resolucao === 'bloquear' && denuncia.alvoTipo === 'usuario') {
          const novosBloqueados = bloquearUsuario(bloqueados, denuncia.alvoTexto, 'Denúncia resolvida pelo admin');
          setBloqueados(novosBloqueados);
          manterEstadoRede(CHAVES.bloqueados, novosBloqueados);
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
      const alvo = posts.find((p) => p.id === postId);
      const novos = posts.filter((p) => p.id !== postId);
      setPosts(novos);
      manterEstadoRede(CHAVES.posts, novos);
      if (alvo?.bancoId) {
        void excluirPostBanco(alvo.bancoId).then((ok) => {
          if (!ok) setAvisoErro('Não foi possível concluir agora. Tente novamente.');
        }).catch(() => undefined);
      }
    },
    [posts, persistir],
  );

  const apagarComentarioAdminAcao = useCallback(
    (postId: string, comentarioId: string) => {
      const comentarioAlvo = posts.find((p) => p.id === postId)?.comentarios.find((c) => c.id === comentarioId);
      const novos = excluirComentario(posts, postId, comentarioId);
      setPosts(novos);
      manterEstadoRede(CHAVES.posts, novos);
      if (comentarioAlvo?.bancoId) {
        void excluirComentarioBanco(comentarioAlvo.bancoId).then((ok) => {
          if (!ok) setAvisoErro('Não foi possível concluir agora. Tente novamente.');
        }).catch(() => undefined);
      }
    },
    [posts, persistir],
  );

  const removerPessoaAdminAcao = useCallback(
    (tipo: 'amigo' | 'familiar', id: string) => {
      if (tipo === 'amigo') {
        const novos = removerAmigo(amigos, id);
        setAmigos(novos);
        manterEstadoRede(CHAVES.amigos, novos);
      } else {
        const novos = removerFamiliar(familiares, id);
        setFamiliares(novos);
        manterEstadoRede(CHAVES.familiares, novos);
      }
    },
    [amigos, familiares, persistir],
  );

  const bloquearUsuarioAcao = useCallback(
    (usuario: string, motivo: string): string | null => {
      try {
        const novos = bloquearUsuario(bloqueados, usuario, motivo);
        setBloqueados(novos);
        manterEstadoRede(CHAVES.bloqueados, novos);
        void bloquearUsuarioBanco(usuario.trim(), motivo).catch(() => undefined);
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
      manterEstadoRede(CHAVES.bloqueados, novos);
      void desbloquearUsuarioBanco(usuario.trim()).catch(() => undefined);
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
    manterEstadoRede(CHAVES.alertasAdmin, novos);
    void marcarAlertasLidosBanco().catch(() => undefined);
  }, [alertasAdmin, persistir]);

  // ---------- Validação de conta empresarial (Admin) ----------
  const resolverValidacaoEmpresaAcao = useCallback(
    (decisao: 'aprovar' | 'rejeitar', motivo: string): string | null => {
      if (!adminAutenticado) return 'Entre na área Admin para validar a empresa.';
      if (perfil.tipoConta !== 'empresarial') return 'Não há conta empresarial neste aparelho.';
      try {
        const validacaoEmpresa = resolverValidacaoEmpresa(perfil.validacaoEmpresa, decisao, motivo);
        const novo: Perfil = { ...perfil, validacaoEmpresa };
        setPerfil(novo);
        manterEstadoRede(CHAVES.perfil, novo);
        registrarAcessoAcao(adminEmail || 'admin', `${decisao === 'aprovar' ? 'aprovou' : 'rejeitou'} a empresa ${novo.nome}`);
        // Salvo só após escrita + leitura de volta confirmadas. Falha/
      // timeout avisa que não salvou e mantém a tentativa local.
      void sincronizarPerfilBancoConfirmado(novo)
        .then((r) => { if (!r.ok) setAvisoErro(r.mensagem); })
          .catch(() => setAvisoErro('Não salvou agora. Sua tentativa ficou aqui; toque em salvar de novo.'));
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : 'Não consegui registrar a decisão.';
      }
    },
    [adminAutenticado, perfil, persistir, registrarAcessoAcao, adminEmail],
  );

  const atualizarEmpresasBancoAcao = useCallback(async () => {
    const r = await listarEmpresasBanco();
    setEmpresasBanco(r.empresas);
    setErroEmpresasBanco(r.erro);
  }, []);

  const resolverValidacaoBancoAcao = useCallback(
    async (empresa: EmpresaBanco, decisao: 'aprovar' | 'rejeitar', motivo: string): Promise<string> => {
      if (!adminAutenticado) return 'Entre na área Admin para validar a empresa.';
      const r = await resolverValidacaoEmpresaBanco(empresa, decisao, motivo);
      if (r.ok) {
        registrarAcessoAcao(adminEmail || 'admin', `${decisao === 'aprovar' ? 'aprovou' : 'rejeitou'} a empresa ${empresa.nome} no ParaLelo`);
        await atualizarEmpresasBancoAcao();
      }
      return r.mensagem;
    },
    [adminAutenticado, registrarAcessoAcao, adminEmail, atualizarEmpresasBancoAcao],
  );

  // Tela de aguardando: envia o cadastro para a fila de validação e
  // busca a decisão do administrador. Aprovada, libera o uso.
  const atualizarValidacaoAcao = useCallback(async () => {
    setAvisoValidacao('Enviando o cadastro e conferindo a decisão do administrador…');
    await sincronizarPerfilBanco(perfil).catch(() => false);
    const doBanco = await buscarValidacaoEmpresaBanco().catch(() => null);
    if (!doBanco) {
      setAvisoValidacao(
        'Ainda não consegui ler a decisão no ParaLelo. Crie ou entre na conta ParaLelo abaixo, com o e-mail da empresa, para o cadastro chegar à fila do administrador — depois toque em Atualizar de novo.',
      );
      return;
    }
    const novo: Perfil = { ...perfil, validacaoEmpresa: doBanco };
    setPerfil(novo);
    manterEstadoRede(CHAVES.perfil, novo);
    if (doBanco.status === 'aprovada') {
      setAvisoValidacao('✓ Empresa aprovada pelo administrador. Uso da rede liberado!');
      setTela('app');
    } else if (doBanco.status === 'rejeitada') {
      setAvisoValidacao(`✗ Empresa não aprovada.${doBanco.motivoRejeicao ? ` Motivo: ${doBanco.motivoRejeicao}` : ''} Corrija o cadastro e reenvie.`);
    } else {
      setAvisoValidacao('⏳ Cadastro na fila. Ainda aguardando o administrador conferir a veracidade dos dados e aprovar.');
    }
  }, [perfil, persistir]);

  // ---------- Administrador no ParaLelo (só o Leandro) ----------
  // Nada local: entra com e-mail+senha do Supabase e só abre se o
  // banco reconhecer o usuário na tabela admins (is_admin).
  const carregarFilasAdminBanco = useCallback(async () => {
    const filas = await listarFilasAdminBanco();
    if (!filas.erro) {
      if (filas.denuncias.length) setDenuncias(filas.denuncias);
      if (filas.alertas.length) setAlertasAdmin(filas.alertas);
      if (filas.acessos.length) setAcessos(filas.acessos);
      if (filas.bloqueados.length) setBloqueados(filas.bloqueados);
    }
    await atualizarEmpresasBancoAcao();
  }, [atualizarEmpresasBancoAcao]);

  const loginAdminAcao = useCallback(
    async (email: string, senha: string): Promise<string | null> => {
      if (empresaBloqueada)
        return 'A área do administrador é só do Leandro. Empresa aguardando validação não entra no Admin — aguarde a aprovação.';
      const r = await entrarAdminBanco(email, senha);
      if (!r.admin) return r.erro || 'Não consegui validar o administrador.';
      setAdminEmail(r.admin.email);
      setAdminAutenticado(true);
      setAba('admin');
      setTela('app');
      registrarAcessoAcao(r.admin.email, 'entrou na área Admin (confirmado)');
      void carregarFilasAdminBanco().catch(() => undefined);
      return null;
    },
    [empresaBloqueada, registrarAcessoAcao, carregarFilasAdminBanco],
  );

  // Lê a entrada real da sessão da conta (completando sessão antiga
  // em /auth/v1/user) para Metaverso/Redes mostrarem conectado só
  // com prova da sessão Meta.
  useEffect(() => {
    if (!hidratado) return;
    // Volta OAuth na URL é resolvida pelo efeito seguinte, que
    // grava/limpa a sessão e atualiza este estado sem corrida.
    if (window.location.hash.includes('access_token=') || window.location.search.includes('error')) return;
    let vivo = true;
    sessaoBancoValida()
      .then((sessao) => {
        if (!vivo) return;
        setSessaoRedesBanco(
          sessao
            ? { usuarioId: sessao.usuarioId, provedores: sessao.provedores || [], nome: sessao.nomeProvedor || '', email: sessao.email }
            : null,
        );
      })
      .catch(() => undefined);
    return () => { vivo = false; };
  }, [hidratado]);

  // Volta do login social/link por e-mail (Google, Facebook/Instagram,
  // X, magic link) e sessão da conta já aberta: resolve de ponta a
  // ponta no ParaLelo (sessão + is_admin + perfil) e aplica o destino.
  // Antes só administrador era tratado e o aviso só aparecia dentro
  // do app: conta comum/nova voltava calada para o login (teste real
  // do Leandro com Google, 29/12 noite). Agora nenhum caminho é
  // silencioso — ver lib/volta-login.ts.
  useEffect(() => {
    if (!hidratado) return;
    if (adminAutenticado) { setRestaurandoSessao(false); setFalhaRestauracao(null); return; }
    // Mudança de perfil/convite/consentimento durante a conferência
    // não cancela a tentativa em curso: cancelar aqui prendia a tela
    // em “Conferindo sua entrada…” para sempre.
    if (tentativaRestauracaoEmCurso.current === tentativaVoltaLogin) return;
    // Convite só espera enquanto está conferindo. Se a conferência
    // falhou, quem já tem sessão/perfil restaura normalmente; conta
    // nova cai em criar-perfil com tentar de novo, sem travar no login.
    if (conviteToken && conferenciaConvite === 'verificando') return;
    const volta = capturarSessaoBancoDaUrl();
    if (!volta.entrou && !volta.erro && !temSessaoBancoParaRestaurar()) {
      setRestaurandoSessao(false);
      setFalhaRestauracao(null);
      return;
    }
    voltaLoginProcessada.current = true;
    tentativaRestauracaoEmCurso.current = tentativaVoltaLogin;
    setCicloRestauracao((n) => n + 1);
    const tentativaAtual = tentativaVoltaLogin;
    setRestaurandoSessao(true);
    setFalhaRestauracao(null);
    resolverVoltaLoginBanco(volta, {
      perfilLocalExiste: perfilExiste,
      perfilLocalEmail: perfil.email || null,
      empresaLocalBloqueada: empresaBloqueada,
      conviteValido: Boolean(conviteAtivo),
      aceiteRegistrado: veredictoServidor?.estado === 'aceito',
      conviteNaoConferido: Boolean(conviteToken && conferenciaConvite === 'falha'),
    })
      .then(async (r) => {
        if (tentativaRestauracaoEmCurso.current !== tentativaAtual) return;
        tentativaRestauracaoEmCurso.current = null;
        // Abertura comum, sem volta social: só administrador
        // reconhecido abre direto (comportamento anterior). Sessão
        // do ParaLelo esquecida no aparelho não abre a rede sozinha.
        if (r.destino === 'tentar-novamente') {
          setFalhaRestauracao(r.aviso);
          setRestaurandoSessao(false);
          return;
        }
        setRestaurandoSessao(false);
        setFalhaRestauracao(null);
        if (!volta.entrou && !volta.erro && !r.sessao) return;
        // F5/reabrir com sessão válida não repete aviso de entrada.
        setAvisoLoginRede(volta.entrou || volta.erro || (r.destino !== 'app' && r.destino !== 'admin') ? r.aviso : null);
        if (r.perfilBanco || r.destino === 'admin') {
          try { window.sessionStorage.removeItem('paralelo-convite-pendente'); } catch { /* ok */ }
        }
        if (r.sessao && !r.limparSessao) {
          setSessaoRedesBanco({
            usuarioId: r.sessao.usuarioId,
            provedores: r.sessao.provedores || [],
            nome: r.sessao.nomeProvedor || '',
            email: r.sessao.email,
          });
        }
        if (r.limparSessao) {
          setSessaoRedesBanco(null);
          await sairBanco().catch(() => undefined);
        }
        // Perfil que veio do ParaLelo vira o perfil deste aparelho
        // (conta existente em aparelho novo entra como ela mesma,
        // não como perfil padrão/seed).
        const aplicarPerfilBanco = (pb: PerfilBanco) => {
          const novo: Perfil = {
            ...perfilPadrao(),
            ...(perfilExiste && perfil.email?.trim().toLowerCase() === pb.email.trim().toLowerCase() ? perfil : {}),
            nome: pb.nome || perfil.nome,
            usuario: pb.usuario || perfil.usuario,
            email: pb.email,
            bio: pb.bio || perfil.bio,
            foto: pb.foto || perfil.foto,
            tipoConta: pb.tipoConta,
            visivelNaRede: reconciliarVisivelNaRede(perfil.visivelNaRede, pb.visivelNaRede),
            empresa: pb.empresa || perfil.empresa,
            validacaoEmpresa: pb.validacao || perfil.validacaoEmpresa,
          };
          setPerfil(novo);
          setPerfilExiste(true);
          manterEstadoRede(CHAVES.perfil, novo);
          return novo;
        };
        const abaSalva = (() => {
          try { return (localStorage.getItem('paralelo-ultima-aba') || sessionStorage.getItem('paralelo-ultima-aba')) as Aba | null; }
          catch { return null; }
        })();
        if (r.destino === 'admin' && r.sessao) {
          setAdminEmail(r.sessao.email);
          setAdminAutenticado(true);
          persistir(CHAVES.sessao, 'dentro');
          iniciarSessao(r.sessao.email);
          setAba(abaDestinoSessao({ adminAutenticado: true, abaPedida: abaParam, abaSalva, abaAbertura: ABA_ABERTURA, abasValidas: ABAS_VALIDAS }) as Aba);
          setTela('app');
          void carregarFilasAdminBanco().catch(() => undefined);
          return;
        }
        if (r.destino === 'app' || r.destino === 'aguardando-validacao') {
          const pb = r.perfilBanco ? aplicarPerfilBanco(r.perfilBanco) : perfil;
          // LGPD não é pulada pelo login social: sem autorização/
          // consentimento, a conta reconhecida espera nessas telas
          // com o aviso visível, e entra ao concluir.
          if (!autorizado) {
            destinoAposAutorizacao.current = r.destino;
            setTela('autorizacao');
            return;
          }
          if (!consentido) {
            destinoAposAutorizacao.current = r.destino;
            setAvisoLoginRede(`${r.aviso} Concorde com o Termo de Uso e Privacidade abaixo para concluir a entrada.`);
            setTela('login');
            return;
          }
          if (r.destino === 'app' && conviteAtivo && r.sessao) {
            const nomeAceite = r.perfilBanco?.nome || r.sessao.nomeProvedor || pb.nome;
            const usuarioAceite = (r.perfilBanco?.usuario || pb.usuario || r.sessao.email).replace(/^@/, '');
            if (nomeAceite && usuarioAceite) {
              void registrarAceiteServidor(conviteAtivo.token, { nome: nomeAceite, usuario: usuarioAceite }).catch(() => undefined);
            }
          }
          persistir(CHAVES.sessao, 'dentro');
          iniciarSessao(pb.usuario || r.sessao?.email || perfil.usuario);
          if (r.destino === 'app') setAba(abaParam && ABAS_VALIDAS.has(abaParam) && abaParam !== 'admin' ? abaParam : abaSalva && ABAS_VALIDAS.has(abaSalva) && abaSalva !== 'admin' ? abaSalva : ABA_ABERTURA);
          setTela(r.destino);
          return;
        }
        // Já tem perfil e voltou com convite válido (reabrir o link
        // logado): registra o aceite uma única vez no ParaLelo, para
        // o passaporte de quem convidou contabilizar — sem inventar
        // aceite antigo que não esteja no ParaLelo.
        if (r.destino === 'criar-perfil' && conviteAtivo && r.sessao) {
          const nomeAceite = r.perfilBanco?.nome || r.sessao.nomeProvedor || perfil.nome;
          const usuarioAceite = (r.perfilBanco?.usuario || perfil.usuario || r.sessao.email).replace(/^@/, '');
          if (nomeAceite && usuarioAceite) {
            void registrarAceiteServidor(conviteAtivo.token, { nome: nomeAceite, usuario: usuarioAceite })
              .then((ok) => {
                if (ok) {
                  try { window.sessionStorage.removeItem('paralelo-convite-pendente'); } catch { /* ok */ }
                }
              })
              .catch(() => undefined);
          }
        }
        if (r.destino === 'criar-perfil') {
          const emailSessao = r.sessao?.email || perfil.email || '';
          const nomeSessao = r.perfilBanco?.nome || r.sessao?.nomeProvedor || (perfilExiste ? perfil.nome : '');
          const usuarioSugerido = r.perfilBanco?.usuario || (perfilExiste ? perfil.usuario : '') || (emailSessao ? `@${emailSessao.split('@')[0].toLowerCase().replace(/[^a-z0-9._]/g, '')}` : '');
          setPerfilCadastroInicial({
            ...(perfilExiste ? perfil : perfilPadrao()),
            nome: nomeSessao,
            usuario: usuarioSugerido,
            email: emailSessao,
            tipoConta: r.perfilBanco?.tipoConta || perfil.tipoConta || 'pessoal',
            empresa: r.perfilBanco?.empresa || perfil.empresa,
            visivelNaRede: reconciliarVisivelNaRede(perfil.visivelNaRede, r.perfilBanco?.visivelNaRede ?? null),
          });
          setTela('criar-perfil');
          return;
        }
        setTela('login');
      })
      .catch(() => {
        if (tentativaRestauracaoEmCurso.current === tentativaAtual) {
          tentativaRestauracaoEmCurso.current = null;
          setFalhaRestauracao('Não foi possível conferir sua entrada agora. Sua conta não foi fechada; toque em Tentar novamente.');
          setRestaurandoSessao(false);
        }
      });
  }, [
    hidratado,
    adminAutenticado,
    conviteToken,
    veredictoServidor,
    conviteAtivo,
    perfilExiste,
    perfil,
    empresaBloqueada,
    autorizado,
    consentido,
    carregarFilasAdminBanco,
    persistir,
    iniciarSessao,
    tentativaVoltaLogin,
    conferenciaConvite,
    abaParam,
  ]);

  // Consentimento dado depois da volta social: conclui a entrada
  // que ficou pendente, sem pedir o login de novo.
  useEffect(() => {
    if (!consentido || !autorizado) return;
    const pendente = destinoAposAutorizacao.current;
    if (!pendente || tela !== 'login') return;
    destinoAposAutorizacao.current = null;
    persistir(CHAVES.sessao, 'dentro');
    iniciarSessao(perfil.usuario);
    setTela(pendente);
  }, [consentido, autorizado, tela, persistir, iniciarSessao, perfil.usuario]);

  const sairAdminAcao = useCallback(() => {
    setAdminAutenticado(false);
    try { localStorage.removeItem('paralelo-ultima-aba'); sessionStorage.removeItem('paralelo-ultima-aba'); } catch { /* ok */ }
    setAba(ABA_ABERTURA);
  }, []);

  const trocarSenhaAdminAcao = useCallback(
    async (input: { senhaAtual: string; novaSenha: string; confirmar: string }): Promise<string | null> =>
      trocarSenhaAdminBanco(input),
    [],
  );

  // ---------- Metaverso e ferramentas de voz ----------
  // Clicar num planeta navega para aquela rede (o planeta WhatsApp leva
  // para a área de WhatsApp existente, na aba Redes). As preferências
  // de acessibilidade salvas continuam valendo na navegação.
  const navegarRedeAcao = useCallback(
    (rede: ChaveRede) => {
      const planeta = redesDoMetaverso(conexoesEfetivas).find((p) => p.chave === rede);
      if ((rede === 'facebook' || rede === 'instagram' || rede === 'linkedin') && !planeta?.conectado) {
        const destino = `${window.location.origin}${window.location.pathname}?aba=metaverso`;
        const erroLogin = entrarComProvedorBanco(rede === 'linkedin' ? 'linkedin_oidc' : 'facebook', destino);
        if (erroLogin) {
          setAvisoLoginRede(erroLogin);
          irParaAba('redes');
        }
        return;
      }
      irParaAba('redes');
    },
    [irParaAba, conexoesEfetivas],
  );

  // Descrição da tela atual, para o ParaTela ler com a voz robótica.
  const descricaoTelaAtual = useMemo(
    () =>
      descricaoDaAba(adminAutenticado ? 'admin' : aba, {
        posts: posts.length,
        topicos: topicos.length,
        amigos: amigos.length,
        familiares: familiares.length,
        medicos: medicos.length,
        farmacias: farmacias.length,
        terapias: terapias.length,
        receituario: receituario.length,
        dicas: dicas.length,
        convenios: convenios.length,
        mentor: mentor?.nome || null,
        salvos: posts.filter((p) => p.salvo).length,
        comunidades: COMUNIDADES.length,
        minhasComunidades: grupos.filter((g) => g.tipo === 'comunidade').length,
        meusCanais: grupos.filter((g) => g.tipo === 'canal').length,
        redesConectadas: redesDoMetaverso(conexoesEfetivas).filter((p) => p.conectado).length,
      }),
    [aba, adminAutenticado, posts, topicos, amigos, familiares, medicos, farmacias, terapias, receituario, dicas, convenios, grupos, mentor, conexoesEfetivas, externos],
  );

  // Executa o comando de voz do ParaFala. A resposta falada é a voz de
  // conversa (Alex); só a leitura da tela/post usa a voz robótica.
  const executarComandoAcao = useCallback(
    (acao: AcaoComando) => {
      if (acao.acao === 'ir-aba') {
        if (adminAutenticado && acao.aba !== 'admin') { void falar(MENSAGEM_ADMIN_SO_ADMIN, config); irParaAba('admin'); return; }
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
        if (adminAutenticado) { void falar(MENSAGEM_ADMIN_SO_ADMIN, config); return; }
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


  // Volta do login oficial (OAuth): a entrada devolve ?rede=...&code=...
  // &state=... — confere o estado, troca o código pelo perfil no
  // servidor (/api/oauth-trocar) e marca a rede como conectada de
  // verdade, com o nome real da entrada. Sem as chaves, a rota avisa
  // que não está disponível (nunca finge que conectou).
  useEffect(() => {
    if (!hidratado || oauthProcessado.current) return;
    const rede = params.get('rede') as 'facebook' | 'instagram' | 'x' | null;
    const code = params.get('code');
    const estado = params.get('state');
    if (!rede || !code || !estado) return;
    oauthProcessado.current = true;
    const estadoSalvo = sessionStorage.getItem(CHAVE_ESTADO_OAUTH);
    const redeSalva = sessionStorage.getItem(CHAVE_REDE_OAUTH);
    const limparUrl = () => {
      const resto = new URLSearchParams(params.toString());
      resto.delete('rede');
      resto.delete('code');
      resto.delete('state');
      const query = resto.toString();
      window.history.replaceState(null, '', query ? `${window.location.pathname}?${query}` : window.location.pathname);
    };
    if (estadoSalvo !== estado || redeSalva !== rede) {
      setAvisoLoginRede('O retorno do login não confere. Tente entrar com a rede de novo.');
      limparUrl();
      return;
    }
    const codeVerifier = sessionStorage.getItem(CHAVE_VERIFIER_OAUTH) || '';
    sessionStorage.removeItem(CHAVE_ESTADO_OAUTH);
    sessionStorage.removeItem(CHAVE_REDE_OAUTH);
    sessionStorage.removeItem(CHAVE_VERIFIER_OAUTH);
    void fetch('/api/oauth-trocar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rede, code, redirectUri: redirectUriOAuth(oauthConfig, rede), codeVerifier }),
    })
      .then((r) => r.json())
      .then((dados: { ok?: boolean; nome?: string; usuario?: string; mensagem?: string; erro?: string }) => {
        limparUrl();
        if (!dados.ok) {
          setAvisoLoginRede(dados.mensagem || dados.erro || 'O login não foi concluído.');
          return;
        }
        const nomeRede = rede === 'facebook' ? 'Facebook' : rede === 'instagram' ? 'Instagram' : 'X';
        salvarConexoes({
          ...conexoes,
          [rede]: { nome: dados.nome || nomeRede, usuario: dados.usuario || '', origem: 'oauth', confirmado: true },
        });
        setAvisoLoginRede(`${nomeRede} conectado com o login oficial! ✓`);
        setAba('redes');
      })
      .catch(() => {
        limparUrl();
        setAvisoLoginRede('Não foi possível concluir o login. Tente de novo.');
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hidratado, params]);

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


  const moderarMidiaAcao = useCallback(
    (tipo: 'post' | 'momento' | 'topico' | 'grupo' | 'perfil' | 'mural', id: string, decisao: 'aprovar' | 'rejeitar', grupoId?: string) => {
      const agora = Date.now();
      const registro = decisao === 'aprovar' ? 'aprovou foto/vídeo retido' : 'rejeitou foto/vídeo retido (reincidência registrada)';
      registrarAcessoAcao(adminEmail || 'admin', `${registro}: ${tipo} ${id}`);
      if (decisao === 'rejeitar') registrarMidia(tipo === 'perfil' ? 'perfil' : tipo === 'grupo' ? 'canal' : tipo === 'topico' || tipo === 'mural' ? 'comunidade' : tipo, 'rejeitado-admin');
      // Banco primeiro: só libera/remove na tela com gravação relida.
      // Falhar mantém retido na fila e avisa — nunca some no F5 como
      // se tivesse publicado, nem finge aprovação.
      const falhou = () => setAvisoErro('Não consegui guardar no servidor. O item continua em verificação; confira o Diagnóstico do banco na Área Admin.');
      if (tipo === 'post') {
        const post = posts.find((x) => x.id === id);
        void (async () => {
          if (post?.bancoId) {
            const ok = await decidirModeracaoBanco('post', post.bancoId, decisao).catch(() => false);
            if (!ok) { falhou(); return; }
          } else if (decisao === 'aprovar' && post) {
            // Legado só local: aprovar tenta gravar liberado de verdade.
            const gravado = await publicarPostBanco({ ...post, moderacao: undefined }, perfil, 'liberado').catch(() => null);
            if (!gravado) { falhou(); return; }
            setPosts((atuais) => atuais.map((x) => x.id === id
              ? { ...x, bancoId: gravado.bancoId, autorId: gravado.autorId, moderacao: { status: 'liberado' as const, motivo: 'admin-aprovou', criadoEm: x.moderacao?.criadoEm || agora, decididoEm: agora } }
              : x));
            setAvisoErro('Aprovado e publicado no ParaLelo. ✓');
            return;
          }
          if (decisao === 'aprovar') {
            setPosts((atuais) => atuais.map((x) => x.id === id ? { ...x, moderacao: { status: 'liberado' as const, motivo: 'admin-aprovou', criadoEm: x.moderacao?.criadoEm || agora, decididoEm: agora } } : x));
            setAvisoErro('Aprovado e publicado no ParaLelo. ✓');
          } else setPosts((atuais) => atuais.filter((x) => x.id !== id));
        })();
      } else if (tipo === 'momento') {
        const momento = momentos.find((x) => x.id === id);
        void (async () => {
          if (momento?.bancoId) {
            const ok = await decidirModeracaoBanco('momento', momento.bancoId, decisao).catch(() => false);
            if (!ok) { falhou(); return; }
          } else if (decisao === 'aprovar' && momento) {
            const gravado = await publicarMomentoBanco({ ...momento, moderacao: undefined }, perfil, 'liberado').catch(() => null);
            if (!gravado) { falhou(); return; }
            setMomentos((atuais) => atuais.map((x) => x.id === id ? { ...x, bancoId: gravado.bancoId, autorId: gravado.autorId, moderacao: { status: 'liberado' as const, motivo: 'admin-aprovou', criadoEm: x.moderacao?.criadoEm || agora, decididoEm: agora } } : x));
            setAvisoErro('Aprovado e publicado no ParaLelo. ✓');
            return;
          }
          if (decisao === 'aprovar') setMomentos((atuais) => atuais.map((x) => x.id === id ? { ...x, moderacao: { status: 'liberado' as const, motivo: 'admin-aprovou', criadoEm: x.moderacao?.criadoEm || agora, decididoEm: agora } } : x));
          else setMomentos((atuais) => atuais.filter((x) => x.id !== id));
        })();
      } else if (tipo === 'topico') {
        const topico = topicos.find((x) => x.id === id);
        void (async () => {
          if (topico?.bancoId) {
            const ok = await decidirModeracaoBanco('topico', topico.bancoId, decisao).catch(() => false);
            if (!ok) { falhou(); return; }
          } else if (decisao === 'aprovar' && topico) {
            const gravado = await criarTopicoBanco({ titulo: topico.titulo, texto: topico.texto, foto: topico.foto, fotoDescricao: topico.fotoDescricao, statusModeracao: 'liberado' }).catch(() => null);
            if (!gravado?.ok || !gravado.id) { falhou(); return; }
            setTopicos((atuais) => atuais.map((x) => x.id === id ? { ...x, bancoId: gravado.id, moderacao: { status: 'liberado' as const, motivo: 'admin-aprovou', criadoEm: x.moderacao?.criadoEm || agora, decididoEm: agora } } : x));
            setAvisoErro('Aprovado e publicado no ParaLelo. ✓');
            return;
          }
          if (decisao === 'aprovar') setTopicos((atuais) => atuais.map((x) => x.id === id ? { ...x, moderacao: { status: 'liberado' as const, motivo: 'admin-aprovou', criadoEm: x.moderacao?.criadoEm || agora, decididoEm: agora } } : x));
          else setTopicos((atuais) => atuais.filter((x) => x.id !== id));
        })();
      } else if (tipo === 'mural') {
        void (async () => {
          const ok = await decidirModeracaoBanco('mural', id, decisao).catch(() => false);
          if (!ok) { falhou(); return; }
          setMuralRetidos((atuais) => atuais.filter((x) => x.id !== id));
          setAvisoErro(decisao === 'aprovar' ? 'Aprovado e publicado no mural. ✓' : 'Rejeitado e removido do mural.');
        })();
      } else if (tipo === 'grupo') {
        setGrupos((atuais) => { const f = atuais.map((g) => g.id === grupoId ? { ...g, publicacoes: decisao === 'aprovar' ? g.publicacoes.map((pub) => pub.id === id ? { ...pub, moderacao: { status: 'liberado' as const, motivo: 'admin-aprovou', criadoEm: pub.moderacao?.criadoEm || agora, decididoEm: agora } } : pub) : g.publicacoes.filter((pub) => pub.id !== id) } : g); manterEstadoRede(CHAVES.grupos, f); return f; });
      } else if (tipo === 'perfil') {
        setPerfil((atual) => {
          const novo = decisao === 'aprovar' && atual.fotoModeracao ? { ...atual, foto: atual.fotoModeracao.foto, fotoModeracao: undefined } : { ...atual, fotoModeracao: undefined };
          manterEstadoRede(CHAVES.perfil, novo);
          void sincronizarPerfilBancoConfirmado(novo).catch(() => undefined);
          return novo;
        });
      }
    },
    [posts, momentos, topicos, perfil, adminEmail, registrarMidia, registrarAcessoAcao],
  );

  const conteudoAba = useMemo(() => {
    if (gateBanco !== 'liberado' && !adminAutenticado) {
      return (
        <div className="card">
          <h2>{gateBanco === 'conferindo' ? 'Conferindo seu cadastro…' : 'Complete seu cadastro para usar a rede'}</h2>
          <p className="card-sub" role="status">{gateMensagem}</p>
          <p className="card-sub">
            Dados guardados só neste aparelho são rascunho, não são a rede. Postar, comentar, reagir,
            amigo, comunidade, Direct e momento só liberam com cadastro confirmado.
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="btn" onClick={() => setTela('criar-perfil')}>Completar cadastro</button>
            <button type="button" className="btn secundario" onClick={() => void conferirGateBanco()}>Conferir de novo</button>
            <button type="button" className="btn secundario" onClick={() => { void sairBanco().catch(() => undefined); setSessaoRedesBanco(null); setAdminAutenticado(false); persistir(CHAVES.sessao, 'fora'); setTela('login'); }}>Sair / trocar conta</button>
            {perfilExiste && (
              <button type="button" className="btn secundario" onClick={() => salvarPerfil(perfil)}>
                Migrar meu cadastro deste aparelho
              </button>
            )}
            {legadoSensivelLocal().itens > 0 && (
              <button
                type="button"
                className="btn secundario"
                onClick={() => {
                  const blob = new Blob([exportarLegadoSensivelLocal()], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'paralelo-rascunho-deste-aparelho.json';
                  a.click();
                  URL.revokeObjectURL(url);
                }}
              >
                Exportar rascunho deste aparelho antes de limpar
              </button>
            )}
          </div>
          <ContaBanco perfil={perfil} />
        </div>
      );
    }
    switch (adminAutenticado ? 'admin' : aba) {
      case 'inicio':
        return (
          <Inicio
            perfil={perfil}
            posts={posts.filter((x) => x.moderacao?.status !== 'retido')}
            momentos={momentos.filter((x) => x.moderacao?.status !== 'retido')}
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
            meuAutorId={sessaoRedesBanco?.usuarioId || null}
            bloqueadosNomes={bloqueados.map((b) => b.usuario)}
            onAlternarFeedAmigos={alternarFeedAmigosAcao}
            onPublicarParaVivo={publicarParaVivoAcao}
            meusRetidos={posts.filter((x) => x.moderacao?.status === 'retido' && sessaoRedesBanco?.usuarioId && x.autorId === sessaoRedesBanco.usuarioId)}
            onReenviarRetido={reenviarRetidoAcao}
            verificado={verificado}
            descricaoAcessibilidade={descricaoAcessibilidade}
            onIrPerfil={() => irParaAba('perfil')}
          />
        );
      case 'novidades':
        return <Novidades config={config} />;
      case 'explorar':
        return (
          <Explorar
            posts={posts.filter((x) => x.moderacao?.status !== 'retido')}
            memberships={memberships}
            config={config}
            onAlternarMembership={alternarMembershipAcao}
            interesses={perfil.interesses}
            onAlternarInteresse={alternarInteresseAcao}
          />
        );
      case 'comunidades':
      case 'canais':
        return (
          <Grupos
            tipo={aba === 'canais' ? 'canal' : 'comunidade'}
            grupos={grupos.map((g) => ({ ...g, publicacoes: g.publicacoes.filter((pub) => pub.moderacao?.status !== 'retido') }))}
            dono={perfil.nome}
            config={config}
            onCriar={criarGrupoAcao}
            onConvidar={convidarMembroAcao}
            onConfirmarMembro={confirmarMembroAcao}
            onRemoverMembro={removerMembroAcao}
            onAlterarPapel={alterarPapelAcao}
            onPublicar={publicarGrupoAcao}
            onExcluirGrupo={excluirGrupoAcao}
            onIniciarLive={iniciarLiveAcao}
            onEncerrarLive={encerrarLiveAcao}
            onEntrarLive={entrarLiveAcao}
            onSairLive={sairLiveAcao}
            onChatLive={chatLiveAcao}
            onReagirLive={reagirLiveAcao}
          />
        );
      case 'foruns':
        return <Foruns topicos={topicos.filter((x) => x.moderacao?.status !== 'retido')} onMidiaRetida={(motivo: string) => registrarMidia('mural', motivo)} config={config} onCriarTopico={criarTopicoAcao} onResponder={responderAcao} onExcluirTopico={excluirTopicoAcao} onDenunciar={denunciarAcao} />;
      case 'redes':
        return (
          <Redes
            conexoes={conexoesEfetivas}
            externos={externos}
            config={config}
            oauthConfig={oauthConfig}
            onSalvarConexoes={salvarConexoes}
            onAdicionarExterno={adicionarExternoAcao}
            onRemoverExterno={removerExterno}
          />
        );
      case 'direct':
        return (
          <Direct
            pessoaInicial={pessoaDirectInicial}
            config={config}
            onDenunciar={denunciarAcao}
            onIrPerfil={() => irParaAba('perfil')}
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
            onAceitarConvite={aceitarConviteAcao}
            onRecusarConvite={recusarConviteAcao}
            onCancelarConvite={cancelarConviteAcao}
            onDesfazer={desfazerAcao}
            onAgendarEncontro={agendarEncontroAcao}
            onCancelarEncontro={cancelarEncontroAcao}
            onDenunciar={denunciarAcao}
            convitesLink={convitesLink}
            carimbos={carimbos}
            pontuacao={pontuacao}
            verificado={verificado}
            onConversarDirect={(pessoa) => { setPessoaDirectInicial(pessoa); irParaAba('direct'); }}
            onCriarConviteLink={criarConviteLinkAcao}
            onRevogarConviteLink={revogarConviteLinkAcao}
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
        return <Medicos medicos={medicos} config={config} onAdicionar={adicionarMedicoAcao} onRemover={removerMedicoAcao} onConversarDirect={(pessoa) => { setPessoaDirectInicial(pessoa); irParaAba('direct'); }} />;
      case 'farmacias':
        return <Farmacias itens={farmacias} config={config} onAdicionar={adicionarSaudeAcao('farmacias')} onRemover={removerSaudeAcao('farmacias')} onConversarDirect={(pessoa) => { setPessoaDirectInicial(pessoa); irParaAba('direct'); }} />;
      case 'clinicas':
        return <Clinicas config={config} onConversarDirect={(pessoa) => { setPessoaDirectInicial(pessoa); irParaAba('direct'); }} />;
      case 'terapias':
        return <Terapias itens={terapias} config={config} onAdicionar={adicionarSaudeAcao('terapias')} onRemover={removerSaudeAcao('terapias')} onConversarDirect={(pessoa) => { setPessoaDirectInicial(pessoa); irParaAba('direct'); }} />;
      case 'receituario':
        return <Receituario itens={receituario} config={config} onAdicionar={adicionarSaudeAcao('receituario')} onRemover={removerSaudeAcao('receituario')} onConversarDirect={(pessoa) => { setPessoaDirectInicial(pessoa); irParaAba('direct'); }} />;
      case 'dicas':
        return <DicasPersonalizadas itens={dicas} config={config} onAdicionar={adicionarSaudeAcao('dicas')} onRemover={removerSaudeAcao('dicas')} />;
      case 'convenios':
        return <Convenios itens={convenios} config={config} onAdicionar={adicionarConvenioAcao} onRemover={removerConvenioAcao} />;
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
            onConversarDirect={(pessoa) => { setPessoaDirectInicial(pessoa); irParaAba('direct'); }}
          />
        );
      case 'metaverso':
        return (
          <Metaverso
            perfil={perfil}
            conexoes={conexoesEfetivas}
            privacidade={privacidade}
            config={config}
            fotoColorida={fotoColorida}
            onNavegar={navegarRedeAcao}
            onCentro={aoClicarCentro}
          />
        );
      case 'servicos':
        return <Servicos links={servicos} config={config} onAdicionar={adicionarServicoAcao} onRemover={removerServico} />;
      case 'salvos':
        return <Salvos posts={posts.filter((x) => x.moderacao?.status !== 'retido')} perfil={perfil} config={config} verificado={verificado} onReagir={reagir} onComentar={comentar} onSalvar={salvar} onExcluir={excluir} onDenunciar={denunciarAcao} />;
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
            onAlterarCadastro={() => setTela('criar-perfil')}
            consentimento={consentimento}
            onApagarDados={apagarDados}
            privacidade={privacidade}
            onSalvarPrivacidade={salvarPrivacidadeAcao}
            onAplicarModoMestre={aplicarModoMestreAcao}
            sessaoInicio={sessaoInicio}
            usuarioLogado={usuarioLogado}
            onTrocarSenha={trocarSenhaAcao}
            descricao={descricaoAcessibilidade}
            onSalvarDescricao={salvarDescricaoAcao}
            laudo={laudo}
            onAnexarLaudo={anexarLaudoAcao}
            carimbos={carimbos}
            pontuacao={pontuacao}
          />
        );
      case 'admin':
        return (
          <Admin
            adminEmail={adminEmail}
            autenticado={adminAutenticado}
            alertas={alertasAdmin}
            denuncias={denuncias}
            acessos={acessos}
            bloqueados={bloqueados}
            posts={posts}
            momentos={momentos}
            topicos={topicos}
            grupos={grupos}
            muralRetidos={muralRetidos}
            perfilFotoModeracao={perfil.fotoModeracao}
            onModerarMidia={moderarMidiaAcao}
            amigos={amigos}
            familiares={familiares}
            convites={convites}
            historico={historicoConvites}
            ultimoBloqueio={ultimoBloqueio}
            numeros={numerosRede}
            totais={totaisRede}
            marcos={marcos}
            laudo={laudo}
            onResolverLaudo={resolverLaudoAcao}
            perfilEmpresarial={perfil.tipoConta === 'empresarial' ? perfil : null}
            onResolverValidacaoEmpresa={resolverValidacaoEmpresaAcao}
            empresasBanco={empresasBanco}
            erroEmpresasBanco={erroEmpresasBanco}
            onAtualizarEmpresasBanco={() => void atualizarEmpresasBancoAcao()}
            onResolverValidacaoBanco={resolverValidacaoBancoAcao}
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
            onCriarPostOficial={criarPostAcao}
            convitesLink={convitesLink}
            onCriarConviteLink={criarConviteLinkAcao}
            onRevogarConviteLink={revogarConviteLinkAcao}
          />
        );
    }
  }, [
    aba, perfil, posts, momentos, config, memberships, topicos, conexoesEfetivas, externos, servicos, gateBanco, gateMensagem, adminAutenticado, conferirGateBanco, perfilExiste,
    consentimento, apagarDados, amigos, familiares, medicos, mentor, orientacoesMentor,
    criarPostAcao, criarMomentoAcao, reagir, comentar, salvar, excluir, alternarMembershipAcao,
    criarTopicoAcao, responderAcao, excluirTopicoAcao, salvarConexoes, adicionarExternoAcao, removerExterno,
    adicionarServicoAcao, removerServico, salvarPerfil, pedirSaida,
    adicionarAmigoAcao, removerAmigoAcao,
    adicionarFamiliarAcao, removerFamiliarAcao, adicionarMedicoAcao, removerMedicoAcao,
    definirMentorAcao, removerMentorAcao, adicionarOrientacaoAcao, removerOrientacaoAcao,
    convites, historicoConvites, pilhaDesfazer, privacidade, filtroFeed,
    amigosVisiveis, familiaresVisiveis, numerosRede, totaisRede, marcos,
    denunciarAcao, mudarFiltroFeedAcao, alternarFeedAmigosAcao, publicarParaVivoAcao,
    alternarInteresseAcao, enviarConviteAcao, aceitarConviteAcao, recusarConviteAcao,
    cancelarConviteAcao, desfazerAcao, agendarEncontroAcao, cancelarEncontroAcao, editarLugarAmigoAcao,
    editarParentescoAcao, editarLugarFamiliarAcao, navegarRedeAcao,
    salvarPrivacidadeAcao, aplicarModoMestreAcao, sessaoInicio, usuarioLogado, trocarSenhaAcao,
    adminEmail, adminAutenticado, alertasAdmin, denuncias, acessos, bloqueados, ultimoBloqueio,
    loginAdminAcao, sairAdminAcao, resolverDenunciaAcao,
    apagarPostAdminAcao, apagarComentarioAdminAcao, removerPessoaAdminAcao,
    bloquearUsuarioAcao, desbloquearUsuarioAcao, desfazerBloqueioAcao,
    marcarAlertasLidosAcao, trocarSenhaAdminAcao,
    descricaoAcessibilidade, laudo, fotoColorida, convitesLink, carimbos, pontuacao, verificado,
    oauthConfig, salvarDescricaoAcao, anexarLaudoAcao, resolverLaudoAcao,
    criarConviteLinkAcao, revogarConviteLinkAcao, aoClicarCentro,
    empresasBanco, erroEmpresasBanco, resolverValidacaoEmpresaAcao, atualizarEmpresasBancoAcao, resolverValidacaoBancoAcao,
  ]);

  // Aviso da volta do login social/link: aparece também no login,
  // cadastro e autorização — antes só era desenhado dentro do app,
  // então quem caía no login não via motivo nenhum.
  const modaisGlobais = (<>
    {!adminAutenticado && perfilPublicoId && <PerfilPublico perfilId={perfilPublicoId} onFechar={() => setPerfilPublicoId(null)} />}
    {mostrarRecuperarSenha && <RecuperarSenha onFechar={() => setMostrarRecuperarSenha(false)} />}
  </>);
  const avisoVoltaLogin = (<>{modaisGlobais}{avisoLoginRede ? (
    <div className="card" role="status" style={{ margin: '16px auto 0', maxWidth: 1100, textAlign: 'center' }}>
      <strong>{mensagemUsuario(avisoLoginRede)}</strong>
      {!adminAutenticado && (
        <>
          <button type="button" className="btn secundario pequeno" style={{ marginLeft: 12 }} onClick={() => { voltaLoginProcessada.current = false; setTentativaVoltaLogin((n) => n + 1); }}>
            Tentar novamente
          </button>
          <button type="button" className="btn secundario pequeno" style={{ marginLeft: 8 }} onClick={() => { setCadastroEmpresarial(true); setTela('criar-perfil'); }}>
            Conta empresarial sem convite
          </button>
        </>
      )}
      <button type="button" className="btn secundario pequeno" style={{ marginLeft: 8 }} onClick={() => { void sairBanco().catch(() => undefined); setSessaoRedesBanco(null); setAdminAutenticado(false); persistir(CHAVES.sessao, 'fora'); setAvisoLoginRede(null); setTela('login'); }}>
        Sair / trocar conta
      </button>
      <button type="button" className="btn secundario pequeno" style={{ marginLeft: 8 }} onClick={() => setAvisoLoginRede(null)}>
        Fechar
      </button>
    </div>
  ) : null}</>);

  // F5/reabrir: conferindo sessão do banco. Timeout/rede mostra
  // tentar novamente aqui, sem cair no login e sem apagar a conta.
  if ((restaurandoSessao || falhaRestauracao) && tela !== 'app') {
    return (
      <>
        <header className="header">
          <div className="header-inner">
            <span className="logo logo-canto"><img className="logo-icone" src="/favicon.svg" alt="" width={512} height={512} /><span className="logo-escrita"><span className="logo-nome">Universo ParaLelo</span><span className="logo-tag">Rede Social ParaLelo — inclusão, mobilidade e acessibilidade</span></span></span>
            <span className="header-spacer" />
            <AcessibilidadeBar config={config} onChange={setConfig} compacto />
          </div>
        </header>
        <div className="tela-centro">
          <div className="tela-card" role="status" aria-live="polite">
            <div className="tela-logo">
              <img className="tela-logo-img" src="/logo-paralelo.svg" alt="Universo ParaLelo — inclusão, mobilidade e acessibilidade" width={1200} height={386} />
              <h1 className="tela-titulo">{falhaRestauracao ? 'Não consegui conferir sua entrada' : 'Conferindo sua entrada…'}</h1>
              <p className="tela-sub">{falhaRestauracao || 'Um instante: estamos confirmando sua conta e seu cadastro para você continuar de onde estava.'}</p>
            </div>
            {(falhaRestauracao || mostrarSaidaRestauracao) && (
              <>
                <button type="button" className="btn grande" onClick={() => { voltaLoginProcessada.current = false; tentativaRestauracaoEmCurso.current = null; setFalhaRestauracao(null); setMostrarSaidaRestauracao(false); setRestaurandoSessao(true); setTentativaVoltaLogin((n) => n + 1); }}>
                  Tentar novamente
                </button>
                <button type="button" className="btn secundario grande" style={{ marginTop: 12 }} onClick={() => { tentativaRestauracaoEmCurso.current = null; void sairBanco().catch(() => undefined); setSessaoRedesBanco(null); setAdminAutenticado(false); persistir(CHAVES.sessao, 'fora'); setFalhaRestauracao(null); setMostrarSaidaRestauracao(false); setRestaurandoSessao(false); setTela('login'); }}>
                  Sair / trocar conta
                </button>
              </>
            )}
          </div>
        </div>
        <footer className="rodape-tela">{TEXTO_RODAPE} · <a href="/privacidade">Política de Privacidade</a></footer>
      </>
    );
  }

  // ---------- telas de primeiro acesso ----------
  if (tela === 'bemvindo') {
    return (
      <>
        <header className="header">
          <div className="header-inner">
            <span className="logo logo-canto"><img className="logo-icone" src="/favicon.svg" alt="" width={512} height={512} /><span className="logo-escrita"><span className="logo-nome">Universo ParaLelo</span><span className="logo-tag">Rede Social ParaLelo — inclusão, mobilidade e acessibilidade</span></span></span>
            <span className="header-spacer" />
            <AcessibilidadeBar config={config} onChange={setConfig} compacto />
          </div>
        </header>
        {avisoVoltaLogin}
        <BoasVindas config={config} onEscolher={escolherModo} />
        <footer className="rodape-tela">{TEXTO_RODAPE} · <a href="/privacidade">Política de Privacidade</a></footer>
      </>
    );
  }

  if (tela === 'permissoes') {
    return (
      <>
        <header className="header">
          <div className="header-inner">
            <span className="logo logo-canto"><img className="logo-icone" src="/favicon.svg" alt="" width={512} height={512} /><span className="logo-escrita"><span className="logo-nome">Universo ParaLelo</span><span className="logo-tag">Rede Social ParaLelo — inclusão, mobilidade e acessibilidade</span></span></span>
            <span className="header-spacer" />
            <AcessibilidadeBar config={config} onChange={setConfig} compacto />
          </div>
        </header>
        {avisoVoltaLogin}
        <ConfigurarPermissoes config={config} onConcluir={concluirPermissoes} />
        <footer className="rodape-tela">{TEXTO_RODAPE} · <a href="/privacidade">Política de Privacidade</a></footer>
      </>
    );
  }

  if (tela === 'criar-perfil') {
    return (
      <>
        <header className="header">
          <div className="header-inner">
            <span className="logo logo-canto"><img className="logo-icone" src="/favicon.svg" alt="" width={512} height={512} /><span className="logo-escrita"><span className="logo-nome">Universo ParaLelo</span><span className="logo-tag">Rede Social ParaLelo — inclusão, mobilidade e acessibilidade</span></span></span>
            <span className="header-spacer" />
            <AcessibilidadeBar config={config} onChange={setConfig} compacto />
          </div>
        </header>
        {avisoVoltaLogin}
        {!perfilExiste && conviteToken && conferenciaConvite === 'verificando' ? (
          <div className="tela-centro">
            <div className="tela-card">
              <h1 className="tela-titulo">Conferindo seu convite…</h1>
              <p className="tela-sub" role="status">Um instante: estamos confirmando o link no ParaLelo. Seu convite não foi recusado.</p>
            </div>
          </div>
        ) : !perfilExiste && conviteToken && conferenciaConvite === 'falha' && !cadastroEmpresarial ? (
          <div className="tela-centro">
            <div className="tela-card">
              <h1 className="tela-titulo">Não consegui conferir seu convite</h1>
              <div className="aviso" role="alert">
                O servidor não respondeu à conferência do link agora. <strong>Seu convite não foi recusado</strong> — tente de novo pelo mesmo link em instantes.
              </div>
              <button type="button" className="btn grande" onClick={() => setTentativaConvite((n) => n + 1)}>
                Tentar conferir de novo
              </button>
              <button type="button" className="btn secundario grande" style={{ marginTop: 12 }} onClick={() => setCadastroEmpresarial(true)}>
                🏥 Criar conta empresarial / clínica — sem convite
              </button>
            </div>
          </div>
        ) : !perfilExiste && !conviteAtivo && !cadastroEmpresarial ? (
          <div className="tela-centro">
            <div className="tela-card">
              <div className="tela-logo">
                <img className="tela-logo-img" src="/logo-paralelo.svg" alt="Universo ParaLelo — inclusão, mobilidade e acessibilidade" width={1200} height={386} />
                <h1 className="tela-titulo">Cadastro no ParaLelo</h1>
                <p className="tela-sub">Conta pessoal é fechada, para proteger a comunidade. Empresa e clínica abrem a conta sem convite e aguardam o administrador validar.</p>
              </div>
              <div className="aviso" role="alert">
                <strong>Conta pessoal só abre com convite válido.</strong>{' '}
                <strong>Conta empresarial/clínica não precisa de convite</strong> — o cadastro é
                completo e exigente (CNPJ, razão social, responsável, acessibilidade do local) e a
                conta nasce aguardando o administrador validar a veracidade dos dados; o uso da
                rede só é liberado depois da aprovação.
                {conviteEstado === 'expirado' && ' Este convite expirou — cada link novo vale 12 horas. Peça um convite novo.'}
                {conviteEstado === 'revogado' && ' Este convite foi revogado por quem convidou. Peça um convite novo.'}
                {conviteEstado === 'recusado' && ' Este convite foi recusado. Peça um convite novo.'}
                {conviteEstado === 'inexistente' && conviteToken && ' Este link de convite não é válido. Confira o link ou peça um convite novo.'}
                {!conviteToken && ' Peça um link de convite para alguém que já está no ParaLelo e abra o cadastro por esse link.'}
              </div>
              <button type="button" className="btn grande" onClick={() => setCadastroEmpresarial(true)}>
                🏥 Criar conta empresarial / clínica — sem convite
              </button>
              <button type="button" className="btn secundario grande" style={{ marginTop: 12 }} onClick={() => setTela('login')}>
                Já tenho conta — entrar
              </button>
            </div>
          </div>
        ) : (
          <CriarPerfil key={`${(perfilCadastroInicial || perfil).email || ''}-${(perfilCadastroInicial || perfil).usuario || ''}`} config={config} perfilInicial={perfilCadastroInicial || perfil} onSalvar={salvarPerfil} semConvite={!perfilExiste && !conviteAtivo} />
        )}
        <footer className="rodape-tela">{TEXTO_RODAPE} · <a href="/privacidade">Política de Privacidade</a></footer>
      </>
    );
  }

  if (tela === 'autorizacao') {
    return (
      <>
        <header className="header">
          <div className="header-inner">
            <span className="logo logo-canto"><img className="logo-icone" src="/favicon.svg" alt="" width={512} height={512} /><span className="logo-escrita"><span className="logo-nome">Universo ParaLelo</span><span className="logo-tag">Rede Social ParaLelo — inclusão, mobilidade e acessibilidade</span></span></span>
            <span className="header-spacer" />
            <AcessibilidadeBar config={config} onChange={setConfig} compacto />
          </div>
        </header>
        {avisoVoltaLogin}
        <Autorizacao config={config} onAutorizar={autorizar} />
        <footer className="rodape-tela">{TEXTO_RODAPE} · <a href="/privacidade">Política de Privacidade</a></footer>
      </>
    );
  }

  if (tela === 'login') {
    return (
      <>
        <header className="header">
          <div className="header-inner">
            <span className="logo logo-canto"><img className="logo-icone" src="/favicon.svg" alt="" width={512} height={512} /><span className="logo-escrita"><span className="logo-nome">Universo ParaLelo</span><span className="logo-tag">Rede Social ParaLelo — inclusão, mobilidade e acessibilidade</span></span></span>
            <span className="header-spacer" />
            <AcessibilidadeBar config={config} onChange={setConfig} compacto />
          </div>
        </header>
        {avisoVoltaLogin}
        <Login
          config={config}
          contas={contas}
          consentido={consentido}
          onConsentir={registrarConsentimentoAcao}
          onLogin={entrar}
          onCriarConta={criarContaEEntrar}
          onEntrarWhatsApp={entrarSemSenha}
          onEntrarDireto={entrarSemSenha}
          convite={conviteAtivo}
          conviteEstado={conviteEstado}
          contasProntas={hidratado}
          empresarialSemConvite={perfilExiste && perfil.tipoConta === 'empresarial'}
          statusValidacaoEmpresa={statusEmpresa}
          onCriarEmpresarial={() => { setCadastroEmpresarial(true); setTela('criar-perfil'); }}
          onRecusarConvite={recusarConviteRecebidoAcao}
        />
        <footer className="rodape-tela">{TEXTO_RODAPE} · <a href="/privacidade">Política de Privacidade</a></footer>
      </>
    );
  }


  if (tela === 'aguardando-validacao') {
    const rejeitada = statusEmpresa === 'rejeitada';
    return (
      <>
        <header className="header">
          <div className="header-inner">
            <span className="logo logo-canto"><img className="logo-icone" src="/favicon.svg" alt="" width={512} height={512} /><span className="logo-escrita"><span className="logo-nome">Universo ParaLelo</span><span className="logo-tag">Rede Social ParaLelo — inclusão, mobilidade e acessibilidade</span></span></span>
            <span className="header-spacer" />
            <AcessibilidadeBar config={config} onChange={setConfig} compacto />
          </div>
        </header>
        {avisoVoltaLogin}
        <div className="tela-centro">
          <div className="tela-card">
            <div className="tela-logo">
              <img className="tela-logo-img" src="/logo-paralelo.svg" alt="Universo ParaLelo — inclusão, mobilidade e acessibilidade" width={1200} height={386} />
              <h1 className="tela-titulo">{rejeitada ? 'Conta empresarial não aprovada' : 'Aguardando validação do administrador'}</h1>
              <p className="tela-sub">
                {perfil.nome} ({perfil.usuario})
                {perfil.empresa?.cnpj ? ` · CNPJ ${perfil.empresa.cnpj}` : ''}
              </p>
            </div>
            <div className="aviso" role="status">
              {rejeitada ? (
                <>
                  ✗ <strong>O administrador não aprovou esta conta empresarial.</strong>
                  {perfil.validacaoEmpresa?.motivoRejeicao ? <> Motivo: {perfil.validacaoEmpresa.motivoRejeicao}</> : null}
                  {' '}Corrija o cadastro e salve para reenviar à validação. O uso da rede continua
                  bloqueado até a aprovação.
                </>
              ) : (
                <>
                  ⏳ <strong>Sua conta empresarial foi aberta e está aguardando o administrador</strong>{' '}
                  conferir a veracidade dos dados (CNPJ, razão social, responsável e registro
                  profissional). O uso da rede só é liberado depois da aprovação — é assim que a
                  comunidade sabe que a empresa é de verdade.
                </>
              )}
            </div>
            {avisoValidacao && <p className="card-sub" role="status">{avisoValidacao}</p>}
            <button type="button" className="btn grande" onClick={() => void atualizarValidacaoAcao()}>
              Atualizar — conferir decisão do administrador
            </button>
            <ContaBanco perfil={perfil} />
            <p className="card-sub" style={{ marginTop: 12 }}>
              Para o seu cadastro chegar à fila do administrador em outro aparelho, crie ou entre
              na conta ParaLelo acima com o e-mail da empresa e depois toque em Atualizar.
            </p>
            <button
              type="button"
              className="btn secundario grande"
              style={{ marginTop: 12 }}
              onClick={() => { setCadastroEmpresarial(true); setTela('criar-perfil'); }}
            >
              {rejeitada ? 'Corrigir cadastro e reenviar' : 'Conferir / corrigir cadastro'}
            </button>
            <button
              type="button"
              className="btn secundario grande"
              style={{ marginTop: 12 }}
              onClick={() => { void sairBanco().catch(() => undefined); setSessaoRedesBanco(null); persistir(CHAVES.sessao, 'fora'); setTela('login'); }}
            >
              Sair
            </button>
          </div>
        </div>
        <footer className="rodape-tela">{TEXTO_RODAPE} · <a href="/privacidade">Política de Privacidade</a></footer>
      </>
    );
  }

  if (tela === 'saida') {
    return (
      <>
        <header className="header">
          <div className="header-inner">
            <span className="logo logo-canto"><img className="logo-icone" src="/favicon.svg" alt="" width={512} height={512} /><span className="logo-escrita"><span className="logo-nome">Universo ParaLelo</span><span className="logo-tag">Rede Social ParaLelo — inclusão, mobilidade e acessibilidade</span></span></span>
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
        <footer className="rodape-tela">{TEXTO_RODAPE} · <a href="/privacidade">Política de Privacidade</a></footer>
      </>
    );
  }

  // ---------- app com as 14 abas ----------
  return (
    <>
      <header className="header">
        <div className="header-inner">
          <button type="button" className="logo logo-canto" onClick={() => irParaAba(adminAutenticado ? 'admin' : 'inicio')} aria-label={adminAutenticado ? 'ParaLelo — Área Admin' : 'ParaLelo — ir para o Início'}>
            <img className="logo-icone" src="/favicon.svg" alt="" width={512} height={512} /><span className="logo-escrita"><span className="logo-nome">Universo ParaLelo</span><span className="logo-tag">Rede Social ParaLelo — inclusão, mobilidade e acessibilidade</span></span>
          </button>
          <span className="header-spacer" />
          <AcessibilidadeBar config={config} onChange={setConfig} />
        </div>
      </header>

      {!adminAutenticado && <Ferramentas config={config} descricaoTela={descricaoTelaAtual} onComando={executarComandoAcao} />}

      {avisoVoltaLogin}

      {avisoErro && (
        <div className="card" role="alert" style={{ margin: '16px auto 0', maxWidth: 1100, textAlign: 'center', borderColor: '#c0392b' }}>
          <strong>{mensagemUsuario(avisoErro)}</strong>
          <button type="button" className="btn secundario pequeno" style={{ marginLeft: 12 }} onClick={() => setAvisoErro(null)}>
            Fechar
          </button>
        </div>
      )}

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
            {abasVisiveis.map((a) => (
              <button key={a.id} type="button" className={`nav-item ${abaEfetiva === a.id ? 'ativo' : ''}`} onClick={() => irParaAba(a.id)} aria-current={abaEfetiva === a.id ? 'page' : undefined}>
                {a.icone}
                {a.nome}
              </button>
            ))}
          </nav>
          {!adminAutenticado && (<>
          <div className="sidebar-card" style={{ marginTop: 16 }}>
            <MinhaAcessibilidade nome={perfil.nome} descricao={descricaoAcessibilidade} compacto onIrPerfil={() => irParaAba('perfil')} />
          </div>
          <div className="sidebar-card" style={{ marginTop: 16 }}>
            <h3 className="sidebar-rede-titulo" style={{ fontSize: '1rem', marginBottom: 4 }}><IconeRede rede="whatsapp" className="icone-rede-titulo" /> WhatsApp</h3>
            <p style={{ color: 'var(--muted)', fontSize: '0.92rem' }}>
              {conexoes.whatsapp
                ? conexoes.whatsapp.confirmado
                  ? `✓ Confirmado · ${conexoes.whatsapp.numeroMascarado}`
                  : `Salvo · ${conexoes.whatsapp.numeroMascarado} — falta confirmar`
                : 'Não conectado'}
            </p>
            <button type="button" className="btn secundario btn-block" style={{ marginTop: 12 }} onClick={() => irParaAba('redes')}>
              <IconeRede rede="whatsapp" /> Falar com alguém no WhatsApp
            </button>
          </div>
          </>)}
          <div className="rodape-lateral">{TEXTO_RODAPE} · <a href="/privacidade">Política de Privacidade</a></div>
        </aside>

        <main className="main-col">{conteudoAba}</main>

        {!adminAutenticado && (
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
        )}
      </div>

      {modaisGlobais}
      <div className="rodape-mobile">{TEXTO_RODAPE} · <a href="/privacidade">Política de Privacidade</a></div>
      <nav className="bottom-nav" aria-label="Navegação principal">
        <div className="bottom-nav-itens">
          {abasVisiveis.map((a) => (
            <button key={a.id} type="button" className={`bottom-nav-item ${abaEfetiva === a.id ? 'ativo' : ''}`} onClick={() => irParaAba(a.id)} aria-current={abaEfetiva === a.id ? 'page' : undefined}>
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
