// Aba Amigos — gerenciar amigos: adicionar por nome, mandar convite de
// amizade (WhatsApp/compartilhar) com encontro marcado, aceitar ou
// recusar convites recebidos, desfazer a última ação, ver o histórico de
// convites e os encontros no Google Maps. Tudo começa vazio: nenhum
// amigo, convite ou encontro inventado.
import { useEffect, useRef, useState } from 'react';
import type { Acessibilidade, AlvoDenuncia, Amigo, Carimbo, ConviteAmizade, ConviteLink, Encontro, EventoConvite, MotivoDenuncia, Privacidade } from '../lib/types';
import { conviteDoPassaporte, conviteLinkExpirado, formatarTempoRestanteConvite, formatarValidadeConvite, mensagemConviteAmizade, podeCancelarConviteLink, ROTULO_STATUS_CONVITE_LINK, statusConviteLink } from '../lib/store';
import type { PontuacaoConvidador } from '../lib/store';
import { podeVer, visibilidadeEfetiva } from '../lib/store';
import { descrever, falar } from '../lib/voz';
import { useAnuncioTela } from './useAnuncio';
import Denunciar from './Denunciar';
import PassaporteConvite from './PassaporteConvite';
import IconeRede from './IconeRede';
import { onlineAgora, ordenarPorPresenca, rotuloPresenca } from '../lib/presenca';
import { abrirPerfil } from './TextoComMencoes';
import { adicionarAmigoBanco, buscarAmigosBanco, listarAmizadesBanco, buscarPresencasAmigosBanco, responderAmizadeBanco, salvarLocalizacaoContatoBanco, type AmizadeBanco, type PessoaBuscaAmigo } from '../lib/banco';
import { buscarLimiteConvitesServidor, type LimiteConvites } from '../lib/convites-cliente';

interface Props {
  amigos: Amigo[];
  convites: ConviteAmizade[];
  historico: EventoConvite[];
  podeDesfazer: boolean;
  remetente: string;
  privacidade: Privacidade;
  config: Acessibilidade;
  onAdicionar: (input: { nome: string }) => string | null;
  onConversarDirect?: (pessoa: PessoaBuscaAmigo) => void;
  onRemover: (id: string) => void;
  onAceitarConvite: (id: string, encontro?: Encontro) => string | null;
  onRecusarConvite: (id: string) => string | null;
  onCancelarConvite: (id: string) => string | null;
  onDesfazer: () => void;
  onAgendarEncontro: (amigoId: string, encontro: Encontro) => string | null;
  onCancelarEncontro: (amigoId: string) => void;
  onDenunciar: (alvo: { tipo: AlvoDenuncia; id: string; texto: string }, motivo: MotivoDenuncia, detalhe?: string) => void;
  // Convites por link (Passaporte ParaLelo): só com link dá para criar conta.
  convitesLink: ConviteLink[];
  carimbos: Carimbo[];
  pontuacao: PontuacaoConvidador;
  // Selo Verificado (laudo aprovado) — aparece na linha "Você".
  verificado?: boolean;
  onCriarConviteLink: (apresentacao: string) => Promise<string | null>;
  // Cancelar/revogar salva primeiro; erro volta honesto.
  onRevogarConviteLink: (id: string) => Promise<string | null>;
}

