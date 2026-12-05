import { useState } from 'react';
import type { Acessibilidade, Conta } from '../lib/types';
import type { ModoTermo } from '../lib/lgpd';
import { falar, textoLogin } from '../lib/voz';
import { useAnuncioAutomatico } from './useAnuncio';
import TermoLGPD from './TermoLGPD';

interface Props {
  config: Acessibilidade;
  contas: Conta[];
  consentido: boolean;
  onConsentir: (modo: ModoTermo) => void;
  onLogin: (usuario: string, senha: string) => Promise<string | null>;
  onCriarConta: (usuario: string, senha: string, confirmar: string) => Promise<string | null>;
  onEntrarWhatsApp: () => void;
  onEntrarDireto: () => void;
}

export default function Login({ config, contas, consentido, onConsentir, onLogin, onCriarConta, onEntrarWhatsApp, onEntrarDireto }: Props) {
  const [modo, setModo] = useState<'entrar' | 'criar'>(contas.length === 0 ? 'criar' : 'entrar');
  const [usuario, setUsuario] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [whatsAberto, setWhatsAberto] = useState(false);
  const [ouvindo, setOuvindo] = useState(false);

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
          <div className="logo-mark" aria-hidden="true">P</div>
          <h1 className="tela-titulo">Bem-vindo de volta</h1>
          <p className="tela-sub">Entre no ParaLelo do seu jeito.</p>
        </div>

        <button type="button" className="ouvir-destaque" onClick={ouvirTela} aria-label="Ouvir a descrição desta tela">
          🔊 {ouvindo ? 'Ouvindo…' : 'Ouvir esta tela'}
        </button>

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
          {modo === 'criar' && <p className="ajuda">Mínimo de 4 caracteres. A senha fica guardada só neste aparelho.</p>}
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
          <button type="button" className="btn grande" onClick={criar} disabled={carregando}>
            {carregando ? 'Criando…' : 'Criar usuário e senha'}
          </button>
        )}

        <div className="divisor">ou</div>

        <div className="whats-box">
          <h3>Entrar com WhatsApp</h3>
          <p style={{ color: 'var(--muted)', marginBottom: 12 }}>
            Sem senha e sem código: a gente abre o WhatsApp com a mensagem pronta e você confirma por lá.
          </p>
          {!whatsAberto ? (
            <button type="button" className="btn escuro btn-block" onClick={entrarWhatsApp}>
              Entrar com WhatsApp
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
