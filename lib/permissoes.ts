// Configuração de permissões do aparelho (pedido do Leandro, 29/12):
// ao abrir o ParaLelo, oferecer configurar as permissões que o app usa
// — microfone, câmera, vídeo, tela, contatos e notificações — chamando
// de verdade as permissões do navegador, uma a uma, depois do toque de
// consentimento. Nada é pedido antes desse toque, e negar ou pular não
// trava a entrada.
//
// Honestidade: cada item volta concedida / negada / não suportada neste
// aparelho. Contatos (Contact Picker) e compartilhamento de tela
// (getDisplayMedia) não existem em todo navegador/aparelho — nesses
// casos o retorno é "não suportada", sem selo falso. Stream aberto só
// para testar a permissão é parado na hora: câmera e microfone não
// ficam ligados.

export type PermissaoId =
  | 'microfone'
  | 'camera'
  | 'video'
  | 'tela'
  | 'contatos'
  | 'notificacoes';

export type StatusPermissao =
  | 'pendente'
  | 'pedindo'
  | 'concedida'
  | 'negada'
  | 'nao-suportada';

export interface ItemPermissao {
  id: PermissaoId;
  titulo: string;
  paraQueServe: string;
}

export const ITENS_PERMISSAO: ItemPermissao[] = [
  {
    id: 'microfone',
    titulo: 'Microfone',
    paraQueServe: 'Para o ParaFala ouvir você e responder falando.',
  },
  {
    id: 'camera',
    titulo: 'Câmera',
    paraQueServe: 'Para o ParaLook descrever quem está na sua frente e tirar foto.',
  },
  {
    id: 'video',
    titulo: 'Vídeo com som',
    paraQueServe: 'Para gravar vídeo no ParaVivo e transmitir ao vivo no canal.',
  },
  {
    id: 'tela',
    titulo: 'Compartilhar a tela',
    paraQueServe: 'Para mostrar sua tela numa chamada ou transmissão, quando o aparelho permite.',
  },
  {
    id: 'contatos',
    titulo: 'Contatos',
    paraQueServe: 'Para escolher pessoas da sua agenda ao convidar, quando o aparelho permite. O ParaLelo não guarda sua agenda.',
  },
  {
    id: 'notificacoes',
    titulo: 'Notificações',
    paraQueServe: 'Para o aparelho avisar quando chegar novidade para você.',
  },
];

export function rotuloStatusPermissao(status: StatusPermissao): string {
  switch (status) {
    case 'concedida':
      return 'Permitida ✓';
    case 'negada':
      return 'Não permitida agora';
    case 'nao-suportada':
      return 'Não existe neste aparelho/navegador';
    case 'pedindo':
      return 'Pedindo… olhe o aviso do aparelho';
    default:
      return 'Ainda não pedida';
  }
}

// Ambiente injetável: no app vem do navegador; no teste, é simulado
// para provar conceder/negar/não suportado sem aparelho de verdade.
export interface AmbientePermissoes {
  getUserMedia?: (constraints: { audio?: boolean; video?: boolean }) => Promise<{
    getTracks: () => { stop: () => void }[];
  }>;
  getDisplayMedia?: (constraints: { video?: boolean }) => Promise<{
    getTracks: () => { stop: () => void }[];
  }>;
  selecionarContatos?: () => Promise<unknown>;
  notificacaoAtual?: () => 'granted' | 'denied' | 'default' | null;
  pedirNotificacao?: () => Promise<'granted' | 'denied' | 'default'>;
}

export function ambienteDoNavegador(): AmbientePermissoes {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return {};
  const md = navigator.mediaDevices;
  const nav = navigator as Navigator & {
    contacts?: { select: (props: string[], opts?: { multiple?: boolean }) => Promise<unknown> };
  };
  return {
    getUserMedia: md?.getUserMedia ? (c) => md.getUserMedia(c) : undefined,
    getDisplayMedia: md?.getDisplayMedia ? (c) => md.getDisplayMedia(c) : undefined,
    selecionarContatos: nav.contacts?.select
      ? () => nav.contacts!.select(['name', 'tel'], { multiple: false })
      : undefined,
    notificacaoAtual: () =>
      typeof Notification === 'undefined' ? null : Notification.permission,
    pedirNotificacao:
      typeof Notification === 'undefined'
        ? undefined
        : () => Notification.requestPermission(),
  };
}

