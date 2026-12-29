// Banco de verdade do ParaLelo (semana 1, janeiro): login real no
// Supabase Auth (e-mail + senha) e feed persistindo no banco.
// Sem SDK novo: REST direto, igual ao espelho em lib/supabase.ts.
// A sessão do banco fica no aparelho; a senha nunca é guardada.
// Sem configuração ou sem login no banco, o app local continua igual —
// nada aqui quebra o uso local-first, e nenhum sucesso é fingido:
// toda função devolve o erro real do servidor para a tela mostrar.

import type { Momento, Perfil, Post } from './types';
import type { DadosEmpresa, StatusValidacaoEmpresa, ValidacaoEmpresa } from './cadastro';
import { statusValidacaoEmpresa } from './cadastro';

export interface SessaoBanco {
  accessToken: string;
  refreshToken: string;
  expiraEm: number; // epoch ms
  usuarioId: string; // auth.users.id (uuid)
  email: string;
}

const CHAVE_SESSAO = 'paralelo-banco-sessao-v1';

function base(): { url: string; chave: string } | null {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
  const chave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
  if (!url || !chave) return null;
  return { url, chave };
}

export function bancoConfigurado(): boolean {
  return base() !== null;
}

function cabecalhos(chave: string, token?: string): Record<string, string> {
  return {
    apikey: chave,
    Authorization: `Bearer ${token || chave}`,
    'Content-Type': 'application/json',
  };
}

async function erroDe(resp: Response): Promise<string> {
  const dados = (await resp.json().catch(() => null)) as Record<string, unknown> | null;
  const msg =
    (dados && (dados.msg || dados.message || dados.error_description || dados.error)) || '';
  const texto = typeof msg === 'string' ? msg : '';
  if (/invalid login credentials/i.test(texto)) return 'E-mail ou senha incorretos.';
  if (/email not confirmed/i.test(texto))
    return 'Confirme o seu e-mail pelo link que enviamos e depois entre.';
  if (/already registered|already exists/i.test(texto))
    return 'Esse e-mail já tem conta. Toque em Entrar.';
  if (/password/i.test(texto) && /least|short|6/i.test(texto))
    return 'A senha do banco precisa ter pelo menos 6 caracteres.';
  return texto || `O banco recusou (HTTP ${resp.status}). Tente de novo.`;
}

export function lerSessaoBanco(): SessaoBanco | null {
  try {
    const bruto = window.localStorage.getItem(CHAVE_SESSAO);
    if (!bruto) return null;
    const s = JSON.parse(bruto) as SessaoBanco;
    if (!s.accessToken || !s.usuarioId) return null;
    return s;
  } catch {
    return null;
  }
}

function gravarSessaoBanco(s: SessaoBanco | null): void {
  try {
    if (s) window.localStorage.setItem(CHAVE_SESSAO, JSON.stringify(s));
    else window.localStorage.removeItem(CHAVE_SESSAO);
  } catch {
    /* sem armazenamento, a sessão vale só nesta abertura */
  }
}

function sessaoDe(dados: Record<string, unknown>): SessaoBanco | null {
  const usuario = dados.user as Record<string, unknown> | undefined;
  const token = dados.access_token as string | undefined;
  if (!token || !usuario?.id) return null;
  const expiraEm =
    typeof dados.expires_at === 'number'
      ? dados.expires_at * 1000
      : Date.now() + Number(dados.expires_in || 3600) * 1000;
  return {
    accessToken: token,
    refreshToken: String(dados.refresh_token || ''),
    expiraEm,
    usuarioId: String(usuario.id),
    email: String(usuario.email || ''),
  };
}

export interface ResultadoBanco {
  ok: boolean;
  mensagem: string;
  sessao?: SessaoBanco;
}

