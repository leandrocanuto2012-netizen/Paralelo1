import { useCallback, useEffect, useRef, useState } from 'react';
import type { Acessibilidade, AlvoDenuncia, MotivoDenuncia } from '../lib/types';
import {
  enviarMensagemDirect,
  iniciarConversaDirect,
  listarConversasDirect,
  textoDirectVazio,
  type ClienteDirect,
  type ConversaDirect,
  type MensagemDirect,
  type PessoaDirect,
} from '../lib/direct';
import { abrirDirectBanco, buscarPerfisBancoResultado, marcarLidasDirectBanco } from '../lib/banco';
import TextoComMencoes, { abrirPerfil } from './TextoComMencoes';
import { descrever } from '../lib/voz';

interface Props {
  pessoaInicial?: PessoaDirect | null;
  config: Acessibilidade;
  onDenunciar: (
    alvo: { tipo: AlvoDenuncia; id: string; texto: string },
    motivo: MotivoDenuncia,
    detalhe?: string,
  ) => void;
  onIrPerfil: () => void;
}

// Área de Direct: mensagens diretas gravadas no ParaLelo. Sem login na
// conta ParaLelo, avisa e não finge conversa. Enviar só mostra como
// enviada depois que o banco confirma; erro mantém o texto na tela.
export default function Direct({ pessoaInicial, config, onDenunciar, onIrPerfil }: Props) {
  const [cliente, setCliente] = useState<ClienteDirect | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [semBanco, setSemBanco] = useState(false);
  const [precisaCadastro, setPrecisaCadastro] = useState(false);
  const [erroAbertura, setErroAbertura] = useState<string | null>(null);
  const [conversas, setConversas] = useState<ConversaDirect[]>([]);
  const [aberta, setAberta] = useState<ConversaDirect | null>(null);
  const [mensagens, setMensagens] = useState<MensagemDirect[]>([]);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const [resultados, setResultados] = useState<PessoaDirect[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [bloqueados, setBloqueados] = useState<string[]>([]);
  const fimRef = useRef<HTMLDivElement | null>(null);

  const conversasRef = useRef<ConversaDirect[]>([]);
  const recarregar = useCallback(async (cli: ClienteDirect) => {
    try {
      const [lista, bloq] = await Promise.all([
        listarConversasDirect(cli),
        cli.bloqueiosMeus(),
      ]);
      conversasRef.current = lista;
      setConversas(lista);
      setBloqueados(bloq);
      return lista;
    } catch {
      // Erro/timeout não zera conversa já carregada.
      setErro('Não foi possível concluir agora. Tente novamente.');
      return conversasRef.current;
    }
  }, []);

  useEffect(() => {
    let vivo = true;
    void (async () => {
      const abertura = await abrirDirectBanco().catch(() => null);
      if (!vivo) return;
      const cli = abertura?.cliente || null;
      if (!cli) {
        setSemBanco(true);
        setPrecisaCadastro(Boolean(abertura?.precisaCadastro));
        setErroAbertura(abertura?.erroUsuario || 'Não foi possível concluir agora. Tente novamente.');
        setCarregando(false);
        return;
      }
      setCliente(cli);
      await recarregar(cli);
      if (vivo) setCarregando(false);
    })();
    return () => {
      vivo = false;
    };
  }, [recarregar]);

  useEffect(() => {
    fimRef.current?.scrollIntoView({ block: 'end' });
  }, [mensagens.length, aberta?.id]);

  // Enquanto a conversa está aberta, relê a cada 15s: mensagem nova
  // entra, recibo "Lida" atualiza e o que chegou é marcado lido.
  useEffect(() => {
    if (!cliente || !aberta) return;
    const relogio = window.setInterval(() => {
      void (async () => {
        const msgs = await cliente.listarMensagens(aberta.id).catch(() => null);
        if (!msgs) return;
        setMensagens(msgs);
        if (msgs.some((m) => m.autorId !== cliente.meuId && !m.lidaEm)) {
          if (await marcarLidasDirectBanco(aberta.id).catch(() => false)) {
            const relidas = await cliente.listarMensagens(aberta.id).catch(() => null);
            if (relidas) setMensagens(relidas);
          }
        }
      })();
    }, 15000);
    return () => window.clearInterval(relogio);
  }, [cliente, aberta]);

  const abrirConversa = async (conversa: ConversaDirect) => {
    if (!cliente) return;
    setErro(null);
    setAviso(null);
    const mesmaConversa = aberta?.id === conversa.id;
    setAberta(conversa);
    try {
      const msgs = await cliente.listarMensagens(conversa.id);
      setMensagens(msgs);
      // Recibo de leitura: abrir a conversa grava lida_em no banco
      // e relê, para o outro lado ver "Lida" de verdade.
      if (msgs.some((m) => m.autorId !== cliente.meuId && !m.lidaEm)) {
        const marcou = await marcarLidasDirectBanco(conversa.id).catch(() => false);
        if (marcou) setMensagens(await cliente.listarMensagens(conversa.id).catch(() => msgs));
      }
    } catch {
      if (!mesmaConversa) setMensagens([]);
      setErro('Não foi possível concluir agora. Tente novamente.');
    }
  };

  const buscar = async () => {
    setBuscando(true);
    setErro(null);
    const resultado = await buscarPerfisBancoResultado(busca).catch(() => ({ pessoas: [] as PessoaDirect[], erro: 'Não foi possível concluir agora. Tente novamente.' }));
    setBuscando(false);
    if (resultado.erro) {
      // Falha de busca não apaga resultado anterior nem vira vazio.
      setErro(resultado.erro);
      return;
    }
    const achados = resultado.pessoas;
    setResultados(achados);
    if (!achados.length) {
      setAviso('Nenhuma pessoa com conta ParaLelo encontrada com esse nome ou @. Amigo só neste aparelho, sem conta ParaLelo, não abre Direct.');
    } else {
      setAviso(null);
    }
  };

  const conversarCom = async (pessoa: PessoaDirect) => {
    if (!cliente) return;
    setErro(null);
    const r = await iniciarConversaDirect(cliente, pessoa.id);
    if ('erro' in r) {
      setErro(r.erro);
      return;
    }
    const lista = await recarregar(cliente);
    const conversa =
      lista.find((c) => c.id === r.conversaId) ||
      ({
        id: r.conversaId,
        participanteA: cliente.meuId < pessoa.id ? cliente.meuId : pessoa.id,
        participanteB: cliente.meuId < pessoa.id ? pessoa.id : cliente.meuId,
        outraPessoa: pessoa,
        ultimaMensagem: null,
        ultimaEm: null,
        atualizadaEm: Date.now(),
      } as ConversaDirect);
    setResultados([]);
    setBusca('');
    await abrirConversa(conversa);
  };

  const pessoaInicialAberta = useRef<string | null>(null);
  useEffect(() => {
    if (!cliente || !pessoaInicial || pessoaInicialAberta.current === pessoaInicial.id) return;
    pessoaInicialAberta.current = pessoaInicial.id;
    void conversarCom(pessoaInicial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cliente, pessoaInicial]);

  const enviar = async () => {
    if (!cliente || !aberta || enviando) return;
    setEnviando(true);
    setErro(null);
    const r = await enviarMensagemDirect(cliente, aberta, texto);
    setEnviando(false);
    if ('erro' in r) {
      setErro(r.erro);
      return;
    }
    setMensagens((atuais) => [...atuais, r.mensagem]);
    setTexto('');
    setAviso('Mensagem enviada e gravada. ✓');
    void recarregar(cliente);
  };

  const alternarBloqueio = async () => {
    if (!cliente || !aberta) return;
    const outroId = aberta.outraPessoa.id;
    const jaBloqueado = bloqueados.includes(outroId);
    const ok = jaBloqueado
      ? await cliente.desbloquear(outroId).catch(() => false)
      : await cliente.bloquear(outroId).catch(() => false);
    if (!ok) {
      setErro('Não consegui gravar o bloqueio no ParaLelo. Nada foi fingido — tente de novo.');
      return;
    }
    setBloqueados((atuais) =>
      jaBloqueado ? atuais.filter((id) => id !== outroId) : [...atuais, outroId],
    );
    setAviso(
      jaBloqueado
        ? `${aberta.outraPessoa.nome} desbloqueado(a) no ParaLelo.`
        : `${aberta.outraPessoa.nome} bloqueado(a) no ParaLelo: não manda nem recebe Direct de você.`,
    );
  };

  const ouvirConversa = () => {
    if (!aberta) return;
    const textoOuvido = mensagens.length
      ? `Conversa com ${aberta.outraPessoa.nome}. ` +
        mensagens
          .slice(-10)
          .map((m) => `${cliente && m.autorId === cliente.meuId ? 'Você' : aberta.outraPessoa.nome} disse: ${m.texto}`)
          .join('. ')
      : `Conversa com ${aberta.outraPessoa.nome}, ainda sem mensagens.`;
    void descrever(textoOuvido, config);
  };

  if (carregando) {
    return (
      <div className="card">
        <h2>Direct</h2>
        <p className="card-sub">Buscando suas conversas no ParaLelo…</p>
      </div>
    );
  }

  if (semBanco || !cliente) {
    return (
      <div className="card">
        <h2>Direct</h2>
        <p className="aviso" role="alert">
          {erroAbertura || 'O Direct salva de verdade, então precisa entrar na sua conta ParaLelo primeiro. Sem isso, nenhuma conversa é fingida neste aparelho.'}
        </p>
        <button type="button" className="btn" style={{ minHeight: 56, width: '100%' }} onClick={onIrPerfil}>
          {precisaCadastro ? 'Completar cadastro (Perfil)' : 'Entrar na conta ParaLelo (Perfil)'}
        </button>
      </div>
    );
  }

  if (aberta) {
    const outroBloqueado = bloqueados.includes(aberta.outraPessoa.id);
    return (
      <div className="card">
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <button type="button" className="btn secundario" style={{ minHeight: 52 }} onClick={() => setAberta(null)}>
            ← Conversas
          </button>
          <div style={{ flex: '1 1 160px', minWidth: 0 }}>
            <h2 style={{ overflowWrap: 'break-word' }}>
              <button type="button" onClick={() => abrirPerfil(aberta.outraPessoa.id)} aria-label={`Abrir perfil de ${aberta.outraPessoa.nome}`}
                style={{ background: 'none', border: 'none', padding: 0, font: 'inherit', color: 'inherit', cursor: 'pointer', textDecoration: 'underline' }}>
                {aberta.outraPessoa.nome}
              </button>
            </h2>
            {aberta.outraPessoa.usuario && <p className="card-sub">{aberta.outraPessoa.usuario}</p>}
          </div>
          <button type="button" className="btn secundario" style={{ minHeight: 52 }} onClick={ouvirConversa}>
            Ouvir conversa
          </button>
          <button type="button" className="btn secundario" style={{ minHeight: 52 }} onClick={() => void alternarBloqueio()}>
            {outroBloqueado ? 'Desbloquear' : 'Bloquear'}
          </button>
        </div>

        {outroBloqueado && (
          <p className="aviso" role="alert">
            Você bloqueou essa pessoa no ParaLelo: ela não manda nem recebe Direct de você.
            Desbloqueie para voltar a conversar.
          </p>
        )}
        {erro && <p className="erro" role="alert">{erro}</p>}
        {aviso && <p className="aviso" role="status">{aviso}</p>}

        <div style={{ display: 'grid', gap: 10, margin: '16px 0', maxWidth: '100%' }} aria-live="polite">
          {mensagens.length === 0 && (
            <p className="card-sub">Nenhuma mensagem ainda nesta conversa. Escreva a primeira abaixo — ela salva.</p>
          )}
          {mensagens.map((m) => {
            const minha = m.autorId === cliente.meuId;
            return (
              <div
                key={m.id}
                style={{
                  justifySelf: minha ? 'end' : 'start',
                  maxWidth: '88%',
                  border: '1.5px solid var(--borda-forte)',
                  borderRadius: 16,
                  padding: '10px 14px',
                  background: minha ? 'var(--verde-fundo)' : 'var(--card)',
                  color: 'var(--texto)',
                  overflowWrap: 'break-word',
                }}
              >
                <p><TextoComMencoes texto={m.texto} /></p>
                <p style={{ color: 'var(--muted)', fontSize: '0.85rem', marginTop: 4 }}>
                  {minha ? 'Você' : aberta.outraPessoa.nome} ·{' '}
                  {new Date(m.criadoEm).toLocaleString('pt-BR')}
                  {minha && (m.lidaEm
                    ? ` · ✓✓ Lida às ${new Date(m.lidaEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
                    : ' · ✓ Enviada')}
                </p>
                {!minha && (
                  <button
                    type="button"
                    className="btn secundario pequeno"
                    style={{ marginTop: 8, minHeight: 44 }}
                    onClick={() =>
                      onDenunciar(
                        { tipo: 'direct-mensagem', id: m.id, texto: `Mensagem no Direct de ${aberta.outraPessoa.nome}: ${m.texto.slice(0, 120)}` },
                        'ofensa',
                      )
                    }
                  >
                    Denunciar mensagem
                  </button>
                )}
              </div>
            );
          })}
          <div ref={fimRef} />
        </div>

        <label htmlFor="direct-texto" style={{ fontWeight: 700 }}>Sua mensagem</label>
        <textarea
          id="direct-texto"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          rows={3}
          maxLength={2000}
          placeholder="Escreva aqui…"
          style={{
            width: '100%', maxWidth: '100%', boxSizing: 'border-box', marginTop: 6,
            border: '1.5px solid var(--borda-forte)', borderRadius: 12, padding: 12,
          }}
        />
        <button
          type="button"
          className="btn"
          style={{ minHeight: 56, width: '100%', marginTop: 10, fontSize: '1.05rem' }}
          onClick={() => void enviar()}
          disabled={enviando || outroBloqueado}
        >
          {enviando ? 'Enviando e salvando…' : 'Enviar mensagem'}
        </button>
        <p style={{ color: 'var(--muted)', fontSize: '0.9rem', marginTop: 10 }}>
          Por enquanto o Direct é texto. Foto/anexo vem em lote seguinte — sem fingir envio.
        </p>
      </div>
    );
  }

  return (
    <div className="card">
      <h2>Direct</h2>
      <p className="card-sub">Mensagens diretas gravadas no ParaLelo, só entre você e a outra pessoa.</p>
      {erro && <p className="erro" role="alert">{erro}</p>}
      {erro && cliente && (
        <button type="button" className="btn secundario" style={{ minHeight: 52, marginBottom: 12 }} onClick={() => void recarregar(cliente)}>
          Tentar carregar conversas de novo
        </button>
      )}
      {aviso && <p className="aviso" role="status">{aviso}</p>}

      <div style={{ display: 'grid', gap: 10, margin: '16px 0' }}>
        <label htmlFor="direct-busca" style={{ fontWeight: 700 }}>
          Nova conversa — buscar pessoa com conta ParaLelo
        </label>
        <input
          id="direct-busca"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Nome ou @ da pessoa"
          style={{
            width: '100%', maxWidth: '100%', boxSizing: 'border-box', minHeight: 52,
            border: '1.5px solid var(--borda-forte)', borderRadius: 12, padding: '10px 12px',
          }}
        />
        <button
          type="button"
          className="btn"
          style={{ minHeight: 56, width: '100%' }}
          onClick={() => void buscar()}
          disabled={buscando || busca.trim().length < 2}
        >
          {buscando ? 'Buscando no ParaLelo…' : 'Buscar pessoa'}
        </button>
        {resultados.map((pessoa) => (
          <div
            key={pessoa.id}
            style={{
              display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center',
              border: '1.5px solid var(--borda-forte)', borderRadius: 14, padding: '12px 14px',
            }}
          >
            <div style={{ flex: '1 1 160px', minWidth: 0 }}>
              <strong style={{ overflowWrap: 'break-word' }}>{pessoa.nome}</strong>
              {pessoa.usuario && <p className="card-sub">{pessoa.usuario}</p>}
            </div>
            <button type="button" className="btn" style={{ minHeight: 52 }} onClick={() => void conversarCom(pessoa)}>
              Conversar
            </button>
          </div>
        ))}
      </div>

      <h3 style={{ marginTop: 20 }}>Suas conversas</h3>
      {conversas.length === 0 ? (
        <p className="card-sub" style={{ marginTop: 8 }}>{textoDirectVazio()}</p>
      ) : (
        <div style={{ display: 'grid', gap: 10, marginTop: 10 }}>
          {conversas.map((conversa) => (
            <button
              key={conversa.id}
              type="button"
              className="btn secundario"
              style={{ minHeight: 64, width: '100%', textAlign: 'left', whiteSpace: 'normal' }}
              onClick={() => void abrirConversa(conversa)}
            >
              <strong>{conversa.outraPessoa.nome}</strong>
              {conversa.outraPessoa.usuario ? ` ${conversa.outraPessoa.usuario}` : ''}
              <br />
              <span style={{ color: 'var(--muted)', overflowWrap: 'break-word' }}>
                {conversa.ultimaMensagem || 'Conversa aberta, ainda sem mensagens.'}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
