// Estado em memória da tela + preferências do aparelho.
// A rede de verdade vive na conta confirmada; storage não é rede.

import { validarAudioAudiodescricao, validarCuesAudiodescricao } from './audiodescricao';
import { normalizarFotos, validarFotos } from './fotos';
import type { FotoPost } from './types';

import {
  Acessibilidade,
  AlertaAdmin,
  AlvoDenuncia,
  Amigo,
  Carimbo,
  Comentario,
  Conexoes,
  ContaAdmin,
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
  LiveCanal,
  MembroGrupo,
  PublicacaoGrupo,
  PapelMembro,
  PrivacidadeGrupo,
  TipoGrupo,
  TipoPublicacao,
  Reacao,
  FiltroFeed,
  Laudo,
  LinkExterno,
  RedeExterna,
  Medico,
  Mentor,
  Momento,
  MotivoDenuncia,
  OrientacaoMentor,
  Perfil,
  Post,
  Privacidade,
  RegistroAcesso,
  RegistroSaude,
  RespostaForum,
  ServicoLink,
  Topico,
  UsuarioBloqueado,
  Visibilidade,
  novoId,
} from './types';
import { assertStoragePermitido } from './guarda-storage';
import { assinaturaMidiaValida } from './seguranca';
import { ordenarFeedPublico, postEhDeAmigo, type OpcoesFeedPublico } from './feed-publico';

export const CHAVES = {
  perfil: 'paralelo-perfil-v1',
  posts: 'paralelo-posts-v1',
  momentos: 'paralelo-momentos-v1',
  memberships: 'paralelo-memberships-v1',
  topicos: 'paralelo-topicos-v1',
  conexoes: 'paralelo-conexoes-v1',
  externos: 'paralelo-externos-v1',
  servicos: 'paralelo-servicos-v1',
  sessao: 'paralelo-sessao-v1',
  contas: 'paralelo-contas-v1',
  usuarioLogado: 'paralelo-usuario-v1',
  acessibilidade: 'paralelo-acessibilidade-v1',
  boasVindasVista: 'paralelo-boas-vindas-v1',
  permissoesConfig: 'paralelo-permissoes-config-v1',
  supabaseMap: 'paralelo-supabase-map-v1',
  lgpdConsentimento: 'paralelo-lgpd-consentimento-v1',
  lgpdRegistro: 'paralelo-lgpd-registro-v1',
  lgpdAutorizacao: 'paralelo-lgpd-autorizacao-v1',
  amigos: 'paralelo-amigos-v1',
  convites: 'paralelo-convites-v1',
  historicoConvites: 'paralelo-historico-convites-v1',
  privacidade: 'paralelo-privacidade-v1',
  sessaoInicio: 'paralelo-sessao-inicio-v1',
  denuncias: 'paralelo-denuncias-v1',
  alertasAdmin: 'paralelo-alertas-admin-v1',
  acessos: 'paralelo-acessos-v1',
  bloqueados: 'paralelo-bloqueados-v1',
  admin: 'paralelo-admin-v1',
  marcos: 'paralelo-marcos-v1',
  filtroFeed: 'paralelo-filtro-feed-v1',
  familiares: 'paralelo-familiares-v1',
  medicos: 'paralelo-medicos-v1',
  farmacias: 'paralelo-farmacias-v1',
  terapias: 'paralelo-terapias-v1',
  receituario: 'paralelo-receituario-v1',
  dicas: 'paralelo-dicas-v1',
  grupos: 'paralelo-grupos-v1',
  convenios: 'paralelo-convenios-v1',
  mentor: 'paralelo-mentor-v1',
  orientacoesMentor: 'paralelo-orientacoes-mentor-v1',
  descricaoAcessibilidade: 'paralelo-descricao-acessibilidade-v1',
  laudo: 'paralelo-laudo-v1',
  fotoColorida: 'paralelo-foto-colorida-v1',
  convitesLink: 'paralelo-convites-link-v1',
  carimbos: 'paralelo-carimbos-v1',
} as const;

// ---------- armazenamento (com fallback em memória p/ SSR e testes) ----------
const memoria = new Map<string, string>();

function ler(chave: string): string | null {
  // Preferência que não coube no aparelho vive só nesta sessão e
  // vence o valor antigo guardado, sem travar função da rede.
  if (memoria.has(chave)) return memoria.get(chave)!;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(chave);
    }
  } catch {
    /* ignora */
  }
  return null;
}

// Só preferência do aparelho passa por aqui. Se a quota estiver
// cheia (legado grande/foto/vídeo antigo), a preferência fica só em
// memória nesta sessão e devolve false SEM erro para a pessoa:
// função da rede é do banco e nunca depende deste armazenamento.
export function gravar(chave: string, valor: string): boolean {
  assertStoragePermitido(chave, 'localStorage');
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(chave, valor);
      memoria.delete(chave);
      return true;
    }
  } catch {
    memoria.set(chave, valor);
    return false;
  }
  memoria.set(chave, valor);
  return true;
}

export function lerJson<T>(chave: string, padrao: T): T {
  const raw = ler(chave);
  if (!raw) return padrao;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return padrao;
  }
}

// Storage do navegador NÃO é rede: perfil, postagem, contato, receita,
// documento e dado sensível não são gravados aqui. Só preferência do
// aparelho/acessibilidade e rascunho explicitamente rotulado.
export const CHAVES_SENSIVEIS = new Set<string>([
  CHAVES.perfil, CHAVES.posts, CHAVES.momentos, CHAVES.memberships, CHAVES.topicos,
  CHAVES.conexoes, CHAVES.contas, CHAVES.amigos, CHAVES.convites, CHAVES.historicoConvites,
  CHAVES.denuncias, CHAVES.alertasAdmin, CHAVES.acessos, CHAVES.bloqueados,
  CHAVES.familiares, CHAVES.medicos, CHAVES.farmacias, CHAVES.terapias,
  CHAVES.receituario, CHAVES.grupos, CHAVES.convenios, CHAVES.mentor,
  CHAVES.orientacoesMentor, CHAVES.admin, CHAVES.sessao,
]);

export function gravarJson(chave: string, valor: unknown): boolean {
  // Guarda dura: dado da rede em storage sobe erro explícito e
  // nunca continua como se tivesse salvado. Só preferência
  // acessibilidade/aparelho não sensível passa.
  assertStoragePermitido(chave, 'localStorage');
  return gravar(chave, JSON.stringify(valor));
}

// Limpa legado sensível deste aparelho (após migração consentida
// confirmada ou quando o cadastro já está confirmado na conta).
export function limparStorageSensivel(): void {
  for (const chave of CHAVES_SENSIVEIS) {
    try {
      if (typeof window !== 'undefined' && window.localStorage) window.localStorage.removeItem(chave);
    } catch { /* ignora */ }
    memoria.delete(chave);
  }
}

// Legado sensível ainda neste aparelho (rascunho antigo, foto/vídeo
// grande): só contagem/tamanho, sem expor valor. A tela oferece
// migrar/exportar antes de apagar; rede real não espera isso.
export function legadoSensivelLocal(): { itens: number; bytes: number } {
  let itens = 0;
  let bytes = 0;
  for (const chave of CHAVES_SENSIVEIS) {
    try {
      const bruto = typeof window !== 'undefined' && window.localStorage
        ? window.localStorage.getItem(chave)
        : null;
      if (bruto) { itens += 1; bytes += bruto.length; }
    } catch { /* ignora */ }
  }
  return { itens, bytes };
}

export function exportarLegadoSensivelLocal(): string {
  const dados: Record<string, unknown> = {};
  for (const chave of CHAVES_SENSIVEIS) {
    try {
      const bruto = typeof window !== 'undefined' && window.localStorage
        ? window.localStorage.getItem(chave)
        : null;
      if (bruto) {
        try { dados[chave] = JSON.parse(bruto); } catch { dados[chave] = bruto; }
      }
    } catch { /* ignora */ }
  }
  return JSON.stringify({ exportadoEm: new Date().toISOString(), dados }, null, 2);
}

// Apaga TODOS os dados do ParaLelo guardados neste navegador (LGPD:
// direito de exclusão, feito no próprio app, em Perfil).
export function apagarTodosOsDados(): void {
  for (const chave of Object.values(CHAVES)) {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(chave);
      }
    } catch {
      /* ignora */
    }
    memoria.delete(chave);
  }
}

// ---------- estados iniciais vazios (sem dado forçado) ----------
// Nenhum nome, @, bio, cidade, comunidade, telefone ou post nasce
// preenchido: identidade e rede só vêm do cadastro/banco real.
export function perfilPadrao(): Perfil {
  return {
    nome: '',
    usuario: '',
    bio: '',
    cidade: '',
    interesses: [],
    feedAmigosAtivo: true,
  };
}

export function membershipsPadrao(): string[] {
  return [];
}

export function conexoesPadrao(): Conexoes {
  return {
    whatsapp: null,
    facebook: null,
    instagram: null,
    linkedin: null,
    x: null,
  };
}

export function acessibilidadePadrao(): Acessibilidade {
  return {
    modo: null,
    vozAtiva: true,
    libras: true,
    altoContraste: false,
    tamanhoFonte: 0,
    vozEngine: 'kokoro',
    vozKokoro: 'pm_alex',
    velocidade: 1,
    tom: 1.25,
    vozAparelhoUri: null,
  };
}

// ---------- validações ----------
export function validarPost(input: {
  texto: string;
  foto?: string;
  fotos?: FotoPost[];
  fotoDescricao?: string;
  video?: string;
}): string | null {
  const fotos = normalizarFotos(input.fotos, input.foto, input.fotoDescricao);
  if (!input.texto.trim() && !fotos.length && !input.video) return 'Escreva algo ou escolha uma foto.';
  if (input.texto.length > 500) return 'O texto pode ter no máximo 500 caracteres.';
  const erroFotos = validarFotos(fotos);
  if (erroFotos) return erroFotos;
  // Vídeo como post: a descrição (o texto do post) é obrigatória,
  // com no mínimo 3 caracteres, como nos posts de foto.
  if (input.video && input.texto.trim().length < 3) {
    return 'A descrição do vídeo precisa ter pelo menos 3 caracteres.';
  }
  return null;
}

export function validarServicoLink(input: { nome: string; url: string }): string | null {
  if (!input.nome.trim()) return 'Dê um nome para o link.';
  try {
    const url = new URL(input.url.trim());
    if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) throw new Error('url');
  } catch {
    return 'O endereço precisa ser um link https:// válido.';
  }
  return null;
}

export function validarTopico(input: { titulo: string; texto: string }): string | null {
  if (!input.titulo.trim()) return 'O tópico precisa de um título.';
  if (!input.texto.trim()) return 'Escreva o conteúdo do tópico.';
  return null;
}

// Foto guardada no aparelho: só imagem de verdade (png/jpg/webp/gif
// em base64) e até 2 MB — sem isso, foto gigante estoura a quota e
// o post some no recarregar, ou arquivo que não é foto entra como foto.
export const TAMANHO_MAX_FOTO_BYTES = 2_000_000;
export function validarFoto(foto: string | undefined): string | null {
  if (!foto) return null;
  if (!assinaturaMidiaValida(foto, 'foto')) {
    return 'Esse arquivo não é uma foto válida (use PNG, JPG, WEBP ou GIF).';
  }
  if (foto.length > TAMANHO_MAX_FOTO_BYTES) {
    return 'Foto muito grande para guardar no aparelho (máximo 2 MB). Escolha uma foto menor.';
  }
  return null;
}

// ---------- lógica pura (testável sem navegador) ----------

// Tamanho máximo do vídeo guardado local (data URL). Acima disso o
// aparelho pode não conseguir guardar — o app avisa, em vez de fingir.
export const TAMANHO_MAX_VIDEO_BYTES = 4_000_000;

// O vídeo cabe no armazenamento local do aparelho?
export function videoCabeNoArmazenamento(videoDataUrl: string): boolean {
  return videoDataUrl.length <= TAMANHO_MAX_VIDEO_BYTES;
}

// Valida um vídeo (data URL) antes de guardar: vazio ou grande demais.
export function validarVideo(videoDataUrl: string | undefined): string | null {
  if (!videoDataUrl) return null;
  if (!assinaturaMidiaValida(videoDataUrl, 'video')) {
    return 'Esse arquivo não é um vídeo válido (use MP4, WEBM, OGG ou MOV).';
  }
  if (!videoCabeNoArmazenamento(videoDataUrl)) {
    return 'Vídeo muito grande para guardar no aparelho. Grave um vídeo mais curto e tente de novo.';
  }
  return null;
}
export function criarPost(
  posts: Post[],
  input: { texto: string; cor: CorPost; comunidade: string | null; foto?: string; fotos?: FotoPost[]; fotoDescricao?: string; autor?: string; autorId?: string; autorOficial?: boolean; video?: string; adCues?: Post['adCues']; adAudio?: string; moderacao?: Post['moderacao']; visibilidade?: Post['visibilidade'] },
): Post[] {
  const erro = validarPost(input);
  if (erro) throw new Error(erro);
  if (input.video) {
    const erroVideo = validarVideo(input.video);
    if (erroVideo) throw new Error(erroVideo);
  }
  // Audiodescrição só faz sentido com vídeo; inválida recusa o post
  // inteiro em vez de publicar o vídeo sem a descrição prometida.
  const temAd = Boolean((input.adCues && input.adCues.length) || input.adAudio);
  if (temAd && !input.video) {
    throw new Error('Audiodescrição é para vídeo: escolha o vídeo ou remova a audiodescrição.');
  }
  const cuesValidados = validarCuesAudiodescricao(input.adCues);
  if (cuesValidados.erro) throw new Error(cuesValidados.erro);
  const erroAudioAd = validarAudioAudiodescricao(input.adAudio);
  if (erroAudioAd) throw new Error(erroAudioAd);
  const post: Post = {
    id: novoId(),
    texto: input.texto.trim(),
    cor: input.cor,
    comunidade: input.comunidade,
    autor: input.autor?.trim() || undefined,
    autorId: input.autorId,
    autorOficial: input.autorOficial,
    visibilidade: input.visibilidade || 'publico',
    foto: normalizarFotos(input.fotos, input.foto, input.fotoDescricao)[0]?.url,
    fotos: normalizarFotos(input.fotos, input.foto, input.fotoDescricao),
    video: input.video,
    fotoDescricao: normalizarFotos(input.fotos, input.foto, input.fotoDescricao)[0]?.descricao,
    adCues: cuesValidados.cues.length ? cuesValidados.cues : undefined,
    adAudio: input.adAudio || undefined,
    moderacao: input.moderacao,
    criadoEm: Date.now(),
    reacoes: { Amei: 0, Curti: 0, 'Boa ideia': 0 },
    minhaReacao: null,
    salvo: false,
    comentarios: [],
  };
  return [post, ...posts];
}

