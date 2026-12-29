// ParaFala — vozes do ParaLelo. São DUAS vozes diferentes, de propósito
// (Leandro, 2026-12-05), para o usuário saber na hora o que está ouvindo:
//
// (1) VOZ DE CONVERSA / IA — o ALEX (pm_alex, Kokoro-82M, jovem,
// simpático, tom alegre — escolhido pelo Leandro depois de ouvir as
// amostras). É ele quem conversa com o usuário, saúda, pergunta e
// responde. Segunda opção: Dora (pf_dora, feminina jovem e amigável).
// (2) VOZ DE DESCRIÇÃO DE TELA — OUTRA voz, ROBÓTICA: a voz padrão do
// aparelho via speechSynthesis pt-BR, sem tom simpático nem pitch alto.
// É ela que lê a descrição de tela, foto, post ou termo — a voz robótica
// é intencional, para diferenciar na hora quando é a IA falando e quando
// é descrição de tela. NUNCA misturar.
//
// COMO FUNCIONA (decisão técnica, validada em 2026-12-05): o pacote
// kokoro-js 1.2.1 (último no npm) só traz vozes em inglês e o navegador não
// consegue carregar o Alex por ele. Por isso as FRASES FIXAS de conversa
// (saudações, instruções, perguntas, mensagens padrão) são ÁUDIOS
// PRÉ-GERADOS com o modelo Kokoro de verdade, na voz escolhida, entregues
// como arquivos em public/audio/ (gerados por scripts/gerar-voz.mjs) —
// e PRÉ-CARREGADOS na abertura do app, para a fala do Alex começar na
// hora, sem gerar nada na hora (agilidade). CONTEÚDO DINÂMICO de conversa
// usa a voz pt-BR mais simpática do aparelho (speechSynthesis) e nunca é
// apresentado como se fosse o Alex ou a Dora. A DESCRIÇÃO (tela, foto,
// post, termo) usa sempre a voz robótica do aparelho. O app nunca fica
// mudo por causa da voz.

import type { Acessibilidade } from './types';
import {
  TERMO_LGPD_SECOES,
  TEXTO_AUTORIZACAO,
  TEXTO_LEITURA_TERMO_INTRO,
  TEXTO_TERMO_INTRO,
  TEXTO_TRANSICAO_METAVERSO,
} from './lgpd';

export type VozKokoro = 'pm_alex' | 'pf_dora';

export const VOZ_KOKORO_NOME: Record<VozKokoro, string> = {
  pm_alex: 'Alex',
  pf_dora: 'Dora',
};

// HONESTO: os áudios pré-gerados do Alex/Dora (public/audio/) ainda
// NÃO estão no repositório (0/38, aguardando liberação). Enquanto
// isso, quem fala é a voz do aparelho — e a tela diz isso, em vez de
// exibir "Voz Alex/Dora" caindo na voz do aparelho. Só virar true
// quando os arquivos existirem de verdade no repo/deploy.
export const AUDIOS_ALEX_DORA_PUBLICADOS = false;

export function rotuloVozAtual(config: Acessibilidade): string {
  if (config.vozEngine === 'kokoro' && AUDIOS_ALEX_DORA_PUBLICADOS) {
    return config.vozKokoro === 'pm_alex' ? 'Voz Alex' : 'Voz Dora';
  }
  if (config.vozEngine === 'kokoro') {
    return 'Voz do aparelho (Alex/Dora ainda não publicados)';
  }
  return 'Voz do aparelho';
}

const PASTA_VOZ: Record<VozKokoro, string> = {
  pm_alex: 'alex',
  pf_dora: 'dora',
};

const EXT_AUDIO = '.mp3';

export function saudacaoPorHora(data = new Date()): 'bom dia' | 'boa tarde' | 'boa noite' {
  const h = data.getHours();
  if (h >= 5 && h < 12) return 'bom dia';
  if (h >= 12 && h < 18) return 'boa tarde';
  return 'boa noite';
}

// Saudação ditada pelo Leandro (2026-12-05), com o horário certo.
export function textoBoasVindas(data = new Date()): string {
  return (
    `Olá, ${saudacaoPorHora(data)}! Mostre, clique ou fale, ` +
    'que eu vou te ajudar a entrar nesse universo ParaLelo!'
  );
}

export function textoLogin(data = new Date()): string {
  return (
    `Olá, ${saudacaoPorHora(data)}! Você está na tela de entrada do ParaLelo. ` +
    'Aqui você entra com o seu usuário e senha. Conta pessoal nova só abre com link de convite válido. ' +
    'Conta empresarial ou de clínica abre sem convite, com cadastro completo e exigente, e fica aguardando o administrador validar a veracidade dos dados: o uso da rede só é liberado depois da aprovação. ' +
    'Tem os campos usuário e senha, o botão entrar, o botão criar conta, ' +
    'e também a opção de entrar com WhatsApp. Se quiser ouvir de novo, toque no botão Ouvir.'
  );
}

