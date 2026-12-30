// Telas de saúde logo abaixo de Médicos: Farmácias, Terapias,
// Receituário e Dicas personalizadas (pedido do Leandro, 28/12/2026).
// As quatro listas começam vazias: nada inventado — só entra o que a
// própria pessoa escrever. Receituário e Dicas NÃO dão orientação
// médica: guardam a receita/dica que um profissional já deu, com
// aviso claro na tela. Vozes nunca misturadas: a leitura da tela e
// dos itens usa a voz de descrição do aparelho (descrever); a
// confirmação curta usa a voz de conversa (falar).
import { useState } from 'react';
import type { Acessibilidade, RegistroSaude } from '../lib/types';
import { descrever, falar } from '../lib/voz';
import { useAnuncioTela } from './useAnuncio';
import BuscaAreas from './BuscaAreas';
import PainelSaude from './PainelSaude';
import type { PessoaBuscaAmigo } from '../lib/banco';

interface Props {
  itens: RegistroSaude[];
  config: Acessibilidade;
  onAdicionar: (input: { titulo: string; detalhe: string; contato?: string }) => string | null;
  onRemover: (id: string) => void;
  onConversarDirect?: (pessoa: PessoaBuscaAmigo) => void;
}

interface ConfigArea {
  titulo: string;
  subtitulo: string;
  descricao: string;
  rotuloTitulo: string;
  exemploTitulo: string;
  rotuloDetalhe: string;
  exemploDetalhe: string;
  sugestoesDetalhe?: string[];
  rotuloContato: string;
  vazioTitulo: string;
  vazioTexto: string;
  aviso?: string;
  confirmado: string;
  icone: string;
}

export const AVISO_RECEITUARIO =
  'Atenção: este receituário só guarda o que o seu médico já receitou para você. Ele não substitui a orientação do médico nem do farmacêutico. Nunca comece, pare ou mude um remédio sem falar com o seu médico. Em emergência, ligue 192.';

export const AVISO_DICAS =
  'Atenção: aqui ficam só as dicas que um profissional de saúde já deu para você. O ParaLelo não cria dica médica e nada aqui substitui a orientação do seu médico ou terapeuta.';

