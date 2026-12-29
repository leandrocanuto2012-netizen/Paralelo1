import type { Metadata, Viewport } from 'next';
import './globals.css';

// Celular: largura real do aparelho (sem zoom-out de desktop) e barra
// do navegador no verde escuro da identidade.
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#075e54',
};

// Atributos do VLibras (vw, vw-access-button, vw-plugin-wrapper) não
// existem nos tipos do React — o cast abaixo é só para o TypeScript.
const vwEnabled = { vw: 'true' } as React.HTMLAttributes<HTMLDivElement>;
const vwAccessButton = { 'vw-access-button': 'true' } as React.HTMLAttributes<HTMLDivElement>;
const vwPluginWrapper = { 'vw-plugin-wrapper': 'true' } as React.HTMLAttributes<HTMLDivElement>;

export const metadata: Metadata = {
  title: 'Rede Social ParaLelo — Universo ParaLelo',
  description:
    'A rede social acessível do Universo ParaLelo: feed, Momentos, fóruns, ParaFala, Banco & Gov e WhatsApp.',
  icons: { icon: '/favicon.svg', shortcut: '/favicon.svg', apple: '/favicon.svg' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" data-fonte="0">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Archivo:wght@400;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        {/* VLibras — o widget é ativado por lib/libras.ts */}
        <div {...vwEnabled} className="enabled">
          <div {...vwAccessButton} className="active" />
          <div {...vwPluginWrapper}>
            <div className="vw-plugin-top-wrapper" />
          </div>
        </div>
        {children}
      </body>
    </html>
  );
}
