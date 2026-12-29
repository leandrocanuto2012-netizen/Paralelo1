// Autorização para gravar os dados — entrada do app.
//
// Depois da saudação e da escolha da acessibilidade, antes de entrar no
// universo, o app pergunta (voz do Alex, texto e Libras) se a pessoa
// autoriza o ParaLelo a gravar e guardar os dados dela, explicando de
// forma simples o que é gravado e que nada é vendido. Só com o "Concordo"
// o app grava alguma coisa e deixa entrar. Sem autorização, não entra e
// não grava nada.

import { useState } from 'react';
import type { Acessibilidade } from '../lib/types';
import { TEXTO_AUTORIZACAO } from '../lib/lgpd';
import { falar } from '../lib/voz';
import { useAnuncioAutomatico } from './useAnuncio';

interface Props {
  config: Acessibilidade;
  onAutorizar: () => void;
}

export default function Autorizacao({ config, onAutorizar }: Props) {
  const [recusou, setRecusou] = useState(false);
  const [ouvindo, setOuvindo] = useState(false);
  const [erroVoz, setErroVoz] = useState<string | null>(null);

  // Acessibilidade automática desde a entrada: voz + Libras + descrição.
  useAnuncioAutomatico(TEXTO_AUTORIZACAO, config, true);

  const ouvirPergunta = async () => {
    setErroVoz(null);
    setOuvindo(true);
    const motor = await falar(TEXTO_AUTORIZACAO, config);
    setOuvindo(false);
    if (motor === 'nenhum') setErroVoz('Não consegui falar neste aparelho — leia a pergunta e a explicação na tela.');
  };

  return (
    <div className="tela-centro">
      <div className="tela-card larga">
        <div className="tela-logo">
          <img className="tela-logo-img" src="/logo-paralelo.svg" alt="Universo ParaLelo — inclusão, mobilidade e acessibilidade" width={1200} height={386} />
          <h1 className="tela-titulo">Você autoriza o Universo ParaLelo a gravar e guardar os seus dados?</h1>
          <p className="tela-sub">
            Antes de entrar no universo, a gente precisa da sua autorização.
          </p>
        </div>

        <button type="button" className="ouvir-destaque" onClick={ouvirPergunta} aria-label="Ouvir a pergunta e a explicação">
          🔊 {ouvindo ? 'Lendo…' : 'Ouvir a pergunta'}
        </button>

        {erroVoz && <div className="erro" role="alert">{erroVoz}</div>}
        <div className="card" style={{ textAlign: 'left', marginBottom: 16 }}>
          <h3 style={{ marginBottom: 8 }}>O que é gravado</h3>
          <ul style={{ paddingLeft: 20, lineHeight: 1.6 }}>
            <li>Os dados do seu perfil: nome, @, foto, cidade e bio.</li>
            <li>As suas preferências de acessibilidade: voz, Libras, contraste e tamanho da letra.</li>
            <li>Os seus comandos de voz e os seus gestos, só para personalizar o app para você.</li>
          </ul>
          <p style={{ marginTop: 10 }}>
            <b>Nada é vendido para ninguém.</b> Os dados ficam no seu aparelho e
            servem só para o ParaLelo funcionar do seu jeito.
          </p>
        </div>

        {!recusou ? (
          <>
            <button type="button" className="btn grande" onClick={onAutorizar}>
              Concordo
            </button>
            <button
              type="button"
              className="btn secundario btn-block"
              style={{ marginTop: 12 }}
              onClick={() => setRecusou(true)}
            >
              Não autorizo
            </button>
          </>
        ) : (
          <div className="aviso">
            <p style={{ marginBottom: 10 }}>
              <b>Sem a sua autorização, o ParaLelo não grava nada e não dá para entrar.</b>{' '}
              Os seus dados continuam só com você. Quando quiser entrar, é só autorizar.
            </p>
            <button type="button" className="btn" onClick={() => setRecusou(false)}>
              Voltar para a pergunta
            </button>
          </div>
        )}

        <p style={{ color: 'var(--muted)', fontSize: '0.9rem', marginTop: 16 }}>
          Essa autorização faz parte do Termo de Uso e Privacidade (LGPD). Você pode rever
          o termo e apagar os seus dados quando quiser, em Perfil.
        </p>
      </div>
    </div>
  );
}