export function alternarReacao(posts: Post[], postId: string, reacao: Reacao): Post[] {
  return posts.map((p) => {
    if (p.id !== postId) return p;
    const reacoes = { ...p.reacoes };
    let minhaReacao: Reacao | null = p.minhaReacao;
    if (minhaReacao === reacao) {
      // tocar na mesma tira
      reacoes[reacao] = Math.max(0, reacoes[reacao] - 1);
      minhaReacao = null;
    } else {
      if (minhaReacao) reacoes[minhaReacao] = Math.max(0, reacoes[minhaReacao] - 1);
      reacoes[reacao] = reacoes[reacao] + 1;
      minhaReacao = reacao;
    }
    return { ...p, reacoes, minhaReacao };
  });
}

export function adicionarComentario(posts: Post[], postId: string, texto: string): Post[] {
  const t = texto.trim();
  if (!t) throw new Error('Escreva o comentário.');
  const comentario: Comentario = { id: novoId(), texto: t, criadoEm: Date.now() };
  return posts.map((p) =>
    p.id === postId ? { ...p, comentarios: [...p.comentarios, comentario] } : p,
  );
}

export function alternarSalvar(posts: Post[], postId: string): Post[] {
  return posts.map((p) => (p.id === postId ? { ...p, salvo: !p.salvo } : p));
}

export function excluirPost(posts: Post[], postId: string, meuAutorId?: string | null): Post[] {
  const post = posts.find((p) => p.id === postId);
  // Post do ParaLelo de outro autor não se exclui daqui: sem conferir o
  // dono, o botão Excluir apagava (localmente) post de outra pessoa.
  if (post?.bancoId && post.autorId && meuAutorId !== post.autorId) {
    throw new Error('Esse post é de outra pessoa — só o autor pode excluir.');
  }
  return posts.filter((p) => p.id !== postId);
}

// Junta o feed do ParaLelo com o estado da tela sem duplicar e sem
// ressuscitar post apagado em outro aparelho: o banco manda nos posts
// gravados; local só fica mídia retida aguardando moderação (fora do
// feed público) e o marcador "salvo" deste aparelho é preservado.
export function mesclarPostsBanco(locais: Post[], remotos: Post[]): Post[] {
  const salvos = new Set(locais.filter((p) => p.salvo && p.bancoId).map((p) => p.bancoId as string));
  const doBanco = remotos.map((r) => ({ ...r, salvo: Boolean(r.salvo || (r.bancoId && salvos.has(r.bancoId))) }));
  const retidosLocais = locais.filter((p) => !p.bancoId && p.moderacao?.status === 'retido');
  return ordenarFeedPublico([...doBanco, ...retidosLocais]);
}

export function criarMomento(
  momentos: Momento[],
  input: { texto?: string; foto?: string; fotos?: FotoPost[]; fotoDescricao?: string; video?: string; moderacao?: Momento['moderacao'] },
): Momento[] {
  const fotos = normalizarFotos(input.fotos, input.foto, input.fotoDescricao);
  if (!input.texto?.trim() && !fotos.length) throw new Error('Escreva algo ou escolha uma foto.');
  const erroFotos = validarFotos(fotos);
  if (erroFotos) throw new Error(erroFotos);
  const momento: Momento = {
    id: novoId(),
    texto: input.texto?.trim(),
    foto: fotos[0]?.url,
    fotos,
    fotoDescricao: fotos[0]?.descricao,
    moderacao: input.moderacao,
    criadoEm: Date.now(),
  };
  return [momento, ...momentos];
}

// Momentos valem 24 horas.
export function momentosAtivos(momentos: Momento[], agora = Date.now()): Momento[] {
  return momentos.filter((m) => agora - m.criadoEm < 24 * 60 * 60 * 1000);
}

export function criarTopico(
  topicos: Topico[],
  input: { titulo: string; texto: string; comunidade: string | null; audiodescricao?: string; foto?: string; fotos?: FotoPost[]; fotoDescricao?: string; moderacao?: Topico['moderacao'] },
): Topico[] {
  const erro = validarTopico(input);
  if (erro) throw new Error(erro);
  const fotos = normalizarFotos(input.fotos, input.foto, input.fotoDescricao);
  const erroFotos = validarFotos(fotos);
  if (erroFotos) throw new Error(erroFotos);
  const topico: Topico = {
    id: novoId(),
    titulo: input.titulo.trim(),
    texto: input.texto.trim(),
    comunidade: input.comunidade,
    audiodescricao: input.audiodescricao?.trim() || undefined,
    foto: fotos[0]?.url,
    fotos,
    fotoDescricao: fotos[0]?.descricao,
    moderacao: input.moderacao,
    criadoEm: Date.now(),
    respostas: [],
  };
  return [topico, ...topicos];
}

export function responderTopico(topicos: Topico[], topicoId: string, texto: string): Topico[] {
  const t = texto.trim();
  if (!t) throw new Error('Escreva a resposta.');
  const resposta: RespostaForum = { id: novoId(), texto: t, criadoEm: Date.now() };
  return topicos.map((tp) =>
    tp.id === topicoId ? { ...tp, respostas: [...tp.respostas, resposta] } : tp,
  );
}

export function excluirTopico(topicos: Topico[], topicoId: string): Topico[] {
  return topicos.filter((t) => t.id !== topicoId);
}

export function adicionarServicoLink(
  links: ServicoLink[],
  input: { tipo: 'banco' | 'gov'; nome: string; url: string; nota?: string },
): ServicoLink[] {
  const erro = validarServicoLink(input);
  if (erro) throw new Error(erro);
  const link: ServicoLink = {
    id: novoId(),
    tipo: input.tipo,
    nome: input.nome.trim(),
    url: input.url.trim(),
    nota: input.nota?.trim() || undefined,
    criadoEm: Date.now(),
  };
  return [link, ...links];
}

export function adicionarLinkExterno(
  links: LinkExterno[],
  input: { rede: RedeExterna; url: string; nota?: string },
): LinkExterno[] {
  try {
    const url = new URL(input.url.trim());
    if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) throw new Error('url');
  } catch {
    throw new Error('O endereço precisa ser um link https:// válido.');
  }
  const link: LinkExterno = {
    id: novoId(),
    rede: input.rede,
    url: input.url.trim(),
    nota: input.nota?.trim() || undefined,
    criadoEm: Date.now(),
  };
  return [link, ...links];
}

export function alternarMembership(memberships: string[], comunidade: string): string[] {
  return memberships.includes(comunidade)
    ? memberships.filter((m) => m !== comunidade)
    : [...memberships, comunidade];
}

// ---------- Comunidades e Canais criados pela pessoa ----------
// Começam vazios. Comunidade: todos os membros participam. Canal:
// transmissão — só dono/admin publica, os demais são assinantes.

// Grupo guardado no aparelho em versão antiga pode vir sem membros,
// publicações ou pedaços da live: completa com vazio honesto para a
// tela do canal/comunidade não quebrar ao abrir (28/12/2026).
export function normalizarGrupos(bruto: unknown): GrupoParaLelo[] {
  if (!Array.isArray(bruto)) return [];
  const texto = (v: unknown, padrao = ''): string => (typeof v === 'string' ? v : padrao);
  const numero = (v: unknown, padrao = 0): number =>
    typeof v === 'number' && Number.isFinite(v) ? v : padrao;
  const papeis: PapelMembro[] = ['dono', 'admin', 'membro', 'assinante'];
  return bruto
    .filter((g): g is Record<string, unknown> => Boolean(g) && typeof g === 'object')
    .map((g) => {
      const tipo: TipoGrupo = g.tipo === 'canal' ? 'canal' : 'comunidade';
      const dono = texto(g.dono, 'Dono').trim() || 'Dono';
      let membros: MembroGrupo[] = (Array.isArray(g.membros) ? g.membros : [])
        .filter((m): m is Record<string, unknown> => Boolean(m) && typeof m === 'object')
        .map((m) => ({
          id: texto(m.id) || novoId(),
          nome: texto(m.nome, 'Sem nome').trim() || 'Sem nome',
          contato: texto(m.contato) || undefined,
          papel: papeis.includes(m.papel as PapelMembro) ? (m.papel as PapelMembro) : tipo === 'canal' ? 'assinante' : 'membro',
          status: m.status === 'convidado' ? ('convidado' as const) : ('ativo' as const),
          criadoEm: numero(m.criadoEm, Date.now()),
        }));
      if (!membros.some((m) => m.papel === 'dono')) {
        membros = [
          { id: novoId(), nome: dono, papel: 'dono', status: 'ativo', criadoEm: Date.now() },
          ...membros,
        ];
      }
      const publicacoes: PublicacaoGrupo[] = (Array.isArray(g.publicacoes) ? g.publicacoes : [])
        .filter((p): p is Record<string, unknown> => Boolean(p) && typeof p === 'object')
        .map((p) => ({
          id: texto(p.id) || novoId(),
          tipo: (['mensagem', 'video', 'podcast', 'live'].includes(texto(p.tipo))
            ? texto(p.tipo)
            : 'mensagem') as TipoPublicacao,
          titulo: texto(p.titulo) || undefined,
          descricao: texto(p.descricao) || undefined,
          url: texto(p.url) || undefined,
          texto: texto(p.texto) || texto(p.titulo),
          autor: texto(p.autor, dono),
          criadoEm: numero(p.criadoEm, Date.now()),
        }));
      let live: LiveCanal | undefined;
      if (g.live && typeof g.live === 'object') {
        const l = g.live as Record<string, unknown>;
        const reacoesBrutas =
          l.reacoes && typeof l.reacoes === 'object' ? (l.reacoes as Record<string, unknown>) : {};
        live = {
          id: texto(l.id) || novoId(),
          titulo: texto(l.titulo, `Live no canal ${texto(g.nome, 'ParaLelo')}`),
          descricao: texto(l.descricao),
          ativa: l.ativa === true,
          iniciadaEm: numero(l.iniciadaEm, Date.now()),
          encerradaEm: typeof l.encerradaEm === 'number' ? l.encerradaEm : undefined,
          salva: typeof l.salva === 'boolean' ? l.salva : undefined,
          presentes: (Array.isArray(l.presentes) ? l.presentes : [])
            .filter((p): p is Record<string, unknown> => Boolean(p) && typeof p === 'object')
            .map((p) => ({ nome: texto(p.nome, 'Sem nome'), entrouEm: numero(p.entrouEm, Date.now()) })),
          chat: (Array.isArray(l.chat) ? l.chat : [])
            .filter((m): m is Record<string, unknown> => Boolean(m) && typeof m === 'object')
            .map((m) => ({
              id: texto(m.id) || novoId(),
              autor: texto(m.autor, 'Sem nome'),
              texto: texto(m.texto),
              criadoEm: numero(m.criadoEm, Date.now()),
            })),
          reacoes: {
            Amei: numero(reacoesBrutas.Amei),
            Curti: numero(reacoesBrutas.Curti),
            'Boa ideia': numero(reacoesBrutas['Boa ideia']),
          },
        };
      }
      return {
        id: texto(g.id) || novoId(),
        tipo,
        nome: texto(g.nome, tipo === 'canal' ? 'Canal sem nome' : 'Comunidade sem nome'),
        descricao: texto(g.descricao),
        emoji: texto(g.emoji, tipo === 'canal' ? '📣' : '👥'),
        cor: (texto(g.cor, 'verde') || 'verde') as GrupoParaLelo['cor'],
        privacidade: g.privacidade === 'privada' ? ('privada' as const) : ('publica' as const),
        regras: texto(g.regras),
        dono,
        membros,
        publicacoes,
        ...(live ? { live } : {}),
        criadoEm: numero(g.criadoEm, Date.now()),
      };
    });
}

export function criarGrupo(
  grupos: GrupoParaLelo[],
  input: {
    tipo: TipoGrupo;
    nome: string;
    descricao: string;
    emoji?: string;
    cor?: GrupoParaLelo['cor'];
    privacidade?: PrivacidadeGrupo;
    regras?: string;
    dono: string;
  },
): GrupoParaLelo[] {
  const rotulo = input.tipo === 'canal' ? 'canal' : 'comunidade';
  if (!input.nome.trim()) throw new Error(`Escreva o nome d${input.tipo === 'canal' ? 'o' : 'a'} ${rotulo}.`);
  if (!input.descricao.trim()) throw new Error(`Escreva a descrição d${input.tipo === 'canal' ? 'o' : 'a'} ${rotulo}.`);
  if (!input.dono.trim()) throw new Error('Falta o nome do dono.');
  const duplicado = grupos.some(
    (g) => g.tipo === input.tipo && g.nome.trim().toLowerCase() === input.nome.trim().toLowerCase(),
  );
  if (duplicado) throw new Error(`Você já tem ${input.tipo === 'canal' ? 'um canal' : 'uma comunidade'} com esse nome.`);
  const dono: MembroGrupo = {
    id: novoId(),
    nome: input.dono.trim(),
    papel: 'dono',
    status: 'ativo',
    criadoEm: Date.now(),
  };
  const grupo: GrupoParaLelo = {
    id: novoId(),
    tipo: input.tipo,
    nome: input.nome.trim(),
    descricao: input.descricao.trim(),
    emoji: input.emoji?.trim() || (input.tipo === 'canal' ? '📣' : '👥'),
    cor: input.cor || 'verde',
    privacidade: input.privacidade || 'publica',
    regras: input.regras?.trim() || '',
    dono: input.dono.trim(),
    membros: [dono],
    publicacoes: [],
    criadoEm: Date.now(),
  };
  return [...grupos, grupo];
}

