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

// Comunidade e Canal criados pela pessoa (28/12/2026). Começam vazios:
// nenhum grupo nem membro inventado. Na comunidade, todos os membros
// participam; no canal, só o dono e os admins transmitem e os demais
// são assinantes que acompanham.
export type TipoGrupo = 'comunidade' | 'canal';
export type PapelMembro = 'dono' | 'admin' | 'membro' | 'assinante';
export type PrivacidadeGrupo = 'publica' | 'privada';

export interface MembroGrupo {
  id: string;
  nome: string;
  contato?: string;
  papel: PapelMembro;
  status: 'ativo' | 'convidado';
  criadoEm: number;
}

// Publicação de comunidade/canal. No canal, o dono/admin transmite
// mensagem de texto, vídeo ou podcast/áudio; os assinantes veem/ouvem.
// Publicações antigas só têm texto (tipo ausente = mensagem).
export type TipoPublicacao = 'mensagem' | 'video' | 'podcast' | 'live';

export interface ModeracaoMidia {
  status: 'retido' | 'liberado' | 'rejeitado';
  motivo: string;
  criadoEm: number;
  decididoEm?: number;
}

export interface PublicacaoGrupo {
  moderacao?: ModeracaoMidia;
  id: string;
  tipo?: TipoPublicacao;
  titulo?: string; // título do vídeo/podcast
  descricao?: string; // descrição do vídeo/podcast (lida pela voz do aparelho)
  url?: string; // link do vídeo/áudio ou arquivo guardado no aparelho (data URL)
  texto: string; // texto da mensagem (ou o título, nas publicações antigas)
  autor: string;
  criadoEm: number;
}

// Live dentro do canal: o dono/admin inicia, os membros assistem e
// participam do chat online durante a live, com presença e reações.
// A transmissão de vídeo ao vivo depende de um serviço externo ainda
// não conectado — a tela avisa isso sem fingir que está transmitindo.
export interface MensagemChatLive {
  id: string;
  autor: string;
  texto: string;
  criadoEm: number;
}

export interface LiveCanal {
  id: string;
  titulo: string;
  descricao: string;
  ativa: boolean;
  iniciadaEm: number;
  encerradaEm?: number;
  salva?: boolean; // ao encerrar: salvar no canal ou descartar
  presentes: { nome: string; entrouEm: number }[];
  chat: MensagemChatLive[];
  reacoes: Record<Reacao, number>;
}

export interface GrupoParaLelo {
  id: string;
  tipo: TipoGrupo;
  nome: string;
  descricao: string;
  emoji: string; // foto/capa simples e acessível do grupo
  cor: CorPost;
  privacidade: PrivacidadeGrupo;
  regras: string;
  dono: string;
  membros: MembroGrupo[];
  publicacoes: PublicacaoGrupo[];
  live?: LiveCanal;
  criadoEm: number;
}

export interface Comentario {
  id: string;
  texto: string;
  criadoEm: number;
  autor?: string; // autor real (banco); sem autor = dono do aparelho
  autorId?: string;
  bancoId?: string;
}

export type VisibilidadePost = 'publico' | 'amigos' | 'comunidade' | 'so-eu';

// Trecho de audiodescrição de vídeo: no segundo `inicio` do vídeo, a
// descrição `texto` é falada SEM parar o áudio original (dois áudios
// simultâneos; modo dois fones separa os ouvidos).
export interface CueAudiodescricao {
  inicio: number; // segundos desde o começo do vídeo
  texto: string;
}

// Uma foto do conjunto do post: descrição obrigatória por foto.
export interface FotoPost { url: string; descricao: string; }

