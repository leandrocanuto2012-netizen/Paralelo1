import { NextResponse, type NextRequest } from 'next/server';
import {
  clienteDaRequisicao,
  consumirLimite,
  limiteDaRotaApi,
  limparLimitesVencidos,
  type RegistroLimite,
} from './lib/seguranca';

// Proteção proporcional das rotas próprias: tamanho máximo e rate
// limit por cliente/rota. Login e escrita direta no Supabase também
// precisam dos limites do Supabase Auth e das regras/RLS do banco.
const registros = new Map<string, RegistroLimite>();
const TAMANHO_MAXIMO_CORPO = 7_000_000;

export function middleware(req: NextRequest) {
  const tamanho = Number(req.headers.get('content-length') || 0);
  if (Number.isFinite(tamanho) && tamanho > TAMANHO_MAXIMO_CORPO) {
    return NextResponse.json(
      { ok: false, erro: 'arquivo-grande', mensagem: 'Arquivo muito grande. Escolha um arquivo menor.' },
      { status: 413 },
    );
  }
  const { limite, janelaMs } = limiteDaRotaApi(req.nextUrl.pathname, req.method);
  limparLimitesVencidos(registros, janelaMs);
  if (registros.size > 10000) registros.clear();
  const chave = `${req.method}:${req.nextUrl.pathname}:${clienteDaRequisicao(req.headers)}`;
  const resultado = consumirLimite(registros, chave, limite, janelaMs);
  if (!resultado.permitido) {
    return NextResponse.json(
      { ok: false, erro: 'muitas-tentativas', mensagem: 'Muitas tentativas agora. Aguarde um pouco e tente de novo.' },
      {
        status: 429,
        headers: {
          'Retry-After': String(resultado.tentarEmSegundos),
          'Cache-Control': 'no-store',
        },
      },
    );
  }
  const resposta = NextResponse.next();
  resposta.headers.set('Cache-Control', 'no-store');
  resposta.headers.set('X-RateLimit-Remaining', String(resultado.restantes));
  return resposta;
}

export const config = {
  matcher: '/api/:path*',
};
