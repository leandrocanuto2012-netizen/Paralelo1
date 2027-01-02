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
  | 'tentar-novamente'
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
  aceiteRegistrado?: boolean;
  // F5/reabrir: timeout/rede/erro de leitura não é sessão expirada.
  erroTransitorio?: boolean;
  sessaoExpirada?: boolean;
  conviteNaoConferido?: boolean;
  // Erro ao conferir admin/perfil no ParaLelo (SQL não rodado, RLS,
  // rede). Nunca vira silêncio: entra no aviso quando impede a entrada.
  erroBanco?: string | null;
}

export interface DecisaoVoltaLogin {
  destino: DestinoVoltaLogin;
  aviso: string;
  // Conta nova sem convite: a sessão da conta não fica aberta
  // fingindo entrada; a pessoa volta pelo link de convite.
  limparSessao: boolean;
}

// Erro da entrada/Supabase resumido e sem token/código na tela.
// URL do barramento Supabase Auth. LinkedIn OIDC usa só os escopos
// oficiais mínimos openid/profile/email, explícitos aqui para nenhum
// escopo legado (r_liteprofile/r_emailaddress) do provedor vazar.
export function montarUrlAutorizacaoBanco(baseUrl: string, provedor: string, volta: string): string {
  const p = new URLSearchParams({ provider: provedor, redirect_to: volta });
  if (provedor === 'linkedin_oidc') p.set('scopes', 'openid profile email');
  return `${baseUrl.replace(/\/$/, '')}/auth/v1/authorize?${p.toString()}`;
}

export function sanitizarErroProvedor(erro: string): string {
  const limpo = erro
    .replace(/\+/g, ' ')
    .replace(/[A-Za-z0-9_-]{40,}/g, '…')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);
  if (/^O login não foi concluído:/i.test(limpo)) return limpo;
  if (/access_denied|cancel/i.test(limpo))
    return 'O login não foi concluído: a entrada foi cancelada. Toque no botão de novo para tentar.';
  if (/invalid.?scope|scope.*invalid|escopo/i.test(limpo))
    return 'O login pelo LinkedIn não foi concluído agora. Tente de novo ou entre com e-mail e senha.';
  if (/unsupported provider|provider is not enabled|not enabled/i.test(limpo))
    return 'O login não foi concluído: esta forma de entrar ainda não está disponível. Entre com e-mail e senha ou pelo link no e-mail.';
  if (/redirect/i.test(limpo))
    return 'O login não foi concluído: o endereço de volta não está liberado no ParaLelo. Avise o administrador.';
  return `O login não foi concluído: ${limpo || 'não foi possível entrar'}. Tente de novo ou entre com e-mail e senha.`;
}

// Tela inicial depois de hidratar/restaurar. Admin validado no
// banco (só 2012 em admins) NUNCA cai em cadastro/convite por não
// ter perfil local neste aparelho: abre o app na Área Admin e o F5
// mantém. Sem essa prioridade, o efeito de tela inicial rodava de
// novo ao fim da restauração e jogava o Admin confirmado para
// "Cadastro no ParaLelo" por cima do aviso de sucesso (print
// 30/12 21:29).
export function decidirTelaInicial(e: {
  adminAutenticado: boolean;
  autorizacaoOk: boolean;
  perfilExiste: boolean;
  sessaoDentro: boolean;
  empresaBloqueada: boolean;
}): 'app' | 'autorizacao' | 'criar-perfil' | 'aguardando-validacao' | 'login' {
  if (e.adminAutenticado) return 'app';
  if (!e.autorizacaoOk) return 'autorizacao';
  if (!e.perfilExiste) return 'criar-perfil';
  if (e.sessaoDentro && e.empresaBloqueada) return 'aguardando-validacao';
  return e.sessaoDentro ? 'app' : 'login';
}