// Cria a conta no banco. Com confirmação de e-mail ligada no Supabase,
// a conta nasce sem sessão: a mensagem diz para confirmar pelo link.
export async function criarContaBanco(email: string, senha: string): Promise<ResultadoBanco> {
  const cfg = base();
  if (!cfg) return { ok: false, mensagem: 'Banco não configurado neste ambiente.' };
  try {
    const resp = await fetch(`${cfg.url}/auth/v1/signup`, {
      method: 'POST',
      headers: cabecalhos(cfg.chave),
      body: JSON.stringify({ email: email.trim().toLowerCase(), password: senha }),
    });
    if (!resp.ok) return { ok: false, mensagem: await erroDe(resp) };
    const dados = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
    const sessao = sessaoDe(dados);
    if (sessao) {
      gravarSessaoBanco(sessao);
      return { ok: true, mensagem: 'Conta criada e você já está dentro do banco.', sessao };
    }
    return {
      ok: true,
      mensagem:
        'Conta criada. Abra o seu e-mail, toque no link de confirmação do ParaLelo e depois volte aqui para entrar.',
    };
  } catch {
    return { ok: false, mensagem: 'Sem conexão com o banco. Confira a internet e tente de novo.' };
  }
}

export async function entrarBanco(email: string, senha: string): Promise<ResultadoBanco> {
  const cfg = base();
  if (!cfg) return { ok: false, mensagem: 'Banco não configurado neste ambiente.' };
  try {
    const resp = await fetch(`${cfg.url}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: cabecalhos(cfg.chave),
      body: JSON.stringify({ email: email.trim().toLowerCase(), password: senha }),
    });
    if (!resp.ok) return { ok: false, mensagem: await erroDe(resp) };
    const dados = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
    const sessao = sessaoDe(dados);
    if (!sessao) return { ok: false, mensagem: 'O banco não devolveu a sessão. Tente de novo.' };
    gravarSessaoBanco(sessao);
    return { ok: true, mensagem: 'Você entrou no banco. Seus posts agora ficam salvos para outros aparelhos.', sessao };
  } catch {
    return { ok: false, mensagem: 'Sem conexão com o banco. Confira a internet e tente de novo.' };
  }
}

export async function sairBanco(): Promise<void> {
  const cfg = base();
  const sessao = lerSessaoBanco();
  gravarSessaoBanco(null);
  if (!cfg || !sessao) return;
  try {
    await fetch(`${cfg.url}/auth/v1/logout`, {
      method: 'POST',
      headers: cabecalhos(cfg.chave, sessao.accessToken),
    });
  } catch {
    /* sair local já valeu */
  }
}

// Devolve sessão válida, renovando pelo refresh token se venceu.
export async function sessaoBancoValida(): Promise<SessaoBanco | null> {
  const cfg = base();
  const sessao = lerSessaoBanco();
  if (!cfg || !sessao) return null;
  if (sessao.expiraEm > Date.now() + 60_000) return sessao;
  if (!sessao.refreshToken) {
    gravarSessaoBanco(null);
    return null;
  }
  try {
    const resp = await fetch(`${cfg.url}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: cabecalhos(cfg.chave),
      body: JSON.stringify({ refresh_token: sessao.refreshToken }),
    });
    if (!resp.ok) {
      gravarSessaoBanco(null);
      return null;
    }
    const dados = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
    const nova = sessaoDe(dados);
    gravarSessaoBanco(nova);
    return nova;
  } catch {
    return null;
  }
}

// Linha empresarial no banco, para a fila de validação do Admin.
export interface EmpresaBanco {
  id: string;
  nome: string;
  usuario: string | null;
  empresa: DadosEmpresa | null;
  validacao: ValidacaoEmpresa;
  criadoEm: string | null;
}

function validacaoDeLinha(linha: Record<string, unknown>): ValidacaoEmpresa {
  const bruta = (linha.business_validation || null) as ValidacaoEmpresa | null;
  const dados = (linha.business_data || null) as (DadosEmpresa & { validacao?: ValidacaoEmpresa }) | null;
  const status = (linha.business_status as StatusValidacaoEmpresa) || bruta?.status || dados?.validacao?.status || 'pendente';
  return {
    status,
    solicitadoEm: bruta?.solicitadoEm || dados?.validacao?.solicitadoEm || 0,
    resolvidoEm: bruta?.resolvidoEm || dados?.validacao?.resolvidoEm,
    motivoRejeicao: bruta?.motivoRejeicao || dados?.validacao?.motivoRejeicao,
  };
}

