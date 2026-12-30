// Metaverso — visão sistema solar. As redes da pessoa giram como
// planetas ao redor dela. Puro e testável: recebe as conexões reais e
// devolve os 5 planetas com o estado (conectado ou não), a cor e o
// detalhe de cada um. Rede não conectada aparece apagada, fora da
// órbita, com a opção de conectar.

// ---------- Órbitas (vários sentidos) ----------
// As órbitas giram em sentidos diferentes, com velocidades e inclinações
// diferentes: umas no sentido horário, outras no anti-horário. Redes
// desconectadas ficam numa órbita externa apagada (cinza), devagar.
export interface OrbitaConfig {
  id: number;
  duracaoSeg: number; // tempo de uma volta
  reverso: boolean; // true = anti-horário, false = horário
  inclinacaoGraus: number; // inclinação do anel
}

export const ORBITAS: OrbitaConfig[] = [
  { id: 1, duracaoSeg: 30, reverso: false, inclinacaoGraus: 0 },
  { id: 2, duracaoSeg: 45, reverso: true, inclinacaoGraus: -16 },
  { id: 3, duracaoSeg: 60, reverso: false, inclinacaoGraus: 12 },
];

export const ORBITA_DESCONECTADAS: OrbitaConfig = {
  id: 4,
  duracaoSeg: 80,
  reverso: true,
  inclinacaoGraus: -8,
};

// Distribui os planetas pelas 3 órbitas, um por vez (vai e volta), para
// as órbitas não ficarem vazias nem cheias demais.
export function distribuirOrbitas<T>(itens: T[]): { orbita: OrbitaConfig; itens: T[] }[] {
  const grupos: { orbita: OrbitaConfig; itens: T[] }[] = ORBITAS.map((orbita) => ({ orbita, itens: [] }));
  itens.forEach((item, i) => {
    grupos[i % ORBITAS.length].itens.push(item);
  });
  return grupos.filter((g) => g.itens.length > 0);
}

// Posição do planeta no anel: topo, direita, base ou esquerda (vai e volta).
export function posicaoPlaneta(i: number): 'topo' | 'direita' | 'base' | 'esquerda' {
  return (['topo', 'direita', 'base', 'esquerda'] as const)[i % 4];
}

// Foto do centro (sol): preta e branca por padrão. Só fica colorida
// quando a pessoa clica no centro ESTANDO conectada. Se não estiver
// conectada, continua preta e branca. Depois de colorida uma vez,
// continua colorida.
export function centroFicaColorido(online: boolean, jaColorida: boolean): boolean {
  return jaColorida || online;
}

import type { Conexoes } from './types';

export type ChaveRede = 'whatsapp' | 'facebook' | 'instagram' | 'linkedin' | 'x';

export interface PlanetaRede {
  chave: ChaveRede;
  nome: string;
  conectado: boolean;
  // Confirmado por um passo real (wa.me / código Business / login OAuth).
  // Só o WhatsApp salvo à mão orbita sem confirmação (primeiro passo);
  // Facebook/Instagram/X salvos à mão NÃO orbitam — só após o login.
  confirmado: boolean;
  cor: string;
  letra: string;
  detalhe: string;
}

export const CORES_REDES: Record<ChaveRede, string> = {
  whatsapp: '#25D366',
  facebook: '#1877F2',
  instagram: '#E1306C',
  linkedin: '#0A66C2',
  x: '#111111',
};

export function redesDoMetaverso(conexoes: Conexoes): PlanetaRede[] {
  const whats = conexoes.whatsapp;
  const rede = (chave: 'facebook' | 'instagram' | 'linkedin' | 'x', nome: string): PlanetaRede => {
    const c = conexoes[chave];
    const confirmado = Boolean(c?.origem === 'oauth' && c.confirmado);
    return {
      chave,
      nome,
      conectado: confirmado,
      confirmado,
      cor: CORES_REDES[chave],
      letra: chave === 'facebook' ? 'f' : chave === 'instagram' ? 'I' : chave === 'linkedin' ? 'in' : 'X',
      detalhe: !c
        ? 'Não conectado'
        : confirmado
          ? `Conectado ✓ · ${c.nome}`
          : `Salvo · ${c.nome} — confirme com o login`,
    };
  };
  return [
    {
      chave: 'whatsapp',
      nome: 'WhatsApp',
      conectado: Boolean(whats),
      confirmado: Boolean(whats?.confirmado),
      cor: CORES_REDES.whatsapp,
      letra: 'W',
      detalhe: !whats
        ? 'Não conectado'
        : whats.confirmado
          ? `Confirmado ✓ · ${whats.numeroMascarado}`
          : `Salvo · ${whats.numeroMascarado} — falta confirmar`,
    },
    rede('facebook', 'Facebook'),
    rede('instagram', 'Instagram'),
    rede('linkedin', 'LinkedIn'),
    rede('x', 'X'),
  ];
}

