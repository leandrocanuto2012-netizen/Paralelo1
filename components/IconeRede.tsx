// Ícones das redes no estilo do logo Universo ParaLelo aprovado:
// quadrado verde com o elo/orbita do LC. Recortes da folha aprovada
// pelo Leandro; cada arquivo fica em public/icones-redes/<rede>.svg.
// Decorativo aqui: o nome da rede continua escrito no botão/cartão,
// então a leitura de tela não depende só da imagem.
export type RedeIcone =
  | 'whatsapp'
  | 'facebook'
  | 'instagram'
  | 'youtube'
  | 'tiktok'
  | 'linkedin'
  | 'x'
  | 'telegram';

export const NOMES_REDES_ICONES: Record<RedeIcone, string> = {
  whatsapp: 'WhatsApp',
  facebook: 'Facebook',
  instagram: 'Instagram',
  youtube: 'YouTube',
  tiktok: 'TikTok',
  linkedin: 'LinkedIn',
  x: 'X',
  telegram: 'Telegram',
};

export function chaveIconeRede(nome: string): RedeIcone {
  const chave = nome.trim().toLowerCase();
  return (Object.keys(NOMES_REDES_ICONES) as RedeIcone[]).includes(chave as RedeIcone)
    ? (chave as RedeIcone)
    : 'whatsapp';
}

export default function IconeRede({
  rede,
  className = '',
}: {
  rede: RedeIcone;
  className?: string;
}) {
  return (
    <img
      src={`/icones-redes/${rede}.svg`}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={`icone-rede ${className}`.trim()}
    />
  );
}
