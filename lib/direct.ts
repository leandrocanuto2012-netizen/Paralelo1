// Direct do ParaLelo — mensagens diretas entre usuários da rede.
// Regra do Leandro: sem dado mentiroso, tudo conecta no ParaLelo. Aqui
// não existe conversa local fingindo rede: identidade é o usuário do
// banco (profiles.id = auth.users.id), enviar só vira "enviada" depois
// que o banco confirma, e falha aparece como erro sem marcar enviado.
// Anexo/foto fica para lote seguinte (declarado) — texto primeiro.

export type CategoriaErroDirect = 'sessao' | 'perfil' | 'permissao' | 'sql' | 'timeout' | 'rede' | 'banco';

export interface DiagnosticoDirect {
  operacao: string;
  categoria: CategoriaErroDirect;
  status?: number;
  codigo?: string;
  mensagemAdmin: string;
  em: number;
}

export interface PessoaDirect {
  id: string; // profiles.id (uuid do ParaLelo)
  nome: string;
  usuario?: string; // @handle
}

export interface ConversaDirect {
  id: string;
  participanteA: string;
  participanteB: string;
  outraPessoa: PessoaDirect;
  ultimaMensagem: string | null;
  ultimaEm: number | null;
  atualizadaEm: number;
}

export interface MensagemDirect {
  id: string;
  conversaId: string;
  autorId: string;
  texto: string;
  criadoEm: number;
  lidaEm: number | null;
}

// Cliente do ParaLelo injetável: no app é o REST do Supabase
// (lib/banco.ts); no teste, um banco simulado executa a mesma lógica.
export interface ClienteDirect {
  meuId: string;
  ultimoErro?: DiagnosticoDirect | null;
  listarConversasBrutas: () => Promise<
    { id: string; participante_a: string; participante_b: string; updated_at: string }[]
  >;
  buscarPessoas: (ids: string[]) => Promise<PessoaDirect[]>;
  ultimasMensagens: (conversaIds: string[]) => Promise<
    { conversa_id: string; texto: string; created_at: string }[]
  >;
  listarMensagens: (conversaId: string) => Promise<MensagemDirect[]>;
  criarConversa: (a: string, b: string, criadaPor: string) => Promise<string | null>;
  buscarConversaDoPar: (a: string, b: string) => Promise<string | null>;
  enviarMensagem: (conversaId: string, autorId: string, texto: string) => Promise<MensagemDirect | null>;
  bloqueiosMeus: () => Promise<string[]>; // ids que EU bloqueei
  bloquear: (bloqueadoId: string) => Promise<boolean>;
  desbloquear: (bloqueadoId: string) => Promise<boolean>;
}

