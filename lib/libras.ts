// VLibras — tradução para Libras (https://vlibras.gov.br).
// O widget é carregado sob demanda, só no navegador. Se a rede falhar,
// o app continua funcionando sem Libras (nunca quebra por causa disso).

declare global {
  interface Window {
    VLibras?: { Widget: new (url: string) => { destroy?: () => void } };
  }
}

const URL_SCRIPT = 'https://vlibras.gov.br/app/vlibras-plugin.js';
let carregando: Promise<boolean> | null = null;
let widgetAtivo = false;

export function librasAtivo(): boolean {
  return widgetAtivo;
}

export function carregarVLibras(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.VLibras) return Promise.resolve(true);
  if (carregando) return carregando;
  carregando = new Promise<boolean>((resolve) => {
    const script = document.createElement('script');
    script.src = URL_SCRIPT;
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
    setTimeout(() => resolve(!!window.VLibras), 8000);
  });
  return carregando;
}

export async function ativarLibras(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const ok = await carregarVLibras();
  if (!ok || !window.VLibras) return false;
  try {
    if (!widgetAtivo) {
      new window.VLibras.Widget('https://vlibras.gov.br/app');
      // Só é sucesso se o widget aparecer de verdade na tela.
      await new Promise((r) => setTimeout(r, 600));
      widgetAtivo = Boolean(document.querySelector('[vw]'));
    }
    return widgetAtivo;
  } catch {
    return false;
  }
}

export function desativarLibras(): void {
  if (typeof window === 'undefined') return;
  try {
    const el = document.querySelector('[vw]');
    if (el) el.remove();
  } catch {
    /* ignora */
  }
  widgetAtivo = false;
}
