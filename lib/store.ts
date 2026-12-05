// Armazenamento local-first da Rede Social ParaLelo.
// Tudo vive no navegador (localStorage). O Supabase é só um espelho opcional
// (lib/supabase.ts) e nunca é obrigatório: sem ele, o app funciona inteiro.

import {
  Acessibilidade,
  AlertaAdmin,
  AlvoDenuncia,
  Amigo,
  Comentario,
  Conexoes,
  ContaAdmin,
  ConviteAmizade,
  CorPost,
  Denuncia,
  Encontro,
  EventoConvite,
  Familiar,
  FiltroFeed,
  LinkExterno,
  Medico,
  Mentor,
  Momento,
  MotivoDenuncia,
  OrientacaoMentor,
  Perfil,
  Post,
  Privacidade,
  Reacao,
  RegistroAcesso,
  RespostaForum,
  ServicoLink,
  Topico,
  UsuarioBloqueado,
  Visibilidade,
  novoId,
} from './types';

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
  mentor: 'paralelo-mentor-v1',
  orientacoesMentor: 'paralelo-orientacoes-mentor-v1',
} as const;

// ---------- armazenamento (com fallback em memória p/ SSR e testes) ----------
const memoria = new Map<string, string>();

function ler(chave: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(chave);
    }
  } catch {
    /* ignora */
  }
  return memoria.has(chave) ? memoria.get(chave)! : null;
}

function gravar(chave: string, valor: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(chave, valor);
      return;
    }
  } catch {
    /* ignora */
  }
  memoria.set(chave, valor);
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

