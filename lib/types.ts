// Tipos e constantes da Rede Social ParaLelo (single-user: um só perfil).

export type CorPost = 'verde' | 'esmeralda' | 'ambar' | 'ceu' | 'uva' | 'neutro';
export type Reacao = 'Amei' | 'Curti' | 'Boa ideia';
export type ModoAcesso = 'voz' | 'libras' | 'clique' | 'audiodescricao';

export const CORES_POST: { id: CorPost; nome: string; fundo: string; borda: string }[] = [
  { id: 'verde', nome: 'Verde', fundo: '#e9f9ef', borda: '#25D366' },
  { id: 'esmeralda', nome: 'Esmeralda', fundo: '#e6f7f4', borda: '#128C7E' },
  { id: 'ambar', nome: 'Âmbar', fundo: '#fff7e0', borda: '#d9a400' },
  { id: 'ceu', nome: 'Céu', fundo: '#e8f3fe', borda: '#4a90d9' },
  { id: 'uva', nome: 'Uva', fundo: '#f3eafc', borda: '#8b5cf6' },
  { id: 'neutro', nome: 'Neutro', fundo: '#f4f4f2', borda: '#9aa5a0' },
];

export const REACOES: Reacao[] = ['Amei', 'Curti', 'Boa ideia'];

export interface Comunidade {
  nome: string;
  descricao: string;
}

// Catálogo de comunidades — nomes exatos do app original.
export const COMUNIDADES: Comunidade[] = [
  { nome: 'São José dos Pinhais', descricao: 'A cidade, o bairro e a vizinhança.' },
  { nome: 'Acessibilidade para Todos', descricao: 'Acesso para todos, sempre.' },
  { nome: 'Tecnologia & IA', descricao: 'Novidades, dicas e inteligência artificial.' },
  { nome: 'Empreender no Bairro', descricao: 'Negócios locais e quem faz acontecer.' },
  { nome: 'Música & Cultura', descricao: 'Sons, festas e cultura da região.' },
  { nome: 'Esporte & Saúde', descricao: 'Movimento, esporte e bem-estar.' },
];

export interface Comentario {
  id: string;
  texto: string;
  criadoEm: number;
}

export interface Post {
  id: string;
  texto: string;
  cor: CorPost;
  comunidade: string | null;
  foto?: string; // data URL (fica só no navegador; nunca vai ao Supabase)
  fotoDescricao?: string; // descrição obrigatória quando há foto
  criadoEm: number;
  reacoes: Record<Reacao, number>;
  minhaReacao: Reacao | null;
  salvo: boolean;
  comentarios: Comentario[];
}

export interface Momento {
  id: string;
  texto?: string;
  foto?: string;
  fotoDescricao?: string;
  criadoEm: number;
}

export interface RespostaForum {
  id: string;
  texto: string;
  criadoEm: number;
}

export interface Topico {
  id: string;
  titulo: string;
  texto: string;
  comunidade: string | null;
  audiodescricao?: string;
  foto?: string;
  fotoDescricao?: string;
  criadoEm: number;
  respostas: RespostaForum[];
}

export interface ConexaoRede {
  nome: string;
  usuario: string;
  url?: string;
  foto?: string;
}

export interface Conexoes {
  whatsapp: { numeroMascarado: string; nome?: string } | null;
  facebook: ConexaoRede | null;
  instagram: ConexaoRede | null;
  x: ConexaoRede | null;
}

export interface LinkExterno {
  id: string;
  rede: 'Facebook' | 'Instagram' | 'X';
  url: string;
  nota?: string;
  criadoEm: number;
}

export interface ServicoLink {
  id: string;
  tipo: 'banco' | 'gov';
  nome: string;
  url: string;
  nota?: string;
  criadoEm: number;
}

export interface Perfil {
  nome: string;
  usuario: string;
  bio: string;
  cidade: string;
  foto?: string;
}

export interface Acessibilidade {
  modo: ModoAcesso | null;
  vozAtiva: boolean;
  libras: boolean;
  altoContraste: boolean;
  tamanhoFonte: -1 | 0 | 1 | 2;
  vozEngine: 'kokoro' | 'aparelho';
  vozKokoro: 'pf_dora' | 'pm_alex';
  velocidade: number; // 0.5 – 1.5 (Kokoro e aparelho)
  tom: number; // 0.5 – 2 (só aparelho/speechSynthesis)
  vozAparelhoUri: string | null; // voiceURI escolhida no aparelho (fallback)
}

export interface Conta {
  usuario: string;
  senhaHash: string;
  sal: string;
  criadoEm: number;
}

export const SUGESTOES_SERVICO: { tipo: 'banco' | 'gov'; nome: string; url: string }[] = [
  { tipo: 'banco', nome: 'Meu banco', url: '' },
  { tipo: 'gov', nome: 'Banco Central — valores a receber', url: 'https://valoresareceber.bcb.gov.br' },
  { tipo: 'gov', nome: 'gov.br — minha conta', url: 'https://www.gov.br' },
  { tipo: 'gov', nome: 'Meu INSS', url: 'https://meu.inss.gov.br' },
  { tipo: 'gov', nome: 'FGTS — Caixa', url: 'https://www.caixa.gov.br/beneficios-trabalhador/fgts' },
  { tipo: 'gov', nome: 'Prefeitura de São José dos Pinhais', url: 'https://www.sjp.pr.gov.br' },
];

export function novoId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

export function tempoRelativo(criadoEm: number, agora = Date.now()): string {
  const diff = Math.max(0, agora - criadoEm);
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'agora mesmo';
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.floor(h / 24);
  if (d === 1) return 'ontem';
  return `há ${d} dias`;
}

export function mascararTelefone(digitos: string): string {
  const d = digitos.replace(/\D/g, '');
  if (d.length < 10) return '(**) ***** - **' + d.slice(-2);
  const ddd = d.slice(0, 2);
  const inicio = d.slice(2, 7);
  const fim = d.slice(-2);
  return `(${ddd}) ${inicio}-**${fim}`;
}
