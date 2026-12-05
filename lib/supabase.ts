// Sincronização OPCIONAL com o Supabase (espelho, nunca fonte primária).
// Local-first: tudo funciona sem Supabase. Se as variáveis estiverem
// configuradas E o acesso funcionar, tentamos espelhar os dados;
// qualquer falha é só avisada, nunca quebra o app.
// Fotos NUNCA são enviadas (só a descrição). WhatsApp só mascarado.

export interface StatusSupabase {
  configurado: boolean;
  acessivel: boolean | null; // null = ainda não testado
  erro?: string;
}

export function supabaseConfigurado(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const chave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
  return Boolean(url && chave);
}

function base(): { url: string; chave: string } | null {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
  const chave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
  if (!url || !chave) return null;
  return { url, chave };
}

// Testa leitura na tabela profiles (1 linha). Em 2026-12-03 o anon estava
// bloqueado (401/42501); enquanto não liberarem o SELECT, volta erro.
export async function testarSupabase(): Promise<StatusSupabase> {
  const cfg = base();
  if (!cfg) return { configurado: false, acessivel: null };
  try {
    const resp = await fetch(`${cfg.url}/rest/v1/profiles?select=id&limit=1`, {
      headers: {
        apikey: cfg.chave,
        Authorization: `Bearer ${cfg.chave}`,
        'Content-Type': 'application/json',
      },
    });
    if (resp.ok) return { configurado: true, acessivel: true };
    return {
      configurado: true,
      acessivel: false,
      erro: `HTTP ${resp.status} — libere o SELECT para o papel anon no Supabase.`,
    };
  } catch (e) {
    return {
      configurado: true,
      acessivel: false,
      erro: e instanceof Error ? e.message : 'Sem conexão com o Supabase.',
    };
  }
}

// Espelha UM registro (sem foto, sem número completo). Melhor esforço:
// retorna false em qualquer falha; o dado local continua valendo.
export async function espelharRegistro(
  tabela: string,
  registro: Record<string, unknown>,
): Promise<boolean> {
  const cfg = base();
  if (!cfg) return false;
  try {
    const resp = await fetch(`${cfg.url}/rest/v1/${tabela}`, {
      method: 'POST',
      headers: {
        apikey: cfg.chave,
        Authorization: `Bearer ${cfg.chave}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates',
      },
      body: JSON.stringify(registro),
    });
    return resp.ok;
  } catch {
    return false;
  }
}
