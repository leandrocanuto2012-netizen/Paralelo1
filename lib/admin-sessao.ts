// Sessão do administrador (regra do Leandro, 30/12): ADM não é só
// sem perfil/ícone — na sessão Admin só existem as funções de Admin.
// Feed, perfil, amigos, Direct, família, comunidades/fóruns como
// usuário, momentos, receituário, busca social e reagir/comentar
// como pessoa não existem para o ADM; para usar a rede como pessoa,
// sai do Admin e entra com uma conta comum convidada (ex.: @leandro,
// separado do ADM). Puro e testável.

export const MENSAGEM_ADMIN_SO_ADMIN =
  'Nesta sessão de administrador só ficam as funções de Admin. Para usar a rede como pessoa, saia do Admin e entre com uma conta comum convidada.';

export function abaPermitidaNaSessao(aba: string, adminAutenticado: boolean): boolean {
  return !adminAutenticado || aba === 'admin';
}

// Abas da navegação: Admin vê somente Admin; comum nunca vê Admin
// (só aparece para quem o banco confirmou is_admin, e essa sessão
// já é a sessão Admin).
export function filtrarAbasSessao<T extends { id: string }>(
  abas: T[],
  input: { adminAutenticado: boolean; adminVisivel: boolean },
): T[] {
  if (input.adminAutenticado) return abas.filter((a) => a.id === 'admin');
  return abas.filter((a) => a.id !== 'admin' || input.adminVisivel);
}

// Destino de aba em login/F5/link salvo: Admin sempre cai e fica no
// Admin, mesmo com ?aba=inicio ou última aba social salva. Comum
// nunca cai no Admin por link/estado salvo.
export function abaDestinoSessao(input: {
  adminAutenticado: boolean;
  abaPedida?: string | null;
  abaSalva?: string | null;
  abaAbertura: string;
  abasValidas: ReadonlySet<string>;
}): string {
  if (input.adminAutenticado) return 'admin';
  const pedida = input.abaPedida || null;
  if (pedida && pedida !== 'admin' && input.abasValidas.has(pedida)) return pedida;
  const salva = input.abaSalva || null;
  if (salva && salva !== 'admin' && input.abasValidas.has(salva)) return salva;
  return input.abaAbertura;
}

// Ação social como pessoa (reagir, comentar, salvar, momento,
// tópico, comunidade, amigo, Direct...) não existe na sessão Admin.
// Post oficial e convite oficial nascem dentro da Área Admin.
export function acaoSocialPermitida(adminAutenticado: boolean): boolean {
  return !adminAutenticado;
}