function acharGrupo(grupos: GrupoParaLelo[], grupoId: string): GrupoParaLelo {
  const grupo = grupos.find((g) => g.id === grupoId);
  if (!grupo) throw new Error('Comunidade ou canal não encontrado.');
  return grupo;
}

// Convidar para a comunidade/canal: entra como convidado, com papel.
// No canal, quem não é admin entra como assinante.
export function convidarMembroGrupo(
  grupos: GrupoParaLelo[],
  grupoId: string,
  input: { nome: string; contato?: string; papel?: PapelMembro },
): GrupoParaLelo[] {
  const grupo = acharGrupo(grupos, grupoId);
  if (!input.nome.trim()) throw new Error('Escreva o nome de quem você quer convidar.');
  const jaEsta = grupo.membros.some(
    (m) => m.nome.trim().toLowerCase() === input.nome.trim().toLowerCase(),
  );
  if (jaEsta) throw new Error('Essa pessoa já está na lista de membros ou convidados.');
  let papel: PapelMembro = input.papel || (grupo.tipo === 'canal' ? 'assinante' : 'membro');
  if (papel === 'dono') throw new Error('O dono já existe; convide como admin, membro ou assinante.');
  if (grupo.tipo === 'canal' && papel === 'membro') papel = 'assinante';
  if (grupo.tipo === 'comunidade' && papel === 'assinante') papel = 'membro';
  const membro: MembroGrupo = {
    id: novoId(),
    nome: input.nome.trim(),
    contato: input.contato?.trim() || undefined,
    papel,
    status: 'convidado',
    criadoEm: Date.now(),
  };
  return grupos.map((g) => (g.id === grupoId ? { ...g, membros: [...g.membros, membro] } : g));
}

// Convidado aceitou fora do app (ex.: respondeu no WhatsApp): vira ativo.
export function confirmarMembroGrupo(
  grupos: GrupoParaLelo[],
  grupoId: string,
  membroId: string,
): GrupoParaLelo[] {
  const grupo = acharGrupo(grupos, grupoId);
  if (!grupo.membros.some((m) => m.id === membroId)) throw new Error('Membro não encontrado.');
  return grupos.map((g) =>
    g.id === grupoId
      ? { ...g, membros: g.membros.map((m) => (m.id === membroId ? { ...m, status: 'ativo' as const } : m)) }
      : g,
  );
}

// Excluir da comunidade/canal: remove o membro (ou o convite). O dono
// nunca é removido — para acabar com o grupo, exclua o grupo.
export function removerMembroGrupo(
  grupos: GrupoParaLelo[],
  grupoId: string,
  membroId: string,
): GrupoParaLelo[] {
  const grupo = acharGrupo(grupos, grupoId);
  const membro = grupo.membros.find((m) => m.id === membroId);
  if (!membro) throw new Error('Membro não encontrado.');
  if (membro.papel === 'dono') throw new Error('O dono não pode ser excluído do próprio grupo.');
  return grupos.map((g) =>
    g.id === grupoId ? { ...g, membros: g.membros.filter((m) => m.id !== membroId) } : g,
  );
}

export function alterarPapelMembroGrupo(
  grupos: GrupoParaLelo[],
  grupoId: string,
  membroId: string,
  papel: PapelMembro,
): GrupoParaLelo[] {
  const grupo = acharGrupo(grupos, grupoId);
  const membro = grupo.membros.find((m) => m.id === membroId);
  if (!membro) throw new Error('Membro não encontrado.');
  if (membro.papel === 'dono' || papel === 'dono') {
    throw new Error('O papel de dono não muda por aqui.');
  }
  const papelFinal: PapelMembro =
    grupo.tipo === 'canal' && papel === 'membro'
      ? 'assinante'
      : grupo.tipo === 'comunidade' && papel === 'assinante'
        ? 'membro'
        : papel;
  return grupos.map((g) =>
    g.id === grupoId
      ? { ...g, membros: g.membros.map((m) => (m.id === membroId ? { ...m, papel: papelFinal } : m)) }
      : g,
  );
}

// Quem pode publicar: na comunidade, membro ativo; no canal, só
// dono/admin (transmissão). Convidado ainda não publica.
export function podePublicarNoGrupo(grupo: GrupoParaLelo, membro: MembroGrupo): boolean {
  if (membro.status !== 'ativo') return false;
  if (grupo.tipo === 'canal') return membro.papel === 'dono' || membro.papel === 'admin';
  return true;
}

export function publicarNoGrupo(
  grupos: GrupoParaLelo[],
  grupoId: string,
  input: {
    texto?: string;
    autor: string;
    tipo?: TipoPublicacao;
    titulo?: string;
    descricao?: string;
    url?: string;
    moderacao?: PublicacaoGrupo['moderacao'];
  },
): GrupoParaLelo[] {
  const grupo = acharGrupo(grupos, grupoId);
  const tipo: TipoPublicacao = input.tipo || 'mensagem';
  if (tipo === 'mensagem' && !input.texto?.trim()) throw new Error('Escreva a mensagem.');
  if (tipo !== 'mensagem') {
    if (!input.titulo?.trim()) {
      throw new Error(`Escreva o título do ${tipo === 'video' ? 'vídeo' : 'podcast'}.`);
    }
    if (!input.url?.trim()) {
      throw new Error(
        `Cole o link ou escolha o arquivo do ${tipo === 'video' ? 'vídeo' : 'podcast/áudio'}.`,
      );
    }
  }
  const autor = grupo.membros.find(
    (m) => m.nome.trim().toLowerCase() === input.autor.trim().toLowerCase(),
  );
  if (!autor || !podePublicarNoGrupo(grupo, autor)) {
    throw new Error(
      grupo.tipo === 'canal'
        ? 'No canal, só o dono e os admins transmitem.'
        : 'Só membro ativo publica na comunidade.',
    );
  }
  const publicacao = {
    id: novoId(),
    tipo,
    titulo: input.titulo?.trim() || undefined,
    descricao: input.descricao?.trim() || undefined,
    url: input.url?.trim() || undefined,
    texto: (input.texto || input.titulo || '').trim(),
    moderacao: input.moderacao,
    autor: autor.nome,
    criadoEm: Date.now(),
  };
  return grupos.map((g) =>
    g.id === grupoId ? { ...g, publicacoes: [publicacao, ...g.publicacoes] } : g,
  );
}

export function excluirGrupo(grupos: GrupoParaLelo[], grupoId: string): GrupoParaLelo[] {
  acharGrupo(grupos, grupoId);
  return grupos.filter((g) => g.id !== grupoId);
}

// ---------- Live dentro do Canal ----------
// Só no canal, iniciada pelo dono/admin. Chat, presença e reações
// ficam neste aparelho; o vídeo ao vivo é transmitido de verdade
// (WebRTC + sinalização Supabase Realtime, lib/live-transmissao.ts)
// usando o id desta live como código para assistir de outro aparelho.
export function iniciarLiveCanal(
  grupos: GrupoParaLelo[],
  grupoId: string,
  input: { titulo: string; descricao?: string; autor: string },
): GrupoParaLelo[] {
  grupos = normalizarGrupos(grupos);
  const grupo = acharGrupo(grupos, grupoId);
  if (grupo.tipo !== 'canal') throw new Error('Live é dentro do canal.');
  // Título vazio não trava: um toque abre a live com título padrão.
  const titulo = input.titulo.trim() || `Live no canal ${grupo.nome}`;
  const autor = grupo.membros.find(
    (m) => m.nome.trim().toLowerCase() === input.autor.trim().toLowerCase(),
  );
  if (!autor || !podePublicarNoGrupo(grupo, autor)) {
    throw new Error('Só o dono e os admins do canal iniciam a live.');
  }
  if (grupo.live?.ativa) throw new Error('Já tem uma live aberta neste canal. Encerre antes de começar outra.');
  const live = {
    id: novoId(),
    titulo,
    descricao: input.descricao?.trim() || '',
    ativa: true,
    iniciadaEm: Date.now(),
    presentes: [{ nome: autor.nome, entrouEm: Date.now() }],
    chat: [],
    reacoes: { Amei: 0, Curti: 0, 'Boa ideia': 0 },
  };
  return grupos.map((g) => (g.id === grupoId ? { ...g, live } : g));
}

function liveAtiva(grupo: GrupoParaLelo) {
  if (!grupo.live?.ativa) throw new Error('Não tem live aberta neste canal agora.');
  return grupo.live;
}

// Encerrar a live escolhendo: salvar a gravação no canal (vira
// publicação de live com título, descrição, chat e reações) ou
// descartar (apaga a live e o chat, sem deixar publicação).
export function encerrarLiveCanal(
  grupos: GrupoParaLelo[],
  grupoId: string,
  salvar = true,
): GrupoParaLelo[] {
  const grupo = acharGrupo(grupos, grupoId);
  const live = liveAtiva(grupo);
  return grupos.map((g) => {
    if (g.id !== grupoId || !g.live) return g;
    if (!salvar) {
      const { live: _descartada, ...semLive } = g;
      return semLive;
    }
    const gravacao = {
      id: novoId(),
      tipo: 'live' as const,
      titulo: live.titulo,
      descricao:
        `${live.descricao ? `${live.descricao} ` : ''}` +
        `Gravação da live salva no canal: ${live.chat.length} mensagem(ns) no chat, ` +
        `reações Amei ${live.reacoes.Amei}, Curti ${live.reacoes.Curti}, Boa ideia ${live.reacoes['Boa ideia']}.`,
      texto: live.titulo,
      autor: g.dono,
      criadoEm: Date.now(),
    };
    return {
      ...g,
      live: { ...g.live, ativa: false, encerradaEm: Date.now(), presentes: [], salva: true },
      publicacoes: [gravacao, ...g.publicacoes],
    };
  });
}

export function entrarLiveCanal(
  grupos: GrupoParaLelo[],
  grupoId: string,
  nome: string,
): GrupoParaLelo[] {
  const grupo = acharGrupo(grupos, grupoId);
  const live = liveAtiva(grupo);
  if (!nome.trim()) throw new Error('Escreva seu nome para entrar na live.');
  if (live.presentes.some((p) => p.nome.toLowerCase() === nome.trim().toLowerCase())) return grupos;
  return grupos.map((g) =>
    g.id === grupoId && g.live
      ? { ...g, live: { ...g.live, presentes: [...g.live.presentes, { nome: nome.trim(), entrouEm: Date.now() }] } }
      : g,
  );
}

export function sairLiveCanal(
  grupos: GrupoParaLelo[],
  grupoId: string,
  nome: string,
): GrupoParaLelo[] {
  const grupo = acharGrupo(grupos, grupoId);
  liveAtiva(grupo);
  return grupos.map((g) =>
    g.id === grupoId && g.live
      ? { ...g, live: { ...g.live, presentes: g.live.presentes.filter((p) => p.nome.toLowerCase() !== nome.trim().toLowerCase()) } }
      : g,
  );
}

export function enviarChatLive(
  grupos: GrupoParaLelo[],
  grupoId: string,
  input: { autor: string; texto: string },
): GrupoParaLelo[] {
  const grupo = acharGrupo(grupos, grupoId);
  liveAtiva(grupo);
  if (!input.autor.trim()) throw new Error('Escreva seu nome para falar no chat.');
  if (!input.texto.trim()) throw new Error('Escreva a mensagem do chat.');
  const mensagem = { id: novoId(), autor: input.autor.trim(), texto: input.texto.trim(), criadoEm: Date.now() };
  return grupos.map((g) =>
    g.id === grupoId && g.live
      ? { ...g, live: { ...g.live, chat: [...g.live.chat, mensagem] } }
      : g,
  );
}

export function reagirLiveCanal(
  grupos: GrupoParaLelo[],
  grupoId: string,
  reacao: Reacao,
): GrupoParaLelo[] {
  const grupo = acharGrupo(grupos, grupoId);
  liveAtiva(grupo);
  return grupos.map((g) =>
    g.id === grupoId && g.live
      ? { ...g, live: { ...g.live, reacoes: { ...g.live.reacoes, [reacao]: g.live.reacoes[reacao] + 1 } } }
      : g,
  );
}

// ---------- Convênios e Parceiros ----------
// Estrutura pronta para cadastrar depois: começa vazia, sem inventar
// convênio, desconto ou parceiro.
export function adicionarConvenioParceiro(
  lista: ConvenioParceiro[],
  input: {
    nome: string;
    tipo: 'convenio' | 'parceiro';
    categoria: string;
    beneficio: string;
    comoUsar: string;
    contato?: string;
    validade?: string;
  },
): ConvenioParceiro[] {
  if (!input.nome.trim()) throw new Error('Escreva o nome do convênio ou parceiro.');
  if (!input.categoria.trim()) throw new Error('Informe a categoria (ex.: Saúde, Farmácia, Mercado).');
  if (!input.beneficio.trim()) throw new Error('Escreva o benefício ou desconto combinado.');
  if (!input.comoUsar.trim()) throw new Error('Explique como usar o benefício.');
  const validade = input.validade?.trim() || undefined;
  if (validade && !/^\d{4}-\d{2}-\d{2}$/.test(validade)) {
    throw new Error('A validade precisa ser uma data válida.');
  }
  const duplicado = lista.some(
    (c) => c.nome.trim().toLowerCase() === input.nome.trim().toLowerCase() && c.tipo === input.tipo,
  );
  if (duplicado) throw new Error('Esse convênio ou parceiro já está cadastrado.');
  const item: ConvenioParceiro = {
    id: novoId(),
    nome: input.nome.trim(),
    tipo: input.tipo,
    categoria: input.categoria.trim(),
    beneficio: input.beneficio.trim(),
    comoUsar: input.comoUsar.trim(),
    contato: input.contato?.trim() || undefined,
    validade,
    criadoEm: Date.now(),
  };
  return [...lista, item];
}

