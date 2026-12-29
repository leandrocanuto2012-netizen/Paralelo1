// Aba Amigos — gerenciar amigos: adicionar por nome, mandar convite de
// amizade (WhatsApp/compartilhar) com encontro marcado, aceitar ou
// recusar convites recebidos, desfazer a última ação, ver o histórico de
// convites e os encontros no Google Maps. Tudo começa vazio: nenhum
// amigo, convite ou encontro inventado.
import { useState } from 'react';
import type { Acessibilidade, AlvoDenuncia, Amigo, Carimbo, ConviteAmizade, ConviteLink, Encontro, EventoConvite, MotivoDenuncia, Privacidade } from '../lib/types';
import { formatarValidadeConvite, mensagemConviteAmizade, ROTULO_STATUS_CONVITE_LINK, statusConviteLink } from '../lib/store';
import type { PontuacaoConvidador } from '../lib/store';
import { mostrarLocalizacaoEfetiva, podeVer, visibilidadeEfetiva } from '../lib/store';
import { linkGoogleMaps } from '../lib/mapas';
import { descrever, falar } from '../lib/voz';
import { useAnuncioTela } from './useAnuncio';
import MapaLugar from './MapaLugar';
import Denunciar from './Denunciar';
import PassaporteConvite from './PassaporteConvite';
import IconeRede from './IconeRede';

interface Props {
  amigos: Amigo[];
  convites: ConviteAmizade[];
  historico: EventoConvite[];
  podeDesfazer: boolean;
  remetente: string;
  privacidade: Privacidade;
  config: Acessibilidade;
  onAdicionar: (input: { nome: string; lugar?: string }) => string | null;
  onRemover: (id: string) => void;
  onEnviarConvite: (input: { nome: string; contato?: string; encontro?: Encontro }) => string | null;
  onAceitarConvite: (id: string, encontro?: Encontro) => string | null;
  onRecusarConvite: (id: string) => string | null;
  onCancelarConvite: (id: string) => string | null;
  onDesfazer: () => void;
  onAgendarEncontro: (amigoId: string, encontro: Encontro) => string | null;
  onCancelarEncontro: (amigoId: string) => void;
  onEditarLugar: (amigoId: string, lugar: string) => void;
  onDenunciar: (alvo: { tipo: AlvoDenuncia; id: string; texto: string }, motivo: MotivoDenuncia, detalhe?: string) => void;
  // Convites por link (Passaporte ParaLelo): só com link dá para criar conta.
  convitesLink: ConviteLink[];
  carimbos: Carimbo[];
  pontuacao: PontuacaoConvidador;
  // Selo Verificado (laudo aprovado) — aparece na linha "Você".
  verificado?: boolean;
  onCriarConviteLink: (apresentacao: string) => Promise<string | null>;
  onRevogarConviteLink: (id: string) => void;
}

export const TEXTO_DESCRICAO_AMIGOS =
  'Tela Amigos. Aqui ficam as pessoas que você adicionou como amigas. Para adicionar, escreva o nome e toque em adicionar amigo. Para convidar alguém, escreva o nome e toque em mandar convite: o convite sai pelo WhatsApp ou pelo compartilhar, e você pode marcar um encontro com data, hora e lugar. Os convites que você receber aparecem em convites recebidos, com aceitar e recusar. Depois de aceitar, enviar ou remover, aparece o botão desfazer para reverter a ação. No fim da tela fica o histórico de convites, com data e hora de tudo o que aconteceu.';

const ROTULO_EVENTO: Record<EventoConvite['tipo'], string> = {
  enviado: 'Convite enviado',
  recebido: 'Convite recebido',
  aceito: 'Convite aceito',
  recusado: 'Convite recusado',
  desfeito: 'Ação desfeita',
};

