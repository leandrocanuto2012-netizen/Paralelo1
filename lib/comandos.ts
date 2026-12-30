// Comandos de voz do ParaFala (Web Speech API). Interpreta o que a
// pessoa falou e devolve a ação: ir para uma aba, ler a tela, ler um
// post, parar a voz ou pedir ajuda. Puro e testável (sem navegador).
// A resposta falada é sempre a voz de conversa (Alex) — nunca a voz
// robótica de descrição; o conteúdo lido (tela/post) usa descrever().

import type { AbaId } from './types';
import { NOMES_ABAS } from './types';

export type AcaoComando =
  | { acao: 'ir-aba'; aba: AbaId; resposta: string }
  | { acao: 'ler-tela'; resposta: string }
  | { acao: 'ler-post'; resposta: string }
  | { acao: 'parar'; resposta: string }
  | { acao: 'ajuda'; resposta: string }
  | { acao: 'desconhecido'; texto: string; resposta: string };

export const TEXTO_AJUDA =
  'Posso te levar para qualquer aba: diga ir para novidades, comunidades, canais, fóruns, amigos, família, médicos, farmácias, terapias, receituário, dicas, convênios, parceiros, mentor, metaverso, redes ou perfil. ' +
  'Diga ler tela para eu descrever a tela, ler post para ouvir o primeiro post do feed, ou parar para eu ficar em silêncio.';

function normalizar(frase: string): string {
  return frase
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const ABAS_POR_PALAVRA: { palavras: string[]; aba: AbaId }[] = [
  { palavras: ['inicio', 'home', 'comeco'], aba: 'inicio' },
  { palavras: ['novidades', 'novidade', 'o que mudou', 'mudancas'], aba: 'novidades' },
  { palavras: ['explorar', 'exploracao'], aba: 'explorar' },
  { palavras: ['comunidades', 'comunidade', 'minhas comunidades'], aba: 'comunidades' },
  { palavras: ['canais', 'canal', 'meus canais', 'live', 'ao vivo'], aba: 'canais' },
  { palavras: ['foruns', 'forum', 'topicos'], aba: 'foruns' },
  { palavras: ['redes', 'whatsapp', 'facebook', 'instagram'], aba: 'redes' },
  { palavras: ['amigos', 'amigo'], aba: 'amigos' },
  { palavras: ['direct', 'mensagens diretas', 'mensagem direta', 'conversas'], aba: 'direct' },
  { palavras: ['familia', 'familiares'], aba: 'familia' },
  { palavras: ['medicos', 'medico', 'profissionais', 'profissional', 'doutor', 'doutora'], aba: 'medicos' },
  { palavras: ['farmacias', 'farmacia'], aba: 'farmacias' },
  { palavras: ['clinicas', 'clinica', 'consultorio'], aba: 'clinicas' },
  { palavras: ['terapias', 'terapia', 'fisioterapia', 'fisioterapeuta'], aba: 'terapias' },
  { palavras: ['receituario', 'receita', 'receitas', 'meus remedios'], aba: 'receituario' },
  { palavras: ['dicas personalizadas', 'dicas', 'dica'], aba: 'dicas' },
  { palavras: ['convenios', 'convenio', 'parceiros', 'parceiro', 'beneficios', 'descontos'], aba: 'convenios' },
  { palavras: ['mentor', 'mentoria'], aba: 'mentor' },
  { palavras: ['metaverso', 'planetas', 'sistema solar'], aba: 'metaverso' },
  { palavras: ['banco', 'gov', 'governo', 'servicos'], aba: 'servicos' },
  { palavras: ['salvos', 'salvo'], aba: 'salvos' },
  { palavras: ['perfil', 'minha conta', 'conta'], aba: 'perfil' },
  { palavras: ['admin', 'administrador', 'moderacao', 'administracao'], aba: 'admin' },
];

export function interpretarComando(frase: string): AcaoComando {
  const t = normalizar(frase);
  if (!t) {
    return { acao: 'desconhecido', texto: frase, resposta: 'Não ouvi nada. Toque no microfone e fale de novo.' };
  }
  if (/\b(ajuda|comandos|o que voce pode fazer|o que pode fazer)\b/.test(t)) {
    return { acao: 'ajuda', resposta: TEXTO_AJUDA };
  }
  if (/\b(parar|pare|silencio|calar|cala)\b/.test(t)) {
    return { acao: 'parar', resposta: 'Parando a voz.' };
  }
  if (/(ler|leia|descrever|descreva) (a )?tela/.test(t)) {
    return { acao: 'ler-tela', resposta: 'Vou descrever a tela para você.' };
  }
  if (/(ler|leia) (o )?post/.test(t) || /(ler|leia) (a )?publicacao/.test(t)) {
    return { acao: 'ler-post', resposta: 'Vou ler o primeiro post do feed.' };
  }
  const tokens = t.split(' ');
  for (const { palavras, aba } of ABAS_POR_PALAVRA) {
    const achou = palavras.some((p) => (p.includes(' ') ? t.includes(p) : tokens.includes(p)));
    if (achou) {
      return { acao: 'ir-aba', aba, resposta: `Indo para ${NOMES_ABAS[aba]}.` };
    }
  }
  return {
    acao: 'desconhecido',
    texto: frase,
    resposta: 'Não entendi. Diga ajuda para ouvir o que eu posso fazer.',
  };
}
