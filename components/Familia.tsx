// Aba Família — gerenciar familiares (adicionar por nome, parentesco e
// lugar, listar, remover). O cartão de cada familiar mostra o nome e o
// parentesco marcado, e dá para editar o parentesco e o lugar depois.
// A lista começa vazia: nenhum familiar inventado.
import { useState } from 'react';
import type { Acessibilidade, AlvoDenuncia, Familiar, MotivoDenuncia, Privacidade } from '../lib/types';
import { visibilidadeEfetiva } from '../lib/store';
import { linkGoogleMaps } from '../lib/mapas';
import { mostrarLocalizacaoEfetiva } from '../lib/store';
import { descrever, falar } from '../lib/voz';
import { useAnuncioTela } from './useAnuncio';
import Denunciar from './Denunciar';

interface Props {
  familiares: Familiar[];
  privacidade: Privacidade;
  config: Acessibilidade;
  onAdicionar: (input: { nome: string; parentesco: string; lugar?: string }) => string | null;
  onRemover: (id: string) => void;
  onEditarParentesco: (id: string, parentesco: string) => string | null;
  onEditarLugar: (id: string, lugar: string) => void;
  onDenunciar: (alvo: { tipo: AlvoDenuncia; id: string; texto: string }, motivo: MotivoDenuncia, detalhe?: string) => void;
}

export const TEXTO_DESCRICAO_FAMILIA =
  'Tela Família. Aqui ficam os seus familiares. Para adicionar, escreva o nome, o parentesco, por exemplo mãe, pai, filha ou irmão, e o lugar, e toque em adicionar familiar. Cada cartão mostra o nome e o parentesco da pessoa, e dá para editar o parentesco e o lugar depois. Para tirar alguém da lista, toque em remover.';

const PARENTESCOS = [
  'Mãe', 'Pai', 'Filha', 'Filho', 'Irmã', 'Irmão', 'Esposa', 'Esposo',
  'Avó', 'Avô', 'Neta', 'Neto', 'Tia', 'Tio', 'Prima', 'Primo',
  'Sogra', 'Sogro', 'Cunhada', 'Cunhado', 'Outro(a)',
];

