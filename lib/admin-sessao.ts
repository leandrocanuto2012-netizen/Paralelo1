// Sessão do administrador (regra do Leandro, 01/01): perfil dentro
// do ADM de novo, mesmo com função social. O Admin 2012 tem o
// perfil social @leandro vinculado ao mesmo login e usa feed,
// perfil, amigos, Direct e comunidades, além da Área Admin.
// Post oficial e convite oficial continuam dentro da Área Admin,
// separados do post pessoal do @leandro. Puro e testável.

export const MENSAGEM_ADMIN_SO_ADMIN =
  'Você está como @leandro e também tem a Área Admin neste mesmo login.';

export function abaPermitidaNaSessao(aba: string, adminAutenticado: boolean): boolean {
  return aba !== 'admin' || adminAutenticado;
}

// Abas da navegação: Admin vê a rede social inteira e também a
// Área Admin; comum nunca vê Admin sem is_admin confirmado.
export function filtrarAbasSessao<T extends { id: string }>(
  abas: T[],
  input: { adminAutenticado: boolean; adminVisivel: boolean },
): T[] {
  if (input.adminAutenticado || input.adminVisivel) return abas;
  return abas.filter((a) => a.id !== 'admin');
}

// Destino de aba em login/F5/link salvo: Admin pode voltar para a
// aba social ou Admin pedida/salva; sem pedido, abre na Área Admin.
// Comum nunca cai no Admin por link/estado salvo.
export function abaDestinoSessao(input: {
  adminAutenticado: boolean;
  abaPedida?: string | null;
  abaSalva?: string | null;
  abaAbertura: string;
  abasValidas: ReadonlySet<string>;
}): string {
  const pedida = input.abaPedida || null;
  if (pedida && input.abasValidas.has(pedida) && (pedida !== 'admin' || input.adminAutenticado)) return pedida;
  const salva = input.abaSalva || null;
  if (salva && input.abasValidas.has(salva) && (salva !== 'admin' || input.adminAutenticado)) return salva;
  return input.adminAutenticado ? 'admin' : input.abaAbertura;
}

// Ação social como pessoa existe também para o Admin, pelo perfil
// @leandro vinculado ao login dele.
export function acaoSocialPermitida(_adminAutenticado: boolean): boolean {
  return true;
}
