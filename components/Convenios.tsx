// Convênios e Parceiros (28/12/2026). Estrutura pronta para cadastrar
// depois: começa vazia, sem inventar convênio, desconto ou parceiro —
// só entra o que for cadastrado de verdade, com benefício, como usar,
// contato e validade. Vozes nunca misturadas: leitura = voz de
// descrição do aparelho (descrever); confirmação = voz de conversa.
import { useState } from 'react';
import type { Acessibilidade, ConvenioParceiro } from '../lib/types';
import { descrever, falar } from '../lib/voz';
import { useAnuncioTela } from './useAnuncio';

interface Props {
  itens: ConvenioParceiro[];
  config: Acessibilidade;
  onAdicionar: (input: {
    nome: string;
    tipo: 'convenio' | 'parceiro';
    categoria: string;
    beneficio: string;
    comoUsar: string;
    contato?: string;
    validade?: string;
  }) => string | null;
  onRemover: (id: string) => void;
}

export const TEXTO_DESCRICAO_CONVENIOS =
  'Tela Convênios e Parceiros. Aqui ficam os convênios e parceiros do ParaLelo, com o benefício, como usar, o contato e a validade. ' +
  'Para cadastrar, escreva o nome, se é convênio ou parceiro, a categoria, o benefício ou desconto, como usar, o contato e a validade. ' +
  'Se ainda não houver nenhum cadastrado, a tela avisa: nenhum convênio ou parceiro inventado.';

const CATEGORIAS = ['Saúde', 'Farmácia', 'Mercado', 'Educação', 'Transporte', 'Lazer', 'Serviços', 'Outra'];

function formatarValidade(iso: string): string {
  const [ano, mes, dia] = iso.split('-');
  return `${dia}/${mes}/${ano}`;
}

