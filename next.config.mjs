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
};

export default nextConfig;