export function textoCriarPerfil(data = new Date()): string {
  return (
    `Olá, ${saudacaoPorHora(data)}! Esta é a tela de cadastro do ParaLelo. ` +
    'Primeiro escolha: conta pessoal, só com convite, ou conta empresarial, para clínica ou empresa, que abre sem convite. ' +
    'O cadastro é completo e exigente: campos com asterisco são obrigatórios e nada é salvo incompleto. ' +
    'Empresa precisa de CNPJ, razão social, responsável, endereço completo, horários e acessibilidade do local. ' +
    'Clínica e saúde precisam também do registro do responsável técnico. ' +
    'A conta empresarial nasce aguardando a validação do administrador e só usa a rede depois de aprovada.'
  );
}

// Despedida SEM o nome (Leandro, 2026-12-07): a saída não fala o nome do usuário.
export function textoSaida(data = new Date()): string {
  return (
    `Até logo! ${saudacaoPorHora(data)[0].toUpperCase() + saudacaoPorHora(data).slice(1)}! ` +
    'Você saiu do ParaLelo. Sair não apaga nada: seus posts, momentos e comunidades continuam guardados. ' +
    'Para voltar, toque em continuar no ParaLelo.'
  );
}

export function textoTestarVoz(data = new Date()): string {
  return `Olá, ${saudacaoPorHora(data)}! Esta é a voz do ParaLelo.`;
}

// ---------- frases fixas -> arquivo de áudio ----------
// A chave é o texto EXATO que o app fala (gerado pelas funções acima).
// Se o texto não está aqui, é conteúdo dinâmico e vai para a voz do aparelho.
function construirMapaAudio(): Map<string, { alex: string; dora: string }> {
  const mapa = new Map<string, { alex: string; dora: string }>();
  const horas = [
    { h: 9, slug: 'bom-dia' },
    { h: 15, slug: 'boa-tarde' },
    { h: 21, slug: 'boa-noite' },
  ];
  const arquivo = (voz: VozKokoro, slug: string) =>
    `/audio/${PASTA_VOZ[voz]}/${slug}${EXT_AUDIO}`;
  const registrar = (texto: string, slug: string) => {
    mapa.set(texto, { alex: arquivo('pm_alex', slug), dora: arquivo('pf_dora', slug) });
  };
  for (const { h, slug } of horas) {
    const data = new Date(2026, 11, 5, h, 0, 0);
    registrar(textoBoasVindas(data), `boas-vindas-${slug}`);
    registrar(textoLogin(data), `login-${slug}`);
    registrar(textoCriarPerfil(data), `criar-perfil-${slug}`);
    // Atenção: os áudios pré-gerados saida-* foram gravados com o texto
    // antigo ("Até logo, Leandro!...") e NÃO batem mais com o texto novo
    // sem nome — até regravarem, a saída cai para a voz do aparelho.
    registrar(textoSaida(data), `saida-${slug}`);
    registrar(textoTestarVoz(data), `testar-voz-${slug}`);
  }
  registrar(TEXTO_TERMO_INTRO, 'termo-intro');
  registrar(TEXTO_AUTORIZACAO, 'autorizacao-pergunta');
  registrar(TEXTO_TRANSICAO_METAVERSO, 'transicao-metaverso');
  return mapa;
}

const MAPA_AUDIO = construirMapaAudio();

// Arquivo de áudio pré-gerado para um texto fixo, ou null (conteúdo dinâmico).
export function audioParaTexto(texto: string, voz: VozKokoro): string | null {
  if (!AUDIOS_ALEX_DORA_PUBLICADOS) return null;
  const entrada = MAPA_AUDIO.get(texto);
  if (!entrada) return null;
  return voz === 'pm_alex' ? entrada.alex : entrada.dora;
}

// Áudio da intro da leitura do termo (voz de conversa — o Alex
// apresentando o termo). As 8 seções do termo são lidas pela voz
// robótica de descrição (ver falarTermoCompleto), não por áudio Kokoro.
export function audioIntroTermo(voz: VozKokoro): string | null {
  if (!AUDIOS_ALEX_DORA_PUBLICADOS) return null;
  return `/audio/${PASTA_VOZ[voz]}/termo-leitura-intro${EXT_AUDIO}`;
}

// Texto falado da leitura do termo (intro + seções) — referência para o teste.
export function textoLeituraTermo(): string {
  return (
    TEXTO_LEITURA_TERMO_INTRO +
    ' ' +
    TERMO_LGPD_SECOES.map((s) => `${s.titulo}. ${s.texto}`).join(' ')
  );
}

