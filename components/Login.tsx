import { useEffect, useState } from 'react';
import type { Acessibilidade, Conta, ConviteLink } from '../lib/types';
import type { EstadoConvite } from '../lib/store';
import { formatarTempoRestanteConvite, formatarValidadeConvite } from '../lib/store';
import { abaInicialLogin, podeCriarContaAgora } from '../lib/auth';
import type { ModoTermo } from '../lib/lgpd';
import { falar, textoLogin } from '../lib/voz';
import { useAnuncioAutomatico } from './useAnuncio';
import TermoLGPD from './TermoLGPD';
import IconeRede from './IconeRede';
import { entrarComProvedorBanco, enviarLinkEmailBanco, enviarRecuperacaoSenhaBanco } from '../lib/banco';

interface Props {
  config: Acessibilidade;
  contas: Conta[];
  consentido: boolean;
  onConsentir: (modo: ModoTermo) => void;
  onLogin: (usuario: string, senha: string) => Promise<string | null>;
  onCriarConta: (usuario: string, senha: string, confirmar: string) => Promise<string | null>;
  onEntrarWhatsApp: () => void;
  onEntrarDireto: () => void;
  // Convite por link: conta PESSOAL nova só com link válido. Conta
  // EMPRESARIAL/clínica abre sem convite (regra do Leandro,
  // 2026-12-28): empresarialSemConvite = perfil empresarial já
  // cadastrado neste aparelho, criando o usuário+senha dele;
  // onCriarEmpresarial leva ao cadastro empresarial completo.
  convite: ConviteLink | null;
  empresarialSemConvite?: boolean;
  // Empresarial aguardando/rejeitada: conta aberta, uso só após o
  // administrador aprovar a veracidade dos dados.
  statusValidacaoEmpresa?: 'pendente' | 'aprovada' | 'rejeitada' | null;
  onCriarEmpresarial?: () => void;
  onRecusarConvite?: () => Promise<string | null>;
  conviteEstado: EstadoConvite;
  // As contas chegam depois de hidratar: antes disso contas é [] e a aba
  // inicial nasceria sempre 'criar'. Com esta flag a aba se corrige.
  contasProntas: boolean;
}

