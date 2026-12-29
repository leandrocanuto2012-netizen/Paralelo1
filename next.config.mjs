/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Imagens servidas pelo otimizador do Next saem em formato moderno
  // (AVIF/WebP) no tamanho da tela. Foto enviada pela pessoa (dataURL)
  // não passa por aqui — ela é tratada no CSS (sem corte, sem salto).
  images: {
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [360, 480, 640, 768, 1080, 1280],
    imageSizes: [48, 72, 96, 128, 256],
  },
  async headers() {
    return [
      {
        // Service worker nunca preso em cache: versão nova entra na hora.
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
      {
        source: '/manifest.webmanifest',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=3600' },
          { key: 'Content-Type', value: 'application/manifest+json; charset=utf-8' },
        ],
      },
    ];
  },
};

export default nextConfig;
