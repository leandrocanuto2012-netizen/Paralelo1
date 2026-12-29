import { useRef, useState } from 'react';
import type { Acessibilidade } from '../lib/types';
import {
  ITENS_PERMISSAO,
  ambienteDoNavegador,
  pedirTodasPermissoes,
  resultadoInicial,
  rotuloStatusPermissao,
  textoConfigurarPermissoes,
  type ResultadoPermissoes,
} from '../lib/permissoes';
import { useAnuncioAutomatico } from './useAnuncio';

interface Props {
  config: Acessibilidade;
  // 'primeira' = abertura do app; 'refazer' = Perfil → Acessibilidade.
  modo?: 'primeira' | 'refazer';
  onConcluir: (resultado: ResultadoPermissoes | null, pulou: boolean) => void;
}

// Tela de configuração das permissões do aparelho. Nada é pedido antes
// do toque em "Permitir e configurar" (consentimento). Depois do toque,
// o navegador é chamado de verdade, uma permissão por vez, e cada item
// mostra o retorno real: permitida, não permitida agora ou não existe
// neste aparelho. Negar ou pular nunca trava a entrada.
export default function ConfigurarPermissoes({ config, modo = 'primeira', onConcluir }: Props) {
  const [resultado, setResultado] = useState<ResultadoPermissoes>(resultadoInicial());
  const [pedindo, setPedindo] = useState(false);
  const [terminou, setTerminou] = useState(false);
  const jaConcluiu = useRef(false);

  useAnuncioAutomatico(textoConfigurarPermissoes(), config, modo === 'primeira');

  const concluir = (r: ResultadoPermissoes | null, pulou: boolean) => {
    if (jaConcluiu.current) return;
    jaConcluiu.current = true;
    onConcluir(r, pulou);
  };

  const permitirEConfigurar = async () => {
    if (pedindo) return;
    setPedindo(true);
    setTerminou(false);
    const r = await pedirTodasPermissoes(ambienteDoNavegador(), (id, status) => {
      setResultado((atual) => ({ ...atual, [id]: status }));
    });
    setResultado(r);
    setPedindo(false);
    setTerminou(true);
  };

  const conteudo = (
    <>
      <h1 className="tela-titulo">Permissões do aparelho</h1>
      <p className="tela-sub">
        Para o ParaLelo funcionar inteiro neste aparelho, ele usa as permissões abaixo.
        Toque em <strong>Permitir e configurar</strong> e o aparelho vai pedir uma a uma.
        Se negar alguma, tudo bem: você entra do mesmo jeito e pode configurar depois em
        Perfil → Acessibilidade.
      </p>

      <ul style={{ listStyle: 'none', margin: '18px 0', padding: 0, display: 'grid', gap: 10, width: '100%', maxWidth: '100%' }}>
        {ITENS_PERMISSAO.map((item) => {
          const status = resultado[item.id];
          return (
            <li
              key={item.id}
              style={{
                border: '1.5px solid var(--borda-forte)',
                borderRadius: 14,
                padding: '12px 14px',
                background: 'var(--card)',
                color: 'var(--texto)',
                textAlign: 'left',
                overflowWrap: 'break-word',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                <strong>{item.titulo}</strong>
                <span
                  aria-live="polite"
                  style={{
                    fontWeight: 700,
                    color:
                      status === 'concedida'
                        ? 'var(--verde-acao)'
                        : status === 'negada'
                          ? 'var(--vermelho)'
                          : 'var(--muted)',
                  }}
                >
                  {rotuloStatusPermissao(status)}
                </span>
              </div>
              <p style={{ color: 'var(--muted)', marginTop: 4 }}>{item.paraQueServe}</p>
            </li>
          );
        })}
      </ul>

      {terminou && (
        <p className="aviso" role="status">
          Configuração terminada. O que ficou “não permitida agora” ou “não existe neste
          aparelho” não trava sua entrada — dá para tentar de novo depois em
          Perfil → Acessibilidade → Permissões do aparelho.
        </p>
      )}

      <div style={{ display: 'grid', gap: 10, width: '100%', maxWidth: '100%' }}>
        {!terminou && (
          <button
            type="button"
            className="btn"
            style={{ minHeight: 56, fontSize: '1.05rem', width: '100%' }}
            onClick={() => void permitirEConfigurar()}
            disabled={pedindo}
          >
            {pedindo ? 'Pedindo as permissões… olhe os avisos do aparelho' : 'Permitir e configurar'}
          </button>
        )}
        {terminou ? (
          <button
            type="button"
            className="btn"
            style={{ minHeight: 56, fontSize: '1.05rem', width: '100%' }}
            onClick={() => concluir(resultado, false)}
          >
            Continuar
          </button>
        ) : (
          <button
            type="button"
            className="btn secundario"
            style={{ minHeight: 56, fontSize: '1.05rem', width: '100%' }}
            onClick={() => concluir(null, true)}
            disabled={pedindo}
          >
            Agora não — configurar depois
          </button>
        )}
        {terminou && (
          <button
            type="button"
            className="btn secundario"
            style={{ minHeight: 52, width: '100%' }}
            onClick={() => void permitirEConfigurar()}
            disabled={pedindo}
          >
            Pedir de novo
          </button>
        )}
      </div>
    </>
  );

  if (modo === 'refazer') {
    return <div className="card">{conteudo}</div>;
  }

  return (
    <div className="tela-centro">
      <div className="tela-card larga">
        <div className="tela-logo">
          <img className="tela-logo-img" src="/logo-paralelo.svg" alt="Universo ParaLelo — inclusão, mobilidade e acessibilidade" width={1200} height={386} />
        </div>
        {conteudo}
      </div>
    </div>
  );
}
