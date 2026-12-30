'use client';

// Conta no ParaLelo (semana 1): e-mail + senha reais no Supabase Auth.
// É isto que faz o mesmo perfil/post aparecer em outro aparelho.
// O login local (usuário + senha deste aparelho) continua existindo;
// esta conta é a do ParaLelo, separada e opcional até o piloto.

import { useEffect, useState } from 'react';
import type { Perfil } from '../lib/types';
import {
  bancoConfigurado,
  criarContaBanco,
  entrarBanco,
  lerSessaoBanco,
  sairBanco,
  sessaoBancoValida,
  sincronizarPerfilBanco,
  type SessaoBanco,
} from '../lib/banco';

export default function ContaBanco({ perfil }: { perfil: Perfil }) {
  const [sessao, setSessao] = useState<SessaoBanco | null>(null);
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    setSessao(lerSessaoBanco());
    void sessaoBancoValida().then(setSessao).catch(() => undefined);
  }, []);

  if (!bancoConfigurado()) return null;

  async function agir(acao: 'criar' | 'entrar') {
    if (!email.includes('@')) {
      setOk(false);
      setMsg('Digite um e-mail válido.');
      return;
    }
    if (senha.length < 6) {
      setOk(false);
      setMsg('A senha da conta precisa ter pelo menos 6 caracteres.');
      return;
    }
    setOcupado(true);
    const r = acao === 'criar' ? await criarContaBanco(email, senha) : await entrarBanco(email, senha);
    setOcupado(false);
    setOk(r.ok);
    setMsg(r.mensagem);
    if (r.sessao) {
      setSessao(r.sessao);
      setSenha('');
      void sincronizarPerfilBanco(perfil).catch(() => undefined);
    }
  }

  async function sair() {
    await sairBanco();
    setSessao(null);
    setOk(true);
    setMsg('Você saiu da conta ParaLelo neste aparelho. Seus posts salvos continuam no ParaLelo.');
  }

  return (
    <div style={{ marginTop: 16, borderTop: '1px solid var(--borda)', paddingTop: 16 }}>
      <h3 style={{ fontSize: '1.05rem', marginBottom: 4 }}>Conta ParaLelo (e-mail)</h3>
      {sessao ? (
        <>
          <p className="card-sub" role="status">
            Dentro do ParaLelo como <strong>{sessao.email}</strong>. Posts e momentos novos ficam salvos no ParaLelo e
            aparecem em outro aparelho com a mesma conta.
          </p>
          <button type="button" className="btn secundario" onClick={sair}>
            Sair da conta ParaLelo
          </button>
        </>
      ) : (
        <>
          <p className="card-sub">
            Crie a conta ParaLelo com e-mail e senha (6 ou mais caracteres) para o seu perfil e seus posts
            existirem de verdade, em qualquer aparelho. Depois de criar, confirme pelo link no e-mail e entre.
          </p>
          <div className="campo">
            <label htmlFor="banco-email">E-mail</label>
            <input
              id="banco-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="voce@exemplo.com"
            />
          </div>
          <div className="campo">
            <label htmlFor="banco-senha">Senha da conta</label>
            <input
              id="banco-senha"
              type="password"
              autoComplete="current-password"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="btn" disabled={ocupado} onClick={() => agir('criar')}>
              Criar conta ParaLelo
            </button>
            <button type="button" className="btn secundario" disabled={ocupado} onClick={() => agir('entrar')}>
              Entrar na conta ParaLelo
            </button>
          </div>
        </>
      )}
      {msg && (
        <p role={ok ? 'status' : 'alert'} className={ok ? 'card-sub' : 'erro'} style={{ marginTop: 10 }}>
          {msg}
        </p>
      )}
    </div>
  );
}