function pararStream(stream: { getTracks: () => { stop: () => void }[] } | null | undefined) {
  try {
    stream?.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {
        /* track já parada */
      }
    });
  } catch {
    /* nada a parar */
  }
}

export async function pedirPermissao(
  id: PermissaoId,
  amb: AmbientePermissoes,
): Promise<StatusPermissao> {
  try {
    switch (id) {
      case 'microfone': {
        if (!amb.getUserMedia) return 'nao-suportada';
        const s = await amb.getUserMedia({ audio: true, video: false });
        pararStream(s);
        return 'concedida';
      }
      case 'camera': {
        if (!amb.getUserMedia) return 'nao-suportada';
        const s = await amb.getUserMedia({ audio: false, video: true });
        pararStream(s);
        return 'concedida';
      }
      case 'video': {
        if (!amb.getUserMedia) return 'nao-suportada';
        const s = await amb.getUserMedia({ audio: true, video: true });
        pararStream(s);
        return 'concedida';
      }
      case 'tela': {
        if (!amb.getDisplayMedia) return 'nao-suportada';
        const s = await amb.getDisplayMedia({ video: true });
        pararStream(s);
        return 'concedida';
      }
      case 'contatos': {
        if (!amb.selecionarContatos) return 'nao-suportada';
        // Abre o seletor do aparelho; o que a pessoa escolher NÃO é
        // guardado — aqui é só chamar a permissão/configuração.
        await amb.selecionarContatos();
        return 'concedida';
      }
      case 'notificacoes': {
        const atual = amb.notificacaoAtual ? amb.notificacaoAtual() : null;
        if (atual === null) return 'nao-suportada';
        if (atual === 'granted') return 'concedida';
        if (atual === 'denied') return 'negada';
        if (!amb.pedirNotificacao) return 'nao-suportada';
        const r = await amb.pedirNotificacao();
        return r === 'granted' ? 'concedida' : 'negada';
      }
    }
  } catch {
    // Negou, cancelou o seletor ou o aparelho recusou: retorno honesto,
    // sem selo de concedida e sem travar a entrada.
    return 'negada';
  }
}

export type ResultadoPermissoes = Record<PermissaoId, StatusPermissao>;

export function resultadoInicial(): ResultadoPermissoes {
  return {
    microfone: 'pendente',
    camera: 'pendente',
    video: 'pendente',
    tela: 'pendente',
    contatos: 'pendente',
    notificacoes: 'pendente',
  };
}

// Pede uma a uma, na ordem da tela, avisando o progresso para a pessoa
// acompanhar item por item enquanto os avisos do aparelho aparecem.
export async function pedirTodasPermissoes(
  amb: AmbientePermissoes,
  onProgresso?: (id: PermissaoId, status: StatusPermissao) => void,
): Promise<ResultadoPermissoes> {
  const resultado = resultadoInicial();
  for (const item of ITENS_PERMISSAO) {
    onProgresso?.(item.id, 'pedindo');
    const status = await pedirPermissao(item.id, amb);
    resultado[item.id] = status;
    onProgresso?.(item.id, status);
  }
  return resultado;
}

// ---------- guardar que já foi oferecida/feita neste aparelho ----------
export const CHAVE_PERMISSOES_CONFIG = 'paralelo-permissoes-config-v1';

export interface RegistroPermissoes {
  oferecidaEm: number;
  pulou: boolean;
  resultado: ResultadoPermissoes | null;
}

export function deveOferecerPermissoes(guardado: unknown): boolean {
  if (!guardado || typeof guardado !== 'object') return true;
  const r = guardado as Partial<RegistroPermissoes>;
  return typeof r.oferecidaEm !== 'number';
}

export function registroPermissoes(
  resultado: ResultadoPermissoes | null,
  pulou: boolean,
  agora = Date.now(),
): RegistroPermissoes {
  return { oferecidaEm: agora, pulou, resultado };
}

export function textoConfigurarPermissoes(): string {
  return (
    'Configurar as permissões do ParaLelo neste aparelho. ' +
    'Microfone para o ParaFala ouvir você. Câmera para o ParaLook. ' +
    'Vídeo com som para gravar e transmitir ao vivo. Compartilhar a tela, ' +
    'contatos e notificações, quando o aparelho permite. ' +
    'Toque em Permitir e configurar para o aparelho pedir uma a uma, ' +
    'ou em Agora não para entrar sem configurar. Negar não trava sua entrada.'
  );
}
