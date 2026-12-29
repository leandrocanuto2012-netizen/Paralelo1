// Aba Redes — conexões DE VERDADE (nada de "conectado" falso).
// WhatsApp: o número fica salvo (primeiro passo) e depois é
// CONFIRMADO — pela confirmação no wa.me (grátis) ou pelo código da
// API do WhatsApp Business. Facebook/Instagram/X: dá para salvar o
// nome/@ à mão (só "Salvo"), e a conexão de verdade é o login oficial
// (OAuth do Meta / do X). Sem as chaves do Meta/X, os botões mostram
// "a configurar" — nunca um sucesso falso. As chaves ainda não foram
// fornecidas; o fluxo funciona assim que forem ligadas (ver README).
import { useEffect, useState } from 'react';
import type { Acessibilidade, Conexoes, LinkExterno } from '../lib/types';
import {
  confirmarWhatsApp,
  estadoWhatsApp,
  iniciarConfirmacaoWhatsApp,
  linkConfirmacaoWhatsApp,
  salvarWhatsApp,
} from '../lib/conexoes';
import {
  CHAVE_ESTADO_OAUTH,
  CHAVE_REDE_OAUTH,
  CHAVE_VERIFIER_OAUTH,
  estadoBotaoOAuth,
  gerarCodeChallenge,
  gerarCodeVerifier,
  gerarEstadoOAuth,
  urlLoginOAuth,
  type ConfigOAuth,
  type RedeOAuth,
} from '../lib/oauth';
import { descrever, falar } from '../lib/voz';
import IconeRede, { chaveIconeRede } from './IconeRede';

interface Props {
  conexoes: Conexoes;
  externos: LinkExterno[];
  config: Acessibilidade;
  oauthConfig: ConfigOAuth;
  onSalvarConexoes: (c: Conexoes) => void;
  onAdicionarExterno: (input: { rede: LinkExterno['rede']; url: string; nota?: string }) => string | null;
  onRemoverExterno: (id: string) => void;
}

const REDES = [
  { chave: 'facebook', nome: 'Facebook' },
  { chave: 'instagram', nome: 'Instagram' },
  { chave: 'x', nome: 'X' },
] as const;

type ChaveRede = (typeof REDES)[number]['chave'];

const ROTULO_OAUTH: Record<ChaveRede, string> = {
  facebook: 'Entrar com Facebook',
  instagram: 'Entrar com Instagram',
  x: 'Entrar com X',
};

