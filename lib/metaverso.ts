// Metaverso — visão sistema solar. As redes da pessoa giram como
// planetas ao redor dela. Puro e testável: recebe as conexões reais e
// devolve os 4 planetas com o estado (conectado ou não), a cor e o
// detalhe de cada um. Rede não conectada aparece apagada, fora da
// órbita, com a opção de conectar.

import type { Conexoes } from './types';

export type ChaveRede = 'whatsapp' | 'facebook' | 'instagram' | 'x';

export interface PlanetaRede {
  chave: ChaveRede;
  nome: string;
  conectado: boolean;
  cor: string;
  letra: string;
  detalhe: string;
}

export const CORES_REDES: Record<ChaveRede, string> = {
  whatsapp: '#25D366',
  facebook: '#1877F2',
  instagram: '#E1306C',
  x: '#111111',
};

export function redesDoMetaverso(conexoes: Conexoes): PlanetaRede[] {
  return [
    {
      chave: 'whatsapp',
      nome: 'WhatsApp',
      conectado: Boolean(conexoes.whatsapp),
      cor: CORES_REDES.whatsapp,
      letra: 'W',
      detalhe: conexoes.whatsapp ? `Conectado · ${conexoes.whatsapp.numeroMascarado}` : 'Não conectado',
    },
    {
      chave: 'facebook',
      nome: 'Facebook',
      conectado: Boolean(conexoes.facebook),
      cor: CORES_REDES.facebook,
      letra: 'f',
      detalhe: conexoes.facebook ? `Conectado · ${conexoes.facebook.nome}` : 'Não conectado',
    },
    {
      chave: 'instagram',
      nome: 'Instagram',
      conectado: Boolean(conexoes.instagram),
      cor: CORES_REDES.instagram,
      letra: 'I',
      detalhe: conexoes.instagram ? `Conectado · ${conexoes.instagram.nome}` : 'Não conectado',
    },
    {
      chave: 'x',
      nome: 'X',
      conectado: Boolean(conexoes.x),
      cor: CORES_REDES.x,
      letra: 'X',
      detalhe: conexoes.x ? `Conectado · ${conexoes.x.nome}` : 'Não conectado',
    },
  ];
}
