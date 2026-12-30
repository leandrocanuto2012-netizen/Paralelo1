// A descrição automática de foto precisa de uma chave de API configurada
// (META_AI_API_KEY). Sem ela, o app responde 501 com a explicação —
// nunca inventa descrição nem finge que funcionou.
export async function POST(req: Request) {
  const chave = process.env.META_AI_API_KEY || '';
  if (!chave) {
    return Response.json(
      {
        ok: false,
        erro:
          'A descrição automática ainda não está disponível agora. ' +
          'Escreva a descrição da foto à mão — ela é obrigatória para acessibilidade.',
      },
      { status: 501 },
    );
  }
  void req;
  return Response.json(
    { ok: false, erro: 'A descrição automática ainda não está disponível. Escreva a descrição da foto.' },
    { status: 501 },
  );
}