export default function Redes({ conexoes, externos, config, oauthConfig, onSalvarConexoes, onAdicionarExterno, onRemoverExterno }: Props) {
  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [numero, setNumero] = useState('');
  const [redeForm, setRedeForm] = useState<Record<string, { nome: string; usuario: string; url: string }>>({});
  const [extRede, setExtRede] = useState<LinkExterno['rede']>('Facebook');
  const [extUrl, setExtUrl] = useState('');
  const [extNota, setExtNota] = useState('');
  // Verificação por código (WhatsApp Business): o código enviado fica
  // só na memória desta tela — nunca é guardado.
  const [businessConfigurado, setBusinessConfigurado] = useState<boolean | null>(null);
  const [codigoEnviado, setCodigoEnviado] = useState<string | null>(null);
  const [codigoDigitado, setCodigoDigitado] = useState('');
  const [enviandoCodigo, setEnviandoCodigo] = useState(false);

  // Descobre se a verificação por código está ligada no servidor.
  useEffect(() => {
    let ativo = true;
    fetch('/api/whatsapp-verificar')
      .then((r) => r.json())
      .then((d: { configurado?: boolean }) => {
        if (ativo) setBusinessConfigurado(Boolean(d.configurado));
      })
      .catch(() => {
        if (ativo) setBusinessConfigurado(false);
      });
    return () => {
      ativo = false;
    };
  }, []);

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
    try {
      const salvo = salvarWhatsApp(numero);
      onSalvarConexoes({ ...conexoes, whatsapp: salvo });
      setNumero('');
      setErro(null);
      setAviso('Número salvo. Agora confirme no WhatsApp para ele ficar verificado.');
      void falar('WhatsApp salvo! Agora confirme no WhatsApp.', config);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não consegui salvar o número.');
    }
  };

  // wa.me (grátis): abre o WhatsApp com a mensagem e o código.
  const confirmarNoWhatsApp = () => {
    const whats = conexoes.whatsapp;
    if (!whats || !whats.numero) {
      setErro('Digite o número de novo abaixo para confirmar.');
      return;
    }
    const comCodigo = whats.codigo ? whats : iniciarConfirmacaoWhatsApp(whats);
    if (!whats.codigo) onSalvarConexoes({ ...conexoes, whatsapp: comCodigo });
    setErro(null);
    window.open(linkConfirmacaoWhatsApp(comCodigo.numero!, comCodigo.codigo!), '_blank');
    setAviso(`WhatsApp aberto com o código ${comCodigo.codigo}. Depois de enviar a mensagem por lá, toque em “Já confirmei no WhatsApp”.`);
  };

  const jaConfirmeiWhatsApp = () => {
    const whats = conexoes.whatsapp;
    if (!whats) return;
    onSalvarConexoes({ ...conexoes, whatsapp: confirmarWhatsApp(whats, 'wa-me') });
    setAviso('WhatsApp confirmado! ✓');
    void falar('WhatsApp confirmado!', config);
  };

  // WhatsApp Business: envia o código e confere o que a pessoa digitou.
  const enviarCodigoBusiness = async () => {
    const whats = conexoes.whatsapp;
    if (!whats?.numero) {
      setErro('Digite o número de novo abaixo para verificar por código.');
      return;
    }
    setEnviandoCodigo(true);
    setErro(null);
    try {
      const resp = await fetch('/api/whatsapp-verificar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ numero: whats.numero }),
      });
      const dados = (await resp.json()) as { ok?: boolean; codigo?: string; erro?: string; mensagem?: string };
      if (!dados.ok) {
        if (dados.erro === 'nao-configurado') setBusinessConfigurado(false);
        setErro(dados.mensagem || 'Não foi possível enviar o código.');
        return;
      }
      setCodigoEnviado(dados.codigo || null);
      setAviso('Código enviado no seu WhatsApp. Digite o código de 6 números abaixo.');
    } catch {
      setErro('Não foi possível falar com o servidor para enviar o código.');
    } finally {
      setEnviandoCodigo(false);
    }
  };

  const confirmarCodigoBusiness = () => {
    const whats = conexoes.whatsapp;
    if (!whats || !codigoEnviado) return;
    if (codigoDigitado.trim() !== codigoEnviado) {
      setErro('O código não confere. Confira o número que chegou no seu WhatsApp.');
      return;
    }
    onSalvarConexoes({ ...conexoes, whatsapp: confirmarWhatsApp(whats, 'business') });
    setCodigoEnviado(null);
    setCodigoDigitado('');
    setAviso('WhatsApp confirmado por código! ✓');
    void falar('WhatsApp confirmado!', config);
  };

  // Login oficial (OAuth): sai para o provedor e volta com o código.
  const iniciarOAuth = async (rede: RedeOAuth) => {
    try {
      const estado = gerarEstadoOAuth();
      sessionStorage.setItem(CHAVE_ESTADO_OAUTH, estado);
      sessionStorage.setItem(CHAVE_REDE_OAUTH, rede);
      if (rede === 'x') {
        const verifier = gerarCodeVerifier();
        sessionStorage.setItem(CHAVE_VERIFIER_OAUTH, verifier);
        const challenge = await gerarCodeChallenge(verifier);
        window.location.href = urlLoginOAuth(oauthConfig, rede, estado, challenge);
      } else {
        window.location.href = urlLoginOAuth(oauthConfig, rede, estado);
      }
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não consegui abrir o login.');
    }
  };

  const salvarRede = (chave: ChaveRede) => {
    const f = redeForm[chave] || { nome: '', usuario: '', url: '' };
    if (!f.nome.trim() && !f.usuario.trim()) {
      setErro('Preencha pelo menos o nome ou o @ da rede.');
      return;
    }
    setErro(null);
    // Salvo à mão = só o primeiro passo (não é "conectado" de verdade).
    onSalvarConexoes({
      ...conexoes,
      [chave]: { nome: f.nome.trim() || f.usuario.trim(), usuario: f.usuario.trim(), url: f.url.trim() || undefined, origem: 'manual', confirmado: false },
    });
    setAviso('Rede salva. Para ela contar como conectada, entre com o login oficial abaixo.');
  };

  const desconectarRede = (chave: ChaveRede) => {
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

  const whats = conexoes.whatsapp;
  const estadoWhats = estadoWhatsApp(whats);

  return (
    <div>
      <div className="card">
        <h2>Redes</h2>
        <p className="card-sub">Conecte suas redes de verdade. Nada é postado sem a sua confirmação no app oficial.</p>
        {erro && <div className="erro" role="alert">{erro}</div>}
        {aviso && <div className="sucesso" role="status">{aviso}</div>}

        <div className="lista-item">
          <div className="avatar avatar-rede"><IconeRede rede="whatsapp" className="icone-rede-lista" /></div>
          <div className="lista-item-corpo">
            <div className="lista-item-titulo">WhatsApp</div>
            <div className="lista-item-sub">
              {estadoWhats === 'confirmado'
                ? `✓ Confirmado · ${whats!.numeroMascarado}${whats!.confirmadoPor === 'business' ? ' (por código)' : ' (pelo WhatsApp)'}`
                : estadoWhats === 'salvo'
                  ? `Salvo · ${whats!.numeroMascarado} — falta confirmar`
                  : 'Não conectado'}
            </div>
          </div>
          {whats ? (
            <button type="button" className="btn secundario pequeno" onClick={() => onSalvarConexoes({ ...conexoes, whatsapp: null })}>
              Desconectar
            </button>
          ) : (
            <span className="chip cinza">Conecte abaixo</span>
          )}
        </div>

        {!whats && (
          <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
            <input
              type="tel"
              value={numero}
              onChange={(e) => setNumero(e.target.value)}
              placeholder="Número com DDD (só números)"
              aria-label="Número do WhatsApp com DDD"
              style={{ flex: 1, minWidth: 200, border: '1.5px solid var(--borda-forte)', borderRadius: 12, padding: '10px 14px' }}
            />
            <button type="button" className="btn" onClick={conectarWhatsApp}><IconeRede rede="whatsapp" /> Conectar WhatsApp</button>
          </div>
        )}

        {whats && estadoWhats === 'salvo' && (
          <div className="confirmar-box">
            <h3>Confirmar o WhatsApp</h3>
            <p>
              O número está salvo, mas ainda não está verificado. Confirme de um dos dois jeitos —
              os dois são de graça para você confirmar, e o planeta do WhatsApp passa a mostrar ✓.
            </p>
            {!whats.numero && (
              <>
                <p>
                  <strong>Este número foi salvo antes da confirmação existir.</strong> Digite ele de novo para confirmar:
                </p>
                <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                  <input
                    type="tel"
                    value={numero}
                    onChange={(e) => setNumero(e.target.value)}
                    placeholder="Número com DDD (só números)"
                    aria-label="Número do WhatsApp com DDD para confirmar"
                    style={{ flex: 1, minWidth: 200, border: '1.5px solid var(--borda-forte)', borderRadius: 12, padding: '10px 14px' }}
                  />
                  <button type="button" className="btn secundario" onClick={conectarWhatsApp}>Salvar o número de novo</button>
                </div>
              </>
            )}
            {whats.numero && (
              <>
                {whats.codigo && (
                  <p>
                    Seu código de confirmação: <strong className="codigo-confirmacao">{whats.codigo}</strong>
                  </p>
                )}
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type="button" className="btn" onClick={confirmarNoWhatsApp}>
                    <IconeRede rede="whatsapp" /> Confirmar no WhatsApp
                  </button>
                  <button type="button" className="btn secundario" onClick={jaConfirmeiWhatsApp}>
                    <IconeRede rede="whatsapp" /> Já confirmei no WhatsApp
                  </button>
                </div>
                <p className="nota-honesta">
                  Isso confirma que você abriu o WhatsApp com a mensagem — não é uma prova de que o número é seu.
                </p>
              </>
            )}

            <h3 style={{ marginTop: 18 }}>Verificar por código (WhatsApp Business)</h3>
            {businessConfigurado === null && <p style={{ color: 'var(--muted)' }}>Verificando se a verificação por código está ligada…</p>}
            {businessConfigurado === false && (
              <p className="nota-honesta">
                A configurar — o administrador ainda não ligou a verificação por código.
                Use a confirmação gratuita pelo WhatsApp acima.
              </p>
            )}
            {businessConfigurado === true && whats.numero && (
              <>
                {!codigoEnviado ? (
                  <button type="button" className="btn secundario" onClick={() => void enviarCodigoBusiness()} disabled={enviandoCodigo}>
                    <IconeRede rede="whatsapp" /> {enviandoCodigo ? 'Enviando…' : 'Enviar código no WhatsApp'}
                  </button>
                ) : (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={codigoDigitado}
                      onChange={(e) => setCodigoDigitado(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="Código de 6 números"
                      aria-label="Código de verificação de 6 números"
                      style={{ flex: 1, minWidth: 160, border: '1.5px solid var(--borda-forte)', borderRadius: 12, padding: '10px 14px' }}
                    />
                    <button type="button" className="btn" onClick={confirmarCodigoBusiness}>
                      Confirmar código
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {REDES.map((r) => {
          const c = conexoes[r.chave];
          const f = redeForm[r.chave] || { nome: c?.nome || '', usuario: c?.usuario || '', url: c?.url || '' };
          const oauthConectado = Boolean(c?.origem === 'oauth' && c.confirmado);
          const estadoBotao = estadoBotaoOAuth(oauthConfig, r.chave);
          return (
            <div key={r.chave} style={{ borderTop: '1px solid var(--borda)', paddingTop: 14, marginTop: 14 }}>
              <div className="lista-item" style={{ padding: 0, border: 'none' }}>
                <div className="avatar avatar-rede"><IconeRede rede={r.chave} className="icone-rede-lista" /></div>
                <div className="lista-item-corpo">
                  <div className="lista-item-titulo">{r.nome}</div>
                  <div className="lista-item-sub">
                    {oauthConectado
                      ? `✓ Conectado via login · ${c!.nome}${c!.usuario ? ` ${c!.usuario}` : ''}`
                      : c
                        ? `Salvo · ${c.nome} ${c.usuario} — confirme com o login`
                        : 'Não conectado'}
                  </div>
                </div>
                {c ? (
                  <button type="button" className="btn secundario pequeno" onClick={() => desconectarRede(r.chave)}>Desconectar</button>
                ) : (
                  <button type="button" className="btn pequeno" onClick={() => salvarRede(r.chave)}>Conectar</button>
                )}
              </div>

              {/* Login oficial (OAuth) — a conexão de verdade. */}
              <div style={{ marginTop: 12 }}>
                {estadoBotao === 'pronto' ? (
                  <button type="button" className="btn escuro" onClick={() => void iniciarOAuth(r.chave)}>
                    <IconeRede rede={r.chave} /> {ROTULO_OAUTH[r.chave]}
                  </button>
                ) : (
                  <>
                    <button type="button" className="btn escuro" disabled aria-disabled="true">
                      <IconeRede rede={r.chave} /> {ROTULO_OAUTH[r.chave]}
                    </button>
                    <p className="nota-honesta">
                      A configurar — o administrador ainda não ligou o login do {r.nome}.
                      (Falta a chave do app {r.chave === 'x' ? 'do X' : 'Meta'}.)
                    </p>
                  </>
                )}
                {oauthConectado && (
                  <p style={{ color: 'var(--verde-escuro)', fontWeight: 700, marginTop: 8 }}>
                    ✓ Conta confirmada pelo login oficial do {r.nome}.
                  </p>
                )}
              </div>

              {!oauthConectado && (
                <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                  <input type="text" placeholder="Nome" value={f.nome} onChange={(e) => setRedeForm((s) => ({ ...s, [r.chave]: { ...f, nome: e.target.value } }))} aria-label={`Nome no ${r.nome}`} style={{ flex: 1, minWidth: 120, border: '1.5px solid var(--borda-forte)', borderRadius: 12, padding: '10px 12px' }} />
                  <input type="text" placeholder="@usuário" value={f.usuario} onChange={(e) => setRedeForm((s) => ({ ...s, [r.chave]: { ...f, usuario: e.target.value } }))} aria-label={`Usuário no ${r.nome}`} style={{ flex: 1, minWidth: 120, border: '1.5px solid var(--borda-forte)', borderRadius: 12, padding: '10px 12px' }} />
                  <input type="url" placeholder="Link do perfil (opcional)" value={f.url} onChange={(e) => setRedeForm((s) => ({ ...s, [r.chave]: { ...f, url: e.target.value } }))} aria-label={`Link do perfil no ${r.nome}`} style={{ flex: 1, minWidth: 160, border: '1.5px solid var(--borda-forte)', borderRadius: 12, padding: '10px 12px' }} />
                </div>
              )}
              {c?.url && (
                <p style={{ marginTop: 8 }}>
                  <a href={c.url} target="_blank" rel="noreferrer"><IconeRede rede={r.chave} /> Abrir perfil no {r.nome} ↗</a>
                </p>
              )}
              {!oauthConectado && (
                <p className="nota-honesta">
                  Salvar o nome/@ à mão é só o primeiro passo — a rede só conta como conectada depois do login oficial.
                </p>
              )}
            </div>
          );
        })}
      </div>

      <div className="card">
        <h2 className="sidebar-rede-titulo"><IconeRede rede="whatsapp" className="icone-rede-titulo" /> Broadcast pelo WhatsApp</h2>
        <p className="card-sub">Escreva uma mensagem e envie para os seus contatos pelo WhatsApp.</p>
        <div className="campo">
          <label htmlFor="broadcast-msg">Mensagem (até 500 caracteres)</label>
          <textarea id="broadcast-msg" value={mensagem} onChange={(e) => setMensagem(e.target.value)} maxLength={500} placeholder="Olá, pessoal! …" />
          <div className="contador">{mensagem.length}/500</div>
        </div>
        <button type="button" className="btn" onClick={enviarBroadcast}><IconeRede rede="whatsapp" /> Abrir no WhatsApp</button>
      </div>

      <div className="card">
        <h2>De outras redes</h2>
        <p className="card-sub">Guarde links de posts que você publicou no Facebook, Instagram, YouTube, TikTok, LinkedIn, X ou Telegram.</p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          <IconeRede rede={chaveIconeRede(extRede)} className="icone-rede-titulo" />
          <select value={extRede} onChange={(e) => setExtRede(e.target.value as LinkExterno['rede'])} aria-label="Rede do post" style={{ border: '1.5px solid var(--borda-forte)', borderRadius: 12, padding: '10px 12px' }}>
            <option>Facebook</option>
            <option>Instagram</option>
            <option>YouTube</option>
            <option>TikTok</option>
            <option>LinkedIn</option>
            <option>X</option>
            <option>Telegram</option>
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
            <div className="avatar avatar-rede"><IconeRede rede={chaveIconeRede(l.rede)} className="icone-rede-lista" /></div>
            <div className="lista-item-corpo">
              <div className="lista-item-titulo">{l.rede}</div>
              <div className="lista-item-sub">{l.nota || l.url}</div>
            </div>
            <a href={l.url} target="_blank" rel="noreferrer" className="btn secundario pequeno"><IconeRede rede={chaveIconeRede(l.rede)} /> Abrir post ↗</a>
            <button type="button" className="btn secundario pequeno" onClick={() => void descrever(l.nota || `Post do ${l.rede}.`, config)}>Ouvir</button>
            <button type="button" className="btn perigo pequeno" onClick={() => void onRemoverExterno(l.id)}>Remover</button>
          </div>
        ))}
      </div>
    </div>
  );
}