const AREAS: Record<'farmacias' | 'terapias' | 'receituario' | 'dicas', ConfigArea> = {
  farmacias: {
    titulo: 'Farmácias',
    subtitulo: 'As farmácias que você usa e confia. Nada aqui é inventado: só entra a farmácia que você adicionar.',
    descricao:
      'Tela Farmácias. Aqui ficam as farmácias que você usa. Para adicionar, escreva o nome da farmácia, o endereço ou bairro e, se quiser, o telefone. Depois toque em adicionar. Para tirar uma farmácia da lista, toque em remover.',
    rotuloTitulo: 'Nome da farmácia',
    exemploTitulo: 'Ex.: Farmácia do bairro',
    rotuloDetalhe: 'Endereço ou bairro',
    exemploDetalhe: 'Ex.: Rua das Flores, 123 — Centro',
    rotuloContato: 'Telefone (opcional)',
    vazioTitulo: 'Você ainda não adicionou farmácias.',
    vazioTexto: 'Preencha o nome e o endereço da sua farmácia acima e toque em adicionar.',
    confirmado: 'Farmácia adicionada!',
    icone: '💊',
  },
  terapias: {
    titulo: 'Terapias',
    subtitulo: 'Suas terapias e os profissionais que acompanham você. Só entra quem você adicionar.',
    descricao:
      'Tela Terapias. Aqui ficam as suas terapias e os profissionais que acompanham você. Para adicionar, escreva o nome da terapia ou do profissional, o tipo de terapia e, se quiser, o contato. Depois toque em adicionar. Para tirar da lista, toque em remover.',
    rotuloTitulo: 'Nome da terapia ou do profissional',
    exemploTitulo: 'Ex.: Fisioterapia com a Ana',
    rotuloDetalhe: 'Tipo de terapia',
    exemploDetalhe: 'Ex.: Fisioterapia',
    sugestoesDetalhe: [
      'Fisioterapia', 'Psicologia', 'Fonoaudiologia', 'Terapia ocupacional',
      'Nutrição', 'Acupuntura', 'Hidroterapia', 'Equoterapia', 'Outra',
    ],
    rotuloContato: 'Contato (opcional)',
    vazioTitulo: 'Você ainda não adicionou terapias.',
    vazioTexto: 'Preencha o nome e o tipo da sua terapia acima e toque em adicionar.',
    confirmado: 'Terapia adicionada!',
    icone: '🤲',
  },
  receituario: {
    titulo: 'Receituário',
    subtitulo: 'Os remédios da sua receita, do jeito que o médico escreveu, para você não esquecer.',
    descricao:
      'Tela Receituário. Aqui ficam os remédios da sua receita, do jeito que o médico escreveu. Para adicionar, escreva o nome do remédio e como tomar, igualzinho à receita. Atenção: este receituário não substitui a orientação do médico nem do farmacêutico. Nunca comece, pare ou mude um remédio sem falar com o seu médico. Em emergência, ligue 192.',
    rotuloTitulo: 'Nome do remédio (como está na receita)',
    exemploTitulo: 'Ex.: Nome do remédio da receita',
    rotuloDetalhe: 'Como tomar (do jeito que o médico escreveu)',
    exemploDetalhe: 'Ex.: 1 comprimido de manhã, depois do café',
    rotuloContato: 'Médico que receitou (opcional)',
    vazioTitulo: 'Você ainda não adicionou remédios da sua receita.',
    vazioTexto: 'Copie o nome do remédio e como tomar, do jeito que está na sua receita, e toque em adicionar.',
    aviso: AVISO_RECEITUARIO,
    confirmado: 'Remédio da receita guardado!',
    icone: '📋',
  },
  dicas: {
    titulo: 'Dicas personalizadas',
    subtitulo: 'As dicas que os profissionais de saúde deram para você, guardadas num lugar só.',
    descricao:
      'Tela Dicas personalizadas. Aqui ficam as dicas que um profissional de saúde já deu para você. Para adicionar, escreva a dica e quem deu a dica. Atenção: o ParaLelo não cria dica médica e nada aqui substitui a orientação do seu médico ou terapeuta.',
    rotuloTitulo: 'A dica que você recebeu',
    exemploTitulo: 'Ex.: Caminhar um pouco depois do almoço',
    rotuloDetalhe: 'Quem deu a dica',
    exemploDetalhe: 'Ex.: Dra. Carla, cardiologista',
    rotuloContato: 'Observação (opcional)',
    vazioTitulo: 'Você ainda não guardou dicas personalizadas.',
    vazioTexto: 'Escreva a dica que o seu médico ou terapeuta deu para você e toque em adicionar.',
    aviso: AVISO_DICAS,
    confirmado: 'Dica guardada!',
    icone: '💡',
  },
};

