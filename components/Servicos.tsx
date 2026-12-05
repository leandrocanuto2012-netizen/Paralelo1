import { useState } from 'react';
import type { Acessibilidade, ServicoLink } from '../lib/types';
import { SUGESTOES_SERVICO } from '../lib/types';
import { descrever, falar } from '../lib/voz';

interface Props {
  links: ServicoLink[];
  config: Acessibilidade;
  onAdicionar: (input: { tipo: 'banco' | 'gov'; nome: string; url: string; nota?: string }) => string | null;
  onRemover: (id: string) => void;
}

export default function Servicos({ links, config, onAdicionar, onRemover }: Props) {
  const [tipo, setTipo] = useState<'banco' | 'gov'>('banco');
  const [nome, setNome] = useState('');
  const [url, setUrl] = useState('');
  const [nota, setNota] = useState('');
  const [erro, setErro] = useState<string | null>(null);

  const bancos = links.filter((l) => l.tipo === 'banco');
  const gov = links.filter((l) => l.tipo === 'gov');

  const adicionar = () => {
    const msg = onAdicionar({ tipo, nome, url, nota: nota || undefined });
    if (msg) {
      setErro(msg);
      return;
    }
    setErro(null);
    setNome('');
    setUrl('');
    setNota('');
  };

  const usarSugestao = (s: { tipo: 'banco' | 'gov'; nome: string; url: string }) => {
    setTipo(s.tipo);
    setNome(s.nome);
    setUrl(s.url);
  };

  const grupo = (titulo: string, itens: ServicoLink[]) => (
    <div>
      <h3 style={{ margin: '18px 0 6px' }}>{titulo}</h3>
      {itens.length === 0 && <p style={{ color: 'var(--muted)' }}>Nenhum link salvo aqui ainda.</p>}
      {itens.map((l) => (
        <div key={l.id} className="lista-item">
          <div className="lista-item-corpo">
            <div className="lista-item-titulo">{l.nome}</div>
            <div className="lista-item-sub">{l.nota || l.url}</div>
          </div>
          <button type="button" className="btn secundario pequeno" onClick={() => void descrever(`${l.nome}. ${l.nota || ''}`, config)}>
            Ouvir
          </button>
          <a href={l.url} target="_blank" rel="noreferrer" className="btn pequeno">
            Abrir ↗
          </a>
          <button type="button" className="btn perigo pequeno" onClick={() => onRemover(l.id)}>
            Remover
          </button>
        </div>
      ))}
    </div>
  );

  return (
    <div>
      <div className="card">
        <h2>Banco &amp; Gov</h2>
        <p className="card-sub">
          Seus links de banco e de serviços do governo, num só lugar. O ParaLelo <strong>nunca pede senha</strong> de
          banco nem do gov.br — aqui só entram nome e link.
        </p>
        {erro && <div className="erro" role="alert">{erro}</div>}
        <div className="campo">
          <label htmlFor="svc-tipo">Tipo</label>
          <select id="svc-tipo" value={tipo} onChange={(e) => setTipo(e.target.value as 'banco' | 'gov')}>
            <option value="banco">Banco</option>
            <option value="gov">Governo</option>
          </select>
        </div>
        <div className="campo">
          <label htmlFor="svc-nome">Nome</label>
          <input id="svc-nome" type="text" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Meu banco" />
        </div>
        <div className="campo">
          <label htmlFor="svc-url">Endereço (https://)</label>
          <input id="svc-url" type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />
        </div>
        <div className="campo">
          <label htmlFor="svc-nota">Nota (opcional)</label>
          <input id="svc-nota" type="text" value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Para que serve esse link?" />
        </div>
        <button type="button" className="btn" onClick={adicionar}>Salvar link</button>
        <div style={{ marginTop: 18 }}>
          <p style={{ fontWeight: 700, marginBottom: 8 }}>Sugestões rápidas:</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {SUGESTOES_SERVICO.map((s) => (
              <button key={s.nome} type="button" className="chip" onClick={() => usarSugestao(s)}>
                {s.nome}
              </button>
            ))}
          </div>
        </div>
        {grupo('Meu banco', bancos)}
        {grupo('Governo — gov.br e serviços', gov)}
      </div>
    </div>
  );
}
