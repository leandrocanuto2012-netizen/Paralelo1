'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

type EventoInstalar = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

const CHAVE_OCULTAR = 'paralelo-instalar-app-oculto-v1';

function jaInstalado() {
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true;
}

function ehIOS() {
  return /iphone|ipad|ipod/i.test(window.navigator.userAgent) ||
    (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
}

/**
 * App instalável (PWA): registra o service worker e oferece a instalação.
 * Android/Chrome: usa o convite oficial do navegador. iPhone/iPad: explica
 * o caminho Compartilhar → Adicionar à Tela de Início. Se já está instalado
 * ou a pessoa ocultou, não insiste.
 */
export default function InstalarApp() {
  const conviteRef = useRef<EventoInstalar | null>(null);
  const [podeInstalar, setPodeInstalar] = useState(false);
  const [mostrarIOS, setMostrarIOS] = useState(false);
  const [ajudaIOS, setAjudaIOS] = useState(false);
  const [atualizacao, setAtualizacao] = useState<ServiceWorkerRegistration | null>(null);
  const [mensagem, setMensagem] = useState('');

  useEffect(() => {
    let registro: ServiceWorkerRegistration | null = null;
    let removido = false;

    const aoReceberConvite = (evento: Event) => {
      evento.preventDefault();
      conviteRef.current = evento as EventoInstalar;
      if (!jaInstalado() && (() => { try { return window.localStorage.getItem(CHAVE_OCULTAR) !== '1'; } catch { return true; } })()) {
        setPodeInstalar(true);
      }
    };
    const aoInstalar = () => {
      conviteRef.current = null;
      setPodeInstalar(false);
      setMostrarIOS(false);
      setMensagem('ParaLelo instalado neste aparelho.');
    };

    window.addEventListener('beforeinstallprompt', aoReceberConvite);
    window.addEventListener('appinstalled', aoInstalar);

    if (!jaInstalado() && ehIOS() && (() => { try { return window.localStorage.getItem(CHAVE_OCULTAR) !== '1'; } catch { return true; } })()) {
      setMostrarIOS(true);
    }

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .then((reg) => {
          registro = reg;
          if (removido) return;
          reg.addEventListener('updatefound', () => {
            const novo = reg.installing;
            if (!novo) return;
            novo.addEventListener('statechange', () => {
              if (novo.state === 'installed' && navigator.serviceWorker.controller) {
                setAtualizacao(reg);
              }
            });
          });
        })
        .catch(() => {
          // Sem service worker o site continua normal; não fingir instalação.
        });
    }

    return () => {
      removido = true;
      window.removeEventListener('beforeinstallprompt', aoReceberConvite);
      window.removeEventListener('appinstalled', aoInstalar);
      void registro;
    };
  }, []);

  const ocultar = useCallback(() => {
    try { window.localStorage.setItem(CHAVE_OCULTAR, '1'); } catch { /* preferência só da sessão */ }
    setPodeInstalar(false);
    setMostrarIOS(false);
    setAjudaIOS(false);
  }, []);

  const instalar = useCallback(async () => {
    const convite = conviteRef.current;
    if (!convite) {
      setMensagem('A instalação ainda não foi liberada pelo navegador. Abra o menu do navegador e toque em Instalar app ou Adicionar à tela inicial.');
      return;
    }
    await convite.prompt();
    const escolha = await convite.userChoice;
    conviteRef.current = null;
    setPodeInstalar(false);
    setMensagem(escolha.outcome === 'accepted'
      ? 'Instalando o ParaLelo neste aparelho.'
      : 'Instalação cancelada. Você pode instalar depois pelo menu do navegador.');
  }, []);

  const atualizar = useCallback(() => {
    atualizacao?.waiting?.postMessage({ tipo: 'ATUALIZAR_AGORA' });
    setAtualizacao(null);
    window.setTimeout(() => window.location.reload(), 350);
  }, [atualizacao]);

  if (atualizacao) {
    return (
      <div className="instalar-app" role="status">
        <span>Tem uma versão nova do ParaLelo.</span>
        <button type="button" className="instalar-app-botao" onClick={atualizar}>Atualizar</button>
        <button type="button" className="instalar-app-fechar" aria-label="Agora não" onClick={() => setAtualizacao(null)}>✕</button>
      </div>
    );
  }

  if (!podeInstalar && !mostrarIOS && !mensagem) return null;

  return (
    <div className="instalar-app" role="region" aria-label="Instalar o aplicativo ParaLelo">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icon-192.svg" alt="" width={44} height={44} />
      <div className="instalar-app-texto">
        <strong>ParaLelo no seu aparelho</strong>
        <span aria-live="polite">
          {mensagem || (ajudaIOS
            ? 'No Safari: toque em Compartilhar e depois em Adicionar à Tela de Início.'
            : 'Instale para abrir como aplicativo, com ícone na tela inicial.')}
        </span>
      </div>
      {podeInstalar && (
        <button type="button" className="instalar-app-botao" onClick={instalar}>
          Instalar app
        </button>
      )}
      {mostrarIOS && !ajudaIOS && (
        <button type="button" className="instalar-app-botao" onClick={() => setAjudaIOS(true)}>
          Como instalar
        </button>
      )}
      <button type="button" className="instalar-app-fechar" aria-label="Ocultar convite para instalar o ParaLelo" onClick={ocultar}>
        ✕
      </button>
    </div>
  );
}
