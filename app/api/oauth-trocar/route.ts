// Troca do código OAuth pelo perfil da rede (login de verdade).
// O segredo do app (META_APP_SECRET / X_CLIENT_SECRET) fica SÓ no
// servidor — nunca vai para o navegador nem para o repositório.
// Sem as chaves, responde 501 'nao-configurado' (nunca finge que
// conectou). O app chama esta rota na volta da entrada, com o
// ?code=... que o login devolveu, e marca a rede como conectada só
// com o nome real que a entrada devolveu.

const VERSAO_GRAPH = 'v19.0';

type Rede = 'facebook' | 'instagram' | 'x';

async function trocarMeta(code: string, redirectUri: string): Promise<{ nome: string; id: string; accessToken: string }> {
  const appId = process.env.NEXT_PUBLIC_META_APP_ID || '';
  const segredo = process.env.META_APP_SECRET || '';
  if (!appId || !segredo) throw new Error('nao-configurado');
  const troca = new URL(`https://graph.facebook.com/${VERSAO_GRAPH}/oauth/access_token`);
  troca.searchParams.set('client_id', appId);
  troca.searchParams.set('redirect_uri', redirectUri);
  troca.searchParams.set('client_secret', segredo);
  troca.searchParams.set('code', code);
  const resp = await fetch(troca.toString());
  if (!resp.ok) throw new Error('A troca do código com o Meta falhou.');
  const dados = (await resp.json()) as { access_token?: string };
  if (!dados.access_token) throw new Error('O Meta não devolveu o acesso.');
  const eu = await fetch(
    `https://graph.facebook.com/${VERSAO_GRAPH}/me?fields=id,name&access_token=${encodeURIComponent(dados.access_token)}`,
  );
  if (!eu.ok) throw new Error('Não foi possível ler o perfil no Meta.');
  const perfil = (await eu.json()) as { id?: string; name?: string };
  if (!perfil.id || !perfil.name) throw new Error('O Meta não devolveu o nome do perfil.');
  return { nome: perfil.name, id: perfil.id, accessToken: dados.access_token };
}

async function permissaoInstagram(accessToken: string): Promise<boolean> {
  const resp = await fetch(
    `https://graph.facebook.com/${VERSAO_GRAPH}/me/permissions?access_token=${encodeURIComponent(accessToken)}`,
  );
  if (!resp.ok) return false;
  const dados = (await resp.json()) as { data?: { permission?: string; status?: string }[] };
  return (dados.data || []).some((p) => p.permission === 'instagram_basic' && p.status === 'granted');
}

async function trocarX(code: string, redirectUri: string, codeVerifier: string): Promise<{ nome: string; usuario: string }> {
  const clientId = process.env.NEXT_PUBLIC_X_CLIENT_ID || '';
  const segredo = process.env.X_CLIENT_SECRET || '';
  if (!clientId || !segredo) throw new Error('nao-configurado');
  if (!codeVerifier) throw new Error('Falta o verificador PKCE do X.');
  const basico = Buffer.from(`${clientId}:${segredo}`).toString('base64');
  const resp = await fetch('https://api.twitter.com/2/oauth2/token', {
    method: 'POST',
    headers: { Authorization: `Basic ${basico}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      grant_type: 'authorization_code',
      client_id: clientId,
      redirect_uri: redirectUri,
      code_verifier: codeVerifier,
    }).toString(),
  });
  if (!resp.ok) throw new Error('A troca do código com o X falhou.');
  const dados = (await resp.json()) as { access_token?: string };
  if (!dados.access_token) throw new Error('O X não devolveu o acesso.');
  const eu = await fetch('https://api.twitter.com/2/users/me', {
    headers: { Authorization: `Bearer ${dados.access_token}` },
  });
  if (!eu.ok) throw new Error('Não foi possível ler o perfil no X.');
  const perfil = (await eu.json()) as { data?: { id?: string; name?: string; username?: string } };
  if (!perfil.data?.name) throw new Error('O X não devolveu o nome do perfil.');
  return { nome: perfil.data.name, usuario: perfil.data.username || '' };
}

export async function POST(req: Request) {
  let corpo: { rede?: string; code?: string; redirectUri?: string; codeVerifier?: string };
  try {
    corpo = (await req.json()) as typeof corpo;
  } catch {
    return Response.json({ ok: false, erro: 'Pedido inválido.' }, { status: 400 });
  }
  const rede = corpo.rede as Rede | undefined;
  const code = (corpo.code || '').trim();
  const redirectUri = (corpo.redirectUri || '').trim();
  const redirectPermitido = (() => {
    try {
      const url = new URL(redirectUri);
      const origemApp = new URL(process.env.NEXT_PUBLIC_APP_URL || 'https://paralelo1.onrender.com').origin;
      return url.origin === origemApp && url.pathname === '/' && url.searchParams.get('rede') === rede;
    } catch {
      return false;
    }
  })();
  if ((rede !== 'facebook' && rede !== 'instagram' && rede !== 'x') || !code || code.length > 4096 || !redirectUri || !redirectPermitido || (corpo.codeVerifier || '').length > 512) {
    return Response.json({ ok: false, erro: 'Faltam os dados do retorno do login.' }, { status: 400 });
  }
  try {
    if (rede === 'x') {
      const perfil = await trocarX(code, redirectUri, (corpo.codeVerifier || '').trim());
      return Response.json({ ok: true, rede, nome: perfil.nome, usuario: perfil.usuario });
    }
    // Facebook e Instagram usam o mesmo app Meta.
    const appId = process.env.NEXT_PUBLIC_META_APP_ID || '';
    const segredo = process.env.META_APP_SECRET || '';
    if (!appId || !segredo) {
      return Response.json(
        { ok: false, erro: 'nao-configurado', mensagem: 'O login do Meta ainda não está disponível agora.' },
        { status: 501 },
      );
    }
    const perfil = await trocarMeta(code, redirectUri);
    if (rede === 'instagram') {
      // Confere se a pessoa autorizou o acesso ao Instagram de verdade
      // (reusa o mesmo token — o código só vale uma vez).
      const temInstagram = await permissaoInstagram(perfil.accessToken);
      if (!temInstagram) {
        return Response.json(
          {
            ok: false,
            erro: 'sem-instagram',
            mensagem: 'O login foi feito, mas o acesso ao Instagram não foi autorizado. Autorize o Instagram no login do Meta.',
          },
          { status: 200 },
        );
      }
    }
    return Response.json({ ok: true, rede, nome: perfil.nome, usuario: '' });
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Falha no login.';
    if (msg === 'nao-configurado') {
      return Response.json(
        { ok: false, erro: 'nao-configurado', mensagem: 'O login desta rede ainda não está disponível agora.' },
        { status: 501 },
      );
    }
    return Response.json({ ok: false, erro: msg }, { status: 502 });
  }
}