// ---------- speechSynthesis: voz de conversa (fallback amigável) ----------
export function vozesAparelhoPtBr(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  try {
    return window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('pt'));
  } catch {
    return [];
  }
}

// Prefere a voz pt-BR mais simpática do aparelho: Google pt-BR, depois
// vozes com nome conhecido, depois qualquer pt-BR.
export function escolherVozAparelho(): SpeechSynthesisVoice | null {
  const vozes = vozesAparelhoPtBr();
  if (vozes.length === 0) return null;
  const pontuar = (v: SpeechSynthesisVoice): number => {
    let p = 0;
    const nome = v.name.toLowerCase();
    if (v.lang.toLowerCase() === 'pt-br') p += 3;
    if (nome.includes('google')) p += 3;
    if (/(maria|luciana|fernanda|heloísa|heloisa|vitória|vitoria|beatriz|ana|luana)/.test(nome)) p += 2;
    if (v.localService) p += 1;
    return p;
  };
  return [...vozes].sort((a, b) => pontuar(b) - pontuar(a))[0];
}

let audioAtual: HTMLAudioElement | null = null;

function pararAudioArquivo(): void {
  if (audioAtual) {
    try {
      audioAtual.pause();
    } catch {
      /* ignora */
    }
    audioAtual = null;
  }
}

export function pararFala(): void {
  pararAudioArquivo();
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  } catch {
    /* ignora */
  }
}

async function tocarArquivo(caminho: string, aguardarFim: boolean): Promise<boolean> {
  try {
    pararAudioArquivo();
    const audio = new Audio(caminho);
    audioAtual = audio;
    await audio.play();
    if (aguardarFim) {
      const terminou = await new Promise<boolean>((resolve) => {
        audio.onended = () => resolve(true);
        audio.onerror = () => resolve(false);
        // Timeout NÃO confirma que ouviu até o fim.
        setTimeout(() => resolve(false), 180000);
      });
      return terminou;
    }
    return true;
  } catch {
    return false;
  }
}

function falarAparelho(
  texto: string,
  config: Acessibilidade,
  aguardarFim = false,
): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    try {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        resolve(false);
        return;
      }
      const synth = window.speechSynthesis;
      synth.cancel();
      const fala = new SpeechSynthesisUtterance(texto);
      fala.lang = 'pt-BR';
      fala.pitch = config.tom || 1.25;
      fala.rate = Math.min(config.velocidade || 0.95, 1.1);
      const preferida = config.vozAparelhoUri
        ? vozesAparelhoPtBr().find((v) => v.voiceURI === config.vozAparelhoUri) || null
        : null;
      fala.voice = preferida || escolherVozAparelho();
      if (aguardarFim) {
        fala.onend = () => resolve(true);
        fala.onerror = () => resolve(false);
        setTimeout(() => resolve(false), 180000);
      }
      synth.speak(fala);
      if (!aguardarFim) resolve(true);
    } catch {
      resolve(false);
    }
  });
}

// ---------- voz ROBÓTICA de descrição de tela ----------
// A descrição de tela, foto, post ou termo usa SEMPRE a voz padrão do
// aparelho, sem preferência por voz simpática e sem pitch alto: tom 1,
// velocidade 1, a primeira voz pt-BR disponível (a voz padrão do aparelho
// é a robótica). É intencional: o usuário diferencia na hora quando é a
// IA falando (Alex) e quando é descrição de tela.
function falarDescricaoAparelho(texto: string, aguardarFim = false): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    try {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        resolve(false);
        return;
      }
      const synth = window.speechSynthesis;
      synth.cancel();
      const fala = new SpeechSynthesisUtterance(texto);
      fala.lang = 'pt-BR';
      fala.pitch = 1;
      fala.rate = 1;
      const vozes = vozesAparelhoPtBr();
      fala.voice = vozes[0] || null; // voz padrão do aparelho
      if (aguardarFim) {
        fala.onend = () => resolve(true);
        fala.onerror = () => resolve(false);
        setTimeout(() => resolve(false), 180000);
      }
      synth.speak(fala);
      if (!aguardarFim) resolve(true);
    } catch {
      resolve(false);
    }
  });
}

// Descreve um texto (tela, foto, post, perfil, link) na voz robótica.
// Retorna 'descricao' se falou, 'nenhum' se não conseguiu.
export async function descrever(
  texto: string,
  config: Acessibilidade,
): Promise<'descricao' | 'nenhum'> {
  if (!config.vozAtiva) return 'nenhum';
  return (await falarDescricaoAparelho(texto)) ? 'descricao' : 'nenhum';
}

