import { useState } from 'react';
import type { Acessibilidade, Momento, Perfil, Post, Topico } from '../lib/types';
import { falar, textoSaida } from '../lib/voz';
import { useAnuncioAutomatico } from './useAnuncio';

interface Props {
  perfil: Perfil;
  posts: Post[];
  momentos: Momento[];
  topicos: Topico[];
  memberships: string[];
  config: Acessibilidade;
  whatsappConectado: boolean;
  onConfirmarSaida: (desconectarWhatsApp: boolean) => void;
  onContinuar: () => void;
}

export default function Saida({
  perfil,
  posts,
  momentos,
  topicos,
  memberships,
  config,
  whatsappConectado,
  onConfirmarSaida,
  onContinuar,
}: Props) {
  const [desconectar, setDesconectar] = useState(false);
  const [ouvindo, setOuvindo] = useState(false);

  useAnuncioAutomatico(textoSaida(perfil.nome), config, true);

  const salvos = posts.filter((p) => p.salvo).length;

  return (
    <div className="tela-centro">
      <div className="tela-card">
        <div className="tela-logo">
          <div className="logo-mark" aria-hidden="true">P</div>
          <h1 className="tela-titulo">Até logo, {perfil.nome}!</h1>
          <p className="tela-sub">Sair não apaga nada: tudo continua guardado.</p>
        </div>

        <button
          type="button"
          className="ouvir-destaque"
          onClick={async () => {
            setOuvindo(true);
            await falar(textoSaida(perfil.nome), config);
            setOuvindo(false);
          }}
        >
          🔊 {ouvindo ? 'Ouvindo…' : 'Ouvir esta tela'}
        </button>

        <div className="contadores" style={{ justifyContent: 'center' }}>
          <div className="contador"><b>{posts.length}</b><span>Posts</span></div>
          <div className="contador"><b>{momentos.length}</b><span>Momentos</span></div>
          <div className="contador"><b>{memberships.length}</b><span>Comunidades</span></div>
          <div className="contador"><b>{salvos}</b><span>Salvos</span></div>
          <div className="contador"><b>{topicos.length}</b><span>Tópicos</span></div>
        </div>

        {whatsappConectado && (
          <label style={{ display: 'flex', gap: 10, alignItems: 'center', margin: '16px 0', fontWeight: 600 }}>
            <input type="checkbox" checked={desconectar} onChange={(e) => setDesconectar(e.target.checked)} />
            Desconectar o WhatsApp ao sair
          </label>
        )}

        <button type="button" className="btn grande" onClick={onContinuar}>Continuar no ParaLelo</button>
        <button type="button" className="btn perigo btn-block" style={{ marginTop: 12 }} onClick={() => onConfirmarSaida(desconectar)}>
          Sair agora
        </button>
      </div>
    </div>
  );
}
