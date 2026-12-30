// ParaVivo — vídeos instantâneos de até 30 segundos.
// Lógica pura (sem câmera aqui): limite, contagem, validação e publicação.
// O vídeo publicado vira um Momento e aparece na seção Momentos.
// O vídeo fica guardado local no aparelho (data URL, localStorage).
// Sem vídeo inventado: só entra o que a pessoa gravou.
import { Momento } from './types';
import { novoId } from './types';
import { TAMANHO_MAX_VIDEO_BYTES, validarVideo, videoCabeNoArmazenamento } from './store';

// Re-exporta para quem importa tudo do ParaVivo (testes incluídos).
export { TAMANHO_MAX_VIDEO_BYTES, validarVideo, videoCabeNoArmazenamento };

// Limite de duração do ParaVivo, em segundos.
export const LIMITE_PARAVIVO_SEGUNDOS = 30;

// Atingiu (ou passou) o limite: a gravação deve parar sozinha.
export function devePararGravacao(segundosDecorridos: number): boolean {
  return segundosDecorridos >= LIMITE_PARAVIVO_SEGUNDOS;
}

// Quantos segundos ainda faltam na contagem (nunca abaixo de 0).
export function segundosRestantes(segundosDecorridos: number): number {
  return Math.max(0, LIMITE_PARAVIVO_SEGUNDOS - segundosDecorridos);
}

// O vídeo gravado pode ser publicado? Precisa ter duração maior que 0 e
// no máximo 30 segundos.
export function podePublicarParaVivo(duracaoSegundos: number): boolean {
  return duracaoSegundos > 0 && duracaoSegundos <= LIMITE_PARAVIVO_SEGUNDOS;
}

// Aviso honesto quando o navegador não permite a câmera.
export const MENSAGEM_SEM_CAMERA =
  'Não consegui abrir a câmera neste navegador ou aparelho. Verifique a permissão da câmera e tente de novo.';

// Publica o vídeo gravado no ParaVivo: ele entra na lista de Momentos
// (com o vídeo e a duração) e aparece na seção Momentos do Início.
export function publicarParaVivo(
  momentos: Momento[],
  input: { video: string; duracaoSegundos: number; texto?: string; moderacao?: Momento['moderacao'] },
): Momento[] {
  if (!podePublicarParaVivo(input.duracaoSegundos)) {
    throw new Error('O vídeo do ParaVivo precisa ter de 1 a 30 segundos.');
  }
  const erroVideo = validarVideo(input.video);
  if (erroVideo) throw new Error(erroVideo);
  const momento: Momento = {
    id: novoId(),
    texto: input.texto?.trim() || undefined,
    video: input.video,
    duracao: Math.round(input.duracaoSegundos),
    moderacao: input.moderacao,
    criadoEm: Date.now(),
  };
  return [momento, ...momentos];
}
