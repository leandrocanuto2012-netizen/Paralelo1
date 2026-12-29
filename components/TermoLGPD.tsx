// Termo de Uso e Privacidade (LGPD) — porta de entrada do app.
//
// Aparece na tela de login ANTES de criar a conta ou entrar. O usuário
// conhece o termo de um dos três jeitos — escutar (a voz lê o termo
// completo), interpretar em Libras (VLibras) ou ler o texto na tela — e só
// depois disso aparece o botão "Concordo com o termo". O consentimento é
// registrado com data, hora e o modo usado. Sem concordar, não entra.

import { useEffect, useRef, useState } from 'react';
import type { Acessibilidade } from '../lib/types';
import {
  MODO_TERMO_NOME,
  TERMO_LGPD_SECOES,
  TEXTO_TERMO_INTRO,
  type ModoTermo,
} from '../lib/lgpd';
import { falarTermoCompleto } from '../lib/voz';
import { ativarLibras } from '../lib/libras';
import { useAnuncioAutomatico } from './useAnuncio';

interface Props {
  config: Acessibilidade;
  onConsentir: (modo: ModoTermo) => void;
}

export default function TermoLGPD({ config, onConsentir }: Props) {
  const [feitos, setFeitos] = useState<ModoTermo[]>([]);
  const [ouvindo, setOuvindo] = useState(false);
  const [ativandoLibras, setAtivandoLibras] = useState(false);
  const [erroVoz, setErroVoz] = useState<string | null>(null);
  const [erroLibras, setErroLibras] = useState<string | null>(null);
  const [librasAberto, setLibrasAberto] = useState(false);
  const [rolouAteFim, setRolouAteFim] = useState(false);
  const caixaRef = useRef<HTMLDivElement>(null);

  // Acessibilidade automática desde a entrada: voz + Libras + descrição.
  useAnuncioAutomatico(TEXTO_TERMO_INTRO, config, true);

  const marcarFeito = (modo: ModoTermo) => {
    setFeitos((prev) => (prev.includes(modo) ? prev : [...prev, modo]));
  };

  // Texto visível/rolado NÃO é leitura feita: só libera o botão de
  // confirmar; quem marca "li" é a pessoa, tocando nele.
  useEffect(() => {
    const el = caixaRef.current;
    if (!el) return;
    if (el.scrollHeight <= el.clientHeight + 10) setRolouAteFim(true);
  }, []);

  const aoRolar = () => {
    const el = caixaRef.current;
    if (!el) return;
    if (el.scrollHeight - el.scrollTop - el.clientHeight <= 10) setRolouAteFim(true);
  };

  const escutarTermo = async () => {
    if (ouvindo) return;
    setErroVoz(null);
    setOuvindo(true);
    // Lê o termo completo (intro + 8 seções) e só marca "ouvi" no fim.
    const motor = await falarTermoCompleto(config);
    setOuvindo(false);
    if (motor !== 'nenhum') {
      marcarFeito('ouvir');
    } else {
      setErroVoz(
        'Não consegui falar o termo neste aparelho. Você pode ler o texto abaixo ou usar o Libras.',
      );
    }
  };

  const interpretarLibras = async () => {
    if (ativandoLibras) return;
    setErroLibras(null);
    setAtivandoLibras(true);
    const ok = await ativarLibras();
    setAtivandoLibras(false);
    if (ok) {
      // Abrir o widget não é ter visto em Libras: a pessoa confirma
      // depois de usar o intérprete no texto do termo.
      setLibrasAberto(true);
    } else {
      setErroLibras(
        'Não consegui abrir o Libras agora (verifique a internet). Você pode ouvir ou ler o termo.',
      );
    }
  };

  const pronto = feitos.length >= 1;

  return (
    <div className="tela-centro">
      <div className="tela-card larga">
        <div className="tela-logo">
          <div className="logo-mark" aria-hidden="true">P</div>
          <h1 className="tela-titulo">Termo de Uso e Privacidade</h1>
          <p className="tela-sub">
            Antes de entrar, conheça o termo. Escolha como você quer conhecer:
            escutar, ver em Libras ou ler.
          </p>
        </div>

        <div className="termo-modos">
          <button
            type="button"
            className={`modo-card ${feitos.includes('ouvir') ? 'selecionado' : ''}`}
            onClick={escutarTermo}
            disabled={ouvindo}
            aria-label="Escutar o termo: a voz lê o termo completo em voz alta"
          >
            <span className="modo-icone" aria-hidden="true">🔊</span>
            <h3>Escutar o termo {feitos.includes('ouvir') ? '✓' : ''}</h3>
            <p>{ouvindo ? 'Lendo o termo em voz alta…' : 'A voz lê o termo completo para você.'}</p>
          </button>
          <button
            type="button"
            className={`modo-card ${feitos.includes('libras') ? 'selecionado' : ''}`}
            onClick={interpretarLibras}
            disabled={ativandoLibras}
            aria-label="Interpretar o termo em Libras"
          >
            <span className="modo-icone" aria-hidden="true">🤟</span>
            <h3>Interpretar em Libras {feitos.includes('libras') ? '✓' : ''}</h3>
            <p>{ativandoLibras ? 'Abrindo o Libras…' : 'O VLibras interpreta o termo na tela.'}</p>
          </button>
          <button
            type="button"
            className={`modo-card ${feitos.includes('ler') ? 'selecionado' : ''}`}
            onClick={() => caixaRef.current?.focus()}
            aria-label="Ler o termo: role o texto até o fim"
          >
            <span className="modo-icone" aria-hidden="true">📖</span>
            <h3>Ler o termo {feitos.includes('ler') ? '✓' : ''}</h3>
            <p>{feitos.includes('ler') ? 'Você leu o termo até o fim.' : 'Role o texto abaixo até o fim para marcar a leitura.'}</p>
          </button>
        </div>

        {librasAberto && !feitos.includes('libras') && (
          <div className="aviso" style={{ marginTop: 12 }}>
            O intérprete de Libras abriu na tela. Selecione o texto do termo para ver a interpretação e, quando tiver visto, confirme:
            <button type="button" className="btn pequeno" style={{ marginLeft: 10 }} onClick={() => marcarFeito('libras')}>
              Vi o termo em Libras
            </button>
          </div>
        )}
        {rolouAteFim && !feitos.includes('ler') && (
          <div className="aviso" style={{ marginTop: 12 }}>
            Você chegou ao fim do texto. Se leu o termo, confirme:
            <button type="button" className="btn pequeno" style={{ marginLeft: 10 }} onClick={() => marcarFeito('ler')}>
              Li o termo
            </button>
          </div>
        )}
        {erroVoz && <div className="erro" role="alert">{erroVoz}</div>}
        {erroLibras && <div className="erro" role="alert">{erroLibras}</div>}

        <div
          className="termo-caixa"
          ref={caixaRef}
          onScroll={aoRolar}
          tabIndex={0}
          aria-label="Texto completo do Termo de Uso e Privacidade"
        >
          {TERMO_LGPD_SECOES.map((s) => (
            <section key={s.titulo}>
              <h3>{s.titulo}</h3>
              <p>{s.texto}</p>
            </section>
          ))}
        </div>
        <p style={{ color: 'var(--muted)', fontSize: '0.9rem', marginTop: 8 }}>
          Use os botões A+ e A− ou o alto contraste no topo da tela para ajustar a leitura.
        </p>

        {pronto ? (
          <>
            <p style={{ marginTop: 16 }}>
              {`Você conheceu o termo ${feitos.map((f) => MODO_TERMO_NOME[f]).join(' e ')}. Para continuar, confirme abaixo. A gente registra a data, a hora e como você conheceu o termo.`}
            </p>
            <button type="button" className="btn grande" onClick={() => onConsentir(feitos[0])}>
              Concordo com o termo
            </button>
          </>
        ) : (
          <div className="aviso" style={{ marginTop: 16 }}>
            O botão &ldquo;Concordo com o termo&rdquo; aparece aqui depois que você escutar, ver em
            Libras ou ler o termo até o fim.
          </div>
        )}
      </div>
    </div>
  );
}