export function removerConvenioParceiro(lista: ConvenioParceiro[], id: string): ConvenioParceiro[] {
  return lista.filter((c) => c.id !== id);
}

// Vencido = tem validade e ela já passou (comparação por data, sem hora).
export function convenioVencido(item: ConvenioParceiro, hojeIso: string): boolean {
  return Boolean(item.validade && item.validade < hojeIso);
}

// ---------- Filtro do feed ----------
// 'todos' = tudo. 'amigos' = só posts de quem está na lista de amigos
// (autor na lista). 'interesses' = só posts dos assuntos que a pessoa
// marcou como interesse (perfil.interesses). Sem autor, o post é do dono
// do perfil (não é "de amigo"). Com o interruptor do feed de amigos
// desligado, nenhum post de amigo aparece em nenhum filtro.
export function filtrarPosts(
  posts: Post[],
  filtro: FiltroFeed,
  amigos: Amigo[],
  interesses: string[],
  feedAmigosAtivo: boolean,
  opcoes: OpcoesFeedPublico = {},
): Post[] {
  const opcoesComAmigos: OpcoesFeedPublico = { ...opcoes, amigos: opcoes.amigos || amigos };
  let visiveis = ordenarFeedPublico(posts, opcoesComAmigos);
  if (!feedAmigosAtivo) {
    visiveis = visiveis.filter((p) => !postEhDeAmigo(p, opcoesComAmigos));
    if (filtro === 'amigos') return [];
  }
  if (filtro === 'amigos') return visiveis.filter((p) => postEhDeAmigo(p, opcoesComAmigos));
  if (filtro === 'interesses') {
    const lista = new Set(interesses);
    return visiveis.filter((p) => p.comunidade && lista.has(p.comunidade));
  }
  return visiveis;
}

// Marca/desmarca um assunto como interesse da pessoa (fica salvo no perfil).
export function alternarInteresse(interesses: string[], assunto: string): string[] {
  return interesses.includes(assunto)
    ? interesses.filter((i) => i !== assunto)
    : [...interesses, assunto];
}

// ---------- Amigos ----------
export function adicionarAmigo(
  amigos: Amigo[],
  input: { nome: string; lugar?: string },
): Amigo[] {
  if (!input.nome.trim()) throw new Error('Escreva o nome do amigo.');
  const amigo: Amigo = {
    id: novoId(),
    nome: input.nome.trim(),
    lugar: input.lugar?.trim() || undefined,
    criadoEm: Date.now(),
  };
  return [...amigos, amigo];
}

export function removerAmigo(amigos: Amigo[], id: string): Amigo[] {
  return amigos.filter((a) => a.id !== id);
}

// Troca o lugar (cidade/bairro) de um amigo; vazio limpa o lugar.
export function editarLugarAmigo(amigos: Amigo[], id: string, lugar: string): Amigo[] {
  return amigos.map((a) => (a.id === id ? { ...a, lugar: lugar.trim() || undefined } : a));
}

// Valida um encontro (data, hora e lugar obrigatórios).
export function validarEncontro(input: { data: string; hora: string; lugar: string }): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.data.trim())) return 'Escolha a data do encontro.';
  if (!/^\d{2}:\d{2}$/.test(input.hora.trim())) return 'Escolha a hora do encontro.';
  if (!input.lugar.trim()) return 'Escreva o lugar do encontro.';
  return null;
}

// Marca (ou troca) o encontro com um amigo.
export function agendarEncontroAmigo(
  amigos: Amigo[],
  id: string,
  encontro: Encontro,
): Amigo[] {
  const erro = validarEncontro(encontro);
  if (erro) throw new Error(erro);
  return amigos.map((a) =>
    a.id === id
      ? { ...a, encontro: { data: encontro.data.trim(), hora: encontro.hora.trim(), lugar: encontro.lugar.trim() } }
      : a,
  );
}

// Cancela o encontro com um amigo (a amizade continua). Antes não havia
// como desfazer um encontro confirmado sem desfazer a amizade.
export function cancelarEncontroAmigo(amigos: Amigo[], id: string): Amigo[] {
  const amigo = amigos.find((a) => a.id === id);
  if (!amigo) throw new Error('Amigo não encontrado.');
  if (!amigo.encontro) throw new Error('Esse amigo não tem encontro marcado.');
  return amigos.map((a) => (a.id === id ? { ...a, encontro: undefined } : a));
}

// ---------- Convites de amizade ----------
// Mensagem de convite do ParaLelo: sai pelo WhatsApp/compartilhar.
// O convite fica listado como "enviado / pendente".
export function mensagemConviteAmizade(remetente: string): string {
  return (
    `Olá! Sou ${remetente} e te convido para ser meu amigo no ParaLelo, ` +
    'a rede social acessível do Universo ParaLelo. Entra lá e aceita o meu convite!'
  );
}

export function enviarConviteAmizade(
  convites: ConviteAmizade[],
  input: { nome: string; contato?: string; encontro?: Encontro },
): ConviteAmizade[] {
  if (!input.nome.trim()) throw new Error('Escreva o nome de quem vai receber o convite.');
  if (input.encontro) {
    const erro = validarEncontro(input.encontro);
    if (erro) throw new Error(erro);
  }
  const convite: ConviteAmizade = {
    id: novoId(),
    nome: input.nome.trim(),
    contato: input.contato?.trim() || undefined,
    direcao: 'enviado',
    status: 'pendente',
    encontro: input.encontro
      ? { data: input.encontro.data.trim(), hora: input.encontro.hora.trim(), lugar: input.encontro.lugar.trim() }
      : undefined,
    criadoEm: Date.now(),
  };
  return [convite, ...convites];
}

// Um convite de verdade que chegou (via link ou pelo Supabase quando
// conectado). Começa vazio: nenhum convite inventado.
export function receberConviteAmizade(
  convites: ConviteAmizade[],
  input: { nome: string; contato?: string; encontro?: Encontro },
): ConviteAmizade[] {
  if (!input.nome.trim()) throw new Error('O convite precisa do nome de quem convidou.');
  const convite: ConviteAmizade = {
    id: novoId(),
    nome: input.nome.trim(),
    contato: input.contato?.trim() || undefined,
    direcao: 'recebido',
    status: 'pendente',
    encontro: input.encontro,
    criadoEm: Date.now(),
  };
  return [convite, ...convites];
}

// Aceitar: o convite vira aceito e a pessoa entra na lista de amigos.
// Se marcar um encontro na hora de aceitar, ele fica no cartão do amigo.
export function aceitarConviteAmizade(
  convites: ConviteAmizade[],
  amigos: Amigo[],
  id: string,
  encontro?: Encontro,
): { convites: ConviteAmizade[]; amigos: Amigo[] } {
  const convite = convites.find((c) => c.id === id);
  if (!convite) throw new Error('Convite não encontrado.');
  if (convite.direcao !== 'recebido') throw new Error('Só dá para aceitar um convite recebido.');
  if (convite.status !== 'pendente') throw new Error('Esse convite já foi respondido.');
  if (encontro) {
    const erro = validarEncontro(encontro);
    if (erro) throw new Error(erro);
  }
  const encontroFinal = encontro || convite.encontro;
  const novosConvites = convites.map((c) =>
    c.id === id
      ? {
          ...c,
          status: 'aceito' as const,
          encontro: encontroFinal
            ? { data: encontroFinal.data.trim(), hora: encontroFinal.hora.trim(), lugar: encontroFinal.lugar.trim() }
            : undefined,
        }
      : c,
  );
  const novosAmigos = adicionarAmigo(amigos, { nome: convite.nome });
  const amigoCriado = novosAmigos[novosAmigos.length - 1];
  const amigosFinais = encontroFinal
    ? agendarEncontroAmigo(novosAmigos, amigoCriado.id, encontroFinal)
    : novosAmigos;
  return { convites: novosConvites, amigos: amigosFinais };
}

export function recusarConviteAmizade(convites: ConviteAmizade[], id: string): ConviteAmizade[] {
  const convite = convites.find((c) => c.id === id);
  if (!convite) throw new Error('Convite não encontrado.');
  if (convite.direcao !== 'recebido') throw new Error('Só dá para recusar um convite recebido.');
  if (convite.status !== 'pendente') throw new Error('Esse convite já foi respondido.');
  return convites.map((c) => (c.id === id ? { ...c, status: 'recusado' as const } : c));
}

export function cancelarConviteEnviado(convites: ConviteAmizade[], id: string): ConviteAmizade[] {
  const convite = convites.find((c) => c.id === id);
  if (!convite) throw new Error('Convite não encontrado.');
  if (convite.direcao !== 'enviado' || convite.status !== 'pendente') {
    throw new Error('Só dá para cancelar um convite enviado que ainda está pendente.');
  }
  return convites.filter((c) => c.id !== id);
}

// ---------- Histórico de convites ----------
// Cada coisa que acontece com um convite entra no histórico, com data e
// hora: enviado, recebido, aceito, recusado e desfeito.
export function registrarEventoConvite(
  historico: EventoConvite[],
  input: { conviteId: string; nome: string; tipo: EventoConvite['tipo']; encontro?: Encontro },
): EventoConvite[] {
  const evento: EventoConvite = {
    id: novoId(),
    conviteId: input.conviteId,
    nome: input.nome,
    tipo: input.tipo,
    encontro: input.encontro,
    criadoEm: Date.now(),
  };
  return [evento, ...historico];
}

// ---------- Desfazer (pilha simples das ações de amizade) ----------
// Antes de cada ação de amizade, guarda o estado; Desfazer restaura o
// último estado guardado. Uma pilha: dá para desfazer várias ações, uma
// por vez, na ordem inversa.
export interface EstadoAmizade {
  amigos: Amigo[];
  convites: ConviteAmizade[];
}

export function empilharDesfazer(
  pilha: EstadoAmizade[],
  estado: EstadoAmizade,
): EstadoAmizade[] {
  return [...pilha, { amigos: estado.amigos, convites: estado.convites }];
}

export function desfazerUltimaAcao(
  pilha: EstadoAmizade[],
): { anterior: EstadoAmizade | null; pilha: EstadoAmizade[] } {
  if (pilha.length === 0) return { anterior: null, pilha };
  const anterior = pilha[pilha.length - 1];
  return { anterior, pilha: pilha.slice(0, -1) };
}

// ---------- Família ----------
export function adicionarFamiliar(
  familiares: Familiar[],
  input: { nome: string; parentesco: string; lugar?: string },
): Familiar[] {
  if (!input.nome.trim()) throw new Error('Escreva o nome do familiar.');
  if (!input.parentesco.trim()) throw new Error('Informe o parentesco (ex.: Mãe, Pai, Filha).');
  const familiar: Familiar = {
    id: novoId(),
    nome: input.nome.trim(),
    parentesco: input.parentesco.trim(),
    lugar: input.lugar?.trim() || undefined,
    criadoEm: Date.now(),
  };
  return [...familiares, familiar];
}

// Troca o lugar (cidade/bairro) de um familiar; vazio limpa o lugar.
export function editarLugarFamiliar(familiares: Familiar[], id: string, lugar: string): Familiar[] {
  return familiares.map((f) => (f.id === id ? { ...f, lugar: lugar.trim() || undefined } : f));
}

export function removerFamiliar(familiares: Familiar[], id: string): Familiar[] {
  return familiares.filter((f) => f.id !== id);
}

// Edita o parentesco/papel de um familiar depois de cadastrado
// (ex.: de "Outro(a)" para "Tia").
export function editarParentesco(
  familiares: Familiar[],
  id: string,
  parentesco: string,
): Familiar[] {
  if (!parentesco.trim()) throw new Error('Informe o parentesco (ex.: Mãe, Pai, Tia).');
  return familiares.map((f) => (f.id === id ? { ...f, parentesco: parentesco.trim() } : f));
}

// ---------- Médicos / Profissionais (ParaLelo Médicos) ----------
export function adicionarMedico(
  medicos: Medico[],
  input: { nome: string; especialidade: string; contato?: string },
): Medico[] {
  if (!input.nome.trim()) throw new Error('Escreva o nome do médico ou profissional.');
  if (!input.especialidade.trim()) {
    throw new Error('Informe a especialidade ou profissão (ex.: Cardiologista, Dentista).');
  }
  const medico: Medico = {
    id: novoId(),
    nome: input.nome.trim(),
    especialidade: input.especialidade.trim(),
    contato: input.contato?.trim() || undefined,
    criadoEm: Date.now(),
  };
  return [...medicos, medico];
}

export function removerMedico(medicos: Medico[], id: string): Medico[] {
  return medicos.filter((m) => m.id !== id);
}

// ---------- Saúde abaixo de Médicos: Farmácias, Terapias,
// Receituário e Dicas personalizadas ----------
// As quatro listas começam vazias e só guardam o que a própria pessoa
// escrever. Nada é inventado e nenhuma delas dá orientação médica:
// o Receituário guarda a receita que o médico já deu e as Dicas
// guardam a dica que um profissional já deu para aquela pessoa.
export type AreaSaude = 'farmacias' | 'terapias' | 'receituario' | 'dicas';

const ERROS_SAUDE: Record<AreaSaude, { titulo: string; detalhe: string }> = {
  farmacias: {
    titulo: 'Escreva o nome da farmácia.',
    detalhe: 'Informe o endereço ou o bairro da farmácia.',
  },
  terapias: {
    titulo: 'Escreva o nome da terapia ou do profissional.',
    detalhe: 'Informe o tipo de terapia (ex.: Fisioterapia, Psicologia).',
  },
  receituario: {
    titulo: 'Escreva o nome do remédio como está na receita.',
    detalhe: 'Informe como tomar, do jeito que o médico escreveu na receita (ex.: 1 comprimido de manhã).',
  },
  dicas: {
    titulo: 'Escreva a dica que você recebeu.',
    detalhe: 'Informe quem deu a dica (ex.: Dra. Carla, fisioterapeuta).',
  },
};

