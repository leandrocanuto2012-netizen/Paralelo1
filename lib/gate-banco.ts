// Gate banco-real: storage do navegador não é rede. Sem sessão +
// perfil vinculado/completo confirmado, a rede funcional trava em
// completar cadastro. localStorage só preferência/rascunho rotulado.
export type EstadoGateBanco = 'conferindo' | 'liberado' | 'travado';

export interface EntradaGateBanco {
  temSessao: boolean;
  perfil: {
    nome?: string | null;
    usuario?: string | null;
    tipoConta?: string | null;
    visivelNaRede?: boolean | null;
    statusEmpresa?: string | null;
  } | null;
  erroLeitura?: boolean;
}

export function avaliarGateBanco(entrada: EntradaGateBanco): {
  estado: EstadoGateBanco;
  mensagem: string;
  passoFaltante: string | null;
} {
  if (!entrada.temSessao) {
    return {
      estado: 'travado',
      mensagem: 'Entre na sua conta ParaLelo para usar a rede.',
      passoFaltante: 'entrar na conta',
    };
  }
  if (entrada.erroLeitura) {
    return {
      estado: 'travado',
      mensagem: 'Não foi possível conferir seu cadastro agora. Tente novamente.',
      passoFaltante: 'conferir cadastro',
    };
  }
  const p = entrada.perfil;
  if (!p || !p.nome?.trim() || !p.usuario?.trim()) {
    return {
      estado: 'travado',
      mensagem: 'Seu login existe, mas o cadastro ainda não está completo. Complete para usar a rede.',
      passoFaltante: 'completar cadastro',
    };
  }
  if (p.visivelNaRede === null || p.visivelNaRede === undefined) {
    return {
      estado: 'travado',
      mensagem: 'Falta confirmar se você fica visível na rede. Abra o cadastro e salve.',
      passoFaltante: 'confirmar visibilidade no cadastro',
    };
  }
  if (p.tipoConta === 'empresarial' && p.statusEmpresa !== 'aprovada') {
    return {
      estado: 'travado',
      mensagem: 'Seu cadastro está aguardando validação.',
      passoFaltante: 'aguardar validação',
    };
  }
  return { estado: 'liberado', mensagem: 'Cadastro confirmado.', passoFaltante: null };
}