export default function Familia({ familiares, privacidade, config, onAdicionar, onRemover, onEditarParentesco, onEditarLugar, onDenunciar }: Props) {
  const [nome, setNome] = useState('');
  const [parentesco, setParentesco] = useState('');
  const [lugar, setLugar] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [editParentesco, setEditParentesco] = useState('');
  const [editLugar, setEditLugar] = useState('');
  const [denunciarId, setDenunciarId] = useState<string | null>(null);

  useAnuncioTela(TEXTO_DESCRICAO_FAMILIA, config);

  const mostraMapa = mostrarLocalizacaoEfetiva(privacidade);
  const visFamilia = visibilidadeEfetiva(privacidade, 'verFamilia');

  const adicionar = () => {
    const msg = onAdicionar({ nome, parentesco, lugar: lugar || undefined });
    if (msg) {
      setErro(msg);
      return;
    }
    setErro(null);
    setNome('');
    setParentesco('');
    setLugar('');
    void falar('Familiar adicionado!', config);
  };

  const salvarEdicao = (id: string) => {
    const msg = onEditarParentesco(id, editParentesco);
    if (msg) {
      setErro(msg);
      return;
    }
    onEditarLugar(id, editLugar);
    setErro(null);
    setEditandoId(null);
    void falar('Parentesco atualizado!', config);
  };

  const rotuloVisibilidade =
    visFamilia === 'so-eu'
      ? 'Só você vê a sua lista de família.'
      : visFamilia === 'amigos'
        ? 'Só os seus amigos veem a sua lista de família.'
        : visFamilia === 'familia'
          ? 'Só a sua família vê a sua lista de família.'
          : 'Todo mundo pode ver a sua lista de família.';

  return (
    <div>
      <div className="card">
        <h2>Família</h2>
        <p className="card-sub">Os seus familiares, sempre por perto no ParaLelo.</p>
        <p style={{ color: 'var(--muted)', fontSize: '0.92rem', marginBottom: 12 }}>{rotuloVisibilidade}</p>
        {erro && <div className="erro" role="alert">{erro}</div>}
        <button
          type="button"
          className="btn secundario pequeno"
          style={{ marginBottom: 16 }}
          onClick={() => void descrever(TEXTO_DESCRICAO_FAMILIA, config)}
        >
          Ouvir esta tela
        </button>
        <div className="campo">
          <label htmlFor="fam-nome">Nome do familiar</label>
          <input id="fam-nome" type="text" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Ana Souza" />
        </div>
        <div className="campo">
          <label htmlFor="fam-parentesco">Parentesco</label>
          <input
            id="fam-parentesco"
            type="text"
            value={parentesco}
            onChange={(e) => setParentesco(e.target.value)}
            placeholder="Ex.: Mãe"
            list="lista-parentescos"
          />
          <datalist id="lista-parentescos">
            {PARENTESCOS.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
        </div>
        <div className="campo">
          <label htmlFor="fam-lugar">Lugar (opcional — cidade/bairro)</label>
          <input id="fam-lugar" type="text" value={lugar} onChange={(e) => setLugar(e.target.value)} placeholder="Ex.: São José dos Pinhais" />
        </div>
        <button type="button" className="btn" onClick={adicionar}>Adicionar familiar</button>

        <h3 style={{ margin: '20px 0 6px' }}>Minha família ({familiares.length})</h3>
        {familiares.length === 0 && (
          <div className="vazio">
            <div className="vazio-icone">🏠</div>
            <p><strong>Você ainda não adicionou familiares.</strong></p>
            <p>Escreva o nome e o parentesco acima e toque em adicionar familiar.</p>
          </div>
        )}
        {familiares.map((f) => (
          <div key={f.id} className="lista-item" style={{ flexWrap: 'wrap' }}>
            <div className="avatar" style={{ background: '#075E54' }}>{f.nome.trim()[0]?.toUpperCase() || '?'}</div>
            <div className="lista-item-corpo">
              <div className="lista-item-titulo">{f.nome}</div>
              <div className="lista-item-sub">{f.parentesco}</div>
              {f.lugar && (
                <div className="lista-item-sub">
                  📍 {f.lugar}
                  {mostraMapa && (
                    <>
                      {' · '}
                      <a href={linkGoogleMaps(f.lugar)} target="_blank" rel="noreferrer">Ver no Google Maps ↗</a>
                    </>
                  )}
                </div>
              )}
              {editandoId === f.id && (
                <div style={{ marginTop: 10 }}>
                  <div className="campo">
                    <label htmlFor={`edit-par-${f.id}`}>Parentesco</label>
                    <input
                      id={`edit-par-${f.id}`}
                      type="text"
                      value={editParentesco}
                      onChange={(e) => setEditParentesco(e.target.value)}
                      list="lista-parentescos"
                    />
                  </div>
                  <div className="campo">
                    <label htmlFor={`edit-lugar-${f.id}`}>Lugar (cidade/bairro)</label>
                    <input
                      id={`edit-lugar-${f.id}`}
                      type="text"
                      value={editLugar}
                      onChange={(e) => setEditLugar(e.target.value)}
                      placeholder="Ex.: São José dos Pinhais"
                    />
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button type="button" className="btn pequeno" onClick={() => salvarEdicao(f.id)}>
                      Salvar
                    </button>
                    <button type="button" className="btn secundario pequeno" onClick={() => setEditandoId(null)}>
                      Cancelar
                    </button>
                  </div>
                </div>
              )}
            </div>
            <button type="button" className="btn secundario pequeno" onClick={() => void descrever(`${f.nome}, ${f.parentesco}.`, config)}>
              Ouvir
            </button>
            <button
              type="button"
              className="btn secundario pequeno"
              onClick={() => {
                setEditandoId(editandoId === f.id ? null : f.id);
                setEditParentesco(f.parentesco);
                setEditLugar(f.lugar || '');
              }}
            >
              Editar parentesco
            </button>
            <button
              type="button"
              className="btn secundario pequeno"
              onClick={() => setDenunciarId(denunciarId === f.id ? null : f.id)}
            >
              🚩 Denunciar
            </button>
            <button type="button" className="btn perigo pequeno" onClick={() => onRemover(f.id)}>
              Remover
            </button>
            {denunciarId === f.id && (
              <div style={{ flexBasis: '100%' }}>
                <Denunciar
                  alvoTipo="usuario"
                  alvoTexto={`${f.nome} (${f.parentesco})`}
                  onEnviar={(motivo, detalhe) => {
                    onDenunciar({ tipo: 'usuario', id: f.id, texto: `${f.nome} (${f.parentesco})` }, motivo, detalhe);
                    setDenunciarId(null);
                  }}
                  onCancelar={() => setDenunciarId(null)}
                />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
