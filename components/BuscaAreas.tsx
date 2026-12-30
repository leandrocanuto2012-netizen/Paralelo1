// Procurar nas áreas (Farmácias, Clínicas, Médicos, Mentores) —
// mesmo padrão de Amigos: só cadastro real do banco, nada de
// cadastrar por nome, nada inventado. Empresa pendente/rejeitada
// não aparece; mentor só quem se declarou mentor no banco.
import { useEffect, useRef, useState } from 'react';
import type { Acessibilidade } from '../lib/types';
import {
  buscarEmpresasBanco,
  buscarMentoresBanco,
  salvarDeclaracaoMentorBanco,
  type AreaBuscaEmpresa,
  type EmpresaBusca,
  type MentorBusca,
  type PessoaBuscaAmigo,
} from '../lib/banco';
import { descrever, falar } from '../lib/voz';

const TEXTOS: Record<AreaBuscaEmpresa | 'mentores', { titulo: string; rotulo: string; exemplo: string; vazio: string }> = {
  farmacias: {
    titulo: 'Procurar farmácia / Localizar farmácia',
    rotulo: 'Nome, @, especialidade ou cidade',
    exemplo: 'Ex.: @far, farmácia, manipulacao, São José',
    vazio: 'Nenhuma farmácia aprovada e cadastrada no banco encontrada com essa busca.',
  },
  clinicas: {
    titulo: 'Procurar clínica / Localizar clínica',
    rotulo: 'Nome, @, especialidade ou cidade',
    exemplo: 'Ex.: @cli, fisioterapia, São José',
    vazio: 'Nenhuma clínica aprovada e cadastrada no banco encontrada com essa busca.',
  },
  medicos: {
    titulo: 'Procurar médico / Localizar médico',
    rotulo: 'Nome, @, especialidade ou cidade',
    exemplo: 'Ex.: @dra, cardiologia, São José',
    vazio: 'Nenhum médico ou clínica com registro profissional aprovado no banco encontrado com essa busca.',
  },
  mentores: {
    titulo: 'Procurar mentor / Localizar mentor',
    rotulo: 'Nome, @ ou área',
    exemplo: 'Ex.: @car, negócios, estudos',
    vazio: 'Nenhum mentor declarado e cadastrado no banco encontrado com essa busca.',
  },
};

interface Props {
  area: AreaBuscaEmpresa | 'mentores';
  config: Acessibilidade;
  onConversarDirect?: (pessoa: PessoaBuscaAmigo) => void;
  onEscolherMentor?: (mentor: MentorBusca) => void;
}

