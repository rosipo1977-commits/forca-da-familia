// Service worker simples: guarda a "casca" do app para abrir rápido e
// permitir a instalação. As chamadas /api/ nunca são guardadas em cache —
// a sala precisa estar sempre atualizada.
const CACHE = 'forca-v1';
const ARQUIVOS = ['.', 'index.html', 'manifest.webmanifest', 'icons/icone-192.png', 'icons/icone-512.png'];

self.addEventListener('install', evento => {
  evento.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', evento => {
  evento.waitUntil(
    caches.keys()
      .then(chaves => Promise.all(chaves.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', evento => {
  const url = new URL(evento.request.url);
  if (url.pathname.startsWith('/api/')) return; // sempre rede
  evento.respondWith(
    fetch(evento.request)
      .then(resposta => {
        const copia = resposta.clone();
        caches.open(CACHE).then(c => c.put(evento.request, copia));
        return resposta;
      })
      .catch(() => caches.match(evento.request))
  );
});
