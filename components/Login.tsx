import { useEffect, useState } from 'react';
import type { Acessibilidade, Conta, ConviteLink } from '../lib/types';
import type { EstadoConvite } from '../lib/store';
import { formatarValidadeConvite } from '../lib/store';
import { abaInicialLogin, podeCriarContaAgora } from '../lib/auth';
import type { ModoTermo } from '../lib/lgpd';
import { falar, textoLogin } from '../lib/voz';
import { useAnuncioAutomatico } from './useAnuncio';
import TermoLGPD from './TermoLGPD';
import IconeRede from './IconeRede';

interface Props {
  config: Acessibilidade;
  contas: Conta[];
  consentido: boolean;
  onConsentir: (modo: ModoTermo) => void;
  onLogin: (usuario: string, senha: string) => Promise<string | null>;
  onCriarConta: (usuario: string, senha: string, confirmar: string) => Promise<string | null>;
  onEntrarWhatsApp: () => void;
  onEntrarDireto: () => void;
  // Convite por link: criar conta nova só com um link válido. Sem ele,
  // o cadastro é recusado (quem já tem conta entra normalmente).
  // Exceção: a PRIMEIRA conta deste aparelho não precisa de convite —
  // sem ela, ninguém conseguiria criar a primeira conta nunca.
  convite: ConviteLink | null;
  conviteEstado: EstadoConvite;
  // As contas chegam depois de hidratar: antes disso contas é [] e a aba
  // inicial nasceria sempre 'criar'. Com esta flag a aba se corrige.
  contasProntas: boolean;
}

export default function Login({ config, contas, consentido, onConsentir, onLogin, onCriarConta, onEntrarWhatsApp, onEntrarDireto, convite, conviteEstado, contasProntas }: Props) {
  const [modo, setModo] = useState<'entrar' | 'criar'>(() =>
    abaInicialLogin({ convite: Boolean(convite), contasProntas: false, totalContas: contas.length }),
  );
  const [usuario, setUsuario] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [whatsAberto, setWhatsAberto] = useState(false);
  const [ouvindo, setOuvindo] = useState(false);

  // A aba inicial segue as contas carregadas (ver abaInicialLogin): no
  // primeiro render as contas ainda não chegaram e o modo nasceria
  // sempre 'criar' com o botão travado. A escolha manual do usuário
  // não é refeita (o efeito só roda quando as dependências mudam).
  useEffect(() => {
    setModo(abaInicialLogin({ convite: Boolean(convite), contasProntas, totalContas: contas.length }));
  }, [contasProntas, convite, contas.length]);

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
    if (!usuario.trim() || !senha) {
      setErro('Digite o usuário e a senha.');
      return;
    }
    setCarregando(true);
    const msg = await onLogin(usuario, senha);
    setCarregando(false);
    if (msg) setErro(msg);
  };

  const criar = async () => {
    // Sem convite, só a primeira conta deste aparelho pode ser criada
    // (sem ela, ninguém criaria a primeira conta nunca).
    if (!podeCriarContaAgora({ totalContas: contas.length, conviteValido: Boolean(convite) })) {
      setErro('Para criar uma conta, você precisa de um link de convite válido do ParaLelo. Peça um convite para alguém que já está na rede.');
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
                Convite válido até {formatarValidadeConvite(convite.expiraEm)} (dura 1 dia).
              </p>
            </div>
          </div>
        )}
        {modo === 'criar' && !convite && contas.length > 0 && (
          <div className="aviso" role="alert">
            <strong>Para criar uma conta, você precisa de um link de convite do ParaLelo.</strong>
            {conviteEstado === 'expirado' && ' Este convite expirou — cada link vale 1 dia. Peça um convite novo.'}
            {conviteEstado === 'revogado' && ' Este convite foi revogado por quem convidou. Peça um convite novo.'}
            {conviteEstado === 'inexistente' && ' Peça um convite para alguém que já está no ParaLelo.'}
            {' '}Quem já tem conta entra normalmente na aba Entrar.
          </div>
        )}
        {modo === 'criar' && !convite && contas.length === 0 && (
          <div className="aviso" role="status">
            <strong>Primeira conta neste aparelho.</strong> Crie seu usuário e senha — depois, novos cadastros só entram com link de convite.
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

        <div className="campo">
          <label htmlFor="login-usuario">Usuário</label>
          <input
            id="login-usuario"
            type="text"
            value={usuario}
            onChange={(e) => setUsuario(e.target.value)}
            placeholder="Seu nome de usuário"
            autoComplete="username"
          />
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

        {modo === 'entrar' ? (
          <button type="button" className="btn grande" onClick={entrar} disabled={carregando}>
            {carregando ? 'Entrando…' : 'Entrar'}
          </button>
        ) : (
          <button type="button" className="btn grande" onClick={criar} disabled={carregando || !podeCriarContaAgora({ totalContas: contas.length, conviteValido: Boolean(convite) })}>
            {carregando ? 'Criando…' : 'Criar usuário e senha'}
          </button>
        )}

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
