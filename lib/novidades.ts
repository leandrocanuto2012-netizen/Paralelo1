// Novidades do ParaLelo — a lista vive SÓ aqui. Para anunciar algo novo,
// acrescente um item no topo de NOVIDADES (mais recente primeiro) com
// data, título curto e texto em linguagem simples. A tela "Novidades"
// (components/Novidades.tsx) monta a órbita a partir desta lista, e a
// descrição por voz lê daqui também. Nada de inventar: só entra o que
// já está no ar de verdade.

export interface Novidade {
  id: string;
  data: string; // como aparece na tela, ex.: '28 de dezembro de 2026'
  titulo: string;
  texto: string; // linguagem simples, frases curtas
  // Nome curto do "planeta" na órbita (uma ou duas palavras).
  planeta: string;
}

export const NOVIDADES: Novidade[] = [
  {
    id: 'conta-empresarial-cadastro-2026-12-28',
    data: '28 de dezembro de 2026',
    titulo: 'Conta empresarial e cadastro completo',
    texto:
      'Agora, no cadastro, você escolhe conta pessoal ou empresarial, estilo clínica. ' +
      'O cadastro ficou completo e exigente: campo obrigatório marcado, formato conferido ' +
      'e erro claro em cada campo. E a live do canal, ao encerrar, você escolhe salvar no canal ou descartar.',
    planeta: 'Empresa',
  },
  {
    id: 'live-canal-2026-12-28',
    data: '28 de dezembro de 2026',
    titulo: 'Live dentro do Canal, com chat',
    texto:
      'Dentro do seu canal, agora você inicia uma live. ' +
      'Os membros entram, veem quem está online, conversam no chat durante a live ' +
      'e reagem com Amei, Curti e Boa ideia. ' +
      'A transmissão de vídeo para todos ainda depende de conectar um serviço — a tela avisa, sem fingir.',
    planeta: 'Live',
  },
  {
    id: 'canal-video-podcast-2026-12-28',
    data: '28 de dezembro de 2026',
    titulo: 'Vídeo, mensagem e podcast no Canal',
    texto:
      'No seu canal, agora você publica mensagem, vídeo e podcast. ' +
      'É só abrir o canal, escolher o que quer publicar, escrever o título e a descrição, ' +
      'colar o link ou escolher o arquivo. Os assinantes veem e ouvem ali mesmo.',
    planeta: 'Canal',
  },
  {
    id: 'convenios-parceiros-2026-12-28',
    data: '28 de dezembro de 2026',
    titulo: 'Convênios e Parceiros',
    texto:
      'Chegou a tela de Convênios e Parceiros. ' +
      'Ela começa vazia, sem inventar desconto nenhum. ' +
      'Quando um convênio ou parceiro for fechado de verdade, ' +
      'ele aparece ali com o benefício, como usar e a validade.',
    planeta: 'Convênios',
  },
  {
    id: 'comunidades-canais-2026-12-28',
    data: '28 de dezembro de 2026',
    titulo: 'Crie sua Comunidade e seu Canal',
    texto:
      'Agora você cria a sua própria comunidade e o seu próprio canal. ' +
      'Na comunidade, todos os membros participam e publicam juntos. ' +
      'No canal, só você e os admins transmitem os avisos, e os assinantes acompanham. ' +
      'Dá para convidar pelo WhatsApp, escolher quem é admin e excluir quem não deve ficar.',
    planeta: 'Comunidade',
  },
  {
    id: 'saude-2026-12-28',
    data: '28 de dezembro de 2026',
    titulo: 'Farmácias, Terapias, Receituário e Dicas',
    texto:
      'Logo abaixo de Médicos, chegaram quatro telas novas de saúde. ' +
      'Em Farmácias e Terapias, você guarda quem acompanha você. ' +
      'No Receituário, os remédios da sua receita, do jeito que o médico escreveu. ' +
      'E em Dicas personalizadas, as dicas que os profissionais deram para você. ' +
      'Tudo começa vazio: só entra o que você escrever.',
    planeta: 'Saúde',
  },
  {
    id: 'novidades-2026-12-28',
    data: '28 de dezembro de 2026',
    titulo: 'Chegou a tela de Novidades',
    texto:
      'Agora você tem um lugar só para saber o que mudou no ParaLelo. ' +
      'Cada novidade é um planeta girando em volta do sol. ' +
      'Toque em "Ouvir esta novidade" para escutar, ou em "Ouvir todas" para ouvir tudo de uma vez.',
    planeta: 'Novidades',
  },
  {
    id: 'celular-2026-12-28',
    data: '28 de dezembro de 2026',
    titulo: 'Telas melhores no celular',
    texto:
      'O ParaLelo ficou mais fácil de usar no celular. ' +
      'Os botões ficaram grandes, para tocar sem errar. ' +
      'Nada mais rola para o lado, e o menu de baixo ficou fácil de ler.',
    planeta: 'Celular',
  },
  {
    id: 'inicio-explorar-2026-12-28',
    data: '28 de dezembro de 2026',
    titulo: 'Início e Explorar corrigidos',
    texto:
      'O Início e o Explorar voltaram a abrir direitinho, ' +
      'mesmo para quem já usava o ParaLelo antes. ' +
      'Seu perfil antigo continua valendo, sem perder nada.',
    planeta: 'Início',
  },
  {
    id: 'sem-encontros-2026-12-28',
    data: '28 de dezembro de 2026',
    titulo: 'A aba Encontros saiu',
    texto:
      'Tiramos a aba Encontros do menu. ' +
      'Ela não fazia falta e só ocupava espaço. ' +
      'O resto continua igual: amigos, convites e o seu feed.',
    planeta: 'Menu',
  },
  {
    id: 'login-feed-banco-2026-12-28',
    data: '28 de dezembro de 2026',
    titulo: 'Login de verdade e feed no ParaLelo',
    texto:
      'Agora o login é de verdade, guardado na sua conta. ' +
      'E o feed também: o que você publica fica salvo no ParaLelo, ' +
      'não só no seu aparelho.',
    planeta: 'Conta',
  },
];

// Texto que a voz de descrição (aparelho) lê para uma novidade.
export function textoDaNovidade(n: Novidade): string {
  return `${n.data}. ${n.titulo}. ${n.texto}`;
}

// Texto que a voz de descrição lê para a lista inteira.
export function textoDeTodasNovidades(lista: Novidade[] = NOVIDADES): string {
  if (lista.length === 0) return 'Ainda não tem nenhuma novidade por aqui.';
  const cabeca =
    lista.length === 1
      ? 'Tem 1 novidade no ParaLelo.'
      : `Tem ${lista.length} novidades no ParaLelo, da mais nova para a mais antiga.`;
  return [cabeca, ...lista.map(textoDaNovidade)].join(' ');
}