// Sessão real do ParaLelo (Supabase Auth): a entrada que autenticou a
// pessoa comprova a conexão. Facebook e Instagram entram pela mesma
// conta Meta/Facebook — não existe provedor Instagram separado aqui,
// e a tela declara isso. Salvo à mão continua NÃO conectado; sem
// provedor na sessão, nada é inventado.
export interface SessaoRedesBanco {
  usuarioId?: string | null;
  provedores?: string[] | null;
  nome?: string | null;
  email?: string | null;
}

export function conexoesComSessaoBanco(conexoes: Conexoes, sessao: SessaoRedesBanco | null): Conexoes {
  const provedores = new Set(
    (sessao?.provedores || []).map((p) => String(p || '').trim().toLowerCase()).filter(Boolean),
  );
  if (!provedores.size) return conexoes;
  const nome = (sessao?.nome || '').trim() || (sessao?.email || '').trim() || 'Conta confirmada';
  let resultado = conexoes;
  if (provedores.has('facebook') || provedores.has('meta') || provedores.has('instagram')) {
    resultado = {
      ...resultado,
      facebook: {
        ...(resultado.facebook || { nome, usuario: '' }),
        nome: resultado.facebook?.nome || nome,
        usuario: resultado.facebook?.usuario || '',
        origem: 'oauth',
        confirmado: true,
      },
      instagram: {
        ...(resultado.instagram || { nome, usuario: 'via Meta/Facebook' }),
        nome: resultado.instagram?.nome || nome,
        usuario: resultado.instagram?.usuario || 'via Meta/Facebook',
        origem: 'oauth',
        confirmado: true,
      },
    };
  }
  if (provedores.has('linkedin_oidc') || provedores.has('linkedin')) {
    resultado = {
      ...resultado,
      linkedin: {
        ...(resultado.linkedin || { nome, usuario: '' }),
        nome: resultado.linkedin?.nome || nome,
        usuario: resultado.linkedin?.usuario || '',
        origem: 'oauth',
        confirmado: true,
      },
    };
  }
  if (provedores.has('twitter') || provedores.has('x')) {
    resultado = {
      ...resultado,
      x: {
        ...(resultado.x || { nome, usuario: '' }),
        nome: resultado.x?.nome || nome,
        usuario: resultado.x?.usuario || '',
        origem: 'oauth',
        confirmado: true,
      },
    };
  }
  return resultado;
}

// ---------- Buscar comunidades (ordem do Leandro, 2026-12-30) ----------
// Só comunidade pública real do ParaLelo aparece; privada nunca entra
// na busca. Membros = contagem real de memberships ativas, nunca
// inventada. Entrar em pública grava membership; privada é por
// convite/solicitação fora da busca.
export interface ComunidadeBusca {
  id: string;
  nome: string;
  descricao?: string;
  tema?: string;
  membros: number;
  jaMembro: boolean;
  solicitacaoPendente: boolean;
}
export function filtrarComunidadesBusca(
  comunidades: (ComunidadeBusca & { publica?: boolean })[],
  termo: string,
): ComunidadeBusca[] {
  const t = termo.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
  return comunidades
    .filter((c) => c.publica !== false)
    .filter((c) => {
      if (!t) return true;
      const texto = `${c.nome} ${c.descricao || ''} ${c.tema || ''}`
        .toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
      return texto.includes(t);
    })
    .map(({ publica: _publica, ...resto }) => resto);
}
