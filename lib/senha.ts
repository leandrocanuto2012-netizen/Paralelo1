// Senha de cadastro/recuperação: mínimo 8, letras+números.
export function validarSenhaCadastro(senha: string, confirmar: string): string | null {
  if (senha.length < 8) return 'A senha precisa ter pelo menos 8 caracteres.';
  if (!/[A-Za-zÀ-ÿ]/.test(senha) || !/[0-9]/.test(senha)) return 'A senha precisa misturar letras e números.';
  if (senha !== confirmar) return 'A senha e a confirmação não são iguais.';
  return null;
}
export function forcaSenha(senha: string): string {
  if (!senha) return '';
  let n = 0;
  if (senha.length >= 8) n++;
  if (senha.length >= 12) n++;
  if (/[A-ZÀ-Þ]/.test(senha) && /[a-zà-ÿ]/.test(senha)) n++;
  if (/[0-9]/.test(senha)) n++;
  if (/[^A-Za-zÀ-ÿ0-9]/.test(senha)) n++;
  return n <= 2 ? 'Senha fraca' : n === 3 ? 'Senha média' : 'Senha forte';
}