async function lerPropriaLinha(cfg: { url: string; chave: string }, sessao: SessaoBanco) {
  try {
    const resp = await fetch(
      `${cfg.url}/rest/v1/profiles?id=eq.${sessao.usuarioId}&select=*`,
      { headers: cabecalhos(cfg.chave, sessao.accessToken) },
    );
    if (!resp.ok) return null;
    const linhas = (await resp.json().catch(() => [])) as Record<string, unknown>[];
    return Array.isArray(linhas) && linhas.length ? linhas[0] : null;
  } catch {
    return null;
  }
}

// Status de validação da própria conta empresarial no banco: é assim
// que a aprovação do administrador (em outro aparelho) chega aqui.
export async function buscarValidacaoEmpresaBanco(): Promise<ValidacaoEmpresa | null> {
  const cfg = base();
  const sessao = await sessaoBancoValida();
  if (!cfg || !sessao) return null;
  const linha = await lerPropriaLinha(cfg, sessao);
  if (!linha || linha.account_type !== 'empresarial') return null;
  return validacaoDeLinha(linha);
}

// Garante a linha do perfil no banco com id = usuário do Auth.
// É esse id que liga posts/momentos ao dono (RLS por dono).
export async function sincronizarPerfilBanco(perfil: Perfil): Promise<boolean> {
  const cfg = base();
  const sessao = await sessaoBancoValida();
  if (!cfg || !sessao) return false;
  const basico = {
    id: sessao.usuarioId,
    name: perfil.nome || 'Sem nome',
    handle: perfil.usuario || null,
    bio: perfil.bio || null,
  };
  // Decisão do administrador já gravada no banco nunca é rebaixada
  // por uma sincronização antiga deste aparelho.
  let validacao = perfil.validacaoEmpresa;
  if (perfil.tipoConta === 'empresarial') {
    const linha = await lerPropriaLinha(cfg, sessao);
    if (linha && linha.account_type === 'empresarial') {
      const doBanco = validacaoDeLinha(linha);
      if (doBanco.status !== 'pendente' && (!validacao || validacao.status === 'pendente')) validacao = doBanco;
    }
    if (!validacao) validacao = { status: statusValidacaoEmpresa(perfil) || 'pendente', solicitadoEm: Date.now() };
  }
  // Dados empresariais públicos da conta (contato comercial, endereço,
  // horários, acessibilidade). A declaração de responsabilidade fica só
  // no aparelho: não é dado público nem precisa ir para o banco.
  const empresaPublica = perfil.empresa
    ? { ...perfil.empresa, declaracaoResponsabilidade: undefined, validacao }
    : null;
  const completo = {
    ...basico,
    account_type: perfil.tipoConta || 'pessoal',
    business_data: empresaPublica,
    business_status: perfil.tipoConta === 'empresarial' ? validacao?.status || 'pendente' : 'pendente',
    business_validation: perfil.tipoConta === 'empresarial' ? validacao : null,
  };
  const semStatus = {
    ...basico,
    account_type: perfil.tipoConta || 'pessoal',
    business_data: empresaPublica,
  };
  const enviar = (corpo: Record<string, unknown>) =>
    fetch(`${cfg.url}/rest/v1/profiles`, {
      method: 'POST',
      headers: {
        ...cabecalhos(cfg.chave, sessao.accessToken),
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify(corpo),
    });
  try {
    const resp = await enviar(completo);
    if (resp.ok) return true;
    const texto = await resp.text().catch(() => '');
    // Só o administrador muda o status no banco (trigger da v2): se a
    // gravação do status foi recusada, grava o resto sem o status —
    // a decisão que vale é a que já está no banco.
    if (/validacao|business_status|business_validation|PGRST204|schema cache/i.test(texto)) {
      const respSemStatus = await enviar(semStatus);
      if (respSemStatus.ok) return true;
      const texto2 = await respSemStatus.text().catch(() => '');
      if (/account_type|business_data|PGRST204|schema cache/i.test(texto2)) {
        const respBasico = await enviar(basico);
        return respBasico.ok;
      }
      return false;
    }
    if (/account_type|business_data|PGRST204|schema cache/i.test(texto)) {
      const respBasico = await enviar(basico);
      return respBasico.ok;
    }
    return false;
  } catch {
    return false;
  }
}

// Fila do administrador: contas empresariais gravadas no banco.
// Exige login no banco; sem as colunas da v2, lê o status de dentro
// de business_data. Erro real volta na mensagem — nada fingido.
export async function listarEmpresasBanco(): Promise<{ empresas: EmpresaBanco[]; erro: string | null }> {
  const cfg = base();
  if (!cfg) return { empresas: [], erro: 'Banco não configurado neste ambiente.' };
  const sessao = await sessaoBancoValida();
  if (!sessao)
    return { empresas: [], erro: 'Entre na conta do banco (Perfil → Banco do ParaLelo) para ver as empresas que aguardam validação.' };
  const buscar = (select: string) =>
    fetch(`${cfg.url}/rest/v1/profiles?account_type=eq.empresarial&select=${select}&order=created_at.asc`, {
      headers: cabecalhos(cfg.chave, sessao.accessToken),
    });
  try {
    let resp = await buscar('id,name,handle,business_data,business_status,business_validation,created_at');
    if (!resp.ok) {
      const texto = await resp.text().catch(() => '');
      if (/business_status|business_validation|account_type|PGRST204|schema cache/i.test(texto)) {
        resp = await buscar('id,name,handle,business_data,created_at');
        if (!resp.ok)
          return { empresas: [], erro: 'O banco ainda não tem as colunas da conta empresarial. Rode o SQL v2 no Supabase do ParaLelo.' };
      } else {
        return { empresas: [], erro: `O banco recusou a leitura das empresas (HTTP ${resp.status}).` };
      }
    }
    const linhas = (await resp.json().catch(() => [])) as Record<string, unknown>[];
    if (!Array.isArray(linhas)) return { empresas: [], erro: 'O banco devolveu uma resposta inesperada.' };
    return {
      erro: null,
      empresas: linhas.map((l) => ({
        id: String(l.id),
        nome: String(l.name || 'Empresa sem nome'),
        usuario: (l.handle as string) || null,
        empresa: (l.business_data as DadosEmpresa) || null,
        validacao: validacaoDeLinha(l),
        criadoEm: (l.created_at as string) || null,
      })),
    };
  } catch {
    return { empresas: [], erro: 'Sem conexão com o banco. Confira a internet e tente de novo.' };
  }
}

// Decisão do administrador gravada no banco. Só grava de verdade se
// a RLS reconhecer este usuário como administrador (tabela admins do
// SQL v2); se recusar, a mensagem diz isso — sem sucesso fingido.
export async function resolverValidacaoEmpresaBanco(
  empresa: EmpresaBanco,
  decisao: 'aprovar' | 'rejeitar',
  motivo = '',
): Promise<{ ok: boolean; mensagem: string }> {
  const cfg = base();
  if (!cfg) return { ok: false, mensagem: 'Banco não configurado neste ambiente.' };
  const sessao = await sessaoBancoValida();
  if (!sessao) return { ok: false, mensagem: 'Entre na conta do banco para validar empresas de outros aparelhos.' };
  if (empresa.validacao.status !== 'pendente')
    return { ok: false, mensagem: 'Essa conta empresarial já foi resolvida.' };
  if (decisao === 'rejeitar' && motivo.trim().length < 5)
    return { ok: false, mensagem: 'Escreva o motivo da rejeição para a empresa corrigir o cadastro.' };
  const validacao: ValidacaoEmpresa =
    decisao === 'aprovar'
      ? { status: 'aprovada', solicitadoEm: empresa.validacao.solicitadoEm || Date.now(), resolvidoEm: Date.now() }
      : {
          status: 'rejeitada',
          solicitadoEm: empresa.validacao.solicitadoEm || Date.now(),
          resolvidoEm: Date.now(),
          motivoRejeicao: motivo.trim(),
        };
  const corpo = {
    business_status: validacao.status,
    business_validation: validacao,
    business_data: empresa.empresa ? { ...empresa.empresa, validacao } : { validacao },
  };
  try {
    const resp = await fetch(`${cfg.url}/rest/v1/profiles?id=eq.${empresa.id}`, {
      method: 'PATCH',
      headers: { ...cabecalhos(cfg.chave, sessao.accessToken), Prefer: 'return=representation' },
      body: JSON.stringify(corpo),
    });
    if (!resp.ok) {
      const texto = await resp.text().catch(() => '');
      if (/business_status|business_validation|PGRST204|schema cache/i.test(texto))
        return { ok: false, mensagem: 'O banco ainda não tem as colunas de validação. Rode o SQL v2 atualizado no Supabase do ParaLelo.' };
      return { ok: false, mensagem: `O banco recusou a decisão (HTTP ${resp.status}). Confira se o seu usuário está na tabela admins do SQL v2.` };
    }
    const linhas = (await resp.json().catch(() => [])) as unknown[];
    if (!Array.isArray(linhas) || linhas.length === 0)
      return {
        ok: false,
        mensagem:
          'O banco não gravou a decisão: este usuário não é reconhecido como administrador no banco. ' +
          'Rode o SQL v2 e inclua o seu usuário na tabela admins (instrução no próprio SQL).',
      };
    return {
      ok: true,
      mensagem:
        decisao === 'aprovar'
          ? `Empresa ${empresa.nome} aprovada no banco. O uso da rede está liberado para ela.`
          : `Empresa ${empresa.nome} rejeitada no banco, com o motivo registrado.`,
    };
  } catch {
    return { ok: false, mensagem: 'Sem conexão com o banco. Confira a internet e tente de novo.' };
  }
}

interface PostBanco {
  id: string;
  content: string;
  image_description: string | null;
  created_at: string;
  profiles?: { name?: string } | null;
}

// Lê o feed do banco (mais novos primeiro). Sem login, usa a leitura
// que o banco permitir; com login, lê como usuário autenticado.
export async function buscarPostsBanco(limite = 50): Promise<Post[]> {
  const cfg = base();
  if (!cfg) return [];
  const sessao = await sessaoBancoValida();
  try {
    const resp = await fetch(
      `${cfg.url}/rest/v1/posts?select=id,content,image_description,created_at,profiles(name)&order=created_at.desc&limit=${limite}`,
      { headers: cabecalhos(cfg.chave, sessao?.accessToken) },
    );
    if (!resp.ok) return [];
    const linhas = (await resp.json().catch(() => [])) as PostBanco[];
    if (!Array.isArray(linhas)) return [];
    return linhas.map((l) => ({
      id: `banco-${l.id}`,
      texto: l.content,
      cor: 'verde' as Post['cor'],
      comunidade: null,
      autor: l.profiles?.name || 'ParaLelo',
      fotoDescricao: l.image_description || undefined,
      criadoEm: Date.parse(l.created_at) || Date.now(),
      reacoes: { Amei: 0, Curti: 0, 'Boa ideia': 0 },
      minhaReacao: null,
      salvo: false,
      comentarios: [],
    }));
  } catch {
    return [];
  }
}

// Grava o post no banco como o dono logado. Devolve true só se o
// banco confirmou — sem login no banco, devolve false e a tela avisa
// que o post ficou só neste aparelho.
export async function publicarPostBanco(post: Post, perfil: Perfil): Promise<boolean> {
  const cfg = base();
  const sessao = await sessaoBancoValida();
  if (!cfg || !sessao) return false;
  await sincronizarPerfilBanco(perfil);
  try {
    const resp = await fetch(`${cfg.url}/rest/v1/posts`, {
      method: 'POST',
      headers: { ...cabecalhos(cfg.chave, sessao.accessToken), Prefer: 'return=minimal' },
      body: JSON.stringify({
        author_id: sessao.usuarioId,
        content: post.texto,
        image_description: post.fotoDescricao || null,
      }),
    });
    return resp.ok;
  } catch {
    return false;
  }
}

export async function publicarMomentoBanco(momento: Momento, perfil: Perfil): Promise<boolean> {
  const cfg = base();
  const sessao = await sessaoBancoValida();
  if (!cfg || !sessao) return false;
  await sincronizarPerfilBanco(perfil);
  try {
    const resp = await fetch(`${cfg.url}/rest/v1/momentos`, {
      method: 'POST',
      headers: { ...cabecalhos(cfg.chave, sessao.accessToken), Prefer: 'return=minimal' },
      body: JSON.stringify({
        author_id: sessao.usuarioId,
        description: momento.fotoDescricao || momento.texto || null,
      }),
    });
    return resp.ok;
  } catch {
    return false;
  }
}
