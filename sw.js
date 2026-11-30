// Guarda o app no celular para abrir mesmo sem internet.
// Sempre tenta a versão nova primeiro; sem internet, usa a cópia guardada.
const CACHE = 'controle-gastos-v23';
const ARQUIVOS = ['./', 'index.html', 'styles.css', 'icones.js', 'app.js', 'manifest.webmanifest', 'icons/carteira-192.png', 'icons/carteira-512.png', 'icons/carteira-maskable-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS)));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    // no-cache: sempre pergunta ao servidor se o arquivo mudou (evita misturar versão nova e antiga)
    fetch(e.request, { cache: 'no-cache' })
      .then(r => {
        const copia = r.clone();
        caches.open(CACHE).then(c => c.put(e.request, copia));
        return r;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html')))
  );
});
