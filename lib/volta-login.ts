// Volta do login social/link por e-mail (Google, Facebook/Instagram,
// X, magic link): decisão pura do destino, sem silêncio.
//
// Teste real do Leandro (29/12 noite): o Google autenticava, o
// usuário aparecia em Authentication → Users no Supabase, e o app
// voltava calado para a tela de login. A causa estava no app: a
// volta só tratava administrador, e o aviso era desenhado só dentro
// do app — nunca na tela de login. Esta decisão cobre todos os
// caminhos e sempre devolve destino + aviso para a tela mostrar.

export type DestinoVoltaLogin =
  | 'admin'
  | 'app'
  | 'aguardando-validacao'
  | 'criar-perfil'
  | 'login';

export interface PerfilBancoVolta {
  tipoConta: 'pessoal' | 'empresarial';
  statusEmpresa: 'pendente' | 'aprovada' | 'rejeitada' | null;
}

export interface EntradaVoltaLogin {
  erroProvedor?: string | null;
  sessaoConfirmada: boolean;
  email?: string | null;
  ehAdmin: boolean;
  perfilBanco: PerfilBancoVolta | null;
  // Perfil guardado neste aparelho E do mesmo e-mail da sessão do
  // banco. Perfil local de outra pessoa não abre com login alheio.
  perfilLocalCompativel: boolean;
  empresaLocalBloqueada: boolean;
  conviteValido: boolean;
  // Erro ao conferir admin/perfil no banco (SQL não rodado, RLS,
  // rede). Nunca vira silêncio: entra no aviso quando impede a entrada.
  erroBanco?: string | null;
}

export interface DecisaoVoltaLogin {
  destino: DestinoVoltaLogin;
  aviso: string;
  // Conta nova sem convite: a sessão do banco não fica aberta
  // fingindo entrada; a pessoa volta pelo link de convite.
  limparSessao: boolean;
}

// Erro do provedor/Supabase resumido e sem token/código na tela.
export function sanitizarErroProvedor(erro: string): string {
  const limpo = erro
    .replace(/\+/g, ' ')
    .replace(/[A-Za-z0-9_-]{40,}/g, '…')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);
  if (/^O login não foi concluído:/i.test(limpo)) return limpo;
  if (/access_denied|cancel/i.test(limpo))
    return 'O login não foi concluído: a entrada foi cancelada no provedor. Toque no botão de novo para tentar.';
  if (/unsupported provider|provider is not enabled|not enabled/i.test(limpo))
    return 'O login não foi concluído: esse provedor ainda não está ligado no banco do ParaLelo. Entre com e-mail e senha ou pelo link no e-mail.';
  if (/redirect/i.test(limpo))
    return 'O login não foi concluído: o endereço de volta não está liberado no banco do ParaLelo. Avise o administrador.';
  return `O login não foi concluído: ${limpo || 'o provedor recusou a entrada'}. Tente de novo ou entre com e-mail e senha.`;
}

