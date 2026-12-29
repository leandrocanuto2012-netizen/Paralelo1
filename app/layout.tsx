import type { Metadata, Viewport } from 'next';
import './globals.css';
import InstalarApp from '../components/InstalarApp';

// Celular: largura real do aparelho (sem zoom-out de desktop) e barra
// do navegador no verde escuro da identidade.
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#075e54',
  viewportFit: 'cover',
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
  icons: {
    icon: [
      { url: '/icon-192.svg', sizes: '192x192', type: 'image/svg+xml' },
      { url: '/icon-512.svg', sizes: '512x512', type: 'image/svg+xml' },
      { url: '/favicon.svg', sizes: '512x512', type: 'image/svg+xml' },
    ],
    shortcut: '/favicon.svg',
    apple: [{ url: '/icon-192.svg', sizes: '192x192', type: 'image/svg+xml' }],
  },
  manifest: '/manifest.webmanifest',
  applicationName: 'ParaLelo',
  appleWebApp: {
    capable: true,
    title: 'ParaLelo',
    statusBarStyle: 'default',
  },
  formatDetection: { telephone: false },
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
        <InstalarApp />
      </body>
    </html>
  );
}
