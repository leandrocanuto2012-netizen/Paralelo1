/** @type {import('next').NextConfig} */
const csp = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'self'",
  "form-action 'self' https://*.supabase.co",
  // Next injeta scripts inline; VLibras é o script externo de acessibilidade.
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://vlibras.gov.br",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://vlibras.gov.br",
  "font-src 'self' data: https://fonts.gstatic.com https://vlibras.gov.br",
  "img-src 'self' data: blob: https:",
  "media-src 'self' data: blob: https:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://vlibras.gov.br https://maps.google.com https://www.google.com https://fonts.googleapis.com https://fonts.gstatic.com",
  "frame-src 'self' https://maps.google.com https://www.google.com https://vlibras.gov.br",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "upgrade-insecure-requests",
].join('; ');

const cabecalhosSeguranca = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(self), microphone=(self), geolocation=(), payment=(), usb=(), serial=()',
  },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
  { key: 'Cross-Origin-Resource-Policy', value: 'same-site' },
  { key: 'X-Permitted-Cross-Domain-Policies', value: 'none' },
];

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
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
        source: '/:path*',
        headers: cabecalhosSeguranca,
      },
      {
        source: '/api/:path*',
        headers: [{ key: 'Cache-Control', value: 'no-store' }],
      },
    ];
  },
};

export default nextConfig;
