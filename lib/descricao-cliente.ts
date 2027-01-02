// Cliente da descrição automática Meta AI: manda a mídia de verdade
// (o botão antigo chamava /api/descrever sem enviar a foto) com a
// sessão real do ParaLelo. A resposta é SUGESTÃO para revisão humana
// no campo — nunca publica sozinha nem substitui a descrição manual
// obrigatória quando o provedor não está conectado.

import { lerSessaoBanco, sessaoBancoValida } from './banco';
import type { TipoDescricaoMeta } from './descricao-meta';

export interface ResultadoDescricaoCliente {
  ok: boolean;
  descricao?: string;
  mensagem: string;
  detalheAdmin?: string;
  codigo?: string;
}

export async function pedirDescricaoMeta(input: {
  tipo: TipoDescricaoMeta;
  midia: string;
  duracaoSegundos?: number;
}): Promise<ResultadoDescricaoCliente> {
  const sessao = (await sessaoBancoValida().catch(() => null)) || lerSessaoBanco();
  if (!sessao?.accessToken) {
    return {
      ok: false,
      codigo: 'sem-sessao',
      mensagem: 'Entre na sua conta do ParaLelo para usar a descrição automática. A descrição à mão continua valendo.',
    };
  }
  try {
    const resp = await fetch('/api/descrever', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessao.accessToken}`,
      },
      body: JSON.stringify(input),
    });
    const dados = (await resp.json().catch(() => null)) as {
      ok?: boolean; descricao?: string; mensagem?: string; erro?: string;
      detalheAdmin?: string; codigo?: string;
    } | null;
    if (resp.ok && dados?.ok && dados.descricao) {
      return {
        ok: true,
        descricao: dados.descricao,
        mensagem: dados.mensagem || 'Sugestão da Meta AI pronta. Confira e corrija antes de publicar.',
      };
    }
    return {
      ok: false,
      codigo: dados?.codigo,
      mensagem: dados?.mensagem || dados?.erro
        || 'A descrição automática não está disponível agora. Escreva a descrição à mão — ela é obrigatória para acessibilidade.',
      detalheAdmin: dados?.detalheAdmin,
    };
  } catch {
    return {
      ok: false,
      codigo: 'rede',
      mensagem: 'Não consegui falar com a descrição automática agora. Escreva a descrição à mão ou tente de novo em instantes.',
    };
  }
}

export interface DiagnosticoDescricaoMeta {
  ok: boolean;
  configurado?: boolean;
  chaveAceita?: boolean;
  modelo?: string;
  modeloExiste?: boolean;
  faltando?: string[];
  detalheAdmin?: string;
  mensagem?: string;
}

// Só Admin: o servidor confere is_admin e, havendo chave, testa na
// Meta de verdade. Nunca devolve a chave.
export async function diagnosticarDescricaoMeta(): Promise<DiagnosticoDescricaoMeta> {
  const sessao = (await sessaoBancoValida().catch(() => null)) || lerSessaoBanco();
  if (!sessao?.accessToken) {
    return { ok: false, mensagem: 'Entre como administrador para conferir a descrição automática.' };
  }
  try {
    const resp = await fetch('/api/descrever', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessao.accessToken}`,
      },
      body: JSON.stringify({ acao: 'diagnostico' }),
    });
    const dados = (await resp.json().catch(() => null)) as DiagnosticoDescricaoMeta | null;
    if (!dados) return { ok: false, mensagem: 'Não consegui conferir a descrição automática agora.' };
    return dados;
  } catch {
    return { ok: false, mensagem: 'Não consegui falar com o ParaLelo para conferir a descrição automática.' };
  }
}
