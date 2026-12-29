/* ParaLelo — service worker do app instalável.
   Rede primeiro nas páginas (versão nova não fica presa em cache),
   cache só como reserva offline e para arquivos estáticos. */
const VERSAO = 'paralelo-pwa-v1';
const CACHE = `${VERSAO}-cache`;
const ESSENCIAIS = [
  '/offline.html',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icon-192.svg',
  '/icon-512.svg',
  '/icon-maskable-512.svg',
  '/logo-paralelo.svg',
];

self.addEventListener('install', (evento) => {
  evento.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(ESSENCIAIS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches.keys()
      .then((nomes) => Promise.all(nomes.filter((nome) => nome !== CACHE).map((nome) => caches.delete(nome))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (evento) => {
  if (evento.data && evento.data.tipo === 'ATUALIZAR_AGORA') self.skipWaiting();
});

function naoCachear(url) {
  return url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/auth/') ||
    url.searchParams.has('convite') ||
    url.searchParams.has('token') ||
    url.searchParams.has('code');
}

self.addEventListener('fetch', (evento) => {
  const pedido = evento.request;
  if (pedido.method !== 'GET') return;
  const url = new URL(pedido.url);
  if (url.origin !== self.location.origin || naoCachear(url)) return;

  // Páginas: rede primeiro; sem rede, última página guardada ou tela offline.
  if (pedido.mode === 'navigate') {
    evento.respondWith(
      fetch(pedido)
        .then((resposta) => {
          if (resposta.ok) {
            const copia = resposta.clone();
            caches.open(CACHE).then((cache) => cache.put('/', copia));
          }
          return resposta;
        })
        .catch(async () => (await caches.match('/')) || caches.match('/offline.html'))
    );
    return;
  }

  // Arquivos do app (JS/CSS/ícones/imagens): cache rápido, atualiza por trás.
  const estatico = url.pathname.startsWith('/_next/static/') ||
    /\.(?:css|js|svg|png|jpg|jpeg|webp|avif|woff2?)$/i.test(url.pathname);
  if (!estatico) return;
  evento.respondWith(
    caches.match(pedido).then((guardado) => {
      const rede = fetch(pedido).then((resposta) => {
        if (resposta.ok) {
          const copia = resposta.clone();
          caches.open(CACHE).then((cache) => cache.put(pedido, copia));
        }
        return resposta;
      }).catch(() => guardado);
      return guardado || rede;
    })
  );
});
