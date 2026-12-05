// Armazenamento local-first da Rede Social ParaLelo.
// Tudo vive no navegador (localStorage). O Supabase é só um espelho opcional
// (lib/supabase.ts) e nunca é obrigatório: sem ele, o app funciona inteiro.

import {
  Acessibilidade,
  Comentario,
  Conexoes,
  CorPost,
  LinkExterno,
  Momento,
  Perfil,
  Post,
  Reacao,
  RespostaForum,
  ServicoLink,
  Topico,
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
  };
}

export function postsPadrao(): Post[] {
  return [
    {
      id: 'seed-teate',
      texto: 'Teate',
      cor: 'verde',
      comunidade: 'São José dos Pinhais',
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
}): string | null {
  if (!input.texto.trim() && !input.foto) return 'Escreva algo ou escolha uma foto.';
  if (input.texto.length > 500) return 'O texto pode ter no máximo 500 caracteres.';
  if (input.foto && (!input.fotoDescricao || input.fotoDescricao.trim().length < 3)) {
    return 'A foto precisa de uma descrição com pelo menos 3 caracteres (acessibilidade).';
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
export function criarPost(
  posts: Post[],
  input: { texto: string; cor: CorPost; comunidade: string | null; foto?: string; fotoDescricao?: string },
): Post[] {
  const erro = validarPost(input);
  if (erro) throw new Error(erro);
  const post: Post = {
    id: novoId(),
    texto: input.texto.trim(),
    cor: input.cor,
    comunidade: input.comunidade,
    foto: input.foto,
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