export function formatarDataHora(ts: number): string {
  const d = new Date(ts);
  return `${d.toLocaleDateString('pt-BR')} às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
}

export function formatarEncontro(e: Encontro): string {
  const [ano, mes, dia] = e.data.split('-');
  return `${dia}/${mes}/${ano} às ${e.hora} — ${e.lugar}`;
}

export default function Amigos({
  amigos,
  convites,
  historico,
  podeDesfazer,
  remetente,
  privacidade,
  config,
  onAdicionar,
  onRemover,
  onEnviarConvite,
  onAceitarConvite,
  onRecusarConvite,
  onCancelarConvite,
  onDesfazer,
  onAgendarEncontro,
  onCancelarEncontro,
  onEditarLugar,
  onDenunciar,
  convitesLink,
  carimbos,
  pontuacao,
  verificado = false,
  onCriarConviteLink,
  onRevogarConviteLink,
}: Props) {
  const [nome, setNome] = useState('');
  const [lugar, setLugar] = useState('');
  const [conviteNome, setConviteNome] = useState('');
  const [conviteContato, setConviteContato] = useState('');
  const [encData, setEncData] = useState('');
  const [encHora, setEncHora] = useState('');
  const [encLugar, setEncLugar] = useState('');
  const [aceiteId, setAceiteId] = useState<string | null>(null);
  const [aceiteData, setAceiteData] = useState('');
  const [aceiteHora, setAceiteHora] = useState('');
  const [aceiteLugar, setAceiteLugar] = useState('');
  const [editandoLugarId, setEditandoLugarId] = useState<string | null>(null);
  const [editandoLugar, setEditandoLugar] = useState('');
  const [editandoEncontroId, setEditandoEncontroId] = useState<string | null>(null);
  const [denunciarId, setDenunciarId] = useState<string | null>(null);
  const [encAmigoData, setEncAmigoData] = useState('');
  const [encAmigoHora, setEncAmigoHora] = useState('');
  const [encAmigoLugar, setEncAmigoLugar] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  // Convite por link (Passaporte ParaLelo).
  const [apresentacao, setApresentacao] = useState('');
  const [gerandoConvite, setGerandoConvite] = useState(false);
  const [confirmandoCancelarEncontroId, setConfirmandoCancelarEncontroId] = useState<string | null>(null);

  useAnuncioTela(TEXTO_DESCRICAO_AMIGOS, config);

  const enviados = convites.filter((c) => c.direcao === 'enviado');
  const recebidos = convites.filter((c) => c.direcao === 'recebido');
  const mostraMapa = mostrarLocalizacaoEfetiva(privacidade);
  const visAmigos = visibilidadeEfetiva(privacidade, 'verAmigos');
  const aceitaConvites = privacidade.modoMestre === 'tudo-privado' ? false : privacidade.receberConvites !== 'ninguem';

  const encontroDoForm = (data: string, hora: string, lugar: string): Encontro | undefined => {
    if (!data && !hora && !lugar) return undefined;
    return { data, hora, lugar };
  };

  const adicionar = () => {
    const msg = onAdicionar({ nome, lugar: lugar || undefined });
    if (msg) {
      setErro(msg);
      return;
    }
    setErro(null);
    setAviso(null);
    setNome('');
    setLugar('');
    void falar('Amigo adicionado!', config);
  };

  const enviarConvite = () => {
    const encontro = encontroDoForm(encData, encHora, encLugar);
    const msg = onEnviarConvite({ nome: conviteNome, contato: conviteContato || undefined, encontro });
    if (msg) {
      setErro(msg);
      return;
    }
    setErro(null);
    const texto = mensagemConviteAmizade(remetente);
    try {
      const nav = window.navigator as Navigator & { share?: (d: { text: string }) => Promise<void> };
      if (nav.share) {
        void nav.share({ text: texto }).catch(() => {
          window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank');
        });
      } else {
        window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank');
      }
    } catch {
      window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank');
    }
    setConviteNome('');
    setConviteContato('');
    setEncData('');
    setEncHora('');
    setEncLugar('');
    setAviso('Convite enviado! Ele fica listado abaixo como pendente.');
    void falar('Convite enviado!', config);
  };

  const aceitar = (id: string, comEncontro: boolean) => {
    const encontro = comEncontro ? encontroDoForm(aceiteData, aceiteHora, aceiteLugar) : undefined;
    const msg = onAceitarConvite(id, encontro);
    if (msg) {
      setErro(msg);
      return;
    }
    setErro(null);
    setAceiteId(null);
    setAceiteData('');
    setAceiteHora('');
    setAceiteLugar('');
    setAviso('Convite aceito! A pessoa entrou na sua lista de amigos.');
    void falar('Convite aceito!', config);
  };

  const recusar = (id: string) => {
    const msg = onRecusarConvite(id);
    if (msg) {
      setErro(msg);
      return;
    }
    setErro(null);
    setAviso('Convite recusado. Se mudar de ideia, dá para desfazer.');
  };

  const agendar = (amigoId: string) => {
    const msg = onAgendarEncontro(amigoId, { data: encAmigoData, hora: encAmigoHora, lugar: encAmigoLugar });
    if (msg) {
      setErro(msg);
      return;
    }
    setErro(null);
    setEditandoEncontroId(null);
    setAviso('Encontro marcado!');
    void falar('Encontro marcado!', config);
  };

  const criarConviteLink = async () => {
    setGerandoConvite(true);
    try {
      const msg = await onCriarConviteLink(apresentacao);
      if (msg) {
        setErro(msg);
        return;
      }
      setErro(null);
      setApresentacao('');
      setAviso('Convite criado! O passaporte está abaixo — compartilhe o link ou o QR. Ele vale por 1 dia.');
      void falar('Convite criado!', config);
    } finally {
      setGerandoConvite(false);
    }
  };

  const cancelarEncontro = (amigoId: string) => {
    if (confirmandoCancelarEncontroId !== amigoId) {
      setConfirmandoCancelarEncontroId(amigoId);
      return;
    }
    onCancelarEncontro(amigoId);
    setConfirmandoCancelarEncontroId(null);
    setAviso('Encontro cancelado. A amizade continua.');
    void falar('Encontro cancelado!', config);
  };

  const rotuloVisibilidade =
    visAmigos === 'so-eu'
      ? 'Só você vê a sua lista de amigos.'
      : visAmigos === 'amigos'
        ? 'Só os seus amigos veem a sua lista de amigos.'
        : visAmigos === 'familia'
          ? 'Só a sua família vê a sua lista de amigos.'
          : 'Todo mundo pode ver a sua lista de amigos.';

  return (
    <div>
      <div className="card">
        <h2>Amigos</h2>
        <p className="card-sub">As pessoas que fazem parte da sua vida no ParaLelo.</p>
        <p style={{ color: 'var(--muted)', fontSize: '0.92rem', marginBottom: 12 }}>{rotuloVisibilidade}</p>
        {erro && <div className="erro" role="alert">{erro}</div>}
        {aviso && <div className="sucesso" role="status">{aviso}</div>}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
          <button
            type="button"
            className="btn secundario pequeno"
            onClick={() => void descrever(TEXTO_DESCRICAO_AMIGOS, config)}
          >
            Ouvir esta tela
          </button>
          {podeDesfazer && (
            <button type="button" className="btn secundario pequeno" onClick={onDesfazer}>
              ↩ Desfazer última ação
            </button>
          )}
        </div>

        <div className="campo">
          <label htmlFor="amigo-nome">Nome do amigo</label>
          <input
            id="amigo-nome"
            type="text"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Ex.: João Silva"
            onKeyDown={(e) => { if (e.key === 'Enter') adicionar(); }}
          />
        </div>
        <div className="campo">
          <label htmlFor="amigo-lugar">Lugar (opcional — cidade/bairro)</label>
          <input id="amigo-lugar" type="text" value={lugar} onChange={(e) => setLugar(e.target.value)} placeholder="Ex.: São José dos Pinhais" />
        </div>
        <button type="button" className="btn" onClick={adicionar}>Adicionar amigo</button>

        <h3 style={{ margin: '24px 0 6px' }}>Mandar convite de amizade</h3>
        {aceitaConvites ? (
          <>
            <p style={{ color: 'var(--muted)', fontSize: '0.95rem', marginBottom: 12 }}>
              O convite sai pelo WhatsApp ou pelo compartilhar do aparelho, com a mensagem do ParaLelo.
              Você pode marcar um encontro junto com o convite. Depois de enviar, ele fica listado abaixo como pendente.
            </p>
            <div className="campo">
              <label htmlFor="convite-nome">Nome de quem vai receber o convite</label>
              <input id="convite-nome" type="text" value={conviteNome} onChange={(e) => setConviteNome(e.target.value)} placeholder="Ex.: Maria Souza" />
            </div>
            <div className="campo">
              <label htmlFor="convite-contato">Contato (opcional)</label>
              <input id="convite-contato" type="text" value={conviteContato} onChange={(e) => setConviteContato(e.target.value)} placeholder="Telefone ou @ da pessoa" />
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <div className="campo" style={{ flex: 1, minWidth: 140 }}>
                <label htmlFor="convite-data">Data do encontro (opcional)</label>
                <input id="convite-data" type="date" value={encData} onChange={(e) => setEncData(e.target.value)} />
              </div>
              <div className="campo" style={{ flex: 1, minWidth: 110 }}>
                <label htmlFor="convite-hora">Hora (opcional)</label>
                <input id="convite-hora" type="time" value={encHora} onChange={(e) => setEncHora(e.target.value)} />
              </div>
            </div>
            <div className="campo">
              <label htmlFor="convite-lugar">Lugar do encontro (opcional)</label>
              <input id="convite-lugar" type="text" value={encLugar} onChange={(e) => setEncLugar(e.target.value)} placeholder="Ex.: Praça da cidade" />
            </div>
            <button type="button" className="btn" onClick={enviarConvite}><IconeRede rede="whatsapp" /> Mandar convite</button>
          </>
        ) : (
          <p style={{ color: 'var(--muted)' }}>
            Você escolheu não receber convites de amizade. Para mandar convites, mude em Perfil → Privacidade e Segurança.
          </p>
        )}

        <h3 style={{ margin: '24px 0 6px' }}>Convidar para o ParaLelo</h3>
        <p style={{ color: 'var(--muted)', fontSize: '0.95rem', marginBottom: 12 }}>
          Só entra no ParaLelo quem tem um link de convite — sem link, ninguém cria conta.
          Escreva uma apresentação curta e gere o seu Passaporte ParaLelo com QR. Cada link vale por 1 dia.
          Quando alguém entrar com o seu link, o seu passaporte ganha um carimbo.
        </p>
        <p style={{ color: 'var(--verde-escuro)', fontWeight: 700, marginBottom: 12 }}>
          Sua pontuação: {pontuacao.rotulo}
          {pontuacao.taxa !== null ? ` — ${pontuacao.aceitos} de ${pontuacao.enviados} convites aceitos` : ''}
        </p>
        <div className="campo">
          <label htmlFor="convite-apresentacao">Sua apresentação (vai no passaporte)</label>
          <textarea
            id="convite-apresentacao"
            value={apresentacao}
            onChange={(e) => setApresentacao(e.target.value)}
            placeholder="Ex.: Oi! Sou o Leandro, vem conhecer o ParaLelo comigo."
            maxLength={200}
          />
          <div className="contador">{apresentacao.length}/200</div>
        </div>
        <button type="button" className="btn" onClick={criarConviteLink} disabled={gerandoConvite}>
          {gerandoConvite ? 'Gerando convite…' : 'Gerar convite'}
        </button>

        {convitesLink.length > 0 && (
          <div style={{ marginTop: 16 }}>
            <PassaporteConvite convite={convitesLink[0]} carimbos={carimbos} pontuacao={pontuacao} />
          </div>
        )}

        <h3 style={{ margin: '24px 0 6px' }}>Meus convites ({convitesLink.length})</h3>
        {convitesLink.length === 0 && (
          <p style={{ color: 'var(--muted)' }}>Nenhum convite por link ainda. Gere o primeiro acima.</p>
        )}
        {convitesLink.map((c) => {
          const status = statusConviteLink(c);
          return (
            <div key={c.id} className="lista-item" style={{ flexWrap: 'wrap' }}>
              <div className="lista-item-corpo">
                <div className="lista-item-titulo">“{c.apresentacao}”</div>
                <div className="lista-item-sub">
                  {ROTULO_STATUS_CONVITE_LINK[status]} · {c.usos} {c.usos === 1 ? 'cadastro' : 'cadastros'} · vale até {formatarValidadeConvite(c.expiraEm)} · {c.assinado ? 'Assinado ✓' : 'Link simples'}
                </div>
              </div>
              {status === 'enviado' && (
                <button type="button" className="btn secundario pequeno" onClick={() => onRevogarConviteLink(c.id)}>
                  Revogar link
                </button>
              )}
            </div>
          );
        })}

        <h3 style={{ margin: '24px 0 6px' }}>Convites enviados ({enviados.length})</h3>
        {enviados.length === 0 && (
          <p style={{ color: 'var(--muted)' }}>Nenhum convite enviado ainda.</p>
        )}
        {enviados.map((c) => (
          <div key={c.id} className="lista-item" style={{ flexWrap: 'wrap' }}>
            <div className="lista-item-corpo">
              <div className="lista-item-titulo">{c.nome}</div>
              <div className="lista-item-sub">
                {c.status === 'pendente' ? 'Convite enviado · pendente' : `Convite ${c.status === 'aceito' ? 'aceito' : 'recusado'}`}
                {c.contato ? ` · ${c.contato}` : ''}
              </div>
              {c.encontro && (
                <div className="lista-item-sub">📍 Encontro: {formatarEncontro(c.encontro)}</div>
              )}
              {c.encontro && mostraMapa && <MapaLugar lugar={c.encontro.lugar} />}
            </div>
            {c.status === 'pendente' && (
              <button type="button" className="btn secundario pequeno" onClick={() => onCancelarConvite(c.id)}>
                Cancelar convite
              </button>
            )}
          </div>
        ))}

        <h3 style={{ margin: '24px 0 6px' }}>Convites recebidos ({recebidos.filter((c) => c.status === 'pendente').length} pendentes)</h3>
        {recebidos.length === 0 && (
          <div className="vazio">
            <div className="vazio-icone">✉️</div>
            <p><strong>Nenhum convite recebido.</strong></p>
            <p>Quando alguém te convidar de verdade (por link ou pelo Supabase), o convite aparece aqui.</p>
          </div>
        )}
        {recebidos.map((c) => (
          <div key={c.id} className="lista-item" style={{ flexWrap: 'wrap' }}>
            <div className="lista-item-corpo">
              <div className="lista-item-titulo">{c.nome}</div>
              <div className="lista-item-sub">
                {c.status === 'pendente' ? 'Quer ser seu amigo' : `Convite ${c.status === 'aceito' ? 'aceito' : 'recusado'}`}
                {c.contato ? ` · ${c.contato}` : ''}
              </div>
              {c.encontro && (
                <div className="lista-item-sub">📍 Encontro: {formatarEncontro(c.encontro)}</div>
              )}
              {c.encontro && mostraMapa && <MapaLugar lugar={c.encontro.lugar} />}
            </div>
            {c.status === 'pendente' && (
              <>
                <button type="button" className="btn pequeno" onClick={() => aceitar(c.id, false)}>
                  Aceitar
                </button>
                <button type="button" className="btn secundario pequeno" onClick={() => setAceiteId(aceiteId === c.id ? null : c.id)}>
                  Aceitar com encontro
                </button>
                <button type="button" className="btn secundario pequeno" onClick={() => recusar(c.id)}>
                  Recusar
                </button>
              </>
            )}
            {aceiteId === c.id && c.status === 'pendente' && (
              <div style={{ flexBasis: '100%', marginTop: 10 }}>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <div className="campo" style={{ flex: 1, minWidth: 140 }}>
                    <label htmlFor={`aceite-data-${c.id}`}>Data do encontro</label>
                    <input id={`aceite-data-${c.id}`} type="date" value={aceiteData} onChange={(e) => setAceiteData(e.target.value)} />
                  </div>
                  <div className="campo" style={{ flex: 1, minWidth: 110 }}>
                    <label htmlFor={`aceite-hora-${c.id}`}>Hora</label>
                    <input id={`aceite-hora-${c.id}`} type="time" value={aceiteHora} onChange={(e) => setAceiteHora(e.target.value)} />
                  </div>
                </div>
                <div className="campo">
                  <label htmlFor={`aceite-lugar-${c.id}`}>Lugar do encontro</label>
                  <input id={`aceite-lugar-${c.id}`} type="text" value={aceiteLugar} onChange={(e) => setAceiteLugar(e.target.value)} placeholder="Ex.: Praça da cidade" />
                </div>
                <button type="button" className="btn" onClick={() => aceitar(c.id, true)}>
                  Confirmar aceite com encontro
                </button>
              </div>
            )}
          </div>
        ))}

        <h3 style={{ margin: '24px 0 6px' }}>Meus amigos ({amigos.length})</h3>
        <div className="lista-item">
          <div className="avatar" style={{ background: '#128C7E' }}>{remetente.trim()[0]?.toUpperCase() || '?'}</div>
          <div className="lista-item-corpo">
            <div className="lista-item-titulo">
              Você — {remetente} {verificado && <span className="selo-verificado">✓ Verificado</span>}
            </div>
            <div className="lista-item-sub">É você, nesta conta.</div>
          </div>
        </div>
        {amigos.length === 0 && (
          <div className="vazio">
            <div className="vazio-icone">👥</div>
            <p><strong>Você ainda não tem amigos adicionados.</strong></p>
            <p>Escreva o nome acima e toque em adicionar amigo, ou mande um convite.</p>
          </div>
        )}
        {amigos.map((a) => (
          <div key={a.id} className="lista-item" style={{ flexWrap: 'wrap' }}>
            <div className="avatar" style={{ background: '#128C7E' }}>{a.nome.trim()[0]?.toUpperCase() || '?'}</div>
            <div className="lista-item-corpo">
              <div className="lista-item-titulo">{a.nome}</div>
              {a.lugar && (
                <div className="lista-item-sub">
                  📍 {a.lugar}
                  {mostraMapa && (
                    <>
                      {' · '}
                      <a href={linkGoogleMaps(a.lugar)} target="_blank" rel="noreferrer">Ver no Google Maps ↗</a>
                    </>
                  )}
                </div>
              )}
              {a.encontro && (
                <div className="lista-item-sub">📍 Encontro: {formatarEncontro(a.encontro)}</div>
              )}
              {a.encontro && mostraMapa && <MapaLugar lugar={a.encontro.lugar} />}
              {editandoLugarId === a.id && (
                <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                  <input
                    type="text"
                    value={editandoLugar}
                    onChange={(e) => setEditandoLugar(e.target.value)}
                    placeholder="Cidade/bairro"
                    aria-label="Lugar do amigo"
                    style={{ flex: 1, minWidth: 160, border: '1.5px solid var(--borda-forte)', borderRadius: 12, padding: '10px 12px' }}
                  />
                  <button
                    type="button"
                    className="btn pequeno"
                    onClick={() => { onEditarLugar(a.id, editandoLugar); setEditandoLugarId(null); }}
                  >
                    Salvar lugar
                  </button>
                </div>
              )}
              {editandoEncontroId === a.id && (
                <div style={{ marginTop: 8 }}>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <input type="date" value={encAmigoData} onChange={(e) => setEncAmigoData(e.target.value)} aria-label="Data do encontro" style={{ flex: 1, minWidth: 140, border: '1.5px solid var(--borda-forte)', borderRadius: 12, padding: '10px 12px' }} />
                    <input type="time" value={encAmigoHora} onChange={(e) => setEncAmigoHora(e.target.value)} aria-label="Hora do encontro" style={{ flex: 1, minWidth: 110, border: '1.5px solid var(--borda-forte)', borderRadius: 12, padding: '10px 12px' }} />
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                    <input
                      type="text"
                      value={encAmigoLugar}
                      onChange={(e) => setEncAmigoLugar(e.target.value)}
                      placeholder="Lugar do encontro"
                      aria-label="Lugar do encontro"
                      style={{ flex: 1, minWidth: 160, border: '1.5px solid var(--borda-forte)', borderRadius: 12, padding: '10px 12px' }}
                    />
                    <button type="button" className="btn pequeno" onClick={() => agendar(a.id)}>
                      Salvar encontro
                    </button>
                  </div>
                </div>
              )}
            </div>
            <button type="button" className="btn secundario pequeno" onClick={() => void descrever(`Amigo: ${a.nome}.`, config)}>
              Ouvir
            </button>
            <button
              type="button"
              className="btn secundario pequeno"
              onClick={() => {
                setEditandoLugarId(editandoLugarId === a.id ? null : a.id);
                setEditandoLugar(a.lugar || '');
              }}
            >
              Editar lugar
            </button>
            <button
              type="button"
              className="btn secundario pequeno"
              onClick={() => {
                setEditandoEncontroId(editandoEncontroId === a.id ? null : a.id);
                setEncAmigoData(a.encontro?.data || '');
                setEncAmigoHora(a.encontro?.hora || '');
                setEncAmigoLugar(a.encontro?.lugar || '');
              }}
            >
              {a.encontro ? 'Trocar encontro' : 'Agendar encontro'}
            </button>
            {a.encontro && (
              <button
                type="button"
                className="btn secundario pequeno"
                onClick={() => cancelarEncontro(a.id)}
              >
                {confirmandoCancelarEncontroId === a.id ? 'Confirmar cancelamento?' : 'Cancelar encontro'}
              </button>
            )}
            <button
              type="button"
              className="btn secundario pequeno"
              onClick={() => setDenunciarId(denunciarId === a.id ? null : a.id)}
            >
              🚩 Denunciar
            </button>
            <button type="button" className="btn perigo pequeno" onClick={() => onRemover(a.id)}>
              Desfazer amizade
            </button>
            {denunciarId === a.id && (
              <div style={{ flexBasis: '100%' }}>
                <Denunciar
                  alvoTipo="usuario"
                  alvoTexto={a.nome}
                  onEnviar={(motivo, detalhe) => {
                    onDenunciar({ tipo: 'usuario', id: a.id, texto: a.nome }, motivo, detalhe);
                    setDenunciarId(null);
                  }}
                  onCancelar={() => setDenunciarId(null)}
                />
              </div>
            )}
          </div>
        ))}

        <h3 style={{ margin: '24px 0 6px' }}>Histórico de convites ({historico.length})</h3>
        {historico.length === 0 && (
          <p style={{ color: 'var(--muted)' }}>Nenhum convite ainda. Tudo o que acontecer com os convites aparece aqui, com data e hora.</p>
        )}
        {historico.map((e) => (
          <div key={e.id} className="lista-item">
            <div className="lista-item-corpo">
              <div className="lista-item-titulo">{ROTULO_EVENTO[e.tipo]} — {e.nome}</div>
              <div className="lista-item-sub">{formatarDataHora(e.criadoEm)}</div>
              {e.encontro && (
                <div className="lista-item-sub">📍 Encontro: {formatarEncontro(e.encontro)}</div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
