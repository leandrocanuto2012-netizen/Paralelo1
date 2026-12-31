// Cliente do convite no ParaLelo — chamadas às rotas /api/convite-*.
// Regra (2026-12-29): convite pessoal só vale assinado e validado no
// servidor; sem validação do ParaLelo, NÃO libera conta pessoal
// (nada de cair para validação local de token sem assinatura).
// Criar convite manda a sessão da conta ParaLelo (Authorization).

import type { AceiteServidor, ConviteOficialAdmin, EstadoConviteServidorResumo, LimiteConvites, ResultadoValidacaoConvite } from './convite-servidor';
import type { ConviteLink } from './types';
import { lerSessaoBanco } from './banco';

export type { AceiteServidor, ConviteOficialAdmin, EstadoConviteServidorResumo, LimiteConvites, ResultadoValidacaoConvite };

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

export interface DiagnosticoConviteAdmin {
  operacao: string;
  motivo: string;
  donoMascarado?: string;
  expiraEm?: number;
  revogacaoVerificada?: boolean;
  em: number;
}
let ultimoDiagnosticoConvite: DiagnosticoConviteAdmin | null = null;
export function lerUltimoDiagnosticoConviteAdmin(): DiagnosticoConviteAdmin | null { return ultimoDiagnosticoConvite; }
function mascararDono(valor?: string): string | undefined {
  if (!valor) return undefined;
  const [antes, depois] = valor.split('@');
  return depois ? `${antes.slice(0, 3)}…@${depois}` : valor;
}
function registrarDiagnosticoConvite(d: DiagnosticoConviteAdmin): void { ultimoDiagnosticoConvite = d; }
export function mensagemMotivoConvite(motivo?: string | null): string {
  if (motivo === 'expirado') return 'Este convite expirou e foi cancelado. Peça um convite novo ou crie conta empresarial sem convite.';
  if (motivo === 'recusado') return 'Este convite foi recusado. Peça um convite novo ou crie conta empresarial sem convite.';
  if (motivo === 'revogado') return 'Este convite foi cancelado. Peça um convite novo ou crie conta empresarial sem convite.';
  if (motivo === 'limite-convites' || motivo === 'limite') return 'O limite de convites pendentes foi atingido. Quem convidou precisa cancelar um pendente ou pedir novo depois.';
  if (motivo === 'nao-configurado') return 'Não foi possível conferir o convite agora. Toque em Tentar novamente.';
  if (motivo === 'falha-gravacao') return 'Seu cadastro foi conferido, mas o aceite do convite não gravou. Toque em Tentar novamente.';
  if (motivo === 'sem-token' || motivo === 'inexistente') return 'Não encontrei um convite válido neste link. Peça um convite novo ou crie conta empresarial sem convite.';
  return 'Este convite não foi aceito. Peça um convite novo ou crie conta empresarial sem convite.';
}

