import { useRef } from 'react';
import type { FotoPost } from '../lib/types';
import { MAX_FOTOS_POST, validarFotos } from '../lib/fotos';
import BotaoDescricaoMeta from './BotaoDescricaoMeta';

function lerArquivo(arquivo: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(String(leitor.result));
    leitor.onerror = () => reject(new Error('ler'));
    leitor.readAsDataURL(arquivo);
  });
}

// Seletor de até 10 fotos: várias de uma vez ou acrescentando,
// prévia, remover, reordenar e descrição obrigatória por foto
// (manual ou sugestão Meta revisada pela pessoa).
export default function SeletorFotos({ fotos, aoMudar, aoErro, idBase, mostrarDetalheAdmin = false }: {
  fotos: FotoPost[];
  aoMudar: (fotos: FotoPost[]) => void;
  aoErro: (mensagem: string) => void;
  idBase: string;
  mostrarDetalheAdmin?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const escolher = async (arquivos: FileList | null) => {
    if (!arquivos?.length) return;
    try {
      const novas: FotoPost[] = [];
      for (const arquivo of Array.from(arquivos)) {
        novas.push({ url: await lerArquivo(arquivo), descricao: '' });
      }
      const conjunto = [...fotos, ...novas];
      if (conjunto.length > MAX_FOTOS_POST) {
        aoErro(`No máximo ${MAX_FOTOS_POST} fotos por post. Você já tem ${fotos.length}; escolha até ${MAX_FOTOS_POST - fotos.length} a mais.`);
        return;
      }
      const erro = validarFotos(conjunto.map((f) => ({ ...f, descricao: f.descricao || 'descrição pendente' })));
      if (erro) { aoErro(erro); return; }
      aoMudar(conjunto);
    } catch {
      aoErro('Não consegui ler alguma foto. Tente outra imagem.');
    }
  };
  const mover = (i: number, delta: number) => {
    const j = i + delta;
    if (j < 0 || j >= fotos.length) return;
    const copia = [...fotos];
    [copia[i], copia[j]] = [copia[j], copia[i]];
    aoMudar(copia);
  };
  return (
    <div>
      <input ref={input} type="file" multiple accept="image/png,image/jpeg,image/webp,image/gif"
        style={{ display: 'none' }} aria-label="Escolher fotos"
        onChange={(e) => { void escolher(e.target.files); e.target.value = ''; }} />
      <button type="button" className="btn secundario" onClick={() => input.current?.click()}
        disabled={fotos.length >= MAX_FOTOS_POST}>
        📷 {fotos.length ? `Adicionar fotos (${fotos.length}/${MAX_FOTOS_POST})` : `Fotos (até ${MAX_FOTOS_POST})`}
      </button>
      <p className="ajuda">Pode escolher várias de uma vez, até {MAX_FOTOS_POST} fotos. Cada foto precisa da sua descrição.</p>
      {fotos.map((foto, i) => (
        <div key={`${i}-${foto.url.slice(0, 40)}`} style={{ marginTop: 12 }}>
          <img src={foto.url} alt={`Pré-visualização da foto ${i + 1} de ${fotos.length}`}
            style={{ borderRadius: 12, maxHeight: 220, maxWidth: '100%' }} />
          <div className="campo" style={{ marginTop: 8 }}>
            <label htmlFor={`${idBase}-descricao-${i}`}>Descrição da foto {i + 1} de {fotos.length} (obrigatória)</label>
            <input id={`${idBase}-descricao-${i}`} type="text" value={foto.descricao}
              onChange={(e) => aoMudar(fotos.map((f, j) => (j === i ? { ...f, descricao: e.target.value } : f)))}
              placeholder="Descreva esta foto para quem não pode ver" />
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <BotaoDescricaoMeta tipo="foto" midia={foto.url} mostrarDetalheAdmin={mostrarDetalheAdmin}
              aoReceber={(d) => aoMudar(fotos.map((f, j) => (j === i ? { ...f, descricao: d } : f)))} />
            <button type="button" className="btn secundario pequeno" onClick={() => mover(i, -1)} disabled={i === 0}
              aria-label={`Mover foto ${i + 1} para antes`}>← Antes</button>
            <button type="button" className="btn secundario pequeno" onClick={() => mover(i, 1)} disabled={i === fotos.length - 1}
              aria-label={`Mover foto ${i + 1} para depois`}>Depois →</button>
            <button type="button" className="btn secundario pequeno"
              onClick={() => aoMudar(fotos.filter((_, j) => j !== i))}>Remover foto {i + 1}</button>
          </div>
        </div>
      ))}
    </div>
  );
}