export function parNormalizado(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

export function validarTextoDirect(texto: string): string | null {
  const t = texto.trim();
  if (!t) return 'Escreva a mensagem antes de enviar.';
  if (t.length > 2000) return 'Mensagem muito longa (máximo 2000 letras).';
  return null;
}

export function ehParticipante(conversa: { participanteA: string; participanteB: string }, usuarioId: string): boolean {
  return conversa.participanteA === usuarioId || conversa.participanteB === usuarioId;
}

export async function listarConversasDirect(cliente: ClienteDirect): Promise<ConversaDirect[]> {
  const brutas = await cliente.listarConversasBrutas();
  // Só conversas de que eu participo — não participante não lê nada,
  // mesmo se o banco devolver linha a mais por engano.
  const minhas = brutas.filter((c) =>
    ehParticipante({ participanteA: c.participante_a, participanteB: c.participante_b }, cliente.meuId),
  );
  if (!minhas.length) return [];
  const outrosIds = minhas.map((c) => (c.participante_a === cliente.meuId ? c.participante_b : c.participante_a));
  const [pessoas, ultimas] = await Promise.all([
    cliente.buscarPessoas(outrosIds),
    cliente.ultimasMensagens(minhas.map((c) => c.id)),
  ]);
  const pessoaPorId = new Map(pessoas.map((p) => [p.id, p]));
  const ultimaPorConversa = new Map<string, { texto: string; em: number }>();
  for (const m of ultimas) {
    const em = Date.parse(m.created_at) || 0;
    const atual = ultimaPorConversa.get(m.conversa_id);
    if (!atual || em > atual.em) ultimaPorConversa.set(m.conversa_id, { texto: m.texto, em });
  }
  return minhas
    .map((c) => {
      const outroId = c.participante_a === cliente.meuId ? c.participante_b : c.participante_a;
      const ultima = ultimaPorConversa.get(c.id);
      return {
        id: c.id,
        participanteA: c.participante_a,
        participanteB: c.participante_b,
        outraPessoa: pessoaPorId.get(outroId) || { id: outroId, nome: 'Pessoa do ParaLelo' },
        ultimaMensagem: ultima ? ultima.texto : null,
        ultimaEm: ultima ? ultima.em : null,
        atualizadaEm: Date.parse(c.updated_at) || 0,
      };
    })
    .sort((x, y) => (y.ultimaEm ?? y.atualizadaEm) - (x.ultimaEm ?? x.atualizadaEm));
}

// Iniciar conversa: par único no ParaLelo; se já existe, abre a existente
// (duplicada tratada). Bloqueado por mim recusa antes de chamar o banco.
export async function iniciarConversaDirect(
  cliente: ClienteDirect,
  outraPessoaId: string,
): Promise<{ conversaId: string } | { erro: string }> {
  if (!outraPessoaId) return { erro: 'Escolha uma pessoa com conta ParaLelo para conversar.' };
  if (outraPessoaId === cliente.meuId) return { erro: 'Você não pode abrir Direct com você mesmo.' };
  const bloqueados = await cliente.bloqueiosMeus().catch(() => [] as string[]);
  if (bloqueados.includes(outraPessoaId)) {
    return { erro: 'Você bloqueou essa pessoa. Desbloqueie para conversar.' };
  }
  const [a, b] = parNormalizado(cliente.meuId, outraPessoaId);
  const existente = await cliente.buscarConversaDoPar(a, b).catch(() => null);
  if (existente) return { conversaId: existente };
  const criada = await cliente.criarConversa(a, b, cliente.meuId).catch(() => null);
  if (criada) return { conversaId: criada };
  // Corrida: a outra pessoa criou ao mesmo tempo — busca de novo.
  const depois = await cliente.buscarConversaDoPar(a, b).catch(() => null);
  if (depois) return { conversaId: depois };
  if (cliente.ultimoErro?.categoria === 'perfil') {
    return { erro: 'Complete seu cadastro para conversar no Direct.' };
  }
  if (cliente.ultimoErro?.categoria === 'sessao') {
    return { erro: 'Entre novamente na sua conta ParaLelo para conversar.' };
  }
  return {
    erro: 'Não foi possível concluir agora. Tente novamente.',
  };
}

// Enviar: só devolve mensagem (enviada) com confirmação do ParaLelo.
// Falha = erro honesto, texto continua na tela para tentar de novo.
export async function enviarMensagemDirect(
  cliente: ClienteDirect,
  conversa: ConversaDirect,
  texto: string,
): Promise<{ mensagem: MensagemDirect } | { erro: string }> {
  const invalido = validarTextoDirect(texto);
  if (invalido) return { erro: invalido };
  if (!ehParticipante(conversa, cliente.meuId)) {
    return { erro: 'Você não participa desta conversa.' };
  }
  const bloqueados = await cliente.bloqueiosMeus().catch(() => [] as string[]);
  if (bloqueados.includes(conversa.outraPessoa.id)) {
    return { erro: 'Você bloqueou essa pessoa. Desbloqueie para mandar mensagem.' };
  }
  const gravada = await cliente
    .enviarMensagem(conversa.id, cliente.meuId, texto.trim())
    .catch(() => null);
  if (!gravada) {
    return {
      erro: 'A mensagem NÃO foi enviada. Seu texto ficou aqui para tentar de novo.',
    };
  }
  return { mensagem: gravada };
}

export function textoDirectVazio(): string {
  return 'Nenhuma conversa ainda. Busque uma pessoa pelo nome ou @ da conta dela no ParaLelo e toque em Conversar. Sem conversa inventada: aqui só aparece conversa gravada.';
}
