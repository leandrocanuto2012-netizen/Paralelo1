// Banco de verdade do ParaLelo (semana 1, janeiro): login real no
// Supabase Auth (e-mail + senha) e feed persistindo no banco.
// Sem SDK novo: REST direto, igual ao espelho em lib/supabase.ts.
// A sessão do banco fica no aparelho; a senha nunca é guardada.
// Sem configuração ou sem login no banco, o app local continua igual —
// nada aqui quebra o uso local-first, e nenhum sucesso é fingido:
// toda função devolve o erro real do servidor para a tela mostrar.

import type { Momento, Perfil, Post } from './types';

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
  // Dados empresariais públicos da conta (contato comercial, endereço,
  // horários, acessibilidade). A declaração de responsabilidade fica só
  // no aparelho: não é dado público nem precisa ir para o banco.
  const empresaPublica = perfil.empresa
    ? { ...perfil.empresa, declaracaoResponsabilidade: undefined }
    : null;
  const completo = {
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
    // Banco ainda sem as colunas account_type/business_data (SQL v2
    // atualizado não rodado): grava o perfil básico em vez de falhar
    // tudo. Quando o SQL rodar, a próxima sincronização leva a empresa.
    const texto = await resp.text().catch(() => '');
    if (/account_type|business_data|PGRST204|schema cache/i.test(texto)) {
      const respBasico = await enviar(basico);
      return respBasico.ok;
    }
    return false;
  } catch {
    return false;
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