export function adicionarRegistroSaude(
  area: AreaSaude,
  lista: RegistroSaude[],
  input: { titulo: string; detalhe: string; contato?: string },
): RegistroSaude[] {
  if (!input.titulo.trim()) throw new Error(ERROS_SAUDE[area].titulo);
  if (!input.detalhe.trim()) throw new Error(ERROS_SAUDE[area].detalhe);
  const registro: RegistroSaude = {
    id: novoId(),
    titulo: input.titulo.trim(),
    detalhe: input.detalhe.trim(),
    contato: input.contato?.trim() || undefined,
    criadoEm: Date.now(),
  };
  return [...lista, registro];
}

export function removerRegistroSaude(lista: RegistroSaude[], id: string): RegistroSaude[] {
  return lista.filter((r) => r.id !== id);
}

// ---------- Mentor ----------
export function validarMentor(input: { nome: string; area: string }): string | null {
  if (!input.nome.trim()) return 'Escreva o nome do mentor.';
  if (!input.area.trim()) return 'Informe a área do mentor (ex.: Negócios, Estudos).';
  return null;
}

export function definirMentor(input: { nome: string; area: string }): Mentor {
  const erro = validarMentor(input);
  if (erro) throw new Error(erro);
  return { nome: input.nome.trim(), area: input.area.trim(), criadoEm: Date.now() };
}

export function adicionarOrientacaoMentor(
  orientacoes: OrientacaoMentor[],
  texto: string,
): OrientacaoMentor[] {
  if (!texto.trim()) throw new Error('Escreva a orientação do mentor.');
  const orientacao: OrientacaoMentor = { id: novoId(), texto: texto.trim(), criadoEm: Date.now() };
  return [orientacao, ...orientacoes];
}

export function removerOrientacaoMentor(
  orientacoes: OrientacaoMentor[],
  id: string,
): OrientacaoMentor[] {
  return orientacoes.filter((o) => o.id !== id);
}

// ---------- Privacidade e Segurança ----------
export function privacidadePadrao(): Privacidade {
  return {
    modoMestre: null,
    verPerfil: 'publico',
    verPosts: 'publico',
    verAmigos: 'amigos',
    verFamilia: 'familia',
    receberConvites: 'todos',
    mostrarLocalizacao: true,
  };
}

// Escolha mestra, de um toque: "Tudo público" ou "Tudo privado".
// Aplica na hora para o perfil inteiro e vale por cima dos itens;
// os itens continuam guardados para afinar depois.
export function aplicarModoMestre(
  privacidade: Privacidade,
  modo: 'tudo-publico' | 'tudo-privado',
): Privacidade {
  if (modo === 'tudo-publico') {
    return {
      ...privacidade,
      modoMestre: 'tudo-publico',
      verPerfil: 'publico',
      verPosts: 'publico',
      verAmigos: 'publico',
      verFamilia: 'publico',
      receberConvites: 'todos',
      mostrarLocalizacao: true,
    };
  }
  return {
    ...privacidade,
    modoMestre: 'tudo-privado',
    verPerfil: 'so-eu',
    verPosts: 'so-eu',
    verAmigos: 'so-eu',
    verFamilia: 'so-eu',
    receberConvites: 'ninguem',
    mostrarLocalizacao: false,
  };
}

// Visibilidade efetiva de um item, já considerando a escolha mestra.
export function visibilidadeEfetiva(
  privacidade: Privacidade,
  item: 'verPerfil' | 'verPosts' | 'verAmigos' | 'verFamilia',
): Visibilidade {
  if (privacidade.modoMestre === 'tudo-publico') return 'publico';
  if (privacidade.modoMestre === 'tudo-privado') return 'so-eu';
  return privacidade[item];
}

// Quem pode ver um item: 'eu' (o dono, sempre), 'amigo', 'familia' ou
// 'publico' (qualquer pessoa).
export function podeVer(
  privacidade: Privacidade,
  item: 'verPerfil' | 'verPosts' | 'verAmigos' | 'verFamilia',
  quem: 'eu' | 'amigo' | 'familia' | 'publico',
): boolean {
  if (quem === 'eu') return true;
  const efetiva = visibilidadeEfetiva(privacidade, item);
  if (efetiva === 'publico') return true;
  if (efetiva === 'so-eu') return false;
  if (quem === 'amigo') return efetiva === 'amigos';
  if (quem === 'familia') return efetiva === 'familia';
  return false;
}

export function podeReceberConviteDe(
  privacidade: Privacidade,
  deQuem: 'amigo' | 'publico',
): boolean {
  if (privacidade.modoMestre === 'tudo-privado') return false;
  if (privacidade.modoMestre === 'tudo-publico') return true;
  if (privacidade.receberConvites === 'ninguem') return false;
  if (privacidade.receberConvites === 'todos') return true;
  return deQuem === 'amigo';
}

export function mostrarLocalizacaoEfetiva(privacidade: Privacidade): boolean {
  if (privacidade.modoMestre === 'tudo-privado') return false;
  if (privacidade.modoMestre === 'tudo-publico') return true;
  return privacidade.mostrarLocalizacao;
}

// ---------- Moderação ----------
// Exclui um comentário de um post (usado pelo admin ao resolver denúncia).
export function excluirComentario(posts: Post[], postId: string, comentarioId: string): Post[] {
  return posts.map((p) =>
    p.id === postId ? { ...p, comentarios: p.comentarios.filter((c) => c.id !== comentarioId) } : p,
  );
}

// Detecta menção de perseguição num texto (post ou comentário): qualquer
// menção gera alerta para o admin. Puro e testável.
export function mencionaPerseguicao(texto: string): boolean {
  const t = texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
  return /(perseguicao|perseguindo|perseguir|me persegue|ta me perseguindo|esta me perseguindo|hater|me odeia|odio de mim)/.test(t);
}

export function criarDenuncia(
  denuncias: Denuncia[],
  input: { alvoTipo: AlvoDenuncia; alvoId: string; alvoTexto: string; motivo: MotivoDenuncia; detalhe?: string },
): Denuncia[] {
  if (!input.alvoTexto.trim()) throw new Error('Não consegui identificar o conteúdo denunciado.');
  if (!['odio', 'ofensa', 'spam', 'outro'].includes(input.motivo)) {
    throw new Error('Escolha o motivo da denúncia.');
  }
  // Denúncia duplicada (mesmo alvo, ainda pendente) não entra de novo
  // em silêncio: a pessoa é avisada que já está na fila.
  if (denuncias.some((d) => d.status === 'pendente' && d.alvoTipo === input.alvoTipo && d.alvoId === input.alvoId)) {
    throw new Error('Você já denunciou esse conteúdo — ele já está na fila de análise.');
  }
  const denuncia: Denuncia = {
    id: novoId(),
    alvoTipo: input.alvoTipo,
    alvoId: input.alvoId,
    alvoTexto: input.alvoTexto.trim().slice(0, 300),
    motivo: input.motivo,
    detalhe: input.detalhe?.trim() || undefined,
    status: 'pendente',
    criadoEm: Date.now(),
  };
  return [denuncia, ...denuncias];
}

// Resolve uma denúncia: manter o conteúdo, apagar o conteúdo ou
// bloquear o usuário. A exclusão do conteúdo em si é feita por quem
// chama (apagarConteudoDenunciado, no app).
export function resolverDenuncia(
  denuncias: Denuncia[],
  id: string,
  resolucao: 'manter' | 'apagar' | 'bloquear',
): Denuncia[] {
  const denuncia = denuncias.find((d) => d.id === id);
  if (!denuncia) throw new Error('Denúncia não encontrada.');
  if (denuncia.status !== 'pendente') throw new Error('Essa denúncia já foi resolvida.');
  const status =
    resolucao === 'manter'
      ? 'resolvida-manter'
      : resolucao === 'apagar'
        ? 'resolvida-apagar'
        : 'resolvida-bloquear';
  return denuncias.map((d) =>
    d.id === id ? { ...d, status, resolvidaEm: Date.now() } : d,
  );
}

export function criarAlertaAdmin(
  alertas: AlertaAdmin[],
  tipo: AlertaAdmin['tipo'],
  texto: string,
): AlertaAdmin[] {
  const alerta: AlertaAdmin = { id: novoId(), tipo, texto, lido: false, criadoEm: Date.now() };
  return [alerta, ...alertas];
}

export function marcarAlertasLidos(alertas: AlertaAdmin[]): AlertaAdmin[] {
  return alertas.map((a) => ({ ...a, lido: true }));
}

// Registro de acessos (atividade local): guarda os últimos 100.
export function registrarAcesso(
  acessos: RegistroAcesso[],
  usuario: string,
  acao: string,
): RegistroAcesso[] {
  const registro: RegistroAcesso = {
    id: novoId(),
    usuario: usuario.trim() || 'visitante',
    acao,
    criadoEm: Date.now(),
  };
  return [registro, ...acessos].slice(0, 100);
}

// Bloqueio reversível: bloquear esconde o usuário; desbloquear restaura.
export function bloquearUsuario(
  bloqueados: UsuarioBloqueado[],
  usuario: string,
  motivo: string,
): UsuarioBloqueado[] {
  const nome = usuario.trim();
  if (!nome) throw new Error('Informe quem bloquear.');
  if (bloqueados.some((b) => b.usuario.toLowerCase() === nome.toLowerCase())) {
    throw new Error('Esse usuário já está bloqueado.');
  }
  return [
    { usuario: nome, motivo: motivo.trim() || 'Bloqueado pelo admin', criadoEm: Date.now() },
    ...bloqueados,
  ];
}

export function desbloquearUsuario(bloqueados: UsuarioBloqueado[], usuario: string): UsuarioBloqueado[] {
  return bloqueados.filter((b) => b.usuario.toLowerCase() !== usuario.trim().toLowerCase());
}

export function estaBloqueado(bloqueados: UsuarioBloqueado[], usuario: string): boolean {
  return bloqueados.some((b) => b.usuario.toLowerCase() === usuario.trim().toLowerCase());
}

// ---------- Números da rede (só dados reais) ----------
// Quadro de números do Admin: usuários on/off, acessos por dia, posts
// por usuário e total de posts. Tudo calculado dos registros locais
// (acessos e posts) — nunca inventado. Enquanto a rede for só um
// usuário, mostra os números reais dele (1 usuário, etc.).
export interface NumerosRede {
  usuariosTotal: number;
  usuariosOnline: number;
  usuariosOffline: number;
  acessosHoje: number;
  acessosPorDia: { dia: string; total: number }[];
  postsPorUsuario: { usuario: string; total: number }[];
  totalPosts: number;
}

// Marco de usuários comemorado: cada 100 usuários (100, 200, 300...).
export interface MarcoUsuarios {
  marco: number;
  criadoEm: number;
}

export const TEXTO_MARCO_USUARIOS = (marco: number): string =>
  `Parabéns! Evoluindo — mais ${marco} usuários!`;

// Marcas de 100 atingidas e ainda não comemoradas. Cada marca dispara
// só uma vez: as já comemoradas ficam guardadas e não repetem.
export function novosMarcos(totalUsuarios: number, marcos: MarcoUsuarios[]): number[] {
  const comemorados = new Set(marcos.map((m) => m.marco));
  const novos: number[] = [];
  for (let m = 100; m <= totalUsuarios; m += 100) {
    if (!comemorados.has(m)) novos.push(m);
  }
  return novos;
}

export interface TotaisRede {
  usuarios: number;
  posts: number;
  comentarios: number;
  acessos: number;
  amigos: number;
  familiares: number;
  comunidades: number;
  denuncias: number;
}

function diaLocal(ts: number): string {
  return new Date(ts).toLocaleDateString('pt-BR');
}

export function calcularNumerosRede(input: {
  acessos: RegistroAcesso[];
  posts: Post[];
  autorPosts: string;
  agora?: number;
}): NumerosRede {
  const agora = input.agora ?? Date.now();
  // Usuários conhecidos = quem aparece no registro de acessos.
  const usuarios = [...new Set(input.acessos.map((a) => a.usuario))];
  // Online agora = acessou nos últimos 15 minutos.
  const limiteOnline = agora - 15 * 60 * 1000;
  const online = new Set(
    input.acessos.filter((a) => a.criadoEm >= limiteOnline).map((a) => a.usuario),
  );
  const hoje = diaLocal(agora);
  const acessosHoje = input.acessos.filter((a) => diaLocal(a.criadoEm) === hoje).length;
  const porDia = new Map<string, number>();
  for (const a of input.acessos) {
    const dia = diaLocal(a.criadoEm);
    porDia.set(dia, (porDia.get(dia) || 0) + 1);
  }
  const acessosPorDia = [...porDia.entries()]
    .map(([dia, total]) => ({ dia, total }))
    .sort((a, b) => {
      const [da, ma, aa] = a.dia.split('/').map(Number);
      const [db, mb, ab] = b.dia.split('/').map(Number);
      return new Date(ab, mb - 1, db).getTime() - new Date(aa, ma - 1, da).getTime();
    })
    .slice(0, 7);
  return {
    usuariosTotal: usuarios.length,
    usuariosOnline: online.size,
    usuariosOffline: Math.max(0, usuarios.length - online.size),
    acessosHoje,
    acessosPorDia,
    postsPorUsuario:
      input.posts.length > 0 ? [{ usuario: input.autorPosts, total: input.posts.length }] : [],
    totalPosts: input.posts.length,
  };
}

