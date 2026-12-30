// Fonte única da verdade da visibilidade na rede: o check
// "Ficar visível na rede" do início do cadastro, gravado como
// profiles.visivel_na_rede. Não existe segundo tique no Perfil.
// Legado sem escolha (null/undefined) não some silenciosamente:
// Admin vê "legado" e a pessoa confirma no cadastro.
export type EstadoVisibilidadeRede = 'visivel' | 'invisivel' | 'legado-sem-escolha';

export function estadoVisibilidadeRede(
  visivelNaRede: boolean | null | undefined,
): EstadoVisibilidadeRede {
  if (visivelNaRede === true) return 'visivel';
  if (visivelNaRede === false) return 'invisivel';
  return 'legado-sem-escolha';
}

// Reconciliação legado x gravado: o valor já gravado (true/false)
// sempre vence um perfil local antigo sem escolha ou desatualizado,
// para o usuário não aparecer e depois sumir. Só o check único do
// cadastro muda a escolha.
export function reconciliarVisivelNaRede(
  local: boolean | null | undefined,
  gravado: boolean | null | undefined,
): boolean | undefined {
  if (gravado === true || gravado === false) return gravado;
  if (local === true || local === false) return local;
  return undefined;
}

// Ao sincronizar, perfil local sem escolha NUNCA sobrescreve a
// escolha gravada; sem nada gravado, omite o campo (legado explícito)
// em vez de gravar invisível por engano.
export function visivelParaGravar(
  local: boolean | null | undefined,
  gravado: boolean | null | undefined,
): boolean | undefined {
  return reconciliarVisivelNaRede(local, gravado);
}
