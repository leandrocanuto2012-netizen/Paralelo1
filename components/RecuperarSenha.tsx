// Volta do link "Esqueci minha senha": nova senha + confirmar.
// Admin continua só quem o banco reconhece (2012); trocar a senha
// não dá poder de Admin a ninguém.
import { useState } from 'react';
import { definirNovaSenhaBanco, forcaSenha } from '../lib/banco';

export default function RecuperarSenha({ onFechar }: { onFechar: () => void }) {
  const [senha, setSenha] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [mostrar, setMostrar] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const salvar = async () => {
    const r = await definirNovaSenhaBanco(senha, confirmar);
    setMsg(r.mensagem); setOk(r.ok);
    if (r.ok) setTimeout(onFechar, 1200);
  };
  return (
    <div role="dialog" aria-modal="true" aria-label="Criar nova senha" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.55)', zIndex: 90, overflowY: 'auto', padding: 16 }}>
      <div className="card" style={{ maxWidth: 520, margin: '24px auto' }}>
        <h2>Criar nova senha</h2>
        <p className="card-sub">Você voltou pelo link seguro do e-mail. Defina a nova senha da sua conta ParaLelo.</p>
        {msg && <div className={ok ? 'sucesso' : 'erro'} role="status">{msg}</div>}
        <div className="campo">
          <label htmlFor="nova-senha-recuperacao">Nova senha *</label>
          <input id="nova-senha-recuperacao" type={mostrar ? 'text' : 'password'} value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="new-password" />
          <p className="ajuda">Mínimo de 8 caracteres, misturando letras e números. {forcaSenha(senha)}</p>
        </div>
        <div className="campo">
          <label htmlFor="confirmar-senha-recuperacao">Confirmar a nova senha *</label>
          <input id="confirmar-senha-recuperacao" type={mostrar ? 'text' : 'password'} value={confirmar} onChange={(e) => setConfirmar(e.target.value)} autoComplete="new-password" />
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn" onClick={() => void salvar()}>Salvar nova senha</button>
          <button type="button" className="btn secundario" onClick={() => setMostrar((v) => !v)} aria-pressed={mostrar}>{mostrar ? 'Ocultar senha' : 'Mostrar senha'}</button>
          <button type="button" className="btn secundario" onClick={onFechar}>Fechar</button>
        </div>
      </div>
    </div>
  );
}