export default function Convenios({ itens, config, onAdicionar, onRemover }: Props) {
  const [nome, setNome] = useState('');
  const [tipo, setTipo] = useState<'convenio' | 'parceiro'>('convenio');
  const [categoria, setCategoria] = useState('');
  const [beneficio, setBeneficio] = useState('');
  const [comoUsar, setComoUsar] = useState('');
  const [contato, setContato] = useState('');
  const [validade, setValidade] = useState('');
  const [erro, setErro] = useState<string | null>(null);

  useAnuncioTela(TEXTO_DESCRICAO_CONVENIOS, config);

  const hoje = new Date().toISOString().slice(0, 10);

  const adicionar = () => {
    const msg = onAdicionar({
      nome,
      tipo,
      categoria,
      beneficio,
      comoUsar,
      contato: contato || undefined,
      validade: validade || undefined,
    });
    if (msg) {
      setErro(msg);
      return;
    }
    setErro(null);
    setNome('');
    setCategoria('');
    setBeneficio('');
    setComoUsar('');
    setContato('');
    setValidade('');
    void falar(tipo === 'convenio' ? 'Convênio cadastrado!' : 'Parceiro cadastrado!', config);
  };

  return (
    <div>
      <div className="card">
        <h2>Convênios e Parceiros</h2>
        <p className="card-sub">
          Benefícios de verdade para quem usa o ParaLelo. Nada aqui é inventado: só entra convênio ou
          parceiro cadastrado, com benefício, como usar e validade.
        </p>
        {erro && <div className="erro" role="alert">{erro}</div>}
        <button
          type="button"
          className="btn secundario pequeno"
          style={{ marginBottom: 16 }}
          onClick={() => void descrever(TEXTO_DESCRICAO_CONVENIOS, config)}
        >
          Ouvir esta tela
        </button>

        <h3 style={{ margin: '4px 0 10px' }}>Cadastrar convênio ou parceiro</h3>
        <div className="campo">
          <label htmlFor="convenio-tipo">Tipo</label>
          <select id="convenio-tipo" value={tipo} onChange={(e) => setTipo(e.target.value as 'convenio' | 'parceiro')}>
            <option value="convenio">Convênio</option>
            <option value="parceiro">Parceiro</option>
          </select>
        </div>
        <div className="campo">
          <label htmlFor="convenio-nome">Nome do convênio ou parceiro</label>
          <input id="convenio-nome" type="text" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Nome da empresa parceira" />
        </div>
        <div className="campo">
          <label htmlFor="convenio-categoria">Categoria</label>
          <input
            id="convenio-categoria"
            type="text"
            value={categoria}
            onChange={(e) => setCategoria(e.target.value)}
            placeholder="Ex.: Saúde"
            list="lista-categorias-convenio"
          />
          <datalist id="lista-categorias-convenio">
            {CATEGORIAS.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>
        <div className="campo">
          <label htmlFor="convenio-beneficio">Benefício ou desconto</label>
          <input id="convenio-beneficio" type="text" value={beneficio} onChange={(e) => setBeneficio(e.target.value)} placeholder="Ex.: Desconto combinado, do jeito que foi fechado" />
        </div>
        <div className="campo">
          <label htmlFor="convenio-como-usar">Como usar</label>
          <input id="convenio-como-usar" type="text" value={comoUsar} onChange={(e) => setComoUsar(e.target.value)} placeholder="Ex.: Mostre o cartão ParaLelo no caixa" />
        </div>
        <div className="campo">
          <label htmlFor="convenio-contato">Contato (opcional)</label>
          <input id="convenio-contato" type="text" value={contato} onChange={(e) => setContato(e.target.value)} placeholder="Telefone com DDD, endereço ou site" />
        </div>
        <div className="campo">
          <label htmlFor="convenio-validade">Validade (opcional)</label>
          <input id="convenio-validade" type="date" value={validade} onChange={(e) => setValidade(e.target.value)} />
        </div>
        <button type="button" className="btn" onClick={adicionar}>
          Cadastrar
        </button>

        <h3 style={{ margin: '24px 0 6px' }}>Convênios e parceiros ({itens.length})</h3>
        {itens.length === 0 && (
          <div className="vazio">
            <div className="vazio-icone">🤝</div>
            <p><strong>Ainda não há convênios ou parceiros cadastrados.</strong></p>
            <p>Quando um convênio ou parceiro for fechado de verdade, ele aparece aqui com benefício, como usar e validade.</p>
          </div>
        )}
        {itens.map((item) => {
          const vencido = Boolean(item.validade && item.validade < hoje);
          return (
            <div key={item.id} className="lista-item">
              <div className="avatar" style={{ background: '#25D366' }} aria-hidden="true">
                {item.nome.trim()[0]?.toUpperCase() || '?'}
              </div>
              <div className="lista-item-corpo">
                <div className="lista-item-titulo">
                  {item.nome} {vencido ? '(vencido)' : ''}
                </div>
                <div className="lista-item-sub">
                  {item.tipo === 'convenio' ? 'Convênio' : 'Parceiro'} · {item.categoria} · {item.beneficio}
                </div>
                <div className="lista-item-sub">
                  Como usar: {item.comoUsar}
                  {item.contato ? ` · ${item.contato}` : ''}
                  {item.validade ? ` · Validade: ${formatarValidade(item.validade)}` : ''}
                </div>
              </div>
              <button
                type="button"
                className="btn secundario pequeno"
                onClick={() =>
                  void descrever(
                    `${item.nome}, ${item.tipo === 'convenio' ? 'convênio' : 'parceiro'} de ${item.categoria}. Benefício: ${item.beneficio}. Como usar: ${item.comoUsar}.${item.validade ? ` Validade: ${formatarValidade(item.validade)}${vencido ? ', já vencido' : ''}.` : ''}`,
                    config,
                  )
                }
              >
                Ouvir
              </button>
              <button type="button" className="btn perigo pequeno" onClick={() => onRemover(item.id)}>
                Remover
              </button>
            </div>
          );
        })}
        <p style={{ color: 'var(--muted)', marginTop: 16 }}>
          Antes de usar, confirme as condições direto com o convênio ou parceiro.
        </p>
      </div>
    </div>
  );
}