async function postJson<T>(rota: string, corpo: Record<string, unknown>, ms = 6000): Promise<T | null> {
  const controle = new AbortController();
  const relogio = setTimeout(() => controle.abort(), ms);
  try {
    const sessao = lerSessaoBanco();
    const resp = await fetch(rota, {
      signal: controle.signal,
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
  } finally {
    clearTimeout(relogio);
  }
}

// Validação no ParaLelo: válido/expirado/revogado/forjado/inexistente.
// null = a rota não respondeu (sem rede ou deploy antigo) — o chamador
// usa a validação local.
export async function validarConviteServidor(token: string, convidadoUsuario?: string): Promise<ResultadoValidacaoConvite | null> {
  const dados = await postJson<{ ok: boolean; estado?: string; erro?: string } & ResultadoValidacaoConvite>(
    '/api/convite-validar',
    { token, convidadoUsuario },
    4000,
  );
  if (!dados || !dados.estado) {
    registrarDiagnosticoConvite({ operacao: 'validar-convite', motivo: dados?.erro || 'sem-resposta', em: Date.now() });
    return null;
  }
  const resultado = dados as ResultadoValidacaoConvite;
  registrarDiagnosticoConvite({
    operacao: 'validar-convite',
    motivo: resultado.estado,
    donoMascarado: mascararDono(resultado.convidadorUsuario),
    expiraEm: resultado.expiraEm,
    revogacaoVerificada: resultado.revogacaoVerificada,
    em: Date.now(),
  });
  return resultado;
}

// Pede ao ParaLelo um link assinado (cv2), com a sessão da conta.
// Erro volta com a mensagem honesta do ParaLelo — sem link simples.
export async function criarConviteAssinado(input: {
  apresentacao: string;
  convidadorNome: string;
  convidadorUsuario: string;
}): Promise<{ token: string; criadoEm?: number; expiraEm: number; limite?: LimiteConvites; oficial?: boolean; codigo?: string; listaBanco?: boolean; aviso?: string } | { erro: string; mensagem?: string; limite?: LimiteConvites }> {
  const dados = await postJson<{ ok: boolean; token?: string; criadoEm?: number; expiraEm?: number; erro?: string; mensagem?: string; limite?: LimiteConvites; oficial?: boolean; codigo?: string; listaBanco?: boolean; aviso?: string }>(
    '/api/convite-criar',
    input,
  );
  if (!dados) return { erro: 'sem-resposta' };
  if (!dados.ok || !dados.token || !dados.expiraEm) return { erro: dados.erro || 'falha', mensagem: dados.mensagem, limite: dados.limite };
  return { token: dados.token, criadoEm: dados.criadoEm, expiraEm: dados.expiraEm, limite: dados.limite, oficial: dados.oficial, codigo: dados.codigo, listaBanco: dados.listaBanco, aviso: dados.aviso };
}

// Revoga/cancela no ParaLelo salvando (inclusive link
// expirado). Só é cancelado de verdade quando o ParaLelo confirma;
// falha volta com a mensagem honesta e nada é marcado como cancelado.
export async function revogarConviteServidor(token: string): Promise<{ ok: boolean; mensagem?: string }> {
  const dados = await postJson<{ ok: boolean; mensagem?: string }>('/api/convite-revogar', { token });
  if (!dados) return { ok: false, mensagem: 'Não consegui falar com o ParaLelo para gravar o cancelamento no ParaLelo. Tente de novo.' };
  return { ok: Boolean(dados.ok), mensagem: dados.mensagem };
}

// Registra o aceite no ParaLelo, para o carimbo chegar a quem convidou.
// false = não gravou — o carimbo local (remoto) continua valendo.
export async function registrarAceiteServidorDetalhado(
  token: string,
  convidado: { nome: string; usuario: string },
): Promise<{ ok: boolean; motivo?: string; mensagem?: string }> {
  const dados = await postJson<{ ok: boolean; erro?: string }>('/api/convite-aceite', {
    token,
    convidadoNome: convidado.nome,
    convidadoUsuario: convidado.usuario,
  });
  const motivo = dados?.ok ? 'aceito' : dados?.erro || 'sem-resposta';
  registrarDiagnosticoConvite({ operacao: 'registrar-aceite', motivo, em: Date.now() });
  return { ok: Boolean(dados?.ok), motivo, mensagem: dados?.ok ? undefined : mensagemMotivoConvite(motivo) };
}

export async function registrarAceiteServidor(
  token: string,
  convidado: { nome: string; usuario: string },
): Promise<boolean> {
  return (await registrarAceiteServidorDetalhado(token, convidado)).ok;
}

// Aceites dos meus links (pelos hashes — nenhum token viaja).
// null = o ParaLelo não respondeu ou não está disponível.
export async function sincronizarConvitesServidor(hashes: string[]): Promise<{ aceites: AceiteServidor[]; estados: EstadoConviteServidorResumo[] } | null> {
  const dados = await postJson<{ ok: boolean; aceites?: AceiteServidor[]; estados?: EstadoConviteServidorResumo[] }>('/api/convite-meus', {
    hashes,
  });
  if (!dados || !dados.ok || !Array.isArray(dados.aceites)) return null;
  return { aceites: dados.aceites, estados: Array.isArray(dados.estados) ? dados.estados : [] };
}

export async function sincronizarAceitesServidor(hashes: string[]): Promise<AceiteServidor[] | null> {
  const dados = await sincronizarConvitesServidor(hashes);
  return dados ? dados.aceites : null;
}

export async function recusarConviteServidor(token: string, convidadoUsuario?: string): Promise<{ ok: boolean; mensagem?: string }> {
  const dados = await postJson<{ ok: boolean; mensagem?: string }>('/api/convite-recusar', { token, convidadoUsuario });
  if (!dados) return { ok: false, mensagem: 'Não consegui gravar a recusa agora. Tente de novo.' };
  return { ok: Boolean(dados.ok), mensagem: dados.mensagem };
}

// Situação do limite de convites pendentes contada no ParaLelo pelo
// servidor (máximo 3; sem limite para Admin ou passaporte cheio).
// null = não deu para conferir agora — a tela diz isso, sem inventar.
export async function buscarLimiteConvitesServidor(): Promise<LimiteConvites | null> {
  const dados = await postJson<{ ok: boolean; limite?: LimiteConvites | null }>('/api/convite-meus', {
    hashes: [],
  });
  if (!dados || !dados.ok || !dados.limite) return null;
  return dados.limite;
}

// Lista oficial do Admin vinda do banco (F5/outro aparelho). Falha
// volta honesta com diagnóstico só Admin — a tela mantém a lista
// deste aparelho sem zerar nada.
export async function listarConvitesOficiaisAdminCliente(): Promise<
  { ok: true; convites: ConviteOficialAdmin[] } | { ok: false; mensagem: string; detalheBanco?: string }
> {
  const dados = await postJson<{ ok: boolean; convites?: ConviteOficialAdmin[]; mensagem?: string; detalheBanco?: string }>(
    '/api/convite-admin',
    { acao: 'listar' },
  );
  if (!dados || !dados.ok || !Array.isArray(dados.convites)) {
    registrarDiagnosticoConvite({ operacao: 'listar-convites-oficiais', motivo: dados?.detalheBanco || 'sem-resposta', em: Date.now() });
    return { ok: false, mensagem: dados?.mensagem || 'Não consegui carregar os convites oficiais do banco agora.', detalheBanco: dados?.detalheBanco };
  }
  return { ok: true, convites: dados.convites };
}

export async function revogarConviteOficialHashCliente(hash: string): Promise<{ ok: boolean; mensagem?: string }> {
  const dados = await postJson<{ ok: boolean; mensagem?: string; detalheBanco?: string }>('/api/convite-admin', { acao: 'revogar', hash });
  if (!dados) return { ok: false, mensagem: 'Não consegui falar com o ParaLelo para gravar a revogação. Tente de novo.' };
  if (!dados.ok) registrarDiagnosticoConvite({ operacao: 'revogar-convite-oficial', motivo: dados.detalheBanco || 'falha-gravacao', em: Date.now() });
  return { ok: Boolean(dados.ok), mensagem: dados.mensagem };
}