// Descreve e só resolve quando a descrição termina (ou falha).
export async function descreverAteFim(
  texto: string,
  config: Acessibilidade,
): Promise<'descricao' | 'nenhum'> {
  if (!config.vozAtiva) return 'nenhum';
  return (await falarDescricaoAparelho(texto, true)) ? 'descricao' : 'nenhum';
}

// Texto das 8 seções do termo (sem a intro) — o que a voz robótica lê.
export function textoSecoesTermo(): string {
  return TERMO_LGPD_SECOES.map((s) => `${s.titulo}. ${s.texto}`).join(' ');
}

// ---------- pré-carregamento (agilidade) ----------
// Pré-carrega os áudios pré-gerados do caminho de entrada e aquece o
// speechSynthesis (getVoices carrega as vozes do aparelho de forma
// assíncrona) para a fala começar na hora, sem espera, ao abrir cada tela.
const audiosPreCarregados = new Set<string>();

export function precarregarAudios(voz: VozKokoro): void {
  if (typeof window === 'undefined' || !AUDIOS_ALEX_DORA_PUBLICADOS) {
    try { window.speechSynthesis?.getVoices(); } catch { /* ignora */ }
    return;
  }
  try {
    window.speechSynthesis?.getVoices();
  } catch {
    /* ignora */
  }
  const slugs = [
    'boas-vindas-bom-dia',
    'boas-vindas-boa-tarde',
    'boas-vindas-boa-noite',
    'autorizacao-pergunta',
    'transicao-metaverso',
    'login-bom-dia',
    'login-boa-tarde',
    'login-boa-noite',
    'criar-perfil-bom-dia',
    'criar-perfil-boa-tarde',
    'criar-perfil-boa-noite',
    'termo-intro',
    'termo-leitura-intro',
  ];
  for (const slug of slugs) {
    const caminho = `/audio/${PASTA_VOZ[voz]}/${slug}${EXT_AUDIO}`;
    if (audiosPreCarregados.has(caminho)) continue;
    audiosPreCarregados.add(caminho);
    try {
      const audio = new Audio(caminho);
      audio.preload = 'auto';
      audio.load();
    } catch {
      /* ignora */
    }
  }
}

// Fala um texto: frase fixa toca o áudio pré-gerado (Alex/Dora); conteúdo
// dinâmico usa a voz do aparelho. Retorna qual motor falou:
// 'kokoro' (áudio pré-gerado) | 'aparelho' | 'nenhum'.
export async function falar(
  texto: string,
  config: Acessibilidade,
): Promise<'kokoro' | 'aparelho' | 'nenhum'> {
  if (!config.vozAtiva) return 'nenhum';
  if (config.vozEngine === 'kokoro') {
    const arquivo = audioParaTexto(texto, config.vozKokoro);
    if (arquivo && (await tocarArquivo(arquivo, false))) return 'kokoro';
  }
  return (await falarAparelho(texto, config)) ? 'aparelho' : 'nenhum';
}

// Fala um texto e só resolve quando a fala termina (ou falha). Usado pelo
// Termo LGPD: o "ouvi" só vale quando a leitura do termo acaba de verdade.
export async function falarAteFim(
  texto: string,
  config: Acessibilidade,
): Promise<'kokoro' | 'aparelho' | 'nenhum'> {
  if (!config.vozAtiva) return 'nenhum';
  if (config.vozEngine === 'kokoro') {
    const arquivo = audioParaTexto(texto, config.vozKokoro);
    if (arquivo && (await tocarArquivo(arquivo, true))) return 'kokoro';
  }
  return (await falarAparelho(texto, config, true)) ? 'aparelho' : 'nenhum';
}

// Saudação de entrada: fala na hora (o áudio já está no app).
// Mantém a assinatura antiga para quem chama.
export async function falarEntrada(
  texto: string,
  config: Acessibilidade,
): Promise<'kokoro' | 'aparelho' | 'nenhum'> {
  return falar(texto, config);
}

// Lê o termo LGPD completo em voz alta. A intro é o Alex apresentando o
// termo (voz de conversa, áudio pré-gerado); as 8 seções são lidas pela
// VOZ ROBÓTICA de descrição — o termo é conteúdo da tela, não conversa.
// Retorna qual motor falou ('descricao' quando a leitura aconteceu).
export async function falarTermoCompleto(
  config: Acessibilidade,
): Promise<'descricao' | 'nenhum'> {
  if (!config.vozAtiva) return 'nenhum';
  const intro = config.vozEngine === 'kokoro' ? audioIntroTermo(config.vozKokoro) : null;
  if (intro) {
    await tocarArquivo(intro, true);
  }
  return (await falarDescricaoAparelho(textoSecoesTermo(), true))
    ? 'descricao'
    : 'nenhum';
}
