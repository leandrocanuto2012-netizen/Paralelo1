// Conferência do app instalável (PWA): node scripts/teste-pwa.cjs
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..');
let ok = 0; let falhas = 0;
function confere(condicao, nome) {
  if (condicao) { ok += 1; console.log('OK', nome); }
  else { falhas += 1; console.log('FALHOU', nome); }
}
const manifesto = JSON.parse(fs.readFileSync(path.join(raiz, 'public/manifest.webmanifest'), 'utf8'));
confere(manifesto.short_name === 'ParaLelo', 'nome curto ParaLelo');
confere(manifesto.display === 'standalone', 'abre como aplicativo (standalone)');
confere(manifesto.start_url.startsWith('/'), 'start_url dentro do site');
confere(manifesto.scope === '/', 'escopo na raiz');
confere(manifesto.theme_color === '#075e54', 'cor do tema verde ParaLelo');
for (const tamanho of ['192x192', '512x512']) {
  confere(manifesto.icons.some((i) => i.sizes === tamanho), `ícone ${tamanho}`);
}
confere(manifesto.icons.some((i) => i.purpose === 'maskable'), 'ícone maskable');
for (const icone of manifesto.icons) {
  confere(fs.existsSync(path.join(raiz, 'public', icone.src)), `arquivo do ícone ${icone.src}`);
}
const sw = fs.readFileSync(path.join(raiz, 'public/sw.js'), 'utf8');
confere(sw.includes("addEventListener('install'"), 'service worker instala');
confere(sw.includes("addEventListener('fetch'"), 'service worker responde offline');
confere(sw.includes('/offline.html'), 'tela offline ligada');
confere(sw.includes("startsWith('/api/')"), 'API fora do cache');
const layout = fs.readFileSync(path.join(raiz, 'app/layout.tsx'), 'utf8');
confere(layout.includes("manifest: '/manifest.webmanifest'"), 'layout liga o manifesto');
confere(layout.includes('<InstalarApp />'), 'layout mostra o convite de instalação');
const componente = fs.readFileSync(path.join(raiz, 'components/InstalarApp.tsx'), 'utf8');
confere(componente.includes('beforeinstallprompt'), 'convite oficial do navegador');
confere(componente.includes('Adicionar à Tela de Início'), 'caminho do iPhone explicado');
confere(componente.includes("serviceWorker.register('/sw.js'"), 'registra o service worker');
console.log(`\nPWA: ${ok} OK, ${falhas} falhas.`);
process.exit(falhas ? 1 : 0);