export function calcularTotaisRede(input: {
  usuarios: string[];
  posts: Post[];
  acessos: RegistroAcesso[];
  amigos: Amigo[];
  familiares: Familiar[];
  comunidades: number;
  denuncias: Denuncia[];
}): TotaisRede {
  return {
    usuarios: input.usuarios.length,
    posts: input.posts.length,
    comentarios: input.posts.reduce((n, p) => n + p.comentarios.length, 0),
    acessos: input.acessos.length,
    amigos: input.amigos.length,
    familiares: input.familiares.length,
    comunidades: input.comunidades,
    denuncias: input.denuncias.length,
  };
}

// ---------- Meeting (Encontros) ----------
// Um encontro marcado: com quem, quando, onde, de onde veio e se já
// está confirmado. A lista é derivada da MESMA base que a aba Amigos
// usa (amigos + convites) — nada é duplicado, nada é inventado.
export interface EncontroMarcado {
  id: string; // 'amigo-<id>' ou 'convite-<id>'
  comQuem: string;
  encontro: Encontro;
  origem: 'amigo' | 'convite-enviado' | 'convite-recebido';
  confirmado: boolean;
  amigoId?: string; // quando a origem é 'amigo' — para cancelar o encontro
  conviteId?: string; // quando a origem é um convite — para aceitar e confirmar
}

export function listarEncontros(amigos: Amigo[], convites: ConviteAmizade[]): EncontroMarcado[] {
  const lista: EncontroMarcado[] = [];
  for (const a of amigos) {
    if (a.encontro) {
      lista.push({ id: `amigo-${a.id}`, comQuem: a.nome, encontro: a.encontro, origem: 'amigo', confirmado: true, amigoId: a.id });
    }
  }
  for (const c of convites) {
    if (!c.encontro) continue;
    // Convite aceito: o encontro já está no cartão do amigo — não listar
    // de novo para não duplicar. Recusado: não é um encontro marcado.
    if (c.status !== 'pendente') continue;
    lista.push({
      id: `convite-${c.id}`,
      comQuem: c.nome,
      encontro: c.encontro,
      origem: c.direcao === 'enviado' ? 'convite-enviado' : 'convite-recebido',
      confirmado: false,
      conviteId: c.id,
    });
  }
  // Do mais próximo para o mais distante (data + hora).
  lista.sort((x, y) =>
    `${x.encontro.data} ${x.encontro.hora}`.localeCompare(`${y.encontro.data} ${y.encontro.hora}`),
  );
  return lista;
}

// ---------- Minha acessibilidade (comprovante) ----------
export function descricaoAcessibilidadePadrao(): DescricaoAcessibilidade {
  return {
    dificuldade: '',
    desdeQuando: '',
    nasceuCom: '',
    quemAjuda: '',
    quemAcompanha: '',
    precisaLocomocao: '',
    detalhesLocomocao: '',
  };
}

// A dificuldade é o campo principal: sem ela, não há descrição para salvar.
export function validarDescricaoAcessibilidade(d: DescricaoAcessibilidade): string | null {
  if (!d.dificuldade.trim()) return 'Escreva a sua dificuldade ou necessidade.';
  if (d.dificuldade.trim().length > 1000) return 'A descrição pode ter no máximo 1000 caracteres.';
  return null;
}

// Tem alguma coisa preenchida?
export function descricaoPreenchida(d: DescricaoAcessibilidade): boolean {
  return (
    Boolean(d.dificuldade.trim()) ||
    Boolean(d.desdeQuando.trim()) ||
    Boolean(d.nasceuCom) ||
    Boolean(d.quemAjuda.trim()) ||
    Boolean(d.quemAcompanha.trim()) ||
    Boolean(d.precisaLocomocao) ||
    Boolean(d.detalhesLocomocao.trim())
  );
}

function simNao(valor: 'sim' | 'nao' | ''): string {
  if (valor === 'sim') return 'Sim';
  if (valor === 'nao') return 'Não';
  return '';
}

// Texto simples da descrição, em linguagem simples, só com os campos
// preenchidos — é o que sai no compartilhamento e nas exportações.
export function textoDescricaoAcessibilidade(d: DescricaoAcessibilidade, nome: string): string {
  const linhas: string[] = [`Minha acessibilidade — ${nome.trim() || 'ParaLelo'}`];
  if (d.dificuldade.trim()) linhas.push(`Dificuldade / necessidade: ${d.dificuldade.trim()}`);
  if (d.desdeQuando.trim()) linhas.push(`Desde quando: ${d.desdeQuando.trim()}`);
  if (simNao(d.nasceuCom)) linhas.push(`Nasceu com isso: ${simNao(d.nasceuCom)}`);
  if (d.quemAjuda.trim()) linhas.push(`Quem me ajuda: ${d.quemAjuda.trim()}`);
  if (d.quemAcompanha.trim()) linhas.push(`Quem me leva / acompanha: ${d.quemAcompanha.trim()}`);
  if (simNao(d.precisaLocomocao)) {
    linhas.push(`Precisa de locomoção / transporte: ${simNao(d.precisaLocomocao)}`);
  }
  if (d.detalhesLocomocao.trim()) linhas.push(`Detalhes da locomoção: ${d.detalhesLocomocao.trim()}`);
  linhas.push('— Descrição feita no Universo ParaLelo.');
  return linhas.join('\n');
}

// CSV (abre no Excel) — uma linha por campo, com BOM para acentos.
export function csvDescricaoAcessibilidade(d: DescricaoAcessibilidade, nome: string): string {
  const linhas: [string, string][] = [['Campo', 'Descrição']];
  linhas.push(['Nome', nome.trim() || 'ParaLelo']);
  if (d.dificuldade.trim()) linhas.push(['Dificuldade / necessidade', d.dificuldade.trim()]);
  if (d.desdeQuando.trim()) linhas.push(['Desde quando', d.desdeQuando.trim()]);
  if (simNao(d.nasceuCom)) linhas.push(['Nasceu com isso', simNao(d.nasceuCom)]);
  if (d.quemAjuda.trim()) linhas.push(['Quem me ajuda', d.quemAjuda.trim()]);
  if (d.quemAcompanha.trim()) linhas.push(['Quem me leva / acompanha', d.quemAcompanha.trim()]);
  if (simNao(d.precisaLocomocao)) linhas.push(['Precisa de locomoção / transporte', simNao(d.precisaLocomocao)]);
  if (d.detalhesLocomocao.trim()) linhas.push(['Detalhes da locomoção', d.detalhesLocomocao.trim()]);
  const escapar = (v: string) => `"${v.replace(/"/g, '""')}"`;
  return '﻿' + linhas.map(([a, b]) => `${escapar(a)};${escapar(b)}`).join('\r\n');
}

// Documento do Word (.doc): HTML que o Word abre como documento.
export function docDescricaoAcessibilidade(d: DescricaoAcessibilidade, nome: string): string {
  const escaparHtml = (v: string) =>
    v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>');
  const linhas: [string, string][] = [];
  if (d.dificuldade.trim()) linhas.push(['Dificuldade / necessidade', d.dificuldade.trim()]);
  if (d.desdeQuando.trim()) linhas.push(['Desde quando', d.desdeQuando.trim()]);
  if (simNao(d.nasceuCom)) linhas.push(['Nasceu com isso', simNao(d.nasceuCom)]);
  if (d.quemAjuda.trim()) linhas.push(['Quem me ajuda', d.quemAjuda.trim()]);
  if (d.quemAcompanha.trim()) linhas.push(['Quem me leva / acompanha', d.quemAcompanha.trim()]);
  if (simNao(d.precisaLocomocao)) linhas.push(['Precisa de locomoção / transporte', simNao(d.precisaLocomocao)]);
  if (d.detalhesLocomocao.trim()) linhas.push(['Detalhes da locomoção', d.detalhesLocomocao.trim()]);
  const corpo = linhas
    .map(([campo, valor]) => `<p><b>${escaparHtml(campo)}:</b> ${escaparHtml(valor)}</p>`)
    .join('\n');
  return (
    `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>Minha acessibilidade</title></head><body>` +
    `<h1>Minha acessibilidade — ${escaparHtml(nome.trim() || 'ParaLelo')}</h1>\n${corpo}\n<p>Descrição feita no Universo ParaLelo.</p></body></html>`
  );
}

// A descrição segue a visibilidade do perfil (público / amigos /
// família / só eu) — quem pode ver o perfil pode ver a descrição.
export function descricaoVisivelPara(
  privacidade: Privacidade,
  quem: 'eu' | 'amigo' | 'familia' | 'publico',
): boolean {
  return podeVer(privacidade, 'verPerfil', quem);
}

// ---------- Laudo médico ----------
// Tamanho máximo do arquivo do laudo guardado local (data URL).
export const TAMANHO_MAX_LAUDO_BYTES = 4_000_000;

// Só PDF ou imagem. O arquivo fica só no navegador (nunca vai ao Supabase).
export function validarLaudo(input: { nome: string; tipo: string; tamanhoBytes: number }): string | null {
  if (!input.nome.trim()) return 'Escolha o arquivo do laudo.';
  const ehPdf = input.tipo === 'application/pdf';
  const ehImagem = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(input.tipo);
  if (!ehPdf && !ehImagem) return 'O laudo precisa ser um PDF ou uma imagem (foto do laudo).';
  if (input.tamanhoBytes > TAMANHO_MAX_LAUDO_BYTES) {
    return 'Arquivo do laudo muito grande para guardar no aparelho. Use um arquivo menor e tente de novo.';
  }
  return null;
}

// Anexa (ou troca) o laudo: sempre volta para a fila, como pendente.
export function anexarLaudo(
  laudoAtual: Laudo | null,
  input: { nomeArquivo: string; tipo: string; dados: string },
): Laudo {
  const erro = validarLaudo({ nome: input.nomeArquivo, tipo: input.tipo, tamanhoBytes: input.dados.length }) || (assinaturaMidiaValida(input.dados, 'laudo') ? null : 'Esse arquivo não é um laudo válido (PDF ou imagem de verdade).');
  if (erro) throw new Error(erro);
  void laudoAtual;
  return {
    id: novoId(),
    nomeArquivo: input.nomeArquivo.trim(),
    tipo: input.tipo,
    dados: input.dados,
    status: 'pendente',
    criadoEm: Date.now(),
  };
}

// O admin aprova ou rejeita o laudo da fila de validação.
export function resolverLaudo(laudo: Laudo, decisao: 'aprovar' | 'rejeitar'): Laudo {
  if (laudo.status !== 'pendente') throw new Error('Esse laudo já foi resolvido.');
  return { ...laudo, status: decisao === 'aprovar' ? 'aprovado' : 'rejeitado', resolvidoEm: Date.now() };
}

// Selo Verificado: só aparece quando o laudo atual está aprovado.
export function temLaudoAprovado(laudo: Laudo | null): boolean {
  return laudo?.status === 'aprovado';
}

// O arquivo do laudo só pode ser visto pela própria pessoa e pelo admin.
// Nunca é público, nunca vai para amigos, família ou para o feed.
export function podeVerLaudo(quem: 'eu' | 'admin' | 'amigo' | 'familia' | 'publico'): boolean {
  return quem === 'eu' || quem === 'admin';
}

// ---------- Convites por link (só com convite dá para criar conta) ----------
// Cada link novo dura exatamente 12 horas a partir da criação
// (decisão do Leandro, 2026-12-30). Convite antigo mantém o
// expiraEm já assinado/gravado: nada é alterado retroativamente.
export const DURACAO_CONVITE_MS = 12 * 60 * 60 * 1000;