export interface Post {
  moderacao?: ModeracaoMidia;
  // Quem pode ver no feed. Ausente em post antigo/local = público
  // somente quando ele já era público; post do banco sempre traz o
  // valor gravado (ou o padrão público dos posts anteriores ao SQL).
  visibilidade?: VisibilidadePost;
  autorVisivelNaRede?: boolean | null;
  autorTipoConta?: 'pessoal' | 'empresarial' | null;
  autorStatusEmpresa?: 'pendente' | 'aprovada' | 'rejeitada' | null;
  autorBloqueado?: boolean;
  autorOficial?: boolean; // post oficial ParaLelo · Admin, sem perfil comum
  ehAmigo?: boolean;
  comunidadeMembro?: boolean;
  id: string;
  texto: string;
  cor: CorPost;
  comunidade: string | null;
  autor?: string; // quem postou (nome real). Sem autor = o dono do perfil.
  autorId?: string; // id do autor no ParaLelo (auth.users/profiles)
  autorUsuario?: string; // @ do autor real, quando o banco traz
  bancoId?: string; // id na tabela posts; sem ele, o post é só local
  foto?: string; // primeira foto (image_url), compatibilidade
  fotos?: FotoPost[]; // conjunto até 10 (banco: images jsonb)
  video?: string; // data URL gravada no banco (video_url)
  fotoDescricao?: string; // descrição obrigatória quando há foto
  adCues?: CueAudiodescricao[]; // audiodescrição em texto com tempos (banco: ad_cues)
  adAudio?: string; // faixa de audiodescrição gravada, data URL (banco: ad_audio_url)
  criadoEm: number;
  reacoes: Record<Reacao, number>;
  minhaReacao: Reacao | null;
  salvo: boolean;
  comentarios: Comentario[];
}

export interface Momento {
  moderacao?: ModeracaoMidia;
  id: string;
  bancoId?: string;
  autorId?: string;
  autor?: string;
  texto?: string;
  foto?: string;
  fotos?: FotoPost[];
  fotoDescricao?: string;
  video?: string; // data URL do vídeo ParaVivo (local, no aparelho)
  duracao?: number; // duração do vídeo em segundos (ParaVivo: até 30)
  criadoEm: number;
}

export interface RespostaForum {
  id: string;
  texto: string;
  criadoEm: number;
}

export interface Topico {
  moderacao?: ModeracaoMidia;
  id: string;
  bancoId?: string;
  autorId?: string;
  autor?: string;
  titulo: string;
  texto: string;
  comunidade: string | null;
  audiodescricao?: string;
  foto?: string;
  fotos?: FotoPost[];
  fotoDescricao?: string;
  criadoEm: number;
  respostas: RespostaForum[];
}

export interface ConexaoRede {
  nome: string;
  usuario: string;
  url?: string;
  foto?: string;
  // Como a rede foi ligada: 'manual' = nome/@ digitados (só salvo, NÃO
  // é uma conexão de verdade); 'oauth' = login oficial (Facebook/
  // Instagram via Meta, X via OAuth 2.0) — só aí mostra Conectado.
  origem?: 'manual' | 'oauth';
  // Confirmado só depois de um passo real (login OAuth). Salvo à mão
  // nunca é "conectado".
  confirmado?: boolean;
}

export interface Conexoes {
  // WhatsApp: o número fica salvo (primeiro passo) e depois é
  // CONFIRMADO — pela confirmação no wa.me (grátis) ou pelo código da
  // API do WhatsApp Business. Salvo ≠ confirmado: o planeta e o cartão
  // mostram os dois estados. O número completo fica só no aparelho
  // (para abrir o wa.me); o espelho só recebe o número mascarado.
  whatsapp: {
    numeroMascarado: string;
    numero?: string; // dígitos completos com DDI/DDD (só no aparelho)
    nome?: string;
    confirmado: boolean;
    confirmadoPor?: 'wa-me' | 'business';
    confirmadoEm?: number;
    codigo?: string; // código de confirmação atual (some ao confirmar)
  } | null;
  facebook: ConexaoRede | null;
  instagram: ConexaoRede | null;
  linkedin: ConexaoRede | null;
  x: ConexaoRede | null;
}

export type RedeExterna =
  | 'Facebook'
  | 'Instagram'
  | 'YouTube'
  | 'TikTok'
  | 'LinkedIn'
  | 'X'
  | 'Telegram';

