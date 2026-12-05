// Contas locais do ParaLelo (usuário + senha, guardados só no navegador).
// A senha nunca é guardada em texto: guardamos SHA-256(sal + ':' + senha).
// Não há servidor de autenticação — é o login local do app.

import { Conta } from './types';

function gerarSal(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Fallback simples (não criptográfico) só quando WebCrypto não existe.
function hashFallback(texto: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < texto.length; i++) {
    const ch = texto.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

export async function hashSenha(senha: string, sal: string): Promise<string> {
  const dados = new TextEncoder().encode(`${sal}:${senha}`);
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', dados);
      return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {
    /* cai para o fallback */
  }
  return hashFallback(`${sal}:${senha}`);
}

export function validarNovaConta(input: {
  usuario: string;
  senha: string;
  confirmar: string;
  existentes: Conta[];
}): string | null {
  const usuario = input.usuario.trim().toLowerCase();
  if (usuario.length < 3) return 'O usuário precisa ter pelo menos 3 letras.';
  if (!/^[a-z0-9._-]+$/.test(usuario)) {
    return 'O usuário só pode ter letras, números, ponto, underline e hífen.';
  }
  if (input.senha.length < 4) return 'A senha precisa ter pelo menos 4 caracteres.';
  if (input.senha !== input.confirmar) return 'As senhas não são iguais. Confira de novo.';
  if (input.existentes.some((c) => c.usuario === usuario)) {
    return 'Esse usuário já existe. Escolha outro ou faça login.';
  }
  return null;
}

export async function criarConta(
  existentes: Conta[],
  input: { usuario: string; senha: string; confirmar: string },
): Promise<Conta[]> {
  const erro = validarNovaConta({ ...input, existentes });
  if (erro) throw new Error(erro);
  const sal = gerarSal();
  const senhaHash = await hashSenha(input.senha, sal);
  const conta: Conta = {
    usuario: input.usuario.trim().toLowerCase(),
    senhaHash,
    sal,
    criadoEm: Date.now(),
  };
  return [...existentes, conta];
}

export async function verificarLogin(
  existentes: Conta[],
  usuario: string,
  senha: string,
): Promise<Conta | null> {
  const conta = existentes.find((c) => c.usuario === usuario.trim().toLowerCase());
  if (!conta) return null;
  const hash = await hashSenha(senha, conta.sal);
  return hash === conta.senhaHash ? conta : null;
}