export default function Login({ config, contas, consentido, onConsentir, onLogin, onCriarConta, onEntrarWhatsApp, onEntrarDireto, convite, conviteEstado, contasProntas, empresarialSemConvite, onCriarEmpresarial, onRecusarConvite, statusValidacaoEmpresa }: Props) {
  const [modo, setModo] = useState<'entrar' | 'criar'>(() =>
    abaInicialLogin({ convite: Boolean(convite), contasProntas: false, totalContas: contas.length, empresarial: empresarialSemConvite }),
  );
  const [usuario, setUsuario] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [whatsAberto, setWhatsAberto] = useState(false);
  const [ouvindo, setOuvindo] = useState(false);
  const [emailLink, setEmailLink] = useState('');
  const [avisoLink, setAvisoLink] = useState<string | null>(null);
  const [agora, setAgora] = useState(() => Date.now());

  // A aba inicial segue as contas carregadas (ver abaInicialLogin): no
  // primeiro render as contas ainda não chegaram e o modo nasceria
  // sempre 'criar' com o botão travado. A escolha manual do usuário
  // não é refeita (o efeito só roda quando as dependências mudam).
  useEffect(() => {
    const relogio = window.setInterval(() => setAgora(Date.now()), 30000);
    return () => window.clearInterval(relogio);
  }, []);

  useEffect(() => {
    setModo(abaInicialLogin({ convite: Boolean(convite), contasProntas, totalContas: contas.length, empresarial: empresarialSemConvite }));
  }, [contasProntas, convite, contas.length, empresarialSemConvite]);

  // Acessibilidade automática desde a entrada: voz + Libras + descrição.
  // Só depois do termo: enquanto o termo está na tela, é ele que se anuncia.
  useAnuncioAutomatico(textoLogin(), config, consentido);

  const ouvirTela = async () => {
    setOuvindo(true);
    await falar(textoLogin(), config);
    setOuvindo(false);
  };

  // LGPD: sem concordar com o termo, não aparece o login nem o cadastro.
  if (!consentido) {
    return <TermoLGPD config={config} onConsentir={onConsentir} />;
  }

  const entrar = async () => {
    const identificador = usuario.trim();
    if (!identificador) {
      setErro('Digite o seu usuário ou o seu e-mail.');
      return;
    }
    // Administrador (print 29/12): e-mail digitado aqui, sem senha,
    // NÃO é erro nem login local — é pedido do link de entrada do
    // banco. Envia para ESTE e-mail (o campo do link abaixo nasce
    // vazio e confundia) e avisa no topo, onde ele está olhando.
    if (identificador.includes('@') && !senha) {
      setEmailLink(identificador);
      setCarregando(true);
      const r = await enviarLinkEmailBanco(identificador);
      setCarregando(false);
      if (r.ok) {
        setErro(null);
        setAvisoLink(`${r.mensagem} Depois de tocar no link, você volta para cá e, se você for o administrador confirmado, a área Admin abre direto.`);
      } else {
        setAvisoLink(null);
        setErro(r.mensagem);
      }
      return;
    }
    if (!senha) {
      setErro('Digite a senha. Se você é o administrador, digite o seu e-mail no campo acima e toque em Entrar sem senha para receber o link.');
      return;
    }
    setCarregando(true);
    const msg = await onLogin(usuario, senha);
    setCarregando(false);
    if (msg) setErro(msg);
  };

  const criar = async () => {
    // Pessoal sem convite não abre; empresarial/clínica abre sem convite.
    if (!podeCriarContaAgora({ totalContas: contas.length, conviteValido: Boolean(convite), empresarial: empresarialSemConvite })) {
      setErro('Conta pessoal só abre com link de convite válido do ParaLelo. Empresa ou clínica pode criar a conta empresarial sem convite, no botão abaixo.');
      return;
    }
    setCarregando(true);
    const msg = await onCriarConta(usuario, senha, confirmar);
    setCarregando(false);
    if (msg) setErro(msg);
  };

  const entrarWhatsApp = () => {
    const texto = encodeURIComponent('Olá! Quero entrar no ParaLelo com o meu WhatsApp.');
    window.open(`https://wa.me/?text=${texto}`, '_blank');
    setWhatsAberto(true);
  };

  return (
    <div className="tela-centro">
      <div className="tela-card">
        <div className="tela-logo">
          <img className="tela-logo-img" src="/logo-paralelo.svg" alt="Universo ParaLelo — inclusão, mobilidade e acessibilidade" width={1200} height={386} />
          <h1 className="tela-titulo">Bem-vindo de volta</h1>
          <p className="tela-sub">Entre no ParaLelo do seu jeito.</p>
        </div>

        <button type="button" className="ouvir-destaque" onClick={ouvirTela} aria-label="Ouvir a descrição desta tela">
          🔊 {ouvindo ? 'Ouvindo…' : 'Ouvir esta tela'}
        </button>

        {convite && (
          <div className="convite-login" role="status">
            <div className="convite-login-foto" aria-hidden="true">
              {convite.convidadorFoto ? <img src={convite.convidadorFoto} alt="" /> : (convite.convidadorNome.trim()[0] || 'P').toUpperCase()}
            </div>
            <div>
              <strong>{convite.convidadorNome}</strong> te convidou para o ParaLelo
              <p style={{ margin: '4px 0' }}>“{convite.apresentacao}”</p>
              <p style={{ color: 'var(--muted)', fontSize: '0.9rem' }}>
                Convite válido até {formatarValidadeConvite(convite.expiraEm)} ({formatarTempoRestanteConvite(convite.expiraEm, agora)}).
              </p>
              {onRecusarConvite && (
                <button
                  type="button"
                  className="btn secundario pequeno"
                  onClick={async () => {
                    const msg = await onRecusarConvite();
                    if (msg) setErro(msg);
                    else setAvisoLink('Convite recusado. Quem convidou verá a recusa e a vaga foi liberada.');
                  }}
                >
                  Recusar este convite
                </button>
              )}
            </div>
          </div>
        )}
        {modo === 'criar' && !convite && empresarialSemConvite && (
          <div className="aviso" role="status">
            <strong>Conta empresarial/clínica: não precisa de convite.</strong>{' '}
            Depois de criar o usuário e a senha, a conta fica aguardando o administrador
            validar a veracidade dos dados — o uso da rede só é liberado com a aprovação.{' '}
            Crie o usuário e a senha da empresa para entrar.
          </div>
        )}
        {statusValidacaoEmpresa === 'pendente' && (
          <div className="aviso" role="status">
            ⏳ <strong>Conta empresarial aguardando validação do administrador.</strong> Você pode
            entrar para acompanhar, mas o uso da rede só é liberado depois que ele conferir a
            veracidade dos dados e aprovar.
          </div>
        )}
        {statusValidacaoEmpresa === 'rejeitada' && (
          <div className="aviso" role="alert">
            ✗ <strong>Conta empresarial não aprovada.</strong> Entre para ver o motivo, corrigir o
            cadastro e reenviar para validação.
          </div>
        )}
        {modo === 'criar' && !convite && !empresarialSemConvite && (
          <div className="aviso" role="alert">
            <strong>Conta pessoal só abre com link de convite do ParaLelo.</strong>{' '}
            <strong>Empresa ou clínica não precisa de convite</strong> — crie a conta empresarial
            com o cadastro completo e exigente.
            {conviteEstado === 'expirado' && ' Este convite expirou — cada link novo vale 12 horas. Peça um convite novo.'}
            {conviteEstado === 'revogado' && ' Este convite foi revogado por quem convidou. Peça um convite novo.'}
            {conviteEstado === 'recusado' && ' Este convite foi recusado. Peça um convite novo.'}
            {conviteEstado === 'inexistente' && ' Peça um convite para alguém que já está no ParaLelo.'}
            {conviteEstado === 'verificando' && ' Conferindo o seu link de convite no ParaLelo — um instante, ele não foi recusado.'}
            {conviteEstado === 'nao-validado' && ' Não consegui conferir o seu link agora. Ele não foi recusado — tente de novo pelo mesmo link em instantes.'}
            {' '}Quem já tem conta entra normalmente na aba Entrar.
            {onCriarEmpresarial && (
              <button type="button" className="btn grande" style={{ marginTop: 12 }} onClick={onCriarEmpresarial}>
                🏥 Criar conta empresarial / clínica — sem convite
              </button>
            )}
          </div>
        )}

        <div className="abas-login" role="tablist" aria-label="Entrar ou criar conta">
          <button type="button" role="tab" className={modo === 'entrar' ? 'ativa' : ''} aria-selected={modo === 'entrar'} onClick={() => { setModo('entrar'); setErro(null); }}>
            Entrar
          </button>
          <button type="button" role="tab" className={modo === 'criar' ? 'ativa' : ''} aria-selected={modo === 'criar'} onClick={() => { setModo('criar'); setErro(null); }}>
            Criar usuário e senha
          </button>
        </div>

        {erro && <div className="erro" role="alert">{erro}</div>}
        {avisoLink && <div className="sucesso" role="status">{avisoLink}</div>}

        <div className="campo">
          <label htmlFor="login-usuario">Usuário ou e-mail do administrador</label>
          <input
            id="login-usuario"
            type="text"
            value={usuario}
            onChange={(e) => { setUsuario(e.target.value); if (e.target.value.includes('@')) setEmailLink(e.target.value.trim()); }}
            placeholder="Seu usuário ou seu e-mail"
            autoComplete="username"
          />
          {modo === 'entrar' && (
            <p className="ajuda">
              Administrador: digite o seu e-mail e toque em Entrar <strong>sem senha</strong> para
              receber o link de entrada, ou digite e-mail + senha da conta ParaLelo para abrir a área Admin.
            </p>
          )}
        </div>
        <div className="campo">
          <label htmlFor="login-senha">Senha</label>
          <input
            id="login-senha"
            type="password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void (modo === 'entrar' ? entrar() : criar());
            }}
            placeholder="Sua senha"
            autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'}
          />
          {modo === 'criar' && <p className="ajuda">Mínimo de 8 caracteres, misturando letras e números. A senha fica guardada só neste aparelho.</p>}
        </div>
        {modo === 'criar' && (
          <div className="campo">
            <label htmlFor="login-confirmar">Confirmar a senha</label>
            <input
              id="login-confirmar"
              type="password"
              value={confirmar}
              onChange={(e) => setConfirmar(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void criar();
              }}
              placeholder="Digite a senha de novo"
              autoComplete="new-password"
            />
          </div>
        )}

        {modo === 'entrar' && (
          <button type="button" className="btn secundario" style={{marginBottom:12}} onClick={async()=>{const r=await enviarRecuperacaoSenhaBanco(usuario.includes('@')?usuario:emailLink); setAvisoLink(r.mensagem); setErro(null);}}>
            Esqueci minha senha
          </button>
        )}
        {avisoLink && modo==='entrar' && <div className="sucesso" role="status" style={{marginBottom:12}}>{avisoLink}</div>}
        {modo === 'entrar' ? (
          <button type="button" className="btn grande" onClick={entrar} disabled={carregando}>
            {carregando ? 'Entrando…' : usuario.trim().includes('@') && !senha ? 'Receber link no meu e-mail' : 'Entrar'}
          </button>
        ) : (
          <button type="button" className="btn grande" onClick={criar} disabled={carregando || !podeCriarContaAgora({ totalContas: contas.length, conviteValido: Boolean(convite), empresarial: empresarialSemConvite })}>
            {carregando ? 'Criando…' : 'Criar usuário e senha'}
          </button>
        )}

        <div className="divisor">ou entre com a sua conta</div>

        <div className="whats-box">
          <h3>Entrar com Google, Facebook, Instagram, LinkedIn ou X</h3>
          <p style={{ color: 'var(--muted)', marginBottom: 12 }}>
            Login de verdade pelo ParaLelo do ParaLelo. Instagram entra pela conta Meta/Facebook.
            Depois de autorizar, você volta para cá já dentro.
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="btn secundario" onClick={() => { const e = entrarComProvedorBanco('google'); if (e) setErro(e); }}>
              Entrar com Google
            </button>
            <button type="button" className="btn secundario" onClick={() => { const e = entrarComProvedorBanco('facebook'); if (e) setErro(e); }}>
              <IconeRede rede="facebook" /> Facebook
            </button>
            <button type="button" className="btn secundario" onClick={() => { const e = entrarComProvedorBanco('facebook'); if (e) setErro(e); }}>
              <IconeRede rede="instagram" /> Instagram (Meta)
            </button>
            <button type="button" className="btn secundario" onClick={() => { const e = entrarComProvedorBanco('linkedin_oidc'); if (e) setErro(e); }}>
              <IconeRede rede="linkedin" /> LinkedIn
            </button>
            <button type="button" className="btn secundario" onClick={() => { const e = entrarComProvedorBanco('twitter'); if (e) setErro(e); }}>
              <IconeRede rede="x" /> X
            </button>
          </div>
          <div className="campo" style={{ marginTop: 14 }}>
            <label htmlFor="login-email-link">Ou receba um link no e-mail (sem senha)</label>
            <input id="login-email-link" type="email" value={emailLink} onChange={(e) => setEmailLink(e.target.value)} placeholder="seu@email.com" autoComplete="email" />
          </div>
          <button
            type="button"
            className="btn btn-block"
            onClick={async () => {
              const r = await enviarLinkEmailBanco(emailLink);
              if (r.ok) { setAvisoLink(r.mensagem); setErro(null); } else setErro(r.mensagem);
            }}
          >
            Enviar link de entrada para o meu e-mail
          </button>
        </div>

        <div className="divisor">ou</div>

        <div className="whats-box">
          <h3><IconeRede rede="whatsapp" className="icone-rede-titulo" /> Entrar com WhatsApp</h3>
          <p style={{ color: 'var(--muted)', marginBottom: 12 }}>
            Sem senha e sem código: a gente abre o WhatsApp com a mensagem pronta e você confirma por lá.
          </p>
          {!whatsAberto ? (
            <button type="button" className="btn escuro btn-block" onClick={entrarWhatsApp}>
              <IconeRede rede="whatsapp" /> Entrar com WhatsApp
            </button>
          ) : (
            <>
              <p style={{ marginBottom: 12 }}>Mensagem aberta no WhatsApp. Confirmou por lá?</p>
              <button type="button" className="btn btn-block" onClick={onEntrarWhatsApp}>
                Já confirmei — entrar agora
              </button>
            </>
          )}
        </div>

        <button type="button" className="btn secundario btn-block" style={{ marginTop: 14 }} onClick={onEntrarDireto}>
          Entrar direto — sem WhatsApp
        </button>
      </div>
    </div>
  );
}
