import { useRef, useState } from 'react';
import type { Acessibilidade, Perfil } from '../lib/types';
import { falar, textoCriarPerfil } from '../lib/voz';
import { useAnuncioAutomatico } from './useAnuncio';

interface Props {
  config: Acessibilidade;
  perfilInicial: Perfil;
  onSalvar: (p: Perfil) => void;
}

export default function CriarPerfil({ config, perfilInicial, onSalvar }: Props) {
  const [nome, setNome] = useState(perfilInicial.nome);
  const [usuario, setUsuario] = useState(perfilInicial.usuario);
  const [bio, setBio] = useState(perfilInicial.bio);
  const [cidade, setCidade] = useState(perfilInicial.cidade);
  const [foto, setFoto] = useState<string | undefined>(perfilInicial.foto);
  const [erro, setErro] = useState<string | null>(null);
  const [ouvindo, setOuvindo] = useState(false);
  const inputFoto = useRef<HTMLInputElement>(null);

  useAnuncioAutomatico(textoCriarPerfil(), config, true);

  const salvar = () => {
    if (!nome.trim()) {
      setErro('Digite o seu nome.');
      return;
    }
    onSalvar({
      ...perfilInicial,
      nome: nome.trim(),
      usuario: usuario.trim() || '@leandro',
      bio: bio.trim(),
      cidade: cidade.trim(),
      foto,
    });
  };

  const escolherFoto = (arquivo: File | undefined) => {
    if (!arquivo) return;
    const leitor = new FileReader();
    leitor.onload = () => setFoto(String(leitor.result));
    leitor.readAsDataURL(arquivo);
  };

  return (
    <div className="tela-centro">
      <div className="tela-card">
        <div className="tela-logo">
          <div className="logo-mark" aria-hidden="true">P</div>
          <h1 className="tela-titulo">Bem-vindo à sua rede, {nome.trim() || 'Leandro'}</h1>
          <p className="tela-sub">Vamos criar o seu perfil no ParaLelo.</p>
        </div>

        <button
          type="button"
          className="ouvir-destaque"
          onClick={async () => {
            setOuvindo(true);
            await falar(textoCriarPerfil(), config);
            setOuvindo(false);
          }}
        >
          🔊 {ouvindo ? 'Ouvindo…' : 'Ouvir esta tela'}
        </button>

        {erro && <div className="erro" role="alert">{erro}</div>}

        <div className="campo">
          <label htmlFor="perfil-nome">Nome</label>
          <input id="perfil-nome" type="text" value={nome} onChange={(e) => setNome(e.target.value)} />
        </div>
        <div className="campo">
          <label htmlFor="perfil-usuario">Usuário (@)</label>
          <input id="perfil-usuario" type="text" value={usuario} onChange={(e) => setUsuario(e.target.value)} />
        </div>
        <div className="campo">
          <label htmlFor="perfil-bio">Sobre você</label>
          <textarea id="perfil-bio" value={bio} onChange={(e) => setBio(e.target.value)} />
        </div>
        <div className="campo">
          <label htmlFor="perfil-cidade">Cidade</label>
          <input id="perfil-cidade" type="text" value={cidade} onChange={(e) => setCidade(e.target.value)} />
        </div>
        <div className="campo">
          <label>Foto de perfil (opcional)</label>
          <input ref={inputFoto} type="file" accept="image/*" onChange={(e) => escolherFoto(e.target.files?.[0])} />
          {foto && <img src={foto} alt="Pré-visualização da foto de perfil" style={{ marginTop: 10, borderRadius: 12, maxHeight: 180 }} />}
        </div>
        <button type="button" className="btn grande" onClick={salvar}>Salvar perfil</button>
      </div>
    </div>
  );
}
