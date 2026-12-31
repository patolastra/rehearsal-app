// Abrir sin señal. Al publicar un cambio se sube VERSION; si no, los aparatos siguen con la anterior.
const VERSION = 'rehearsal-7d3466d44a';
const LETRA = 'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&display=swap';
const APP = ['./', 'estilo.css', 'manifest.webmanifest', 'iconos/192.png', 'iconos/512.png', 'js/cajon.js', 'js/datos.js', 'js/grabar.js', 'js/onda.js', 'js/sonido.js', 'js/detalle.js', 'js/util.js', 'js/anotador.js', 'js/prueba-audio.js'];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    // Con la versión en la dirección, el servidor no puede entregar una copia antigua de un archivo.
    await Promise.all(APP.map(async u => {
      const r = await fetch(`${u}?v=${VERSION}`, { cache: 'reload' });
      if (!r.ok) throw new Error(`${u} ${r.status}`);
      await c.put(u, r);
    }));
    try { // Si la letra no baja, la app funciona igual con la del aparato.
      const hoja = await fetch(LETRA), css = await hoja.clone().text();
      await c.put(LETRA, hoja);
      const latinas = [...css.matchAll(/\/\* latin \*\/[^}]*url\(([^)]+)\)/g)].map(m => m[1]);
      await c.addAll([...new Set(latinas)]);
    } catch (_) {}
  })());
});
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const n of await caches.keys()) if (n.startsWith('rehearsal-') && n !== VERSION) await caches.delete(n);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith((async () => {
    const c = await caches.open(VERSION);
    const guardado = await c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreVary: true });
    return guardado || fetch(e.request);
  })());
});
