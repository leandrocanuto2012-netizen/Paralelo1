// Cadastro super completo e exigente do ParaLelo (28/12/2026).
// Vale para conta pessoal e empresarial/clínica: campos obrigatórios
// marcados, formato conferido e erro claro por campo. Não salva
// incompleto nem finge que salvou. Sem pedir dado que não precisa:
// nada de CPF nem data de nascimento; CNPJ é opcional (se preencher,
// o dígito verificador é conferido).

export type TipoConta = 'pessoal' | 'empresarial';

export interface DadosEmpresa {
  nome: string;
  segmento: string;
  cnpj?: string;
  responsavel: string;
  email: string;
  whatsapp: string;
  endereco: string;
  cidade: string;
  uf: string;
  descricao: string;
  horarios: string;
  site?: string;
}

export interface CadastroPessoal {
  nome: string;
  usuario: string;
  email: string;
  whatsapp: string;
  cidade: string;
  uf: string;
  bio: string;
}

export type ErrosCadastro = Record<string, string>;

export const UFS = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS',
  'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC',
  'SP', 'SE', 'TO',
];

export const SEGMENTOS_EMPRESA = [
  'Clínica', 'Consultório', 'Farmácia', 'Terapias', 'Saúde', 'Mercado',
  'Restaurante', 'Educação', 'Serviços', 'Comércio', 'Outra empresa',
];

function emailValido(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

function whatsappValido(valor: string): boolean {
  const digitos = valor.replace(/\D/g, '').replace(/^55/, '');
  // DDD (2) + número (8 ou 9 dígitos); celular começa com 9.
  if (!/^\d{10,11}$/.test(digitos)) return false;
  const ddd = Number(digitos.slice(0, 2));
  if (ddd < 11 || ddd > 99) return false;
  return digitos.length === 10 || digitos[2] === '9';
}

export function cnpjValido(valor: string): boolean {
  const cnpj = valor.replace(/\D/g, '');
  if (cnpj.length !== 14 || /^(\d)\1+$/.test(cnpj)) return false;
  const digito = (base: string, pesos: number[]) => {
    const soma = pesos.reduce((acc, peso, i) => acc + Number(base[i]) * peso, 0);
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  const d1 = digito(cnpj, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const d2 = digito(cnpj, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return d1 === Number(cnpj[12]) && d2 === Number(cnpj[13]);
}

function nomeCompletoValido(nome: string): boolean {
  const partes = nome.trim().split(/\s+/).filter((p) => p.length >= 2);
  return partes.length >= 2;
}

function usuarioValido(usuario: string): boolean {
  const u = usuario.trim().replace(/^@/, '').toLowerCase();
  return /^[a-z0-9._-]{3,30}$/.test(u);
}

export function validarCadastroPessoal(d: CadastroPessoal): ErrosCadastro {
  const erros: ErrosCadastro = {};
  if (!nomeCompletoValido(d.nome)) erros.nome = 'Escreva seu nome completo (nome e sobrenome).';
  if (!usuarioValido(d.usuario)) erros.usuario = 'Usuário: de 3 a 30 letras, números, ponto, underline ou hífen.';
  if (!emailValido(d.email)) erros.email = 'Escreva um e-mail válido, ex.: voce@email.com.';
  if (!whatsappValido(d.whatsapp)) erros.whatsapp = 'Escreva o WhatsApp com DDD, ex.: 41 99999-0000.';
  if (d.cidade.trim().length < 2) erros.cidade = 'Escreva sua cidade.';
  if (!UFS.includes(d.uf.trim().toUpperCase())) erros.uf = 'Escolha o estado (UF).';
  if (d.bio.trim().length < 10) erros.bio = 'Conte um pouco sobre você (pelo menos 10 letras).';
  return erros;
}

export function validarCadastroEmpresarial(d: DadosEmpresa & { usuario: string }): ErrosCadastro {
  const erros: ErrosCadastro = {};
  if (d.nome.trim().length < 3) erros.empresaNome = 'Escreva o nome da empresa ou clínica.';
  if (!d.segmento.trim()) erros.segmento = 'Escolha o tipo/segmento (ex.: Clínica).';
  if (d.cnpj?.trim() && !cnpjValido(d.cnpj)) erros.cnpj = 'CNPJ inválido. Confira os números ou deixe em branco.';
  if (!nomeCompletoValido(d.responsavel)) erros.responsavel = 'Escreva o nome completo do responsável.';
  if (!usuarioValido(d.usuario)) erros.usuario = 'Usuário: de 3 a 30 letras, números, ponto, underline ou hífen.';
  if (!emailValido(d.email)) erros.email = 'Escreva o e-mail comercial válido.';
  if (!whatsappValido(d.whatsapp)) erros.whatsapp = 'Escreva o WhatsApp comercial com DDD.';
  if (d.endereco.trim().length < 5) erros.endereco = 'Escreva o endereço completo (rua, número e bairro).';
  if (d.cidade.trim().length < 2) erros.cidade = 'Escreva a cidade.';
  if (!UFS.includes(d.uf.trim().toUpperCase())) erros.uf = 'Escolha o estado (UF).';
  if (d.descricao.trim().length < 20) erros.descricao = 'Descreva a empresa/clínica (pelo menos 20 letras).';
  if (d.horarios.trim().length < 5) erros.horarios = 'Escreva os horários de atendimento, ex.: Seg a Sex, 8h às 18h.';
  if (d.site?.trim() && !/^https?:\/\/[^\s]+\.[^\s]+$/.test(d.site.trim())) {
    erros.site = 'Site inválido. Comece com https:// ou deixe em branco.';
  }
  return erros;
}

export function cadastroCompleto(erros: ErrosCadastro): boolean {
  return Object.keys(erros).length === 0;
}