export interface LinkExterno {
  id: string;
  rede: RedeExterna;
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

// Abas do app (ordem do menu): as 7 originais + Amigos, Família,
// Médicos, Mentor e Metaverso. (Encontros removida em 28/12/2026.)
// Logo abaixo de Médicos ficam Farmácias, Terapias, Receituário e
// Dicas personalizadas (pedido do Leandro em 28/12/2026).
export type AbaId =
  | 'inicio' | 'novidades' | 'explorar' | 'comunidades' | 'canais' | 'foruns' | 'redes'
  | 'amigos' | 'direct' | 'familia' | 'medicos'
  | 'farmacias' | 'clinicas' | 'terapias' | 'receituario' | 'dicas' | 'convenios'
  | 'mentor' | 'metaverso'
  | 'servicos' | 'salvos' | 'perfil' | 'admin';

export const NOMES_ABAS: Record<AbaId, string> = {
  inicio: 'Início',
  novidades: 'Novidades',
  explorar: 'Explorar',
  comunidades: 'Comunidades',
  canais: 'Canais',
  foruns: 'Fóruns',
  redes: 'Redes',
  amigos: 'Amigos',
  direct: 'Direct',
  familia: 'Família',
  medicos: 'Médicos',
  farmacias: 'Farmácias',
  clinicas: 'Clínicas',
  terapias: 'Terapias',
  receituario: 'Receituário',
  dicas: 'Dicas personalizadas',
  convenios: 'Convênios e Parceiros',
  mentor: 'Mentor',
  metaverso: 'Metaverso',
  servicos: 'Banco & Gov',
  salvos: 'Salvos',
  perfil: 'Perfil',
  admin: 'Admin',
};

// Aba de abertura do app: depois de entrar (boas-vindas / LGPD / login),
// o app abre direto no Metaverso, não no Início.
export const ABA_ABERTURA: AbaId = 'metaverso';

// Rodapé do app, em todas as telas.
export const TEXTO_RODAPE = 'Parceria Meta Muse · Produzido por LC Advisory — Leandro';

// ---------- contatos e listas de pessoas (tudo começa vazio) ----------

export interface Amigo {
  id: string;
  nome: string;
  lugar?: string; // cidade/bairro digitado pela pessoa (para o Google Maps)
  encontro?: Encontro; // encontro marcado com esse amigo
  criadoEm: number;
}

// Encontro (meeting) ligado a um convite ou a um amigo: data, hora e lugar.
export interface Encontro {
  data: string; // AAAA-MM-DD
  hora: string; // HH:MM
  lugar: string;
}

// Convite de amizade: enviado por você (pendente até a pessoa aceitar
// fora do app) ou recebido de alguém (aceitar/recusar aqui dentro).
// Começa vazio: nenhum convite inventado.
export interface ConviteAmizade {
  id: string;
  nome: string;
  contato?: string;
  direcao: 'enviado' | 'recebido';
  status: 'pendente' | 'aceito' | 'recusado';
  encontro?: Encontro;
  criadoEm: number;
}

// Um registro do histórico de convites: cada coisa que aconteceu com um
// convite, com data e hora.
export interface EventoConvite {
  id: string;
  conviteId: string;
  nome: string;
  tipo: 'enviado' | 'recebido' | 'aceito' | 'recusado' | 'desfeito';
  encontro?: Encontro;
  criadoEm: number;
}

export interface Familiar {
  id: string;
  nome: string;
  parentesco: string;
  lugar?: string; // cidade/bairro digitado pela pessoa (para o Google Maps)
  criadoEm: number;
}

// Médico ou profissional (divulgação — ParaLelo Médicos).
export interface Medico {
  id: string;
  nome: string;
  especialidade: string; // especialidade médica ou profissão
  contato?: string; // telefone ou outro contato (texto livre)
  criadoEm: number;
}

// Registro de saúde guardado pela própria pessoa (Farmácias, Terapias,
// Receituário e Dicas personalizadas): começa vazio, nada inventado —
// só entra o que a pessoa escrever (a farmácia dela, a terapia dela,
// o remédio da receita dela, a dica que o profissional deu para ela).
export interface RegistroSaude {
  id: string;
  titulo: string; // nome da farmácia/terapia/remédio ou a dica
  detalhe: string; // endereço, tipo, horário da receita, quem indicou…
  contato?: string; // telefone ou outro contato (texto livre)
  criadoEm: number;
}

// Convênio ou parceiro cadastrado pela pessoa/admin (28/12/2026).
// Começa vazio: nenhum convênio, desconto ou parceiro inventado —
// só entra o que for cadastrado de verdade, com benefício e validade.
export interface ConvenioParceiro {
  id: string;
  nome: string;
  tipo: 'convenio' | 'parceiro';
  categoria: string; // ex.: Saúde, Farmácia, Mercado, Educação
  beneficio: string; // desconto/benefício como foi combinado
  comoUsar: string; // passo a passo para usar
  contato?: string;
  validade?: string; // AAAA-MM-DD, quando tiver prazo
  criadoEm: number;
}

export interface Mentor {
  nome: string;
  area: string;
  criadoEm: number;
}

export interface OrientacaoMentor {
  id: string;
  texto: string;
  criadoEm: number;
}

// Marco de usuários comemorado: cada 100 usuários (100, 200, 300...).
// Guarda a marca e quando foi comemorada, para não repetir.
export interface MarcoUsuarios {
  marco: number;
  criadoEm: number;
}

// ---------- Moderação e Admin ----------
// Motivos de denúncia. A rede não terá hater: a denúncia vai para a
// fila de moderação e o admin é alertado.
export type MotivoDenuncia = 'odio' | 'ofensa' | 'spam' | 'outro';

export const ROTULOS_MOTIVO_DENUNCIA: Record<MotivoDenuncia, string> = {
  odio: 'Ódio / perseguição (hater)',
  ofensa: 'Ofensa',
  spam: 'Spam',
  outro: 'Outro',
};

export type AlvoDenuncia = 'post' | 'comentario' | 'usuario' | 'direct-mensagem' | 'direct-conversa' | 'mural';

export interface Denuncia {
  id: string;
  alvoTipo: AlvoDenuncia;
  alvoId: string;
  alvoTexto: string;
  motivo: MotivoDenuncia;
  detalhe?: string;
  status: 'pendente' | 'resolvida-manter' | 'resolvida-apagar' | 'resolvida-bloquear';
  criadoEm: number;
  resolvidaEm?: number;
}

// Alerta para o admin: denúncia, perseguição/hater ou acesso.
export interface AlertaAdmin {
  id: string;
  tipo: 'denuncia' | 'hater' | 'perseguicao' | 'acesso' | 'empresa' | 'midia';
  texto: string;
  lido: boolean;
  criadoEm: number;
}

// Registro de acessos (atividade local): quem acessou, quando.
export interface RegistroAcesso {
  id: string;
  usuario: string;
  acao: string;
  criadoEm: number;
}

export interface UsuarioBloqueado {
  usuario: string;
  motivo: string;
  criadoEm: number;
}

// Conta do admin (só o Leandro): criada por ELE no primeiro acesso.
// Sem senha padrão, sem senha no código. Guarda só o hash.
export interface ContaAdmin {
  usuario: string;
  senhaHash: string;
  sal: string;
  criadoEm: number;
  senhaAlteradaEm: number;
}
// ---------- Privacidade e Segurança ----------
// Quem pode ver cada coisa: todo mundo, só amigos, só família ou só eu.
export type Visibilidade = 'publico' | 'amigos' | 'familia' | 'so-eu';

export interface Privacidade {
  // Escolha mestra, de um toque: vale por cima dos itens abaixo.
  // null = sem escolha mestra (valem os itens, um por um).
  modoMestre: 'tudo-publico' | 'tudo-privado' | null;
  verPerfil: Visibilidade;
  verPosts: Visibilidade;
  verAmigos: Visibilidade;
  verFamilia: Visibilidade;
  receberConvites: 'todos' | 'amigos' | 'ninguem';
  mostrarLocalizacao: boolean;
}

export interface Perfil {
  nome: string;
  usuario: string;
  bio: string;
  cidade: string;
  foto?: string;
  // Conta pessoal ou empresarial/clínica (escolhida no cadastro).
  tipoConta?: 'pessoal' | 'empresarial';
  // "Ficar visível na rede" (check no início do cadastro, ordem do
  // Leandro 2026-12-30): só quem marca aparece em busca pública da
  // rede. Nasce desmarcado; alterar no Perfil salva.
  visivelNaRede?: boolean;
  fotoModeracao?: { foto: string; status: 'retido'; motivo: string; criadoEm: number };
  email?: string;
  whatsapp?: string;
  uf?: string;
  empresa?: import('./cadastro').DadosEmpresa;
  // Validação do administrador (só empresarial): a conta abre
  // aguardando; uso da rede só depois de aprovada.
  validacaoEmpresa?: import('./cadastro').ValidacaoEmpresa;
  // Assuntos de interesse marcados pela pessoa (nomes de comunidades/
  // assuntos). O feed "Assuntos de interesse" mostra só posts desses.
  interesses: string[];
  // Interruptor do feed de amigos: ligado = posts de amigos aparecem;
  // desligado = nenhum post de amigo aparece em nenhum filtro.
  feedAmigosAtivo: boolean;
}

// Filtro do feed (aba Início): todos, só amigos ou assuntos de interesse.
// "Só amigos" = posts de quem está na lista de amigos. "Assuntos de
// interesse" = posts dos assuntos que a pessoa marcou como interesse.
export type FiltroFeed = 'todos' | 'amigos' | 'interesses';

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

// ---------- Minha acessibilidade (comprovante de acessibilidade) ----------
// Descrição da acessibilidade da pessoa, em linguagem simples. Guardada
// só no navegador, junto com o perfil. A descrição segue a visibilidade
// do perfil (público / amigos / família / só eu).
export interface DescricaoAcessibilidade {
  dificuldade: string; // dificuldade / necessidade (texto livre)
  desdeQuando: string; // desde quando (texto livre, ex.: "desde 2019")
  nasceuCom: 'sim' | 'nao' | ''; // nasceu com a dificuldade?
  quemAjuda: string; // quem ajuda no dia a dia
  quemAcompanha: string; // quem leva / acompanha nos lugares
  precisaLocomocao: 'sim' | 'nao' | ''; // precisa de locomoção / transporte?
  detalhesLocomocao: string; // detalhes da locomoção (ex.: cadeira de rodas, carro adaptado)
}

// Laudo médico (relatório do médico): arquivo guardado só no navegador.
// Vai para a fila de validação do Admin; só o usuário e o admin veem o
// arquivo — nunca é público. Aprovado = o usuário ganha o selo Verificado.
export type StatusLaudo = 'pendente' | 'aprovado' | 'rejeitado';

export interface Laudo {
  id: string;
  nomeArquivo: string;
  tipo: string; // MIME (application/pdf ou image/*)
  dados: string; // data URL (fica só no navegador; nunca vai ao Supabase)
  status: StatusLaudo;
  criadoEm: number;
  resolvidoEm?: number;
}

// ---------- Convites por link (só com convite dá para criar conta) ----------
// Link de convite novo: dura exatamente 12 horas a partir da criação.
// O token, quem convidou, quando foi criado e quando expira ficam
// guardados localmente e são conferidos no cadastro.
export interface ConviteLink {
  id: string;
  token: string; // cv1.<base64url> (simples) ou cv2.<carga>.<hmac> (assinado)
  apresentacao: string; // mensagem curta de apresentação do convidador
  convidadorNome: string;
  convidadorUsuario: string;
  convidadorFoto?: string; // foto real ou nada (nunca foto inventada)
  criadoEm: number;
  expiraEm: number; // validade real assinada/gravada (novos: criadoEm + 12h)
  revogado: boolean;
  recusado?: boolean; // convidado recusou de verdade no servidor
  recusadoEm?: number;
  canceladoAutomatico?: boolean; // expirou sem cadastro e foi cancelado/excluído da vaga
  usos: number; // quantas pessoas já se cadastraram com este link
  assinado?: boolean; // true quando o link foi emitido pelo ParaLelo (cv2, HMAC)
  tokenHash?: string; // SHA-256 do token — casa o link com os aceites do ParaLelo
}

// Carimbo no passaporte do convidador: um por cadastro feito com o
// link dele, com o nome de quem entrou e a data. Os carimbos contam
// para o nível de recompensa (só reconhecimento — nenhum valor em
// dinheiro, desconto ou vantagem material; o concreto é o Leandro
// quem define depois). Carimbo "remoto" é o aceite de um convite em
// OUTRO aparelho: fica guardado aqui como registro, com quem convidou,
// mas NÃO conta para a pontuação de quem recebeu (o carimbo é do
// convidador, não de quem entrou) e só chega ao passaporte de quem
// convidou quando houver o espelho no ParaLelo.
export interface Carimbo {
  id: string;
  conviteId: string;
  convidadoNome: string;
  criadoEm: number;
  remoto?: boolean; // aceite em outro aparelho (não conta na pontuação)
  convidadorNome?: string; // quem convidou (só no carimbo remoto)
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