// Token AUTOCONTIDO (2026-12-07): o link carrega quem convidou e até
// quando vale, codificado na própria URL — por isso o convidado consegue
// se cadastrar em OUTRO aparelho, sem a lista local de quem convidou.
// Formato: cv1.<base64url do JSON {v, n, u, e, a}> — v: versão; n: nome
// de quem convida; u: @usuário; e: expiraEm (ms); a: apresentação.
// HONESTIDADE: o token cv1 NÃO tem assinatura — não há segredo de
// servidor no código do cliente. Qualquer um pode montar um token com
// outro nome e outra data. Ele é um convite, não uma prova de identidade.
// O token ASSINADO é o cv2 (lib/convite-servidor.ts + rotas
// /api/convite-*): carga + HMAC-SHA256 com CONVITE_SECRET, emitido só
// pelo ParaLelo. Links antigos (cv_ + aleatório) continuam valendo SÓ
// na lista local de quem criou; links novos já nascem assinados quando
// o ParaLelo está disponível, e caem para cv1 quando não está.
function paraB64url(texto: string): string {
  const bytes = new TextEncoder().encode(texto);
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  const b64 = typeof Buffer !== 'undefined' ? Buffer.from(bin, 'binary').toString('base64') : btoa(bin);
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function deB64url(token: string): string | null {
  try {
    const b64 = token.replace(/-/g, '+').replace(/_/g, '/');
    const resto = b64.length % 4;
    const comPad = resto === 0 ? b64 : b64 + '='.repeat(4 - resto);
    const bin = typeof Buffer !== 'undefined' ? Buffer.from(comPad, 'base64').toString('binary') : atob(comPad);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

export interface DadosTokenConvite {
  convidadorNome: string;
  convidadorUsuario: string;
  criadoEm?: number;
  expiraEm: number;
  apresentacao: string;
}

export function gerarTokenConvite(input: {
  convidadorNome: string;
  convidadorUsuario: string;
  criadoEm?: number;
  expiraEm: number;
  apresentacao: string;
}): string {
  const carga = JSON.stringify({
    v: 1,
    n: input.convidadorNome.trim(),
    u: input.convidadorUsuario.trim(),
    c: input.criadoEm,
    e: input.expiraEm,
    a: input.apresentacao.trim(),
  });
  return `cv1.${paraB64url(carga)}`;
}

// Decodifica o token autocontido — null quando não é um token válido
// (formato errado, JSON quebrado ou campos fora do esperado).
export function decodificarTokenConvite(token: string | null | undefined): DadosTokenConvite | null {
  if (!token || !token.startsWith('cv1.')) return null;
  const texto = deB64url(token.slice(4));
  if (!texto) return null;
  let dados: unknown;
  try {
    dados = JSON.parse(texto);
  } catch {
    return null;
  }
  if (!dados || typeof dados !== 'object') return null;
  const d = dados as Record<string, unknown>;
  if (d.v !== 1) return null;
  if (typeof d.n !== 'string' || !d.n.trim()) return null;
  if (typeof d.u !== 'string') return null;
  if (typeof d.e !== 'number' || !Number.isFinite(d.e) || d.e <= 0) return null;
  if (d.c !== undefined && (typeof d.c !== 'number' || !Number.isFinite(d.c) || d.c <= 0 || d.c > d.e)) return null;
  if (d.a !== undefined && typeof d.a !== 'string') return null;
  return {
    convidadorNome: d.n.trim(),
    convidadorUsuario: d.u.trim(),
    criadoEm: typeof d.c === 'number' ? d.c : undefined,
    expiraEm: d.e,
    apresentacao: typeof d.a === 'string' ? d.a : '',
  };
}

// URL base do app (o link do convite). Em produção é o endereço do Render.
export const URL_APP_PARALELO = 'https://paralelo1.onrender.com';

export function urlConvite(token: string, origem: string = URL_APP_PARALELO): string {
  return `${origem.replace(/\/$/, '')}/?convite=${encodeURIComponent(token)}`;
}

export function criarConviteLink(
  convites: ConviteLink[],
  input: { apresentacao: string; convidadorNome: string; convidadorUsuario: string; convidadorFoto?: string },
  agora: number = Date.now(),
): ConviteLink[] {
  const apresentacao = input.apresentacao.trim();
  if (apresentacao.length < 3) throw new Error('Escreva uma apresentação curta para o convite (mínimo 3 caracteres).');
  if (apresentacao.length > 200) throw new Error('A apresentação pode ter no máximo 200 caracteres.');
  if (!input.convidadorNome.trim()) throw new Error('Não consegui identificar quem está convidando.');
  const convite: ConviteLink = {
    id: novoId(),
    token: gerarTokenConvite({
      convidadorNome: input.convidadorNome,
      convidadorUsuario: input.convidadorUsuario,
      criadoEm: agora,
      expiraEm: agora + DURACAO_CONVITE_MS,
      apresentacao,
    }),
    apresentacao,
    convidadorNome: input.convidadorNome.trim(),
    convidadorUsuario: input.convidadorUsuario.trim(),
    convidadorFoto: input.convidadorFoto || undefined,
    criadoEm: agora,
    expiraEm: agora + DURACAO_CONVITE_MS,
    revogado: false,
    usos: 0,
  };
  return [convite, ...convites];
}

export type EstadoConvite = 'valido' | 'expirado' | 'revogado' | 'recusado' | 'inexistente' | 'verificando' | 'nao-validado';

// Convite reconstruído a partir do token autocontido (aparelho do
// convidado, sem a lista local). O id é derivado do token e é estável
// para o mesmo link. Revogado não existe aqui: sem servidor, um link
// compartilhado não pode ser revogado à distância — revogar só vale
// na lista local de quem criou (links antigos).
export function conviteAutocontido(
  token: string | null | undefined,
  agora: number = Date.now(),
): ConviteLink | null {
  const dados = decodificarTokenConvite(token);
  if (!dados) return null;
  if (agora >= dados.expiraEm) return null;
  return {
    id: `remoto-${(token as string).slice(4, 28)}`,
    token: token as string,
    apresentacao: dados.apresentacao,
    convidadorNome: dados.convidadorNome,
    convidadorUsuario: dados.convidadorUsuario,
    convidadorFoto: undefined,
    criadoEm: dados.criadoEm ?? dados.expiraEm - DURACAO_CONVITE_MS,
    expiraEm: dados.expiraEm,
    revogado: false,
    usos: 0,
  };
}

// Estado de um link: válido, expirado (passou da validade real), revogado ou inexistente.
// Primeiro a lista local (links antigos); depois o token autocontido,
// que vale em qualquer aparelho só com o que a URL traz.
export function estadoConviteLink(
  convites: ConviteLink[],
  token: string | null | undefined,
  agora: number = Date.now(),
): EstadoConvite {
  if (!token) return 'inexistente';
  const convite = convites.find((c) => c.token === token);
  if (convite) {
    if (convite.usos > 0) return 'valido';
    if (convite.recusado) return 'recusado';
    if (convite.revogado) return 'revogado';
    if (agora >= convite.expiraEm) return 'expirado';
    // Link antigo sem assinatura (cv1) não vale mais, nem na lista
    // local de quem criou: qualquer um forja um igual (2026-12-29).
    if (!convite.assinado || !token.startsWith('cv2.')) return 'inexistente';
    return 'valido';
  }
  // Fora da lista local, token sem assinatura nunca é válido aqui;
  // cv2 de outro aparelho só vale com o veredicto do ParaLelo.
  const dados = decodificarTokenConvite(token);
  if (dados && agora >= dados.expiraEm) return 'expirado';
  return 'inexistente';
}

// O convite válido, ou null quando não serve para cadastro.
export function validarConviteLink(
  convites: ConviteLink[],
  token: string | null | undefined,
  agora: number = Date.now(),
): ConviteLink | null {
  if (estadoConviteLink(convites, token, agora) !== 'valido') return null;
  return convites.find((c) => c.token === token) || null;
}

// Criar conta nova só com um link válido. Sem link, expirado ou
// revogado, o cadastro é recusado (o Admin não passa por aqui).
export function podeCriarConta(
  convites: ConviteLink[],
  token: string | null | undefined,
  agora: number = Date.now(),
): boolean {
  return validarConviteLink(convites, token, agora) !== null;
}

// Revoga um link: ele para de valer na hora (mesmo dentro da validade).
export function revogarConviteLink(convites: ConviteLink[], id: string): ConviteLink[] {
  const convite = convites.find((c) => c.id === id);
  if (!convite) throw new Error('Convite não encontrado.');
  return convites.map((c) => (c.id === id ? { ...c, revogado: true } : c));
}

// Registra um link ASSINADO emitido pelo ParaLelo (cv2): o token e a
// validade vêm da rota /api/convite-criar. A apresentação segue as
// mesmas regras do link local (3 a 200 caracteres).
export function registrarConviteLinkAssinado(
  convites: ConviteLink[],
  input: {
    token: string;
    criadoEm?: number;
    expiraEm: number;
    apresentacao: string;
    convidadorNome: string;
    convidadorUsuario: string;
    convidadorFoto?: string;
  },
  agora: number = Date.now(),
): ConviteLink[] {
  const apresentacao = input.apresentacao.trim();
  if (apresentacao.length < 3) throw new Error('Escreva uma apresentação curta para o convite (mínimo 3 caracteres).');
  if (apresentacao.length > 200) throw new Error('A apresentação pode ter no máximo 200 caracteres.');
  if (!input.convidadorNome.trim()) throw new Error('Não consegui identificar quem está convidando.');
  if (!input.token.startsWith('cv2.')) throw new Error('O link assinado veio num formato inválido.');
  if (input.expiraEm <= agora) throw new Error('O link assinado já veio expirado.');
  if (input.criadoEm !== undefined && (!Number.isFinite(input.criadoEm) || input.criadoEm <= 0 || input.criadoEm > input.expiraEm)) {
    throw new Error('O link assinado veio com criação inválida.');
  }
  const convite: ConviteLink = {
    id: novoId(),
    token: input.token,
    apresentacao,
    convidadorNome: input.convidadorNome.trim(),
    convidadorUsuario: input.convidadorUsuario.trim(),
    convidadorFoto: input.convidadorFoto || undefined,
    criadoEm: input.criadoEm ?? agora,
    expiraEm: input.expiraEm,
    revogado: false,
    usos: 0,
    assinado: true,
  };
  return [convite, ...convites];
}

// Aceites vindos do ParaLelo (tabela aceites_convite): sobe os usos de
// cada link e acrescenta os carimbos que faltam — é isto que faz o
// carimbo chegar ao passaporte de quem convidou. Um aceite por
// (link, convidado): repetir a sincronização não duplica carimbo nem
// uso. Aceites de links que não estão nesta lista são ignorados.
export function aplicarAceitesServidor(
  convites: ConviteLink[],
  carimbos: Carimbo[],
  aceites: { tokenHash: string; convidadoNome: string; convidadoUsuario: string; criadoEm: number }[],
  agora: number = Date.now(),
): { convites: ConviteLink[]; carimbos: Carimbo[]; novosCarimbos: number } {
  let novosConvites = convites;
  let novosCarimbos = [...carimbos];
  let novos = 0;
  const porHash = new Map<string, { tokenHash: string; convidadoNome: string; convidadoUsuario: string; criadoEm: number }[]>();
  for (const a of aceites) {
    const lista = porHash.get(a.tokenHash) || [];
    lista.push(a);
    porHash.set(a.tokenHash, lista);
  }
  for (const convite of convites) {
    if (!convite.tokenHash) continue;
    const doLink = porHash.get(convite.tokenHash);
    if (!doLink || doLink.length === 0) continue;
    const vistos = new Set<string>();
    for (const a of doLink) vistos.add(a.convidadoNome.trim().toLowerCase());
    if (doLink.length > convite.usos) {
      novosConvites = novosConvites.map((c) => (c.id === convite.id ? { ...c, usos: doLink.length } : c));
    }
    for (const a of doLink) {
      const nome = a.convidadoNome.trim();
      if (!nome) continue;
      const jaCarimbado = novosCarimbos.some(
        (c) => c.conviteId === convite.id && c.convidadoNome.toLowerCase() === nome.toLowerCase(),
      );
      if (jaCarimbado) continue;
      novosCarimbos.push({
        id: novoId(),
        conviteId: convite.id,
        convidadoNome: nome,
        criadoEm: a.criadoEm || agora,
      });
      novos += 1;
    }
  }
  return { convites: novosConvites, carimbos: novosCarimbos, novosCarimbos: novos };
}

// Dados do cartão de convite (passaporte): o que aparece no cartão e o
// valor do QR (o link). O QR codifica o link do convite.
export function dadosCartaoConvite(convite: ConviteLink, origem: string = URL_APP_PARALELO): {
  nome: string;
  usuario: string;
  apresentacao: string;
  qr: string;
  expiraEm: number;
} {
  return {
    nome: convite.convidadorNome,
    usuario: convite.convidadorUsuario,
    apresentacao: convite.apresentacao,
    qr: urlConvite(convite.token, origem),
    expiraEm: convite.expiraEm,
  };
}

// Data/hora da validade, no formato do passaporte (pt-BR).
export function formatarValidadeConvite(expiraEm: number): string {
  const d = new Date(expiraEm);
  return `${d.toLocaleDateString('pt-BR')} às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
}

// Contagem real até a validade assinada/gravada. Não usa a duração
// padrão para inventar tempo: convite antigo mostra o tempo que falta
// para o expiraEm dele; expirado não ganha prazo novo.
export function formatarTempoRestanteConvite(expiraEm: number, agora: number = Date.now()): string {
  const restanteMs = expiraEm - agora;
  if (restanteMs <= 0) return 'expirado';
  const minutos = Math.ceil(restanteMs / 60000);
  const horas = Math.floor(minutos / 60);
  const restoMinutos = minutos % 60;
  if (horas <= 0) return `faltam ${minutos} min`;
  if (restoMinutos === 0) return `faltam ${horas}h`;
  return `faltam ${horas}h ${String(restoMinutos).padStart(2, '0')}min`;
}

// Duração real do link quando criação e validade são conhecidas.
// Serve para passaporte antigo não virar “12 horas” retroativamente.
export function formatarDuracaoConvite(criadoEm: number, expiraEm: number): string {
  const duracaoMs = expiraEm - criadoEm;
  if (!Number.isFinite(duracaoMs) || duracaoMs <= 0) return 'validade real';
  const horas = duracaoMs / (60 * 60 * 1000);
  return Number.isInteger(horas) ? `${horas} horas` : `${horas.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} horas`;
}

// ---------- Pontuação do convidador (taxa de aceitação) ----------
// O passaporte existe para gente de verdade entrar na rede — não para
// somar volume nem para entrar gente falsa. Por isso a pontuação é a
// TAXA DE ACEITAÇÃO (convites aceitos / convites enviados), não o
// volume: mandar muitos convites e poucos aceitarem é pontuação ruim.
//   enviados = links de convite criados
//   aceitos  = links por onde pelo menos uma pessoa se cadastrou
//   taxa     = aceitos / enviados (0..1) — null enquanto não enviou nada
//              ("Sem pontuação ainda").
// Estado de cada link, para a lista "Meus convites":
//   aceito   = alguém se cadastrou com ele (usos > 0)
//   recusado = o convidado recusou de verdade
//   revogado = quem convidou revogou antes do cadastro
//   expirado = passou da validade real sem cadastro; cancela/exclui da vaga
//   enviado  = válido, aguardando (ainda sem uso)
// PENALIDADES FUTURAS (não implementar agora): contas que nunca
// convidam / ficam inativas, ou contas temporárias/falsas, não crescem
// a pontuação — e depois poderão ter restrições (ex.: não mandar mais
// mensagens, funções bloqueadas). O Leandro define as penalidades
// depois. Por isso a pontuação e o estado ficam disponíveis aqui no
// store (é só informação) — NENHUMA restrição é aplicada nesta versão,
// nada é bloqueado por causa da pontuação.
export type StatusConviteLink = 'enviado' | 'aceito' | 'recusado' | 'revogado' | 'expirado';

export function statusConviteLink(convite: ConviteLink, agora: number = Date.now()): StatusConviteLink {
  if (convite.usos > 0) return 'aceito';
  if (convite.recusado) return 'recusado';
  if (convite.revogado) return 'revogado';
  if (agora >= convite.expiraEm) return 'expirado';
  return 'enviado';
}

export const ROTULO_STATUS_CONVITE_LINK: Record<StatusConviteLink, string> = {
  enviado: 'Enviado — aguardando',
  aceito: 'Aceito',
  recusado: 'Recusado pelo convidado',
  revogado: 'Revogado por quem convidou',
  expirado: 'Expirado e cancelado',
};

// Convite anterior expirado não trava nada: não bloqueia gerar convite
// novo, não compartilha/copia e pode ser cancelado de verdade (grava a
// revogação no ParaLelo) para sair da frente no Passaporte. Relato do
// Leandro 2026-12-29 noite: expirado ficava preso, sem liberar nem
// cancelar (o botão só aparecia para convite ainda válido).
export function conviteLinkExpirado(convite: ConviteLink, agora: number = Date.now()): boolean {
  return agora >= convite.expiraEm;
}

// Link que ainda vale para quem recebe: assinado, não revogado e
// dentro da validade. Expirado/revogado/antigo sem assinatura barra.
export function conviteLinkVale(convite: ConviteLink, agora: number = Date.now()): boolean {
  return Boolean(convite.assinado) && convite.usos === 0 && !convite.recusado && !convite.revogado && !conviteLinkExpirado(convite, agora);
}

// Quem convidou só revoga até o cadastro/aceite. Depois de aceito,
// revogar é proibido e nunca inibe o usuário. Recusado/expirado já
// estão encerrados e liberaram a vaga.
export function podeCancelarConviteLink(convite: ConviteLink, agora: number = Date.now()): boolean {
  return convite.usos === 0 && !convite.recusado && !convite.revogado && !conviteLinkExpirado(convite, agora);
}

export interface EstadoConviteServidorResumo {
  tokenHash: string;
  estado: 'aceito' | 'recusado' | 'revogado' | 'expirado';
  em?: number;
}

// Aplica transições reais do banco à lista de quem convidou. Aceite
// manda: recusa/revogação/expiração posterior nunca apaga usuário,
// uso nem carimbo.
export function aplicarEstadosConvitesServidor(
  convites: ConviteLink[],
  estados: EstadoConviteServidorResumo[],
): ConviteLink[] {
  const porHash = new Map(estados.map((e) => [e.tokenHash, e]));
  return convites.map((c) => {
    const estado = c.tokenHash ? porHash.get(c.tokenHash) : undefined;
    if (!estado || c.usos > 0) return c;
    if (estado.estado === 'recusado') return { ...c, recusado: true, recusadoEm: estado.em, revogado: false };
    if (estado.estado === 'revogado') return { ...c, revogado: true };
    if (estado.estado === 'expirado') return { ...c, revogado: true, canceladoAutomatico: true };
    return c;
  });
}

// Limite do Leandro (2026-12-29): no máximo 3 convites pendentes por
// usuário comum ao mesmo tempo. Pendente = criado, dentro da validade,
// não revogado e ainda não efetivado/aceito (usos = 0). Para criar
// outro com 3 pendentes, tem que revogar um antes — revogar libera a
// vaga. Expirado e aceito não ocupam vaga. Quem vale de verdade é a
// contagem no ParaLelo/banco (lib/convite-servidor.ts); aqui é a mesma
// regra para a tela mostrar a lista local sem inventar número do ParaLelo.
export const LIMITE_CONVITES_PENDENTES = 3;

export function conviteLinkPendente(convite: ConviteLink, agora: number = Date.now()): boolean {
  return statusConviteLink(convite, agora) === 'enviado';
}

export function contarConvitesPendentes(convites: ConviteLink[], agora: number = Date.now()): number {
  return convites.filter((c) => conviteLinkPendente(c, agora)).length;
}

// Passaporte cheio = nível máximo que já existe no app (escada de
// recompensas abaixo): último marco, 'Lenda do ParaLelo', com o total
// de carimbos e a taxa mínima que o marco exige. Não é critério novo:
// é o topo da escada que a tela já mostra como 'nível máximo'. Quem
// tem passaporte cheio fica sem limite de convites pendentes (ordem
// do Leandro, 2026-12-30), conferido no ParaLelo com carimbos e taxa
// reais do ParaLelo — nunca por declaração da tela.
export function passaporteCheio(totalCarimbos: number, taxaAceitacao: number | null): boolean {
  return nivelRecompensa(totalCarimbos, taxaAceitacao).nivel >= MARCOS_RECOMPENSA.length;
}

// ---------- Passaporte visual: carimbo de estado + impressão ----------
// O carimbo grande do passaporte vem do estado REAL do convite:
// válido aguardando, aceito/efetivado (usos > 0, com a data do
// carimbo mais recente quando houver), expirado ou revogado. Sem
// dado, nenhum carimbo é inventado — a página de carimbos só lista
// aceites reais.
export type EstadoCarimboPassaporte = 'valido' | 'aceito' | 'expirado' | 'revogado' | 'recusado';

export function estadoCarimboPassaporte(
  convite: ConviteLink,
  carimbos: Carimbo[] = [],
  agora: number = Date.now(),
): { estado: EstadoCarimboPassaporte; rotulo: string; data: number | null } {
  if (convite.usos > 0) {
    const doConvite = carimbos.filter((c) => c.conviteId === convite.id);
    const data = doConvite.length ? Math.max(...doConvite.map((c) => c.criadoEm)) : null;
    return { estado: 'aceito', rotulo: 'ACEITO · EFETIVADO', data };
  }
  if (convite.recusado) return { estado: 'recusado', rotulo: 'RECUSADO', data: convite.recusadoEm ?? null };
  if (convite.revogado && !convite.canceladoAutomatico) return { estado: 'revogado', rotulo: 'REVOGADO', data: null };
  if (agora >= convite.expiraEm) return { estado: 'expirado', rotulo: 'EXPIRADO · CANCELADO', data: convite.expiraEm };
  return { estado: 'valido', rotulo: 'VÁLIDO · AGUARDANDO', data: convite.expiraEm };
}

// Dados da impressão do passaporte: só dados públicos (nome, usuário,
// apresentação, validade, estado e carimbos reais com data). Token,
// link e QR NÃO vão para o papel por padrão — quem tiver o papel com
// link válido entra na rede. Só entram se o usuário escolher incluir
// o QR sabendo disso (incluirQr = true, com aviso na tela).
export function dadosImpressaoPassaporte(
  convite: ConviteLink,
  carimbos: Carimbo[] = [],
  incluirQr: boolean = false,
  agora: number = Date.now(),
): {
  nome: string;
  usuario: string;
  apresentacao: string;
  validade: number;
  estado: EstadoCarimboPassaporte;
  rotuloEstado: string;
  carimbos: { convidadoNome: string; criadoEm: number }[];
  link: string | null;
} {
  const estado = estadoCarimboPassaporte(convite, carimbos, agora);
  return {
    nome: convite.convidadorNome,
    usuario: convite.convidadorUsuario,
    apresentacao: convite.apresentacao,
    validade: convite.expiraEm,
    estado: estado.estado,
    rotuloEstado: estado.rotulo,
    carimbos: carimbos
      .filter((c) => c.conviteId === convite.id)
      .map((c) => ({ convidadoNome: c.convidadoNome, criadoEm: c.criadoEm })),
    link: incluirQr && conviteLinkVale(convite, agora) ? urlConvite(convite.token) : null,
  };
}

// Qual convite o Passaporte mostra: o primeiro que ainda vale; se
// nenhum vale, o mais recente (expirado/revogado, com o estado claro
// e o caminho de gerar um novo). Nunca um expirado escondendo um válido.
export function conviteDoPassaporte(convites: ConviteLink[], agora: number = Date.now()): ConviteLink | null {
  if (convites.length === 0) return null;
  return convites.find((c) => conviteLinkVale(c, agora)) || convites[0];
}

export interface PontuacaoConvidador {
  enviados: number;
  aceitos: number;
  recusados: number;
  revogados: number;
  expirados: number;
  carimbos: number; // pessoas que entraram (volume, um carimbo por pessoa)
  taxa: number | null; // aceitos / enviados (0..1); null = sem pontuação ainda
  rotulo: string; // "Sem pontuação ainda" ou "75%"
  // Situação descritiva, para as penalidades futuras lerem depois:
  // 'sem-convites' (nunca enviou), 'boa' (taxa >= 50%), 'baixa' (taxa < 50%).
  // Só informação — nada é bloqueado por causa disto nesta versão.
  situacao: 'sem-convites' | 'boa' | 'baixa';
}

export function pontuacaoConvidador(
  convites: ConviteLink[],
  carimbos: Carimbo[],
  agora: number = Date.now(),
): PontuacaoConvidador {
  const enviados = convites.length;
  const aceitos = convites.filter((c) => c.usos > 0).length;
  const recusados = convites.filter((c) => statusConviteLink(c, agora) === 'recusado').length;
  const revogados = convites.filter((c) => statusConviteLink(c, agora) === 'revogado').length;
  const expirados = convites.filter((c) => statusConviteLink(c, agora) === 'expirado').length;
  const taxa = enviados === 0 ? null : aceitos / enviados;
  return {
    enviados,
    aceitos,
    recusados,
    revogados,
    expirados,
    carimbos: carimbos.filter((c) => !c.remoto).length, // aceites em outro aparelho não contam para quem recebeu
    taxa,
    rotulo: taxa === null ? 'Sem pontuação ainda' : `${Math.round(taxa * 100)}%`,
    situacao: taxa === null ? 'sem-convites' : taxa >= 0.5 ? 'boa' : 'baixa',
  };
}

// ---------- Carimbos e recompensas do passaporte ----------
// Um carimbo por cadastro feito com o link: nome de quem entrou + data.
// Link expirado ou revogado não dá carimbo (o cadastro nem acontece).
export function registrarUsoConvite(
  convites: ConviteLink[],
  carimbos: Carimbo[],
  token: string,
  convidadoNome: string,
  agora: number = Date.now(),
): { convites: ConviteLink[]; carimbos: Carimbo[] } {
  const convite = validarConviteLink(convites, token, agora);
  if (!convite) throw new Error('Convite inválido, expirado ou revogado. O cadastro não dá carimbo.');
  const nome = convidadoNome.trim();
  if (!nome) throw new Error('Não consegui identificar quem se cadastrou.');
  const jaCarimbado = carimbos.some(
    (c) => c.conviteId === convite.id && c.convidadoNome.toLowerCase() === nome.toLowerCase(),
  );
  // Link autocontido (convidado em outro aparelho): não há registro local
  // do convite para contar o uso — o carimbo é guardado NESTE aparelho
  // como "remoto", com quem convidou, e NÃO conta para a pontuação de
  // quem recebeu (o carimbo é do convidador, não de quem entrou). O
  // carimbo só chega ao passaporte de quem convidou quando houver o
  // espelho no ParaLelo — hoje ele fica registrado aqui e a entrada
  // do convidado não é bloqueada por causa disso.
  if (convite.id.startsWith('remoto-')) {
    if (jaCarimbado) return { convites, carimbos };
    const carimbo: Carimbo = {
      id: novoId(),
      conviteId: convite.id,
      convidadoNome: nome,
      criadoEm: agora,
      remoto: true,
      convidadorNome: convite.convidadorNome,
    };
    return { convites, carimbos: [...carimbos, carimbo] };
  }
  const novosConvites = convites.map((c) => (c.id === convite.id ? { ...c, usos: c.usos + 1 } : c));
  if (jaCarimbado) return { convites: novosConvites, carimbos };
  const carimbo: Carimbo = { id: novoId(), conviteId: convite.id, convidadoNome: nome, criadoEm: agora };
  return { convites: novosConvites, carimbos: [...carimbos, carimbo] };
}

// Escada de recompensas (só reconhecimento/status — nenhum valor em
// dinheiro, desconto ou vantagem material; o concreto é o Leandro quem
// define depois). O nível é o total de carimbos no passaporte — MAS o
// volume sozinho não ganha os níveis altos: cada nível (a partir do
// segundo) exige também uma taxa mínima de aceitação. Quem manda
// muitos convites e poucos aceitam fica nos níveis baixos, por mais
// carimbos que tenha.
export interface NivelRecompensa {
  nivel: number;
  titulo: string;
  total: number;
  taxaAceitacao: number | null; // taxa do convidador (null = sem pontuação ainda)
  proximoMarco: number | null;
  faltam: number;
  taxaMinimaProximo: number | null; // taxa mínima exigida pelo próximo nível
}

export const MARCOS_RECOMPENSA: { marco: number; titulo: string; taxaMinima: number }[] = [
  { marco: 1, titulo: 'Primeiro carimbo', taxaMinima: 0 },
  { marco: 3, titulo: 'Anfitrião ParaLelo', taxaMinima: 0.5 },
  { marco: 5, titulo: 'Embaixador', taxaMinima: 0.6 },
  { marco: 10, titulo: 'Embaixador Ouro', taxaMinima: 0.7 },
  { marco: 25, titulo: 'Lenda do ParaLelo', taxaMinima: 0.8 },
];

export function nivelRecompensa(totalCarimbos: number, taxaAceitacao: number | null = null): NivelRecompensa {
  const total = Math.max(0, totalCarimbos);
  const taxa = taxaAceitacao === null ? null : Math.max(0, Math.min(1, taxaAceitacao));
  let nivel = 0;
  let titulo = 'Sem carimbos ainda';
  for (let i = 0; i < MARCOS_RECOMPENSA.length; i++) {
    const marco = MARCOS_RECOMPENSA[i];
    // Sem pontuação ainda, só o primeiro nível (taxa mínima 0) é alcançável.
    const taxaOk = taxa === null ? marco.taxaMinima === 0 : taxa >= marco.taxaMinima;
    if (total >= marco.marco && taxaOk) {
      nivel = i + 1;
      titulo = marco.titulo;
    }
  }
  const proximo = MARCOS_RECOMPENSA.find((m) => m.marco > total) || null;
  return {
    nivel,
    titulo,
    total,
    taxaAceitacao: taxa,
    proximoMarco: proximo ? proximo.marco : null,
    faltam: proximo ? proximo.marco - total : 0,
    taxaMinimaProximo: proximo ? proximo.taxaMinima : null,
  };
}