export default function BuscaAreas({ area, config, onConversarDirect, onEscolherMentor }: Props) {
  const textos = TEXTOS[area];
  const [termo, setTermo] = useState('');
  const [empresas, setEmpresas] = useState<EmpresaBusca[]>([]);
  const [mentores, setMentores] = useState<MentorBusca[]>([]);
  const [estado, setEstado] = useState<'parado' | 'buscando' | 'sem-sessao' | 'vazio' | 'erro' | 'ok'>('parado');
  const [msg, setMsg] = useState<string | null>(null);
  const [souMentor, setSouMentor] = useState(false);
  const [minhaArea, setMinhaArea] = useState('');
  const seq = useRef(0);

  const procurar = async (busca: string) => {
    const minhaSeq = ++seq.current;
    setEstado('buscando');
    if (area === 'mentores') {
      const r = await buscarMentoresBanco(busca).catch(() => ({ estado: 'erro' as const, mentores: [], mensagem: 'Sem conexão com o banco para buscar agora.' }));
      if (minhaSeq !== seq.current) return;
      setMentores(r.mentores);
      if (r.estado === 'sem-sessao') {
        setEstado('sem-sessao');
        setMsg('Entre na sua conta do banco do ParaLelo (Perfil → Banco do ParaLelo) para procurar mentores cadastrados. Sem entrar, nenhuma busca é fingida.');
      } else if (r.estado === 'erro') {
        setEstado('erro');
        setMsg(r.mensagem || 'O banco recusou a busca agora. Tente de novo.');
      } else if (!r.mentores.length) {
        setEstado('vazio');
        setMsg(textos.vazio);
      } else {
        setEstado('ok');
        setMsg(null);
      }
      return;
    }
    const r = await buscarEmpresasBanco(area, busca).catch(() => ({ estado: 'erro' as const, empresas: [], mensagem: 'Sem conexão com o banco para buscar agora.' }));
    if (minhaSeq !== seq.current) return;
    setEmpresas(r.empresas);
    if (r.estado === 'sem-sessao') {
      setEstado('sem-sessao');
      setMsg('Entre na sua conta do banco do ParaLelo (Perfil → Banco do ParaLelo) para procurar cadastros reais. Sem entrar, nenhuma busca é fingida.');
    } else if (r.estado === 'erro') {
      setEstado('erro');
      setMsg(r.mensagem || 'O banco recusou a busca agora. Tente de novo.');
    } else if (!r.empresas.length) {
      setEstado('vazio');
      setMsg(textos.vazio);
    } else {
      setEstado('ok');
      setMsg(null);
    }
  };

  useEffect(() => {
    const t = setTimeout(() => void procurar(termo), 450);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [termo, area]);

  const salvarDeclaracao = async () => {
    const r = await salvarDeclaracaoMentorBanco({ mentor: souMentor, area: minhaArea }).catch(() => ({
      ok: false,
      mensagem: 'Sem conexão com o banco. Nada foi fingido.',
    }));
    setMsg(r.mensagem);
    setEstado(r.ok ? 'ok' : 'erro');
    if (r.ok) void falar(r.mensagem, config);
  };

  return (
    <div className="card">
      <h3 style={{ margin: '8px 0 6px' }}>{textos.titulo}</h3>
      <p style={{ color: 'var(--muted)', fontSize: '0.95rem', marginBottom: 12 }}>
        Só aparece quem está realmente cadastrado e aprovado no banco do ParaLelo. Nada aqui é
        inventado e não dá para cadastrar digitando nome.
      </p>
      <div className="campo">
        <label htmlFor={`procurar-${area}`}>{textos.rotulo}</label>
        <input
          id={`procurar-${area}`}
          type="search"
          value={termo}
          onChange={(e) => setTermo(e.target.value)}
          placeholder={textos.exemplo}
          autoComplete="off"
        />
      </div>
      <button type="button" className="btn" onClick={() => void procurar(termo)} disabled={estado === 'buscando'}>
        {estado === 'buscando' ? 'Procurando…' : 'Procurar'}
      </button>
      {msg && <p className="ajuda" role="status" style={{ marginTop: 12 }}>{msg}</p>}

      {empresas.map((e) => (
        <div key={e.id} className="lista-item" style={{ flexWrap: 'wrap', marginTop: 10 }}>
          <div className="avatar" style={{ background: '#128C7E' }} aria-hidden="true">
            {e.foto ? <img src={e.foto} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} /> : (e.nome.trim()[0]?.toUpperCase() || '?')}
          </div>
          <div className="lista-item-corpo">
            <div className="lista-item-titulo">{e.nome}{e.usuario ? ` · ${e.usuario}` : ''}</div>
            <div className="lista-item-sub">
              {[e.segmento, e.especialidades, e.cidade && e.uf ? `${e.cidade}/${e.uf}` : e.cidade, e.horarios]
                .filter(Boolean)
                .join(' · ')}
            </div>
            {e.descricao && <div className="lista-item-sub">{e.descricao}</div>}
            {e.acessibilidadeLocal && e.acessibilidadeLocal.length > 0 && (
              <div className="lista-item-sub">Acessibilidade do local: {e.acessibilidadeLocal.join(', ')}</div>
            )}
            {e.contatoPublico && <div className="lista-item-sub">Contato público cadastrado: {e.contatoPublico}</div>}
            {e.site && <div className="lista-item-sub">{e.site}</div>}
          </div>
          <button
            type="button"
            className="btn secundario pequeno"
            onClick={() => void descrever(`${e.nome}. ${e.segmento}. ${e.especialidades || ''} ${e.descricao || ''}`, config)}
          >
            Ouvir
          </button>
          {onConversarDirect && (
            <button
              type="button"
              className="btn pequeno"
              onClick={() => onConversarDirect({ id: e.id, nome: e.nome, usuario: e.usuario, foto: e.foto })}
            >
              Conversar no Direct
            </button>
          )}
        </div>
      ))}

      {mentores.map((m) => (
        <div key={m.id} className="lista-item" style={{ flexWrap: 'wrap', marginTop: 10 }}>
          <div className="avatar" style={{ background: '#075E54' }} aria-hidden="true">
            {m.foto ? <img src={m.foto} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} /> : (m.nome.trim()[0]?.toUpperCase() || '?')}
          </div>
          <div className="lista-item-corpo">
            <div className="lista-item-titulo">{m.nome}{m.usuario ? ` · ${m.usuario}` : ''}</div>
            <div className="lista-item-sub">{[m.area, m.bio].filter(Boolean).join(' · ')}</div>
          </div>
          <button
            type="button"
            className="btn secundario pequeno"
            onClick={() => void descrever(`Mentor: ${m.nome}. Área: ${m.area || 'não informada'}. ${m.bio || ''}`, config)}
          >
            Ouvir
          </button>
          {onEscolherMentor && (
            <button type="button" className="btn pequeno" onClick={() => onEscolherMentor(m)}>
              Escolher como meu mentor
            </button>
          )}
          {onConversarDirect && (
            <button
              type="button"
              className="btn secundario pequeno"
              onClick={() => onConversarDirect({ id: m.id, nome: m.nome, usuario: m.usuario, foto: m.foto })}
            >
              Conversar no Direct
            </button>
          )}
        </div>
      ))}

      {area === 'mentores' && (
        <div style={{ marginTop: 18 }}>
          <h4 style={{ margin: '0 0 6px' }}>Você pode mentorar alguém?</h4>
          <p style={{ color: 'var(--muted)', fontSize: '0.95rem', marginBottom: 10 }}>
            Só aparece na busca de mentores quem se declarar mentor aqui, gravando no banco.
            Quem não se declarar não é listado.
          </p>
          <label style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 10 }}>
            <input type="checkbox" checked={souMentor} onChange={(e) => setSouMentor(e.target.checked)} />
            Sou mentor e quero ser localizado
          </label>
          {souMentor && (
            <div className="campo">
              <label htmlFor="minha-area-mentor">Área em que você pode mentorar</label>
              <input
                id="minha-area-mentor"
                type="text"
                value={minhaArea}
                onChange={(e) => setMinhaArea(e.target.value)}
                placeholder="Ex.: Negócios, Estudos, Saúde"
              />
            </div>
          )}
          <button type="button" className="btn secundario" onClick={() => void salvarDeclaracao()}>
            Gravar minha declaração no banco
          </button>
        </div>
      )}
    </div>
  );
}
