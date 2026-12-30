// Aba Redes — conexões DE VERDADE (nada de "conectado" falso).
// WhatsApp: o número fica salvo (primeiro passo) e depois é
// CONFIRMADO — pela confirmação no wa.me (grátis) ou pelo código da
// API do WhatsApp Business. Facebook/Instagram: conexão de verdade é
// o login oficial Meta pelo banco do ParaLelo (Supabase Auth), o
// mesmo já provado na tela de login — Instagram entra pela conta
// Meta/Facebook, sem provedor separado. Salvar nome/@ à mão continua
// só "Salvo". X ficou de lado por decisão do Leandro e segue
// honestamente "a configurar".
import { useEffect, useState } from 'react';
import type { Acessibilidade, Conexoes, LinkExterno } from '../lib/types';
import {
  confirmarWhatsApp,
  estadoWhatsApp,
  salvarWhatsApp,
} from '../lib/conexoes';
import { entrarComProvedorBanco, gravarConfirmacaoWhatsAppBanco, lerSessaoBanco } from '../lib/banco';
import type { ConfigOAuth } from '../lib/oauth';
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
  instagram: 'Entrar com Instagram (Meta)',
  x: 'Entrar com X',
};

export default function Redes({ conexoes, externos, config, onSalvarConexoes, onAdicionarExterno, onRemoverExterno }: Props) {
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
  const [desafioCodigo, setDesafioCodigo] = useState<string | null>(null);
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

  // wa.me à mão é MANUAL e não confirma número nenhum: só abre o
  // WhatsApp. Confirmado só pelo código conferido no servidor e
  // gravado no banco (abaixo). Nada de "Já confirmei".
  const abrirWhatsAppManual = () => {
    const whats = conexoes.whatsapp;
    if (!whats || !whats.numero) {
      setErro('Digite o número de novo abaixo.');
      return;
    }
    setErro(null);
    window.open(`https://wa.me/${whats.numero.replace(/\D/g, '')}`, '_blank');
    setAviso('WhatsApp aberto à mão. Isso NÃO confirma o número — a confirmação é pelo código verificado no servidor, abaixo.');
  };

  // WhatsApp Business: o servidor envia o código e confere o que a
  // pessoa digitou. O código nunca vem para esta tela; vem só um
  // desafio assinado. Confirmado só depois de gravar no banco.
  const cabecalhoBanco = () => {
    const sessao = lerSessaoBanco();
    return {
      'Content-Type': 'application/json',
      ...(sessao?.accessToken ? { Authorization: `Bearer ${sessao.accessToken}` } : {}),
    };
  };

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
        headers: cabecalhoBanco(),
        body: JSON.stringify({ acao: 'enviar', numero: whats.numero }),
      });
      const dados = (await resp.json()) as { ok?: boolean; desafio?: string; erro?: string; mensagem?: string };
      if (!dados.ok || !dados.desafio) {
        if (dados.erro === 'nao-configurado') setBusinessConfigurado(false);
        setErro(dados.mensagem || 'Não foi possível enviar o código. O número continua não confirmado.');
        return;
      }
      setDesafioCodigo(dados.desafio);
      setAviso('Código enviado no seu WhatsApp. Digite o código de 6 números abaixo.');
    } catch {
      setErro('Não foi possível falar com o servidor para enviar o código.');
    } finally {
      setEnviandoCodigo(false);
    }
  };

  const confirmarCodigoBusiness = async () => {
    const whats = conexoes.whatsapp;
    if (!whats?.numero || !desafioCodigo) return;
    setErro(null);
    try {
      const resp = await fetch('/api/whatsapp-verificar', {
        method: 'POST',
        headers: cabecalhoBanco(),
        body: JSON.stringify({ acao: 'conferir', numero: whats.numero, codigo: codigoDigitado, desafio: desafioCodigo }),
      });
      const dados = (await resp.json()) as { ok?: boolean; mensagem?: string };
      if (!dados.ok) {
        setErro(dados.mensagem || 'O código não confere.');
        return;
      }
      const gravou = await gravarConfirmacaoWhatsAppBanco(whats.numeroMascarado);
      if (!gravou) {
        setErro('O código conferiu no servidor, mas a confirmação não gravou no banco, então o número NÃO está confirmado. Confira a conta do banco e o SQL das confirmações.');
        return;
      }
      onSalvarConexoes({ ...conexoes, whatsapp: confirmarWhatsApp(whats, 'business') });
      setDesafioCodigo(null);
      setCodigoDigitado('');
      setAviso('WhatsApp confirmado por código e gravado no banco! ✓');
      void falar('WhatsApp confirmado!', config);
    } catch {
      setErro('Não foi possível falar com o servidor para conferir o código.');
    }
  };

  // Login oficial Facebook/Instagram: mesmo OAuth Meta pelo banco
  // do ParaLelo já provado na tela de login. A volta cai no
  // Metaverso; sem convite/perfil, o aviso aparece na tela (nunca
  // volta calado). X de lado: não chama provedor não configurado.
  const iniciarOAuth = (rede: ChaveRede) => {
    if (rede === 'x') {
      setErro('O login do X está de lado por enquanto e ainda não foi ligado.');
      return;
    }
    const destino = `${window.location.origin}${window.location.pathname}?aba=metaverso`;
    const erroLogin = entrarComProvedorBanco('facebook', destino);
    if (erroLogin) setErro(erroLogin);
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
                ? `✓ Confirmado no banco · ${whats!.numeroMascarado} (por código)`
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
              O número está salvo, mas ainda não está verificado. A confirmação de verdade é
              pelo código verificado no servidor e gravado no banco.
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
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type="button" className="btn secundario" onClick={abrirWhatsAppManual}>
                    <IconeRede rede="whatsapp" /> Abrir WhatsApp (manual)
                  </button>
                </div>
                <p className="nota-honesta">
                  Abrir o WhatsApp à mão NÃO confirma o número. Confirmado só pelo código
                  verificado no servidor e gravado no banco, abaixo.
                </p>
              </>
            )}

            <h3 style={{ marginTop: 18 }}>Verificar por código (WhatsApp Business)</h3>
            {businessConfigurado === null && <p style={{ color: 'var(--muted)' }}>Verificando se a verificação por código está ligada…</p>}
            {businessConfigurado === false && (
              <p className="nota-honesta">
                A configurar — a verificação por código ainda não está ligada no servidor.
                Enquanto isso, o número fica salvo e NÃO confirmado.
              </p>
            )}
            {businessConfigurado === true && whats.numero && (
              <>
                {!desafioCodigo ? (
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
                    <button type="button" className="btn" onClick={() => void confirmarCodigoBusiness()}>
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
                {oauthConectado ? (
                  <span className="chip">✓ Conectado</span>
                ) : c ? (
                  <button type="button" className="btn secundario pequeno" onClick={() => desconectarRede(r.chave)}>Desconectar</button>
                ) : r.chave === 'x' ? (
                  <span className="chip cinza">A configurar</span>
                ) : (
                  <button type="button" className="btn pequeno" onClick={() => iniciarOAuth(r.chave)}>Conectar</button>
                )}
              </div>

              {/* Login oficial (OAuth) — a conexão de verdade. */}
              <div style={{ marginTop: 12 }}>
                {r.chave !== 'x' ? (
                  <button type="button" className="btn escuro" onClick={() => iniciarOAuth(r.chave)}>
                    <IconeRede rede={r.chave} /> {ROTULO_OAUTH[r.chave]}
                  </button>
                ) : (
                  <>
                    <button type="button" className="btn escuro" disabled aria-disabled="true">
                      <IconeRede rede={r.chave} /> {ROTULO_OAUTH[r.chave]}
                    </button>
                    <p className="nota-honesta">
                      A configurar — o login do X ficou de lado por enquanto e ainda não foi ligado.
                    </p>
                  </>
                )}
                {oauthConectado && (
                  <p style={{ color: 'var(--verde-escuro)', fontWeight: 700, marginTop: 8 }}>
                    ✓ Conta confirmada pelo login oficial{r.chave === 'instagram' ? ' Meta/Facebook' : ` do ${r.nome}`}.
                  </p>
                )}
              </div>

              {!oauthConectado && r.chave !== 'x' && (
                <p className="nota-honesta">
                  Login oficial pelo banco do ParaLelo{r.chave === 'instagram' ? ' — Instagram entra pela conta Meta/Facebook' : ''}. Depois de autorizar, você volta para o Metaverso já conectado.
                </p>
              )}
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
