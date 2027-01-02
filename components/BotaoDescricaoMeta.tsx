import { useState } from 'react';
import { pedirDescricaoMeta } from '../lib/descricao-cliente';
import type { TipoDescricaoMeta } from '../lib/descricao-meta';

// Botão "Descrever com Meta AI" reutilizável (post, momento, mural,
// tópico, post oficial). Manda a mídia de verdade, coloca a SUGESTÃO
// no campo para revisão humana e, sem provedor conectado, diz isso
// sem apagar o que a pessoa já escreveu à mão.
export default function BotaoDescricaoMeta({
  tipo,
  midia,
  duracaoSegundos,
  aoReceber,
  mostrarDetalheAdmin = false,
}: {
  tipo: TipoDescricaoMeta;
  midia?: string;
  duracaoSegundos?: number;
  aoReceber: (descricao: string) => void;
  mostrarDetalheAdmin?: boolean;
}) {
  const [carregando, setCarregando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [detalhe, setDetalhe] = useState<string | null>(null);
  if (!midia) return null;

  const pedir = async () => {
    setCarregando(true);
    setAviso(null);
    setDetalhe(null);
    try {
      const r = await pedirDescricaoMeta({ tipo, midia, duracaoSegundos });
      if (r.ok && r.descricao) {
        aoReceber(r.descricao);
        setAviso(r.mensagem);
      } else {
        setAviso(r.mensagem);
        if (mostrarDetalheAdmin && r.detalheAdmin) setDetalhe(r.detalheAdmin);
      }
    } finally {
      setCarregando(false);
    }
  };

  return (
    <>
      <button
        type="button"
        className="btn secundario pequeno"
        onClick={() => void pedir()}
        disabled={carregando}
        aria-busy={carregando}
      >
        {carregando
          ? (tipo === 'video' ? 'Descrevendo o vídeo…' : 'Descrevendo a foto…')
          : (tipo === 'video' ? 'Gerar audiodescrição com Meta AI' : 'Descrever com Meta AI')}
      </button>
      {aviso && <p className="ajuda" role="status" style={{ marginTop: 8 }}>{aviso}</p>}
      {detalhe && <p className="ajuda" role="status" style={{ marginTop: 4 }}>Admin: {detalhe}</p>}
    </>
  );
}