export function gravarJson(chave: string, valor: unknown): void {
  gravar(chave, JSON.stringify(valor));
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

// ---------- seed (dados reais existentes; nada inventado) ----------
export function perfilPadrao(): Perfil {
  return {
    nome: 'Leandro',
    usuario: '@leandro',
    bio: 'Primeiro post do ParaLelo',
    cidade: 'São José dos Pinhais',
    interesses: [],
    feedAmigosAtivo: true,
  };
}

export function postsPadrao(): Post[] {
  return [
    {
      id: 'seed-teate',
      texto: 'Teate',
      cor: 'verde',
      comunidade: 'São José dos Pinhais',
      autor: 'Leandro',
      criadoEm: Date.now() - 24 * 60 * 60 * 1000,
      reacoes: { Amei: 0, Curti: 0, 'Boa ideia': 0 },
      minhaReacao: null,
      salvo: false,
      comentarios: [],
    },
  ];
}

export function membershipsPadrao(): string[] {
  return [
    'São José dos Pinhais',
    'Acessibilidade para Todos',
    'Tecnologia & IA',
    'Empreender no Bairro',
    'Música & Cultura',
    'Esporte & Saúde',
  ];
}

export function conexoesPadrao(): Conexoes {
  return {
    whatsapp: { numeroMascarado: '(41) 98486-**13' },
    facebook: null,
    instagram: null,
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
  fotoDescricao?: string;
  video?: string;
}): string | null {
  if (!input.texto.trim() && !input.foto && !input.video) return 'Escreva algo ou escolha uma foto.';
  if (input.texto.length > 500) return 'O texto pode ter no máximo 500 caracteres.';
  if (input.foto && (!input.fotoDescricao || input.fotoDescricao.trim().length < 3)) {
    return 'A foto precisa de uma descrição com pelo menos 3 caracteres (acessibilidade).';
  }
  // Vídeo como post: a descrição (o texto do post) é obrigatória,
  // com no mínimo 3 caracteres, como nos posts de foto.
  if (input.video && input.texto.trim().length < 3) {
    return 'A descrição do vídeo precisa ter pelo menos 3 caracteres.';
  }
  return null;
}

export function validarServicoLink(input: { nome: string; url: string }): string | null {
  if (!input.nome.trim()) return 'Dê um nome para o link.';
  if (!/^https:\/\//i.test(input.url.trim())) {
    return 'O endereço precisa começar com https://';
  }
  return null;
}

export function validarTopico(input: { titulo: string; texto: string }): string | null {
  if (!input.titulo.trim()) return 'O tópico precisa de um título.';
  if (!input.texto.trim()) return 'Escreva o conteúdo do tópico.';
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
  if (!videoDataUrl.startsWith('data:video/')) return 'Esse arquivo não é um vídeo.';
  if (!videoCabeNoArmazenamento(videoDataUrl)) {
    return 'Vídeo muito grande para guardar no aparelho. Grave um vídeo mais curto e tente de novo.';
  }
  return null;
}
export function criarPost(
  posts: Post[],
  input: { texto: string; cor: CorPost; comunidade: string | null; foto?: string; fotoDescricao?: string; autor?: string; video?: string },
): Post[] {
  const erro = validarPost(input);
  if (erro) throw new Error(erro);
  if (input.video) {
    const erroVideo = validarVideo(input.video);
    if (erroVideo) throw new Error(erroVideo);
  }
  const post: Post = {
    id: novoId(),
    texto: input.texto.trim(),
    cor: input.cor,
    comunidade: input.comunidade,
    autor: input.autor?.trim() || undefined,
    foto: input.foto,
    video: input.video,
    fotoDescricao: input.fotoDescricao?.trim(),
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

export function excluirPost(posts: Post[], postId: string): Post[] {
  return posts.filter((p) => p.id !== postId);
}

export function criarMomento(
  momentos: Momento[],
  input: { texto?: string; foto?: string; fotoDescricao?: string },
): Momento[] {
  if (!input.texto?.trim() && !input.foto) throw new Error('Escreva algo ou escolha uma foto.');
  if (input.foto && (!input.fotoDescricao || input.fotoDescricao.trim().length < 3)) {
    throw new Error('A foto do momento precisa de uma descrição com pelo menos 3 caracteres.');
  }
  const momento: Momento = {
    id: novoId(),
    texto: input.texto?.trim(),
    foto: input.foto,
    fotoDescricao: input.fotoDescricao?.trim(),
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
  input: { titulo: string; texto: string; comunidade: string | null; audiodescricao?: string; foto?: string; fotoDescricao?: string },
): Topico[] {
  const erro = validarTopico(input);
  if (erro) throw new Error(erro);
  if (input.foto && (!input.fotoDescricao || input.fotoDescricao.trim().length < 3)) {
    throw new Error('A foto do tópico precisa de uma descrição com pelo menos 3 caracteres.');
  }
  const topico: Topico = {
    id: novoId(),
    titulo: input.titulo.trim(),
    texto: input.texto.trim(),
    comunidade: input.comunidade,
    audiodescricao: input.audiodescricao?.trim() || undefined,
    foto: input.foto,
    fotoDescricao: input.fotoDescricao?.trim(),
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
  input: { rede: 'Facebook' | 'Instagram' | 'X'; url: string; nota?: string },
): LinkExterno[] {
  if (!/^https:\/\//i.test(input.url.trim())) {
    throw new Error('O endereço precisa começar com https://');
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
): Post[] {
  const nomesAmigos = new Set(amigos.map((a) => a.nome.toLowerCase()));
  const ehDeAmigo = (p: Post) => !!p.autor && nomesAmigos.has(p.autor.toLowerCase());
  if (!feedAmigosAtivo) {
    const semAmigos = posts.filter((p) => !ehDeAmigo(p));
    if (filtro === 'amigos') return [];
    if (filtro === 'interesses') {
      const lista = new Set(interesses);
      return semAmigos.filter((p) => p.comunidade && lista.has(p.comunidade));
    }
    return semAmigos;
  }
  if (filtro === 'todos') return posts;
  if (filtro === 'amigos') return posts.filter(ehDeAmigo);
  const lista = new Set(interesses);
  return posts.filter((p) => p.comunidade && lista.has(p.comunidade));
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
