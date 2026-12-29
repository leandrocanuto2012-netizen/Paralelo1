// Contas locais do ParaLelo (usuário + senha, guardados só no navegador).
// A senha nunca é guardada em texto: guardamos SHA-256(sal + ':' + senha).
// Não há servidor de autenticação — é o login local do app.

import { Conta, ContaAdmin } from './types';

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
  if (input.senha.length < 8) return 'A senha precisa ter pelo menos 8 caracteres.';
  if (!/[a-zA-Z]/.test(input.senha) || !/[0-9]/.test(input.senha)) {
    return 'A senha precisa misturar letras e números.';
  }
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

// Troca a senha: exige a senha ATUAL certa, a nova com no mínimo 4
// caracteres e a confirmação igual. Devolve a lista de contas atualizada.
export async function trocarSenha(
  existentes: Conta[],
  input: { usuario: string; senhaAtual: string; novaSenha: string; confirmar: string },
): Promise<Conta[]> {
  const usuario = input.usuario.trim().toLowerCase();
  const conta = existentes.find((c) => c.usuario === usuario);
  if (!conta) throw new Error('Conta não encontrada. Faça login de novo.');
  const hashAtual = await hashSenha(input.senhaAtual, conta.sal);
  if (hashAtual !== conta.senhaHash) throw new Error('A senha atual está incorreta.');
  if (input.novaSenha.length < 4) throw new Error('A senha nova precisa ter pelo menos 4 caracteres.');
  if (input.novaSenha !== input.confirmar) throw new Error('A senha nova e a confirmação não são iguais.');
  if (input.novaSenha === input.senhaAtual) throw new Error('A senha nova precisa ser diferente da atual.');
  const sal = gerarSal();
  const senhaHash = await hashSenha(input.novaSenha, sal);
  return existentes.map((c) => (c.usuario === usuario ? { ...c, senhaHash, sal } : c));
}

// ---------- Conta do admin (só o Leandro) ----------
// SEM senha padrão e SEM senha no código: no primeiro acesso, ELE cria
// o usuário e a senha do admin. Guarda só o hash, local.

// A aba Admin só aparece para o admin (Leandro): usuário convencional
// nunca vê a aba. Exceções: (1) ainda não existe conta de admin — a aba
// fica visível para ele criar o acesso no primeiro acesso; (2) ele
// chegou pela entrada discreta "Área do administrador" no Perfil.
export function abaAdminVisivel(input: {
  contaExiste: boolean;
  autenticado: boolean;
  viaPerfil: boolean;
}): boolean {
  return input.autenticado || !input.contaExiste || input.viaPerfil;
}
export async function criarContaAdmin(
  existente: ContaAdmin | null,
  input: { usuario: string; senha: string; confirmar: string },
): Promise<ContaAdmin> {
  if (existente) throw new Error('A conta do admin já existe. Faça login.');
  const usuario = input.usuario.trim().toLowerCase();
  if (usuario.length < 3) throw new Error('O usuário do admin precisa ter pelo menos 3 letras.');
  if (!/^[a-z0-9._-]+$/.test(usuario)) {
    throw new Error('O usuário só pode ter letras, números, ponto, underline e hífen.');
  }
  if (input.senha.length < 4) throw new Error('A senha precisa ter pelo menos 4 caracteres.');
  if (input.senha !== input.confirmar) throw new Error('As senhas não são iguais. Confira de novo.');
  const sal = gerarSal();
  const senhaHash = await hashSenha(input.senha, sal);
  const agora = Date.now();
  return { usuario, senhaHash, sal, criadoEm: agora, senhaAlteradaEm: agora };
}

export async function verificarContaAdmin(
  conta: ContaAdmin | null,
  usuario: string,
  senha: string,
): Promise<ContaAdmin | null> {
  if (!conta) return null;
  if (conta.usuario !== usuario.trim().toLowerCase()) return null;
  const hash = await hashSenha(senha, conta.sal);
  return hash === conta.senhaHash ? conta : null;
}

export async function trocarSenhaAdmin(
  conta: ContaAdmin,
  input: { senhaAtual: string; novaSenha: string; confirmar: string },
): Promise<ContaAdmin> {
  const hashAtual = await hashSenha(input.senhaAtual, conta.sal);
  if (hashAtual !== conta.senhaHash) throw new Error('A senha atual está incorreta.');
  if (input.novaSenha.length < 4) throw new Error('A senha nova precisa ter pelo menos 4 caracteres.');
  if (input.novaSenha !== input.confirmar) throw new Error('A senha nova e a confirmação não são iguais.');
  if (input.novaSenha === input.senhaAtual) throw new Error('A senha nova precisa ser diferente da atual.');
  const sal = gerarSal();
  const senhaHash = await hashSenha(input.novaSenha, sal);
  return { ...conta, senhaHash, sal, senhaAlteradaEm: Date.now() };
}

// Lembrete mensal: a senha do admin deve ser trocada todo mês.
export function precisaTrocarSenhaAdmin(conta: ContaAdmin, agora = Date.now()): boolean {
  const trintaDias = 30 * 24 * 60 * 60 * 1000;
  return agora - conta.senhaAlteradaEm > trintaDias;
}

// ---------- Regras da tela de login (erro de logon, 2026-12-07) ----------
// Criar conta: pessoal exige convite válido; EMPRESARIAL/clínica abre
// SEM convite (regra do Leandro, 2026-12-28: "precisa ter opção
// empresarial, não precisa de convite") — o cadastro empresarial
// completo e exigente (CNPJ com dígito, razão social, responsável,
// registro em saúde) é a trava dela. Pessoal sem convite não abre, nem
// a primeira conta do aparelho. Quem já tem perfil/conta entra normal.
export function podeCriarContaAgora(input: {
  totalContas: number;
  conviteValido: boolean;
  empresarial?: boolean;
}): boolean {
  void input.totalContas;
  return input.conviteValido || Boolean(input.empresarial);
}

// Aba inicial da tela de login. Antes, a aba nascia de `contas` no
// primeiro render — mas as contas só chegam depois de hidratar, então
// no primeiro render `contas` é sempre [] e TODO MUNDO caía na aba
// 'criar' com o botão "Criar usuário e senha" travado (sem convite),
// parecendo que o login estava quebrado. Enquanto as contas não
// carregaram, o padrão seguro é 'entrar' (só 'criar' com convite);
// sem convite a aba é sempre 'entrar', tenha contas ou não.
export function abaInicialLogin(input: {
  convite: boolean;
  contasProntas: boolean;
  totalContas: number;
  empresarial?: boolean;
}): 'entrar' | 'criar' {
  void input.contasProntas;
  void input.totalContas;
  return input.convite || input.empresarial ? 'criar' : 'entrar';
}