export const TEXTO_DESCRICAO_AMIGOS =
  'Tela Amigos. Aqui ficam as pessoas que você adicionou como amigas. Para procurar amigo, digite nome, arroba, e-mail ou telefone de quem já está cadastrado no ParaLelo. Para convidar quem ainda não está na rede, gere o convite por link do Passaporte. Os convites que você receber aparecem em convites recebidos, com aceitar e recusar. Depois de aceitar, enviar ou remover, aparece o botão desfazer para reverter a ação. No fim da tela fica o histórico de convites, com data e hora de tudo o que aconteceu.';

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
  return `${dia}/${mes}/${ano} às ${e.hora}`;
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
  onAceitarConvite,
  onRecusarConvite,
  onCancelarConvite,
  onDesfazer,
  onAgendarEncontro,
  onCancelarEncontro,
  onDenunciar,
  convitesLink,
  carimbos,
  pontuacao,
  verificado = false,
  onCriarConviteLink,
  onRevogarConviteLink,
  onConversarDirect,
}: Props) {
  const [buscaAmigo, setBuscaAmigo] = useState('');
  const [resultadosBusca, setResultadosBusca] = useState<PessoaBuscaAmigo[]>([]);
  const [estadoBusca, setEstadoBusca] = useState<'parado' | 'buscando' | 'sem-sessao' | 'vazio' | 'erro' | 'ok'>('parado');
  const [msgBusca, setMsgBusca] = useState<string | null>(null);
  const [localizarEmail, setLocalizarEmail] = useState(false);
  const [localizarTelefone, setLocalizarTelefone] = useState(false);
  const [meuTelefone, setMeuTelefone] = useState('');
  const buscaSeq = useRef(0);
  const [aceiteId, setAceiteId] = useState<string | null>(null);
  const [aceiteData, setAceiteData] = useState('');
  const [aceiteHora, setAceiteHora] = useState('');
  const [editandoEncontroId, setEditandoEncontroId] = useState<string | null>(null);
  const [denunciarId, setDenunciarId] = useState<string | null>(null);
  const [encAmigoData, setEncAmigoData] = useState('');
  const [encAmigoHora, setEncAmigoHora] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  // Convite por link (Passaporte ParaLelo).
  const [apresentacao, setApresentacao] = useState('');
  const [gerandoConvite, setGerandoConvite] = useState(false);
  // Limite de convites pendentes contado no ParaLelo pelo ParaLelo.
  const [limiteConvites, setLimiteConvites] = useState<LimiteConvites | null>(null);
  const [limiteConferido, setLimiteConferido] = useState(false);
  const [confirmandoCancelarEncontroId, setConfirmandoCancelarEncontroId] = useState<string | null>(null);
  const [agora, setAgora] = useState(() => Date.now());
  const [amizadesBanco, setAmizadesBanco] = useState<AmizadeBanco[]>([]);
  const [presencas, setPresencas] = useState<Map<string, number | null>>(new Map());
  const recarregarAmizades = async () => {
    const r = await listarAmizadesBanco().catch(() => null);
    if (r?.estado === 'ok') setAmizadesBanco(r.amizades);
    const pres = await buscarPresencasAmigosBanco().catch(() => new Map());
    if (pres.size) setPresencas(pres);
  };
  useEffect(() => {
    const relogio = window.setInterval(() => { void buscarPresencasAmigosBanco().then((pres) => { if (pres.size) setPresencas(pres); }).catch(() => undefined); }, 45000);
    return () => window.clearInterval(relogio);
  }, []);
  useEffect(() => { void recarregarAmizades(); }, []);

  useAnuncioTela(TEXTO_DESCRICAO_AMIGOS, config);

  useEffect(() => {
    const relogio = window.setInterval(() => setAgora(Date.now()), 30000);
    return () => window.clearInterval(relogio);
  }, []);

  useEffect(() => {
    let ativo = true;
    void buscarLimiteConvitesServidor()
      .then((limite) => {
        if (!ativo) return;
        setLimiteConvites(limite);
        setLimiteConferido(true);
      })
      .catch(() => {
        if (ativo) setLimiteConferido(true);
      });
    return () => {
      ativo = false;
    };
  }, [convitesLink]);

  const enviados = convites.filter((c) => c.direcao === 'enviado');
  const recebidos = convites.filter((c) => c.direcao === 'recebido');
  const visAmigos = visibilidadeEfetiva(privacidade, 'verAmigos');

  const encontroDoForm = (data: string, hora: string): Encontro | undefined => {
    if (!data && !hora) return undefined;
    return { data, hora, lugar: '' };
  };

  const procurarAmigo = async (termo: string) => {
    const seq = ++buscaSeq.current;
    if (!termo.trim()) {
      setResultadosBusca([]);
      setEstadoBusca('parado');
      setMsgBusca(null);
      return;
    }
    setEstadoBusca('buscando');
    const r = await buscarAmigosBanco(termo).catch(() => ({ estado: 'erro' as const, pessoas: [], mensagem: 'Sem conexão agora para buscar.' }));
    if (seq !== buscaSeq.current) return;
    setResultadosBusca(r.pessoas);
    if (r.estado === 'sem-sessao') {
      setEstadoBusca('sem-sessao');
      setMsgBusca('Entre na sua conta ParaLelo (Perfil → Conta ParaLelo) para procurar pessoas cadastradas. Sem entrar, nenhuma busca é fingida.');
    } else if (r.estado === 'erro') {
      setEstadoBusca('erro');
      setMsgBusca(r.mensagem || 'Não foi possível concluir agora a busca agora. Tente de novo.');
    } else if (!r.pessoas.length) {
      setEstadoBusca('vazio');
      setMsgBusca('Nenhuma pessoa cadastrada encontrada com essa busca. Por e-mail/telefone, só aparece quem autorizou ser localizado assim.');
    } else {
      setEstadoBusca('ok');
      setMsgBusca(null);
    }
  };
  useEffect(() => {
    const t = setTimeout(() => void procurarAmigo(buscaAmigo), 450);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buscaAmigo]);
  const salvarLocalizacao = async () => {
    const okSalvar = await salvarLocalizacaoContatoBanco({
      email: localizarEmail,
      telefone: localizarTelefone,
      numero: meuTelefone,
    }).catch(() => false);
    if (!okSalvar) {
      setErro('Não consegui gravar sua autorização de localização no ParaLelo. Nada foi fingido — entre na conta ParaLelo e tente de novo.');
      return;
    }
    setErro(null);
    setAviso('Autorização de localização gravada. Só quem souber seu e-mail/telefone exato te encontra, e seu contato não aparece para ninguém.');
  };

  const aceitar = (id: string, comEncontro: boolean) => {
    const encontro = comEncontro ? encontroDoForm(aceiteData, aceiteHora) : undefined;
    const msg = onAceitarConvite(id, encontro);
    if (msg) {
      setErro(msg);
      return;
    }
    setErro(null);
    setAceiteId(null);
    setAceiteData('');
    setAceiteHora('');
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
    const msg = onAgendarEncontro(amigoId, { data: encAmigoData, hora: encAmigoHora, lugar: '' });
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
      setAviso('Convite criado! O passaporte está abaixo — compartilhe o link ou o QR. Ele vale por 12 horas.');
      void falar('Convite criado!', config);
    } finally {
      setGerandoConvite(false);
    }
  };

  // Cancelar link (inclusive expirado) só confirma depois de gravar
  // no ParaLelo; se o banco recusar, o erro aparece e nada é fingido.
  const cancelarConviteLink = async (id: string): Promise<string | null> => {
    const msg = await onRevogarConviteLink(id).catch(() => 'Não consegui gravar o cancelamento no ParaLelo agora. Tente de novo.');
    if (msg) {
      setErro(msg);
      return msg;
    }
    setErro(null);
    setAviso('Link cancelado no ParaLelo. Ele não vale mais em nenhum aparelho e não trava convite novo.');
    return null;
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

        {amizadesBanco.filter((a) => a.status === 'pendente').length > 0 && (
          <>
            <h3 style={{ margin: '8px 0 6px' }}>Solicitações de amizade</h3>
            {amizadesBanco.filter((a) => a.status === 'pendente').map((a) => (
              <div key={`${a.solicitanteId}-${a.amigoId}`} className="lista-item" style={{ flexWrap: 'wrap' }}>
                <div className="lista-item-corpo">
                  <div className="lista-item-titulo">{a.outroNome}{a.outroUsuario ? ` · ${a.outroUsuario}` : ''}</div>
                  <div className="lista-item-sub">{a.euSolicitei ? 'Você enviou — aguardando aceite.' : 'Quer ser seu amigo.'}</div>
                </div>
                {!a.euSolicitei && <>
                  <button type="button" className="btn pequeno" onClick={async () => { const r = await responderAmizadeBanco(a.solicitanteId, a.amigoId, 'aceita'); if (r.ok) { setAviso(r.mensagem); void recarregarAmizades(); } else setErro(r.mensagem); }}>Aceitar amizade</button>
                  <button type="button" className="btn perigo pequeno" onClick={async () => { const r = await responderAmizadeBanco(a.solicitanteId, a.amigoId, 'recusada'); if (r.ok) { setAviso(r.mensagem); void recarregarAmizades(); } else setErro(r.mensagem); }}>Recusar</button>
                </>}
                {a.euSolicitei && <button type="button" className="btn secundario pequeno" onClick={async () => { const r = await responderAmizadeBanco(a.solicitanteId, a.amigoId, 'cancelada'); if (r.ok) { setAviso(r.mensagem); void recarregarAmizades(); } else setErro(r.mensagem); }}>Cancelar solicitação</button>}
              </div>
            ))}
          </>
        )}
        <h3 style={{ margin: '8px 0 6px' }}>Procurar amigo / Localizar pessoa</h3>
        <p style={{ color: 'var(--muted)', fontSize: '0.95rem', marginBottom: 12 }}>
          Só aparece quem está realmente cadastrado do ParaLelo. Digite nome ou @ — por exemplo,
          @L mostra quem tem L e @LE refina. E-mail ou telefone exato também localiza, sem mostrar o
          contato de ninguém.
        </p>
        <div className="campo">
          <label htmlFor="procurar-amigo">Nome, @, e-mail ou telefone</label>
          <input
            id="procurar-amigo"
            type="search"
            value={buscaAmigo}
            onChange={(e) => setBuscaAmigo(e.target.value)}
            placeholder="Ex.: @le, Maria, e-mail ou telefone"
            autoComplete="off"
          />
        </div>
        <button type="button" className="btn" onClick={() => void procurarAmigo(buscaAmigo)} disabled={estadoBusca === 'buscando'}>
          {estadoBusca === 'buscando' ? 'Procurando…' : 'Procurar amigo'}
        </button>
        {msgBusca && <p className="ajuda" role="status" style={{ marginTop: 12 }}>{msgBusca}</p>}
        {resultadosBusca.map((pessoa) => (
          <div key={pessoa.id} className="lista-item" style={{ flexWrap: 'wrap', marginTop: 10 }}>
            <div className="avatar" style={{ background: '#128C7E' }}>
              {pessoa.foto ? <img src={pessoa.foto} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} /> : (pessoa.nome.trim()[0]?.toUpperCase() || '?')}
            </div>
            <div className="lista-item-corpo">
              <button type="button" className="lista-item-titulo" style={{background:'none',border:0,padding:0,cursor:'pointer',textAlign:'left',font:'inherit',color:'inherit'}} onClick={() => window.dispatchEvent(new CustomEvent('paralelo-abrir-perfil',{detail:pessoa.id}))} aria-label={`Abrir perfil público de ${pessoa.nome}`}>{pessoa.nome}{pessoa.usuario ? ` · ${pessoa.usuario}` : ''}</button>
              {pessoa.bio && <div className="lista-item-sub">{pessoa.bio}</div>}
            </div>
            <button
              type="button"
              className="btn secundario pequeno"
              onClick={() => void (async () => {
                const r = await adicionarAmigoBanco(pessoa.id).catch(() => ({ ok: false, mensagem: 'Sem conexão agora. Nada foi fingido.' }));
                if (!r.ok) { setErro(r.mensagem); return; }
                const msg = onAdicionar({ nome: pessoa.nome });
                if (msg && !/já|existe/i.test(msg)) setErro(msg);
                else { setErro(null); setAviso(r.mensagem); void recarregarAmizades(); }
              })()}
            >
              Adicionar amigo
            </button>
            {onConversarDirect && (
              <button type="button" className="btn pequeno" onClick={() => onConversarDirect(pessoa)}>
                Conversar no Direct
              </button>
            )}
          </div>
        ))}
        <div style={{ marginTop: 16 }}>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', minHeight: 44 }}>
            <input type="checkbox" checked={localizarEmail} onChange={(e) => setLocalizarEmail(e.target.checked)} />
            Permitir que me encontrem pelo meu e-mail exato
          </label>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', minHeight: 44 }}>
            <input type="checkbox" checked={localizarTelefone} onChange={(e) => setLocalizarTelefone(e.target.checked)} />
            Permitir que me encontrem pelo meu telefone exato
          </label>
          {localizarTelefone && (
            <div className="campo">
              <label htmlFor="meu-telefone-busca">Meu telefone com DDD</label>
              <input id="meu-telefone-busca" type="tel" value={meuTelefone} onChange={(e) => setMeuTelefone(e.target.value)} placeholder="Ex.: (41) 99999-9999" autoComplete="tel" />
            </div>
          )}
          <button type="button" className="btn secundario" onClick={() => void salvarLocalizacao()}>
            Salvar autorização de localização
          </button>
        </div>

        <h3 style={{ margin: '24px 0 6px' }}>Convidar para o ParaLelo</h3>
        <p style={{ color: 'var(--muted)', fontSize: '0.95rem', marginBottom: 12 }}>
          Só entra no ParaLelo quem tem um link de convite — sem link, ninguém cria conta.
          Escreva uma apresentação curta e gere o seu Passaporte ParaLelo com QR. Cada link novo vale por 12 horas.
          Quando alguém entrar com o seu link, o seu passaporte ganha um carimbo.
        </p>
        <p role="status" style={{ color: 'var(--verde-escuro)', fontWeight: 700, marginBottom: 12 }}>
          {limiteConvites
            ? limiteConvites.admin
              ? `Convites pendentes: ${limiteConvites.pendentes} · sem limite para administrador.`
              : limiteConvites.passaporteCheio
                ? `Convites pendentes: ${limiteConvites.pendentes} · sem limite: passaporte cheio (nível máximo, ${limiteConvites.carimbos} carimbos).`
                : `Convites pendentes: ${limiteConvites.pendentes} de ${limiteConvites.limite} · restam ${limiteConvites.restantes ?? 0}. Com ${limiteConvites.limite} pendentes, revogue um que não for efetivado para criar outro.`
            : limiteConferido
              ? 'Não consegui conferir no ParaLelo quantos convites pendentes você tem agora. O limite de 3 pendentes continua valendo no ParaLelo.'
              : 'Conferindo no ParaLelo quantos convites pendentes você tem…'}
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
        <button
          type="button"
          className="btn"
          onClick={criarConviteLink}
          disabled={gerandoConvite || (limiteConvites !== null && limiteConvites.restantes === 0)}
        >
          {gerandoConvite
            ? 'Gerando convite…'
            : limiteConvites !== null && limiteConvites.restantes === 0
              ? 'Limite de 3 pendentes — revogue um para criar outro'
              : 'Gerar convite'}
        </button>

        {conviteDoPassaporte(convitesLink) && (
          <div style={{ marginTop: 16 }}>
            <PassaporteConvite
              convite={conviteDoPassaporte(convitesLink)!}
              carimbos={carimbos}
              pontuacao={pontuacao}
              onCancelarConvite={cancelarConviteLink}
              limiteConvites={limiteConvites}
            />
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
                  {c.usos > 0
                    ? 'Aceito — cadastro feito; não é possível revogar'
                    : c.recusado
                      ? 'Recusado pelo convidado — vaga liberada'
                      : c.revogado && !c.canceladoAutomatico
                        ? 'Revogado por quem convidou — vaga liberada'
                        : conviteLinkExpirado(c)
                          ? 'Expirado e cancelado automaticamente — vaga liberada'
                      : status === 'enviado'
                      ? 'Pendente — ocupa 1 das 3 vagas; se não efetivar, revogue para liberar'
                      : ROTULO_STATUS_CONVITE_LINK[status]}{' '}
                  · {c.usos} {c.usos === 1 ? 'cadastro' : 'cadastros'} · vale até {formatarValidadeConvite(c.expiraEm)} ({formatarTempoRestanteConvite(c.expiraEm, agora)}) · {c.assinado ? 'Assinado ✓' : 'Link simples'}
                </div>
              </div>
              {podeCancelarConviteLink(c) && (
                <button type="button" className="btn secundario pequeno" onClick={() => void cancelarConviteLink(c.id)}>
                  {conviteLinkExpirado(c) ? 'Cancelar link expirado' : 'Revogar link'}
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
                <div className="lista-item-sub">Encontro: {formatarEncontro(c.encontro)}</div>
              )}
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
            <p>Quando alguém te convidar de verdade (por link), o convite aparece aqui.</p>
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
                <div className="lista-item-sub">Encontro: {formatarEncontro(c.encontro)}</div>
              )}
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
                </div>
                <button type="button" className="btn" onClick={() => aceitar(c.id, true)}>
                  Confirmar aceite com encontro
                </button>
              </div>
            )}
          </div>
        ))}

        <h3 style={{ margin: '24px 0 6px' }}>Meus amigos ({amizadesBanco.filter((a) => a.status === 'aceita').length + amigos.length})</h3>
        <div className="lista-item">
          <div className="avatar" style={{ background: '#128C7E' }}>{remetente.trim()[0]?.toUpperCase() || '?'}</div>
          <div className="lista-item-corpo">
            <div className="lista-item-titulo">
              Você — {remetente} {verificado && <span className="selo-verificado">✓ Verificado</span>}
            </div>
            <div className="lista-item-sub">É você, nesta conta.</div>
          </div>
        </div>
        {ordenarPorPresenca(amizadesBanco.filter((a) => a.status === 'aceita'), presencas, (a) => a.outroId, agora, (a) => a.outroNome).map((a) => (
          <div key={`banco-${a.outroId}`} className="lista-item" style={{ flexWrap: 'wrap' }}>
            <div className="avatar" style={{ background: '#128C7E' }}>{a.outroNome.trim()[0]?.toUpperCase() || '?'}</div>
            <div className="lista-item-corpo">
              <div className="lista-item-titulo">
                <button type="button" onClick={() => abrirPerfil(a.outroId)} aria-label={`Abrir perfil de ${a.outroNome}`}
                  style={{ background: 'none', border: 'none', padding: 0, font: 'inherit', fontWeight: 700, color: 'inherit', cursor: 'pointer', textDecoration: 'underline' }}>
                  {a.outroNome}{a.outroUsuario ? ` · ${a.outroUsuario}` : ''}
                </button>
                {rotuloPresenca(presencas.get(a.outroId), agora) && (
                  <span style={{ marginLeft: 8, fontSize: '0.85rem', fontWeight: 600, color: onlineAgora(presencas.get(a.outroId), agora) ? 'var(--verde)' : 'var(--muted)' }}>
                    <span aria-hidden="true">{onlineAgora(presencas.get(a.outroId), agora) ? '🟢' : '⚪'}</span>{' '}
                    {rotuloPresenca(presencas.get(a.outroId), agora)}
                  </span>
                )}
              </div>
              <div className="lista-item-sub">Amizade aceita no ParaLelo.</div>
            </div>
            {onConversarDirect && (
              <button type="button" className="btn pequeno" onClick={() => onConversarDirect({ id: a.outroId, nome: a.outroNome, usuario: a.outroUsuario })}>
                Conversar no Direct
              </button>
            )}
          </div>
        ))}
        {amigos.length === 0 && amizadesBanco.filter((a) => a.status === 'aceita').length === 0 && (
          <div className="vazio">
            <div className="vazio-icone">👥</div>
            <p><strong>Você ainda não tem amigos adicionados.</strong></p>
            <p>Procure acima quem já está cadastrado, ou mande um convite.</p>
          </div>
        )}
        {ordenarPorPresenca(amigos, presencas, (a) => a.id, agora).map((a) => (
          <div key={a.id} className="lista-item" style={{ flexWrap: 'wrap' }}>
            <div className="avatar" style={{ background: '#128C7E' }}>{a.nome.trim()[0]?.toUpperCase() || '?'}</div>
            <div className="lista-item-corpo">
              <div className="lista-item-titulo">
                <button type="button" onClick={() => abrirPerfil(a.id)} aria-label={`Abrir perfil de ${a.nome}`}
                  style={{ background: 'none', border: 'none', padding: 0, font: 'inherit', fontWeight: 700, color: 'inherit', cursor: 'pointer', textDecoration: 'underline' }}>
                  {a.nome}
                </button>
                {rotuloPresenca(presencas.get(a.id), agora) && (
                  <span style={{ marginLeft: 8, fontSize: '0.85rem', fontWeight: 600, color: onlineAgora(presencas.get(a.id), agora) ? 'var(--verde)' : 'var(--muted)' }}>
                    <span aria-hidden="true">{onlineAgora(presencas.get(a.id), agora) ? '🟢' : '⚪'}</span>{' '}
                    {rotuloPresenca(presencas.get(a.id), agora)}
                  </span>
                )}
              </div>
              {a.encontro && (
                <div className="lista-item-sub">Encontro: {formatarEncontro(a.encontro)}</div>
              )}
              {editandoEncontroId === a.id && (
                <div style={{ marginTop: 8 }}>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <input type="date" value={encAmigoData} onChange={(e) => setEncAmigoData(e.target.value)} aria-label="Data do encontro" style={{ flex: 1, minWidth: 140, border: '1.5px solid var(--borda-forte)', borderRadius: 12, padding: '10px 12px' }} />
                    <input type="time" value={encAmigoHora} onChange={(e) => setEncAmigoHora(e.target.value)} aria-label="Hora do encontro" style={{ flex: 1, minWidth: 110, border: '1.5px solid var(--borda-forte)', borderRadius: 12, padding: '10px 12px' }} />
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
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
                setEditandoEncontroId(editandoEncontroId === a.id ? null : a.id);
                setEncAmigoData(a.encontro?.data || '');
                setEncAmigoHora(a.encontro?.hora || '');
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
                <div className="lista-item-sub">Encontro: {formatarEncontro(e.encontro)}</div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
