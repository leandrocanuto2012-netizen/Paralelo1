// Termo de Uso e Privacidade — LGPD (Lei Geral de Proteção de Dados).
//
// O termo aparece na tela de entrada ANTES de criar a conta ou entrar.
// O usuário precisa consumir o termo de um dos três jeitos (ouvir, Libras
// ou ler) e só então aparece o botão "Concordo com o termo". O consentimento
// fica registrado com data, hora e o modo usado (localStorage + registro
// local). Texto curto, em linguagem simples.

export const VERSAO_TERMO = 'v1';

export type ModoTermo = 'ouvir' | 'libras' | 'ler';

export interface ConsentimentoLGPD {
  versao: string;
  dataHora: string; // ISO
  modo: ModoTermo;
}

export const MODO_TERMO_NOME: Record<ModoTermo, string> = {
  ouvir: 'ouvindo o termo',
  libras: 'interpretando o termo em Libras',
  ler: 'lendo o termo',
};

// Texto do termo (linguagem simples). Cobre: dados coletados, para que
// servem, nada vendido a terceiros, direito de pedir a exclusão dos dados
// e o contato do responsável.
export const TERMO_LGPD_SECOES: { titulo: string; texto: string }[] = [
  {
    titulo: 'O que é o ParaLelo',
    texto:
      'O ParaLelo é a rede social do Universo ParaLelo, feita para todo mundo participar: ' +
      'quem ouve, quem vê, quem usa Libras e quem usa o toque. Este termo explica, em linguagem simples, ' +
      'quais dados a gente guarda, para que servem e quais são os seus direitos.',
  },
  {
    titulo: 'Quais dados são coletados',
    texto:
      'Quando você cria o perfil, a gente guarda: seu nome, seu @ (nome de usuário), sua foto, sua cidade, ' +
      'sua bio (a frase sobre você), seus posts, seus comentários, seus momentos, seus tópicos nos fóruns, ' +
      'as comunidades que você participa, os links de banco e governo que você salva e o número do WhatsApp ' +
      'que você conectar — do número, a gente só mostra a versão mascarada, com o meio escondido.',
  },
  {
    titulo: 'Para que os dados servem',
    texto:
      'Os dados servem só para a rede funcionar para você: mostrar os seus posts, lembrar as suas ' +
      'comunidades, guardar as suas configurações de acessibilidade (voz, Libras, contraste e tamanho da letra) ' +
      'e deixar você entrar de novo sem perder nada. Nada é usado para outro fim.',
  },
  {
    titulo: 'Onde os dados ficam',
    texto:
      'Os dados ficam guardados no seu próprio aparelho (no navegador). Se o Supabase estiver configurado, ' +
      'uma cópia simples também vai para lá, só para espelhar: as fotos nunca saem do aparelho e o número ' +
      'do WhatsApp nunca vai inteiro, só mascarado. Sem o Supabase, o app funciona inteiro mesmo assim.',
  },
  {
    titulo: 'Nada é vendido a terceiros',
    texto:
      'A gente não vende, não aluga e não entrega os seus dados para nenhuma outra empresa ou pessoa. ' +
      'Seus dados não são usados para propaganda de terceiros.',
  },
  {
    titulo: 'Você pode pedir a exclusão dos dados',
    texto:
      'Você pode apagar todos os seus dados quando quiser, direto no app: vá em Perfil, no final da página, ' +
      'e toque em "Apagar todos os meus dados". Isso apaga perfil, posts, momentos, tópicos, links e a conta ' +
      'deste aparelho na hora. Você também pode pedir a exclusão falando com o responsável pelo contato abaixo.',
  },
  {
    titulo: 'Responsável e contato',
    texto:
      'O responsável pelo ParaLelo é Leandro Canuto. Para falar sobre os seus dados, tirar dúvidas ou pedir ' +
      'a exclusão, chame no WhatsApp: (41) 98486-5913.',
  },
  {
    titulo: 'Concordância',
    texto:
      'Ao tocar em "Concordo com o termo", você confirma que leu, ouviu ou viu este termo em Libras e concorda ' +
      'com ele. Se não concordar, não dá para criar a conta nem entrar no ParaLelo. Você pode rever este termo ' +
      'quando quiser em Perfil, no final da página.',
  },
];

