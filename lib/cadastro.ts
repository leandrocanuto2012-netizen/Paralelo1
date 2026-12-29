// Cadastro super completo e exigente do ParaLelo (28/12/2026).
// Vale para conta pessoal e empresarial/clínica: campos obrigatórios
// marcados, formato conferido e erro claro por campo. Não salva
// incompleto nem finge que salvou. Sem pedir dado que não precisa:
// nada de CPF nem data de nascimento. Conta empresarial é exigente:
// CNPJ obrigatório com dígito verificador, razão social, responsável
// com cargo, endereço completo com CEP/número/bairro, especialidades,
// horários, acessibilidade do local e declaração de responsabilidade.
// Segmento de saúde exige ainda o registro profissional do responsável
// técnico (conselho + número). Não salva incompleto.

export type TipoConta = 'pessoal' | 'empresarial';

export interface DadosEmpresa {
  nome: string; // nome fantasia
  razaoSocial?: string;
  segmento: string;
  cnpj?: string;
  responsavel: string;
  cargoResponsavel?: string;
  registroProfissional?: string; // conselho + número (segmento de saúde)
  email: string;
  whatsapp: string;
  telefone?: string;
  cep?: string;
  endereco: string; // rua/avenida
  numero?: string;
  complemento?: string;
  bairro?: string;
  cidade: string;
  uf: string;
  descricao: string;
  especialidades?: string;
  convenios?: string;
  acessibilidadeLocal?: string[];
  horarios: string;
  site?: string;
  declaracaoResponsabilidade?: boolean;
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

export const SEGMENTOS_SAUDE = ['Clínica', 'Consultório', 'Farmácia', 'Terapias', 'Saúde'];

export const RECURSOS_ACESSIBILIDADE_EMPRESA = [
  'Entrada sem degraus / rampa',
  'Elevador',
  'Banheiro acessível',
  'Vaga reservada',
  'Atendimento em Libras',
  'Material em braile ou fonte ampliada',
  'Atendimento domiciliar',
  'Atendimento online',
  'Acompanhante bem-vindo',
  'Ainda não temos recurso de acessibilidade',
];

function emailValido(email: string): boolean {
  const e = email.trim().toLowerCase();
  return /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(e) && !e.includes('..');
}

const DDDS = new Set([
  11,12,13,14,15,16,17,18,19,21,22,24,27,28,31,32,33,34,35,37,38,
  41,42,43,44,45,46,47,48,49,51,53,54,55,61,62,63,64,65,66,67,68,
  69,71,73,74,75,77,79,81,82,83,84,85,86,87,88,89,91,92,93,94,95,
  96,97,98,99,
]);

function digitosTelefone(valor: string): string {
  const d = valor.replace(/\D/g, '');
  return d.length > 11 && d.startsWith('55') ? d.slice(2) : d;
}

function whatsappValido(valor: string): boolean {
  const digitos = digitosTelefone(valor);
  // WhatsApp comercial: celular com DDD válido + 9 dígitos começando com 9.
  return (
    digitos.length === 11 &&
    DDDS.has(Number(digitos.slice(0, 2))) &&
    digitos[2] === '9' &&
    !/^(\d)\1+$/.test(digitos)
  );
}

function telefoneValido(valor: string): boolean {
  const digitos = digitosTelefone(valor);
  if (!DDDS.has(Number(digitos.slice(0, 2)))) return false;
  if (digitos.length === 11) return digitos[2] === '9';
  return digitos.length === 10 && /^[2-5]/.test(digitos[2]);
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

export function formatarCnpj(valor: string): string {
  const d = valor.replace(/\D/g, '').slice(0, 14);
  return d
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2');
}

export function formatarCep(valor: string): string {
  const d = valor.replace(/\D/g, '').slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

export function formatarTelefone(valor: string): string {
  const d = digitosTelefone(valor).slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

function nomeCompletoValido(nome: string): boolean {
  const partes = nome.trim().split(/\s+/).filter((p) => p.length >= 2);
  return partes.length >= 2;
}

const USUARIOS_RESERVADOS = new Set([
  'admin', 'administrador', 'paralelo', 'universo-paralelo', 'suporte',
  'oficial', 'sistema', 'root', 'moderador', 'leandro',
]);

function usuarioValido(usuario: string): boolean {
  const u = usuario.trim().replace(/^@/, '').toLowerCase();
  return (
    /^[a-z0-9][a-z0-9._-]{1,28}[a-z0-9]$/.test(u) &&
    !u.includes('..') &&
    !USUARIOS_RESERVADOS.has(u)
  );
}

export function validarCadastroPessoal(d: CadastroPessoal): ErrosCadastro {
  const erros: ErrosCadastro = {};
  if (!nomeCompletoValido(d.nome)) erros.nome = 'Escreva seu nome completo (nome e sobrenome).';
  if (!usuarioValido(d.usuario)) erros.usuario = 'Usuário: de 3 a 30 letras, números, ponto, underline ou hífen, sem começar/terminar com ponto.';
  if (!emailValido(d.email)) erros.email = 'Escreva um e-mail válido, ex.: voce@email.com.';
  if (!whatsappValido(d.whatsapp)) erros.whatsapp = 'Escreva o WhatsApp celular com DDD, ex.: 41 99999-0000.';
  if (d.cidade.trim().length < 2) erros.cidade = 'Escreva sua cidade.';
  if (!UFS.includes(d.uf.trim().toUpperCase())) erros.uf = 'Escolha o estado (UF).';
  if (d.bio.trim().length < 10) erros.bio = 'Conte um pouco sobre você (pelo menos 10 letras).';
  return erros;
}

export function validarCadastroEmpresarial(d: DadosEmpresa & { usuario: string }): ErrosCadastro {
  const erros: ErrosCadastro = {};
  if (d.nome.trim().length < 3) erros.empresaNome = 'Escreva o nome fantasia da empresa ou clínica.';
  if (!d.razaoSocial || d.razaoSocial.trim().length < 5)
    erros.razaoSocial = 'Escreva a razão social completa, como está no CNPJ.';
  if (!SEGMENTOS_EMPRESA.includes(d.segmento))
    erros.segmento = 'Escolha o tipo/segmento (ex.: Clínica).';
  if (!d.cnpj?.trim()) erros.cnpj = 'CNPJ é obrigatório para conta empresarial.';
  else if (!cnpjValido(d.cnpj)) erros.cnpj = 'CNPJ inválido. Confira os 14 números e os dígitos finais.';
  if (!nomeCompletoValido(d.responsavel)) erros.responsavel = 'Escreva o nome completo do responsável.';
  if (!d.cargoResponsavel || d.cargoResponsavel.trim().length < 3)
    erros.cargoResponsavel = 'Escreva o cargo do responsável (ex.: diretor, sócio, gerente).';
  if (SEGMENTOS_SAUDE.includes(d.segmento)) {
    const reg = (d.registroProfissional || '').trim();
    if (!/^[A-Za-zÀ-ÿ]{2,}.*\d{3,}/.test(reg))
      erros.registroProfissional =
        'Clínica/saúde: escreva o registro do responsável técnico (conselho e número, ex.: CRM-PR 12345).';
  }
  if (!usuarioValido(d.usuario)) erros.usuario = 'Usuário: de 3 a 30 letras, números, ponto, underline ou hífen, sem começar/terminar com ponto.';
  if (!emailValido(d.email)) erros.email = 'Escreva o e-mail comercial válido.';
  if (!whatsappValido(d.whatsapp)) erros.whatsapp = 'Escreva o WhatsApp comercial celular com DDD, ex.: 41 99999-0000.';
  if (d.telefone?.trim() && !telefoneValido(d.telefone))
    erros.telefone = 'Telefone inválido. Escreva com DDD ou deixe em branco.';
  const cep = (d.cep || '').replace(/\D/g, '');
  if (cep.length !== 8 || /^(\d)\1+$/.test(cep)) erros.cep = 'Escreva o CEP com 8 números, ex.: 83005-000.';
  if (d.endereco.trim().length < 5) erros.endereco = 'Escreva a rua/avenida do endereço.';
  if (!d.numero?.trim() || !/^(\d+[A-Za-z]?|s\/?n)$/i.test(d.numero.trim()))
    erros.numero = 'Escreva o número do endereço (ou S/N).';
  if (!d.bairro || d.bairro.trim().length < 2) erros.bairro = 'Escreva o bairro.';
  if (d.cidade.trim().length < 2) erros.cidade = 'Escreva a cidade.';
  if (!UFS.includes(d.uf.trim().toUpperCase())) erros.uf = 'Escolha o estado (UF).';
  if (d.descricao.trim().length < 40)
    erros.descricao = 'Descreva a empresa/clínica com pelo menos 40 letras: o que faz e para quem atende.';
  if (!d.especialidades || d.especialidades.trim().length < 5)
    erros.especialidades = 'Escreva as especialidades ou serviços oferecidos.';
  const horarios = d.horarios.trim();
  if (
    horarios.length < 10 ||
    !/(seg|ter|qua|qui|sex|s[áa]b|dom|todos os dias|24\s?h)/i.test(horarios) ||
    !/(\d{1,2}\s?h|\d{1,2}:\d{2}|24\s?h)/i.test(horarios)
  )
    erros.horarios = 'Escreva dias e horários, ex.: Seg a Sex, 8h às 18h · Sáb, 8h às 12h.';
  const recursos = d.acessibilidadeLocal || [];
  if (recursos.length === 0 || recursos.some((r) => !RECURSOS_ACESSIBILIDADE_EMPRESA.includes(r)))
    erros.acessibilidadeLocal = 'Marque pelo menos um recurso de acessibilidade do local — ou declare que ainda não há.';
  if (d.site?.trim()) {
    try {
      const url = new URL(d.site.trim());
      if (!['http:', 'https:'].includes(url.protocol) || !url.hostname.includes('.'))
        erros.site = 'Site inválido. Comece com https:// ou deixe em branco.';
    } catch {
      erros.site = 'Site inválido. Comece com https:// ou deixe em branco.';
    }
  }
  if (!d.declaracaoResponsabilidade)
    erros.declaracao = 'Confirme a declaração de responsabilidade para criar a conta empresarial.';
  return erros;
}

export function cadastroCompleto(erros: ErrosCadastro): boolean {
  return Object.keys(erros).length === 0;
}

// ---------- Validação da conta empresarial pelo administrador ----------
// Regra do Leandro (2026-12-28): a conta empresarial/clínica abre sem
// convite, mas nasce AGUARDANDO o administrador (ele) validar a
// veracidade dos dados. Só depois da aprovação o uso da rede é
// liberado. Rejeitada, a empresa corrige o cadastro e reenvia.
export type StatusValidacaoEmpresa = 'pendente' | 'aprovada' | 'rejeitada';

export interface ValidacaoEmpresa {
  status: StatusValidacaoEmpresa;
  solicitadoEm: number;
  resolvidoEm?: number;
  motivoRejeicao?: string;
}

export function validacaoEmpresaInicial(agora = Date.now()): ValidacaoEmpresa {
  return { status: 'pendente', solicitadoEm: agora };
}

// Perfil empresarial antigo, sem validação gravada, também aguarda:
// nenhuma empresa usa a rede sem o administrador liberar.
export function statusValidacaoEmpresa(perfil: {
  tipoConta?: TipoConta;
  validacaoEmpresa?: ValidacaoEmpresa;
}): StatusValidacaoEmpresa | null {
  if (perfil.tipoConta !== 'empresarial') return null;
  return perfil.validacaoEmpresa?.status || 'pendente';
}

export function empresaPodeUsarRede(perfil: {
  tipoConta?: TipoConta;
  validacaoEmpresa?: ValidacaoEmpresa;
}): boolean {
  if (perfil.tipoConta !== 'empresarial') return true;
  return statusValidacaoEmpresa(perfil) === 'aprovada';
}

export function resolverValidacaoEmpresa(
  atual: ValidacaoEmpresa | undefined,
  decisao: 'aprovar' | 'rejeitar',
  motivo = '',
  agora = Date.now(),
): ValidacaoEmpresa {
  const base = atual || validacaoEmpresaInicial(agora);
  if (base.status !== 'pendente') throw new Error('Essa conta empresarial já foi resolvida pelo administrador.');
  if (decisao === 'rejeitar' && motivo.trim().length < 5)
    throw new Error('Escreva o motivo da rejeição para a empresa corrigir o cadastro.');
  return decisao === 'aprovar'
    ? { status: 'aprovada', solicitadoEm: base.solicitadoEm, resolvidoEm: agora }
    : {
        status: 'rejeitada',
        solicitadoEm: base.solicitadoEm,
        resolvidoEm: agora,
        motivoRejeicao: motivo.trim(),
      };
}

function dadosCriticosEmpresa(e?: DadosEmpresa): string {
  if (!e) return '';
  return [e.cnpj || '', e.razaoSocial || '', e.registroProfissional || '']
    .map((v) => v.replace(/\D/g, '') || v.trim().toLowerCase())
    .join('|');
}

// Ao salvar o perfil, decide a validação que fica gravada:
// - empresarial nova (ou pessoal virando empresarial): pendente;
// - rejeitada que corrigiu o cadastro: volta para a fila (pendente);
// - aprovada que trocou CNPJ/razão social/registro: revalidar;
// - nos outros casos, mantém a decisão que já existia.
export function validacaoAoSalvarPerfil(
  anterior: { tipoConta?: TipoConta; validacaoEmpresa?: ValidacaoEmpresa; empresa?: DadosEmpresa } | null,
  novo: { tipoConta?: TipoConta; empresa?: DadosEmpresa },
  agora = Date.now(),
): ValidacaoEmpresa | undefined {
  if (novo.tipoConta !== 'empresarial') return undefined;
  if (!anterior || anterior.tipoConta !== 'empresarial') return validacaoEmpresaInicial(agora);
  const atual = anterior.validacaoEmpresa || validacaoEmpresaInicial(agora);
  if (atual.status === 'rejeitada') return validacaoEmpresaInicial(agora);
  if (atual.status === 'aprovada' && dadosCriticosEmpresa(anterior.empresa) !== dadosCriticosEmpresa(novo.empresa))
    return validacaoEmpresaInicial(agora);
  return atual;
}