export function decidirVoltaLogin(e: EntradaVoltaLogin): DecisaoVoltaLogin {
  if (e.erroProvedor) {
    return { destino: 'login', aviso: sanitizarErroProvedor(e.erroProvedor), limparSessao: true };
  }
  if (!e.sessaoConfirmada) {
    if (e.erroTransitorio) {
      return {
        destino: 'tentar-novamente',
        aviso: 'Não foi possível conferir sua entrada agora. Sua conta não foi fechada; toque em Tentar novamente.',
        limparSessao: false,
      };
    }
    return {
      destino: 'login',
      aviso: e.sessaoExpirada
        ? 'Sua entrada venceu. Entre de novo para continuar.'
        : 'O login voltou da entrada, mas a sessão não foi confirmada no ParaLelo. Toque no botão de novo ou entre com e-mail e senha.',
      limparSessao: true,
    };
  }
  if (e.erroTransitorio && !e.ehAdmin && !e.perfilBanco && !e.perfilLocalCompativel) {
    return {
      destino: 'tentar-novamente',
      aviso: 'Não foi possível conferir seu cadastro agora. Sua conta não foi fechada; toque em Tentar novamente.',
      limparSessao: false,
    };
  }
  if (e.ehAdmin) {
    return {
      destino: 'admin',
      aviso: 'Administrador confirmado: perfil @leandro e Área Admin abertos neste login. ✓',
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
    return { destino: 'app', aviso: 'Você entrou no ParaLelo com a sua conta ParaLelo. ✓', limparSessao: false };
  }
  if (e.perfilLocalCompativel) {
    if (e.empresaLocalBloqueada) {
      return {
        destino: 'aguardando-validacao',
        aviso: 'Sua conta empresarial está aguardando o administrador validar a veracidade dos dados.',
        limparSessao: false,
      };
    }
    return { destino: 'app', aviso: 'Você entrou no ParaLelo com a sua conta ParaLelo. ✓', limparSessao: false };
  }
  if (e.aceiteRegistrado) {
    return {
      destino: 'criar-perfil',
      aviso: 'Seu aceite já estava registrado. Complete ou confira seu cadastro para entrar; convite expirado não inibe usuário existente.',
      limparSessao: false,
    };
  }
  if (e.conviteValido) {
    return {
      destino: 'criar-perfil',
      aviso: 'Convite válido e conta ParaLelo reconhecida. Complete o seu cadastro para entrar no ParaLelo.',
      limparSessao: false,
    };
  }
  if (e.conviteNaoConferido) {
    return {
      destino: 'criar-perfil',
      aviso: 'Não consegui conferir seu convite agora. Seu convite não foi recusado; toque em Tentar conferir de novo.',
      limparSessao: false,
    };
  }
  const quem = e.email ? `O e-mail ${e.email} entrou no ParaLelo` : 'Esse e-mail entrou no ParaLelo';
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
// Gmail/Google perdia o ?convite= no redirect da entrada (destino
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
  'legado-sem-escolha': 'Legado: ainda não escolheu visibilidade (confirmar no cadastro, no check Ficar visível na rede)',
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
  // Modelo separado: login, perfil, visibilidade, aceite e atividade.
  loginExiste: boolean;
  perfilExiste: boolean;
  emailMascarado?: string;
  ultimoLoginEm?: string | null;
  postagensBanco: number;
  amigosBanco?: number;
  comunidadesBanco?: number;
}

export interface LoginAdminBruto {
  id: string;
  email?: string | null;
  nome?: string | null;
  criadoEm?: string | null;
  ultimoLoginEm?: string | null;
}

// Mescla login x perfil x aceite x postagens sem zerar ninguém:
// login sem perfil aparece como incompleto; aceite sem perfil
// também; perfil sem login listado continua visível ao Admin.
export function mesclarUsuariosAdmin(
  logins: LoginAdminBruto[],
  perfis: UsuarioRedeAdmin[],
  aceites: { nome?: string; usuario?: string }[],
  postagensPorAutor: Record<string, number> = {},
): UsuarioRedeAdmin[] {
  const porId = new Map<string, UsuarioRedeAdmin>();
  for (const perfil of perfis) {
    porId.set(perfil.id, { ...perfil, postagensBanco: postagensPorAutor[perfil.id] || perfil.postagensBanco || 0 });
  }
  for (const login of logins) {
    const existente = porId.get(login.id);
    if (existente) {
      porId.set(login.id, {
        ...existente,
        loginExiste: true,
        ultimoLoginEm: login.ultimoLoginEm || existente.ultimoLoginEm,
        emailMascarado: login.email ? mascararEmailAdmin(login.email) : existente.emailMascarado,
      });
    } else {
      porId.set(login.id, {
        id: login.id,
        nome: login.nome || 'Login sem perfil completo',
        tipoConta: 'pessoal',
        visivelNaRede: null,
        temAceiteConvite: false,
        criadoEm: login.criadoEm,
        loginExiste: true,
        perfilExiste: false,
        emailMascarado: login.email ? mascararEmailAdmin(login.email) : undefined,
        ultimoLoginEm: login.ultimoLoginEm,
        postagensBanco: postagensPorAutor[login.id] || 0,
      });
    }
  }
  const chaves = new Set<string>();
  for (const u of porId.values()) {
    chaves.add(u.nome.trim().toLowerCase());
    if (u.usuario) chaves.add(u.usuario.replace(/^@/, '').trim().toLowerCase());
  }
  for (const aceite of aceites) {
    const nome = (aceite.nome || '').trim();
    const usuario = (aceite.usuario || '').trim().replace(/^@/, '');
    if (!nome && !usuario) continue;
    if (chaves.has(nome.toLowerCase()) || chaves.has(usuario.toLowerCase())) continue;
    const id = `aceite-sem-perfil-${usuario || nome}`.toLowerCase();
    porId.set(id, {
      id,
      nome: nome || usuario,
      usuario: usuario ? `@${usuario}` : undefined,
      tipoConta: 'pessoal',
      visivelNaRede: null,
      temAceiteConvite: true,
      loginExiste: false,
      perfilExiste: false,
      postagensBanco: 0,
    });
  }
  return [...porId.values()];
}

export function mascararEmailAdmin(email: string): string {
  const [antes, depois] = email.split('@');
  if (!depois) return email;
  return `${antes.slice(0, 3)}…@${depois}`;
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
