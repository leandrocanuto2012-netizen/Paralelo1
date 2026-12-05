import { useState } from 'react';
import type { Acessibilidade, Conexoes, LinkExterno } from '../lib/types';
import { mascararTelefone } from '../lib/types';
import { descrever, falar } from '../lib/voz';

interface Props {
  conexoes: Conexoes;
  externos: LinkExterno[];
  config: Acessibilidade;
  onSalvarConexoes: (c: Conexoes) => void;
  onAdicionarExterno: (input: { rede: 'Facebook' | 'Instagram' | 'X'; url: string; nota?: string }) => string | null;
  onRemoverExterno: (id: string) => void;
}

const REDES = [
  { chave: 'facebook', nome: 'Facebook' },
  { chave: 'instagram', nome: 'Instagram' },
  { chave: 'x', nome: 'X' },
] as const;

export default function Redes({ conexoes, externos, config, onSalvarConexoes, onAdicionarExterno, onRemoverExterno }: Props) {
  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [numero, setNumero] = useState('');
  const [redeForm, setRedeForm] = useState<Record<string, { nome: string; usuario: string; url: string }>>({});
  const [extRede, setExtRede] = useState<'Facebook' | 'Instagram' | 'X'>('Facebook');
  const [extUrl, setExtUrl] = useState('');
  const [extNota, setExtNota] = useState('');

  const enviarBroadcast = () => {
    if (!mensagem.trim()) {
      setErro('Escreva a mensagem do broadcast.');
      return;
    }
    if (mensagem.length > 500) {
      setErro('A mensagem pode ter no máximo 500 caracteres.');
      return;
    }
    setErro(null);
    const texto = encodeURIComponent(mensagem.trim());
    window.open(`https://wa.me/?text=${texto}`, '_blank');
  };

  const conectarWhatsApp = () => {
    const digitos = numero.replace(/\D/g, '');
    if (digitos.length < 10) {
      setErro('Digite o número com DDD, só números (ex.: 41984865913).');
      return;
    }
    setErro(null);
    onSalvarConexoes({ ...conexoes, whatsapp: { numeroMascarado: mascararTelefone(digitos) } });
    setNumero('');
    void falar('WhatsApp conectado!', config);
  };

  const salvarRede = (chave: 'facebook' | 'instagram' | 'x') => {
    const f = redeForm[chave] || { nome: '', usuario: '', url: '' };
    if (!f.nome.trim() && !f.usuario.trim()) {
      setErro('Preencha pelo menos o nome ou o @ da rede.');
      return;
    }
    setErro(null);
    onSalvarConexoes({ ...conexoes, [chave]: { nome: f.nome.trim() || f.usuario.trim(), usuario: f.usuario.trim(), url: f.url.trim() || undefined } });
  };

  const desconectarRede = (chave: 'facebook' | 'instagram' | 'x') => {
    onSalvarConexoes({ ...conexoes, [chave]: null });
  };

  const adicionarExterno = () => {
    const msg = onAdicionarExterno({ rede: extRede, url: extUrl, nota: extNota || undefined });
    if (msg) {
      setErro(msg);
      return;
    }
    setErro(null);
    setExtUrl('');
    setExtNota('');
  };

  return (
    <div>
      <div className="card">
        <h2>Redes</h2>
        <p className="card-sub">Conecte suas redes e compartilhe. Nada é postado sem a sua confirmação no app oficial.</p>
        {erro && <div className="erro" role="alert">{erro}</div>}

        <div className="lista-item">
          <div className="avatar" style={{ background: '#25D366' }}>W</div>
          <div className="lista-item-corpo">
            <div className="lista-item-titulo">WhatsApp</div>
            <div className="lista-item-sub">
              {conexoes.whatsapp ? `Conectado · ${conexoes.whatsapp.numeroMascarado}` : 'Não conectado'}
            </div>
          </div>
          {conexoes.whatsapp ? (
            <button type="button" className="btn secundario pequeno" onClick={() => onSalvarConexoes({ ...conexoes, whatsapp: null })}>
              Desconectar
            </button>
          ) : (
            <span className="chip cinza">Conecte abaixo</span>
          )}
        </div>

        {!conexoes.whatsapp && (
          <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
            <input
              type="tel"
              value={numero}
              onChange={(e) => setNumero(e.target.value)}
              placeholder="Número com DDD (só números)"
              aria-label="Número do WhatsApp com DDD"
              style={{ flex: 1, minWidth: 200, border: '1.5px solid var(--borda-forte)', borderRadius: 12, padding: '10px 14px' }}
            />
            <button type="button" className="btn" onClick={conectarWhatsApp}>Conectar WhatsApp</button>
          </div>
        )}

        {REDES.map((r) => {
          const c = conexoes[r.chave];
          const f = redeForm[r.chave] || { nome: c?.nome || '', usuario: c?.usuario || '', url: c?.url || '' };
          return (
            <div key={r.chave} style={{ borderTop: '1px solid var(--borda)', paddingTop: 14, marginTop: 14 }}>
              <div className="lista-item" style={{ padding: 0, border: 'none' }}>
                <div className="lista-item-corpo">
                  <div className="lista-item-titulo">{r.nome}</div>
                  <div className="lista-item-sub">{c ? `Conectado · ${c.nome} ${c.usuario}` : 'Não conectado'}</div>
                </div>
                {c ? (
                  <button type="button" className="btn secundario pequeno" onClick={() => desconectarRede(r.chave)}>Desconectar</button>
                ) : (
                  <button type="button" className="btn pequeno" onClick={() => salvarRede(r.chave)}>Conectar</button>
                )}
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                <input type="text" placeholder="Nome" value={f.nome} onChange={(e) => setRedeForm((s) => ({ ...s, [r.chave]: { ...f, nome: e.target.value } }))} aria-label={`Nome no ${r.nome}`} style={{ flex: 1, minWidth: 120, border: '1.5px solid var(--borda-forte)', borderRadius: 12, padding: '10px 12px' }} />
                <input type="text" placeholder="@usuário" value={f.usuario} onChange={(e) => setRedeForm((s) => ({ ...s, [r.chave]: { ...f, usuario: e.target.value } }))} aria-label={`Usuário no ${r.nome}`} style={{ flex: 1, minWidth: 120, border: '1.5px solid var(--borda-forte)', borderRadius: 12, padding: '10px 12px' }} />
                <input type="url" placeholder="Link do perfil (opcional)" value={f.url} onChange={(e) => setRedeForm((s) => ({ ...s, [r.chave]: { ...f, url: e.target.value } }))} aria-label={`Link do perfil no ${r.nome}`} style={{ flex: 1, minWidth: 160, border: '1.5px solid var(--borda-forte)', borderRadius: 12, padding: '10px 12px' }} />
              </div>
              {c?.url && (
                <p style={{ marginTop: 8 }}>
                  <a href={c.url} target="_blank" rel="noreferrer">Abrir perfil no {r.nome} ↗</a>
                </p>
              )}
            </div>
          );
        })}
      </div>

      <div className="card">
        <h2>Broadcast pelo WhatsApp</h2>
        <p className="card-sub">Escreva uma mensagem e envie para os seus contatos pelo WhatsApp.</p>
        <div className="campo">
          <label htmlFor="broadcast-msg">Mensagem (até 500 caracteres)</label>
          <textarea id="broadcast-msg" value={mensagem} onChange={(e) => setMensagem(e.target.value)} maxLength={500} placeholder="Olá, pessoal! …" />
          <div className="contador">{mensagem.length}/500</div>
        </div>
        <button type="button" className="btn" onClick={enviarBroadcast}>Abrir no WhatsApp</button>
      </div>

      <div className="card">
        <h2>De outras redes</h2>
        <p className="card-sub">Guarde links de posts que você publicou no Facebook, Instagram ou X.</p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          <select value={extRede} onChange={(e) => setExtRede(e.target.value as 'Facebook' | 'Instagram' | 'X')} aria-label="Rede do post" style={{ border: '1.5px solid var(--borda-forte)', borderRadius: 12, padding: '10px 12px' }}>
            <option>Facebook</option>
            <option>Instagram</option>
            <option>X</option>
          </select>
          <input type="url" value={extUrl} onChange={(e) => setExtUrl(e.target.value)} placeholder="https://… link do post" aria-label="Link do post" style={{ flex: 1, minWidth: 220, border: '1.5px solid var(--borda-forte)', borderRadius: 12, padding: '10px 12px' }} />
        </div>
        <div className="campo">
          <label htmlFor="ext-nota">Nota (opcional)</label>
          <input id="ext-nota" type="text" value={extNota} onChange={(e) => setExtNota(e.target.value)} placeholder="Sobre o que é esse post?" />
        </div>
        <button type="button" className="btn" onClick={adicionarExterno}>Adicionar link</button>
        {externos.length === 0 && <p style={{ color: 'var(--muted)', marginTop: 12 }}>Nenhum link salvo ainda.</p>}
        {externos.map((l) => (
          <div key={l.id} className="lista-item">
            <div className="lista-item-corpo">
              <div className="lista-item-titulo">{l.rede}</div>
              <div className="lista-item-sub">{l.nota || l.url}</div>
            </div>
            <a href={l.url} target="_blank" rel="noreferrer" className="btn secundario pequeno">Abrir post ↗</a>
            <button type="button" className="btn secundario pequeno" onClick={() => void descrever(l.nota || `Post do ${l.rede}.`, config)}>Ouvir</button>
            <button type="button" className="btn perigo pequeno" onClick={() => onRemoverExterno(l.id)}>Remover</button>
          </div>
        ))}
      </div>
    </div>
  );
}