export const TERMO_LGPD_TEXTO: string = TERMO_LGPD_SECOES.map(
  (s) => `${s.titulo}. ${s.texto}`,
).join(' ');

// Intro curta da tela do termo (o que o app fala ao abrir a tela).
export const TEXTO_TERMO_INTRO =
  'Antes de entrar no ParaLelo, você precisa conhecer o Termo de Uso e Privacidade. ' +
  'Você pode escutar o termo, ver o termo em Libras ou ler o texto na tela. ' +
  'Depois de conhecer o termo de um desses jeitos, aparece o botão Concordo com o termo, para você continuar.';

// Intro da leitura completa do termo (sem saudação de horário: o áudio
// pré-gerado é um só para qualquer hora).
export const TEXTO_LEITURA_TERMO_INTRO =
  'Olá! Antes de entrar no ParaLelo, você precisa conhecer o Termo de Uso e Privacidade. ' +
  'Eu vou ler o termo completo para você.';

// Versão falada do termo (intro da leitura + texto). A voz lê o termo completo.
export function textoTermoParaFala(): string {
  return TEXTO_LEITURA_TERMO_INTRO + ' ' + TERMO_LGPD_TEXTO;
}

// ---------- autorização para gravar os dados (entrada do app) ----------
// Depois da saudação e da escolha da acessibilidade, antes de entrar no
// universo, o app pede autorização para gravar os dados. Sem autorização,
// não entra e não grava nada. Faz parte do consentimento LGPD, junto
// com o termo.

// Pergunta falada (voz do Alex) e mostrada na tela, com Libras.
export const TEXTO_AUTORIZACAO =
  'Você autoriza o Universo ParaLelo a gravar e guardar os seus dados? ' +
  'O ParaLelo grava os dados do seu perfil, as suas preferências de acessibilidade, ' +
  'os seus comandos de voz e os seus gestos, só para personalizar o app para você. ' +
  'Nada é vendido para ninguém. Sem a sua autorização, o app não grava nada e não dá para entrar.';

// Transição depois do "Concordo" (voz do Alex).
export const TEXTO_TRANSICAO_METAVERSO = 'Bora comigo, conhecer esse metaverso!';

export interface AutorizacaoGravacao {
  versao: string;
  dataHora: string; // ISO
}

export function registrarAutorizacao(agora: Date = new Date()): AutorizacaoGravacao {
  return { versao: VERSAO_TERMO, dataHora: agora.toISOString() };
}

export function autorizacaoValida(
  a: AutorizacaoGravacao | null | undefined,
  versao: string = VERSAO_TERMO,
): boolean {
  if (!a) return false;
  if (a.versao !== versao) return false;
  if (!a.dataHora || Number.isNaN(Date.parse(a.dataHora))) return false;
  return true;
}

// ---------- registro do consentimento (lógica pura, testável) ----------
export function registrarConsentimento(
  modo: ModoTermo,
  agora: Date = new Date(),
): ConsentimentoLGPD {
  return { versao: VERSAO_TERMO, dataHora: agora.toISOString(), modo };
}

export function consentimentoValido(
  c: ConsentimentoLGPD | null | undefined,
  versao: string = VERSAO_TERMO,
): boolean {
  if (!c) return false;
  if (c.versao !== versao) return false;
  if (!c.dataHora || Number.isNaN(Date.parse(c.dataHora))) return false;
  return c.modo === 'ouvir' || c.modo === 'libras' || c.modo === 'ler';
}

// Sem consentimento válido não entra: nem login, nem cadastro,
// nem WhatsApp, nem entrada direta.
export function podeEntrar(c: ConsentimentoLGPD | null | undefined): boolean {
  return consentimentoValido(c);
}

export function formatarConsentimento(c: ConsentimentoLGPD): string {
  try {
    const d = new Date(c.dataHora);
    const data = d.toLocaleDateString('pt-BR');
    const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    return `${data} às ${hora} (${MODO_TERMO_NOME[c.modo]})`;
  } catch {
    return c.dataHora;
  }
}