function TelaSaude({ area, itens, config, onAdicionar, onRemover }: Props & { area: keyof typeof AREAS }) {
  const c = AREAS[area];
  const [titulo, setTitulo] = useState('');
  const [detalhe, setDetalhe] = useState('');
  const [contato, setContato] = useState('');
  const [erro, setErro] = useState<string | null>(null);

  useAnuncioTela(c.descricao, config);

  const adicionar = () => {
    const msg = onAdicionar({ titulo, detalhe, contato: contato || undefined });
    if (msg) {
      setErro(msg);
      return;
    }
    setErro(null);
    setTitulo('');
    setDetalhe('');
    setContato('');
    void falar(c.confirmado, config);
  };

  return (
    <div>
      <div className="card">
        <h2>{c.titulo}</h2>
        <p className="card-sub">{c.subtitulo}</p>
        {c.aviso && (
          <div className="aviso" role="note">
            {c.aviso}
          </div>
        )}
        {erro && <div className="erro" role="alert">{erro}</div>}
        <button
          type="button"
          className="btn secundario pequeno"
          style={{ marginBottom: 16 }}
          onClick={() => void descrever(c.descricao, config)}
        >
          Ouvir esta tela
        </button>
        <div className="campo">
          <label htmlFor={`saude-${area}-titulo`}>{c.rotuloTitulo}</label>
          <input
            id={`saude-${area}-titulo`}
            type="text"
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
            placeholder={c.exemploTitulo}
          />
        </div>
        <div className="campo">
          <label htmlFor={`saude-${area}-detalhe`}>{c.rotuloDetalhe}</label>
          <input
            id={`saude-${area}-detalhe`}
            type="text"
            value={detalhe}
            onChange={(e) => setDetalhe(e.target.value)}
            placeholder={c.exemploDetalhe}
            list={c.sugestoesDetalhe ? `lista-${area}` : undefined}
          />
          {c.sugestoesDetalhe && (
            <datalist id={`lista-${area}`}>
              {c.sugestoesDetalhe.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          )}
        </div>
        <div className="campo">
          <label htmlFor={`saude-${area}-contato`}>{c.rotuloContato}</label>
          <input
            id={`saude-${area}-contato`}
            type="text"
            value={contato}
            onChange={(e) => setContato(e.target.value)}
            placeholder={c.rotuloContato}
          />
        </div>
        <button type="button" className="btn" onClick={adicionar}>Adicionar</button>

        <h3 style={{ margin: '20px 0 6px' }}>{c.titulo} ({itens.length})</h3>
        {itens.length === 0 && (
          <div className="vazio">
            <div className="vazio-icone">{c.icone}</div>
            <p><strong>{c.vazioTitulo}</strong></p>
            <p>{c.vazioTexto}</p>
          </div>
        )}
        {itens.map((item) => (
          <div key={item.id} className="lista-item">
            <div className="avatar" style={{ background: '#25D366' }} aria-hidden="true">
              {item.titulo.trim()[0]?.toUpperCase() || '?'}
            </div>
            <div className="lista-item-corpo">
              <div className="lista-item-titulo">{item.titulo}</div>
              <div className="lista-item-sub">
                {item.detalhe}
                {item.contato ? ` · ${item.contato}` : ''}
              </div>
            </div>
            <button
              type="button"
              className="btn secundario pequeno"
              onClick={() =>
                void descrever(
                  `${item.titulo}. ${item.detalhe}.${item.contato ? ` ${item.contato}.` : ''}`,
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
        ))}
      </div>
    </div>
  );
}

export function Farmacias(props: Props) {
  return (
    <div>
      <BuscaAreas area="farmacias" config={props.config} onConversarDirect={props.onConversarDirect} />
      <PainelSaude area="farmacias" config={props.config} onConversarDirect={props.onConversarDirect} />
      {props.itens.length > 0 && (
        <div className="card">
          <h3 style={{ margin: '8px 0 6px' }}>Farmácias que você guardou ({props.itens.length})</h3>
          {props.itens.map((item) => (
            <div key={item.id} className="lista-item">
              <div className="lista-item-corpo">
                <div className="lista-item-titulo">{item.titulo}</div>
                <div className="lista-item-sub">{item.detalhe}{item.contato ? ` · ${item.contato}` : ''}</div>
              </div>
              <button type="button" className="btn perigo pequeno" onClick={() => props.onRemover(item.id)}>
                Remover
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function Clinicas(props: { config: Acessibilidade; onConversarDirect?: (pessoa: PessoaBuscaAmigo) => void }) {
  return (
    <div>
      <BuscaAreas area="clinicas" config={props.config} onConversarDirect={props.onConversarDirect} />
      <PainelSaude area="clinicas" config={props.config} onConversarDirect={props.onConversarDirect} />
    </div>
  );
}

export function Terapias(props: Props) {
  return (
    <div>
      <BuscaAreas area="terapias" config={props.config} onConversarDirect={props.onConversarDirect} />
      <PainelSaude area="terapias" config={props.config} onConversarDirect={props.onConversarDirect} />
      <TelaSaude area="terapias" {...props} />
    </div>
  );
}

export function Receituario(props: Props) {
  return (
    <div>
      <PainelSaude area="receituario" config={props.config} onConversarDirect={props.onConversarDirect} />
      <TelaSaude area="receituario" {...props} />
    </div>
  );
}

export function DicasPersonalizadas(props: Props) {
  return <TelaSaude area="dicas" {...props} />;
}
