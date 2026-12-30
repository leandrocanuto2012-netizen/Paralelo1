// ParaTela — descrição da tela atual em texto, para a voz ROBÓTICA de
// descrição ler em voz alta (descrever()). Puro e testável: recebe a aba
// e os números da tela e devolve a frase com título, conteúdos e botões
// principais. Não inventa nada: os números vêm do estado real do app.

import type { AbaId } from './types';

export interface DadosTela {
  posts: number;
  topicos: number;
  amigos: number;
  familiares: number;
  medicos: number;
  farmacias: number;
  terapias: number;
  receituario: number;
  dicas: number;
  convenios: number;
  mentor: string | null;
  salvos: number;
  comunidades: number;
  minhasComunidades: number;
  meusCanais: number;
  redesConectadas: number;
}

export function descricaoDaAba(aba: AbaId, d: DadosTela): string {
  switch (aba) {
    case 'inicio':
      return `Você está no Início. Tem ${d.posts} posts no feed. Botões principais: escrever um post, criar um momento, reagir com Amei, Curti ou Boa ideia, comentar e salvar.`;
    case 'novidades':
      return 'Você está em Novidades. Aqui ficam as novidades do ParaLelo, da mais nova para a mais antiga, como planetas girando em volta do sol. Botões: ouvir todas as novidades, parar de ouvir e ouvir esta novidade em cada cartão.';
    case 'explorar':
      return `Você está em Explorar. Tem ${d.comunidades} comunidades. Botões: entrar ou sair de uma comunidade.`;
    case 'comunidades':
      return `Você está em Comunidades. Tem ${d.minhasComunidades} comunidades criadas por você, além das comunidades do ParaLelo no Explorar. Botões: criar comunidade com nome, descrição, foto, privacidade e regras; dentro dela, convidar membros, excluir membro e publicar.`;
    case 'canais':
      return `Você está em Canais. Tem ${d.meusCanais} canais criados por você. Canal é transmissão: só o dono e os admins publicam. Botões: criar canal, convidar assinantes e admins, excluir assinante, publicar mensagem, vídeo e podcast, e iniciar live dentro do canal com chat online.`;
    case 'foruns':
      return `Você está em Fóruns. Tem ${d.topicos} tópicos neste aparelho. Botões: procurar fórum existente no banco, mural de avisos gravado no banco, criar tópico, responder e ouvir a audiodescrição.`;
    case 'redes':
      return `Você está em Redes. Aqui ficam o WhatsApp, com broadcast e conexão, e os links do Facebook, Instagram, YouTube, TikTok, LinkedIn, X e Telegram. Tem ${d.redesConectadas} redes conectadas.`;
    case 'amigos':
      return `Você está em Amigos. Tem ${d.amigos} amigos na lista. Botões: adicionar amigo pelo nome e remover.`;
    case 'direct':
      return 'Você está no Direct, as mensagens diretas gravadas no banco. Botões: buscar pessoa pelo nome ou @ para conversar, abrir uma conversa, enviar mensagem, ouvir a conversa, bloquear e denunciar mensagem.';
    case 'familia':
      return `Você está em Família. Tem ${d.familiares} familiares na lista. Botões: adicionar familiar com nome e parentesco e remover.`;
    case 'medicos':
      return 'Você está em Médicos e Profissionais. Aqui você procura médico ou clínica com registro profissional, cadastrado e aprovado no banco, por nome, arroba, especialidade ou cidade.';
    case 'farmacias':
      return 'Você está em Farmácias. Aqui você procura farmácia realmente cadastrada e aprovada no banco, por nome, arroba, especialidade ou cidade. Nada inventado e sem cadastrar digitando nome.';
    case 'clinicas':
      return 'Você está em Clínicas. Aqui você procura clínica realmente cadastrada e aprovada no banco, por nome, arroba, especialidade ou cidade. Nada inventado e sem cadastrar digitando nome.';
    case 'terapias':
      return `Você está em Terapias. Tem ${d.terapias} terapias na lista. Botões: adicionar com nome, tipo de terapia e contato, ouvir e remover.`;
    case 'receituario':
      return `Você está no Receituário. Tem ${d.receituario} remédios da sua receita guardados. Botões: adicionar copiando a receita, ouvir e remover. Atenção: o receituário não substitui a orientação do médico nem do farmacêutico.`;
    case 'dicas':
      return `Você está em Dicas personalizadas. Tem ${d.dicas} dicas guardadas. Botões: adicionar a dica que um profissional deu para você, ouvir e remover. O ParaLelo não cria dica médica.`;
    case 'convenios':
      return `Você está em Convênios e Parceiros. Tem ${d.convenios} cadastrados. Botões: cadastrar com nome, tipo, categoria, benefício, como usar, contato e validade; ouvir e remover. Nenhum convênio inventado.`;
    case 'mentor':
      return d.mentor
        ? `Você está em Mentor. Seu mentor é ${d.mentor}. Botões: guardar orientação, ouvir e remover.`
        : 'Você está em Mentor. Procure um mentor cadastrado no banco que se declarou mentor, por nome, arroba ou área.';
    case 'metaverso':
      return `Você está no Metaverso. No meio fica você, com o nome ParaLelo. Ao redor giram as suas redes como planetas: ${d.redesConectadas} conectadas. Toque num planeta para abrir aquela rede.`;
    case 'servicos':
      return 'Você está em Banco e Governo. Aqui ficam os seus links de banco e do governo. Botões: salvar link e remover.';
    case 'salvos':
      return `Você está em Salvos. Tem ${d.salvos} posts salvos.`;
    case 'perfil':
      return 'Você está no Perfil. Aqui ficam os seus dados, a acessibilidade, o Supabase e o termo de uso. Botões: ouvir perfil, editar perfil, testar a voz e sair.';
    case 'admin':
      return 'Você está na área Admin. Painel simples, sem voz: alertas, fila de denúncias, acessos, usuários, posts, comentários, bloqueios, convites e histórico.';
  }
}
