// Cliente do convite no servidor — chamadas às rotas /api/convite-*.
// Regra (2026-12-29): convite pessoal só vale assinado e validado no
// servidor; sem validação do servidor, NÃO libera conta pessoal
// (nada de cair para validação local de token sem assinatura).
// Criar convite manda a sessão da conta do banco (Authorization).

import type { AceiteServidor, LimiteConvites, ResultadoValidacaoConvite } from './convite-servidor';
import type { ConviteLink } from './types';
import { lerSessaoBanco } from './banco';

export type { AceiteServidor, LimiteConvites, ResultadoValidacaoConvite };

// SHA-256 hex do token, no navegador (WebCrypto). O mesmo valor que o
// servidor calcula com node:crypto — é o que identifica o link nas
// tabelas sem o token viajar. null quando o aparelho não tem WebCrypto.
export async function hashTokenConviteNavegador(token: string): Promise<string | null> {
  try {
    if (typeof crypto === 'undefined' || !crypto.subtle) return null;
    const dados = new TextEncoder().encode(token);
    const buf = await crypto.subtle.digest('SHA-256', dados);
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return null;
  }
}

// Preenche o tokenHash dos links locais (para casar com os aceites do
// servidor). Sem WebCrypto, devolve a lista como está.
export async function anexarHashesConvite(convites: ConviteLink[]): Promise<ConviteLink[]> {
  const saida: ConviteLink[] = [];
  for (const c of convites) {
    if (c.tokenHash) {
      saida.push(c);
      continue;
    }
    const hash = await hashTokenConviteNavegador(c.token);
    saida.push(hash ? { ...c, tokenHash: hash } : c);
  }
  return saida;
}

async function postJson<T>(rota: string, corpo: Record<string, unknown>): Promise<T | null> {
  try {
    const sessao = lerSessaoBanco();
    const resp = await fetch(rota, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(sessao?.accessToken ? { Authorization: `Bearer ${sessao.accessToken}` } : {}),
      },
      body: JSON.stringify(corpo),
    });
    const dados = (await resp.json().catch(() => null)) as T | null;
    return dados;
  } catch {
    return null;
  }
}

// Validação no servidor: válido/expirado/revogado/forjado/inexistente.
// null = a rota não respondeu (sem rede ou deploy antigo) — o chamador
// usa a validação local.
export async function validarConviteServidor(token: string): Promise<ResultadoValidacaoConvite | null> {
  const dados = await postJson<{ ok: boolean; estado?: string } & ResultadoValidacaoConvite>(
    '/api/convite-validar',
    { token },
  );
  if (!dados || !dados.estado) return null;
  return dados as ResultadoValidacaoConvite;
}

// Pede ao servidor um link assinado (cv2), com a sessão do banco.
// Erro volta com a mensagem honesta do servidor — sem link simples.
export async function criarConviteAssinado(input: {
  apresentacao: string;
  convidadorNome: string;
  convidadorUsuario: string;
}): Promise<{ token: string; expiraEm: number; limite?: LimiteConvites } | { erro: string; mensagem?: string; limite?: LimiteConvites }> {
  const dados = await postJson<{ ok: boolean; token?: string; expiraEm?: number; erro?: string; mensagem?: string; limite?: LimiteConvites }>(
    '/api/convite-criar',
    input,
  );
  if (!dados) return { erro: 'sem-resposta' };
  if (!dados.ok || !dados.token || !dados.expiraEm) return { erro: dados.erro || 'falha', mensagem: dados.mensagem, limite: dados.limite };
  return { token: dados.token, expiraEm: dados.expiraEm, limite: dados.limite };
}

// Revoga/cancela no servidor gravando no banco (inclusive link
// expirado). Só é cancelado de verdade quando o servidor confirma;
// falha volta com a mensagem honesta e nada é marcado como cancelado.
export async function revogarConviteServidor(token: string): Promise<{ ok: boolean; mensagem?: string }> {
  const dados = await postJson<{ ok: boolean; mensagem?: string }>('/api/convite-revogar', { token });
  if (!dados) return { ok: false, mensagem: 'Não consegui falar com o servidor para gravar o cancelamento no banco. Tente de novo.' };
  return { ok: Boolean(dados.ok), mensagem: dados.mensagem };
}

// Registra o aceite no servidor, para o carimbo chegar a quem convidou.
// false = não gravou — o carimbo local (remoto) continua valendo.
export async function registrarAceiteServidor(
  token: string,
  convidado: { nome: string; usuario: string },
): Promise<boolean> {
  const dados = await postJson<{ ok: boolean }>('/api/convite-aceite', {
    token,
    convidadoNome: convidado.nome,
    convidadoUsuario: convidado.usuario,
  });
  return Boolean(dados && dados.ok);
}

// Aceites dos meus links (pelos hashes — nenhum token viaja).
// null = o servidor não respondeu ou não está configurado.
export async function sincronizarAceitesServidor(hashes: string[]): Promise<AceiteServidor[] | null> {
  const dados = await postJson<{ ok: boolean; aceites?: AceiteServidor[] }>('/api/convite-meus', {
    hashes,
  });
  if (!dados || !dados.ok || !Array.isArray(dados.aceites)) return null;
  return dados.aceites;
}

// Situação do limite de convites pendentes contada no banco pelo
// servidor (máximo 3; sem limite para Admin ou passaporte cheio).
// null = não deu para conferir agora — a tela diz isso, sem inventar.
export async function buscarLimiteConvitesServidor(): Promise<LimiteConvites | null> {
  const dados = await postJson<{ ok: boolean; limite?: LimiteConvites | null }>('/api/convite-meus', {
    hashes: [],
  });
  if (!dados || !dados.ok || !dados.limite) return null;
  return dados.limite;
}
