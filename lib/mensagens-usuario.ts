// Mensagens para usuário comum nunca mostram bastidor técnico:
// nada de banco, provedor, projeto, host, tabela, SQL ou configuração
// interna. Diagnóstico técnico, quando necessário, fica só no Admin
// validado — e mesmo lá sem segredo/chave.
const TECNICO =
  /supabase|render|\bsql\b|\brls\b|grants?|convite_secret|next_public|tabela|coluna|provedor|host|projeto\s+[a-z0-9]{8,}|https?:\/\/[^\s]*supabase|http\s*\d{3}|\b401\b|\b403\b|\b500\b|\b501\b|\b503\b|configuraç[aã]o interna|chave do app|falta.*chave|a configurar|não está configurad|nao-configurado|sem-sessao-banco|nao-registrado-banco|banco de dados|conta do banco|no banco|do banco|ao banco|pelo banco|o banco/i;

export function mensagemUsuario(
  mensagem: string | null | undefined,
  alternativa = 'Não foi possível concluir agora. Tente novamente.',
): string {
  const texto = String(mensagem || '').trim();
  if (!texto) return alternativa;
  if (TECNICO.test(texto)) return alternativa;
  return texto;
}

export function contemInfoTecnica(mensagem: string): boolean {
  return TECNICO.test(String(mensagem || ''));
}