export function decidirVoltaLogin(e: EntradaVoltaLogin): DecisaoVoltaLogin {
  if (e.erroProvedor) {
    return { destino: 'login', aviso: sanitizarErroProvedor(e.erroProvedor), limparSessao: true };
  }
  if (!e.sessaoConfirmada) {
    return {
      destino: 'login',
      aviso:
        'O login voltou do provedor, mas a sessão não foi confirmada no banco do ParaLelo. ' +
        'Toque no botão de novo ou entre com e-mail e senha.',
      limparSessao: true,
    };
  }
  if (e.ehAdmin) {
    return {
      destino: 'admin',
      aviso: 'Administrador validado no banco. Área Admin aberta. ✓',
      limparSessao: false,
    };
  }
  if (e.perfilBanco?.tipoConta === 'empresarial') {
    if (e.perfilBanco.statusEmpresa === 'aprovada') {
      return { destino: 'app', aviso: 'Conta empresarial aprovada. Você entrou no ParaLelo. ✓', limparSessao: false };
    }
    return {
      destino: 'aguardando-validacao',
      aviso:
        e.perfilBanco.statusEmpresa === 'rejeitada'
          ? 'Sua conta empresarial não foi aprovada pelo administrador. Corrija o cadastro e reenvie para validação.'
          : 'Sua conta empresarial está aguardando o administrador validar a veracidade dos dados. O uso da rede só é liberado depois da aprovação.',
      limparSessao: false,
    };
  }
  if (e.perfilBanco) {
    return { destino: 'app', aviso: 'Você entrou no ParaLelo com a sua conta do banco. ✓', limparSessao: false };
  }
  if (e.perfilLocalCompativel) {
    if (e.empresaLocalBloqueada) {
      return {
        destino: 'aguardando-validacao',
        aviso: 'Sua conta empresarial está aguardando o administrador validar a veracidade dos dados.',
        limparSessao: false,
      };
    }
    return { destino: 'app', aviso: 'Você entrou no ParaLelo com a sua conta do banco. ✓', limparSessao: false };
  }
  if (e.conviteValido) {
    return {
      destino: 'criar-perfil',
      aviso: 'Convite válido e conta do banco reconhecida. Complete o seu cadastro para entrar no ParaLelo.',
      limparSessao: false,
    };
  }
  const quem = e.email ? `O e-mail ${e.email} entrou no banco` : 'Esse e-mail entrou no banco';
  return {
    destino: 'login',
    aviso:
      `${quem}, mas ainda não tem perfil no ParaLelo e não é administrador. ` +
      'Conta pessoal só abre com convite válido: abra o link de convite que você recebeu ' +
      'ou entre com a conta que já tem cadastro. Empresa ou clínica pode criar a conta ' +
      'empresarial sem convite.' +
      (e.erroBanco ? ` (${e.erroBanco})` : ''),
    limparSessao: true,
  };
}

// ---------- Convite preservado no login social (caso Tanko) ----------
// Defeito provado 30/12: quem abria o link de convite e entrava com
// Gmail/Google perdia o ?convite= no redirect do provedor (destino
// era só origem+caminho), voltava sem convite, não criava/vinculava
// perfil pelo convite e o aceite nunca era registrado — passaporte
// e limite de quem convidou não contabilizavam. O destino de volta
// agora preserva convite (e aba), e o token também fica guardado na
// sessão do aparelho como reserva.
export const CHAVE_CONVITE_PENDENTE = 'paralelo-convite-pendente';

export function destinoVoltaComConvite(origem: string, caminho: string, busca: string): string {
  const q = new URLSearchParams(busca.startsWith('?') ? busca.slice(1) : busca);
  const convite = q.get('convite');
  const aba = q.get('aba');
  const partes = [
    convite ? `convite=${encodeURIComponent(convite)}` : '',
    aba === 'metaverso' || aba === 'redes' ? `aba=${aba}` : '',
  ].filter(Boolean);
  return `${origem}${caminho}${partes.length ? `?${partes.join('&')}` : ''}`;
}

// Selo de visibilidade para Admin/busca: legado sem campo não some
// silenciosamente — estado explícito "ainda não escolheu".
export type SeloVisibilidade = 'visivel' | 'invisivel' | 'legado-sem-escolha';

export function seloVisibilidade(visivelNaRede: boolean | null | undefined): SeloVisibilidade {
  if (visivelNaRede === true) return 'visivel';
  if (visivelNaRede === false) return 'invisivel';
  return 'legado-sem-escolha';
}

export const ROTULO_SELO_VISIBILIDADE: Record<SeloVisibilidade, string> = {
  visivel: 'Visível na rede',
  invisivel: 'Invisível na rede (não aparece em busca pública)',
  'legado-sem-escolha': 'Legado: ainda não escolheu visibilidade (marcar em Perfil → Ficar visível na rede)',
};

export interface UsuarioRedeAdmin {
  id: string;
  nome: string;
  usuario?: string;
  tipoConta: string;
  statusEmpresa?: string | null;
  visivelNaRede: boolean | null;
  temAceiteConvite: boolean;
  criadoEm?: string | null;
}

// Busca do Admin: mostra TODOS (inclusive invisíveis/legados) com
// selo, por nome/@ parcial. Busca pública continua só visível.
export function filtrarUsuariosAdmin(usuarios: UsuarioRedeAdmin[], termo: string): UsuarioRedeAdmin[] {
  const t = termo.trim().replace(/^@/, '').toLowerCase();
  if (!t) return usuarios;
  return usuarios.filter(
    (u) => u.nome.toLowerCase().includes(t) || (u.usuario || '').toLowerCase().replace(/^@/, '').includes(t),
  );
}
