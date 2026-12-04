// Service worker de VeciRed: recibe los avisos aunque la página esté
// cerrada y los muestra como notificación del celular o la compu.
// Al tocar la notificación, abre (o trae al frente) la página del aviso.
// Además guarda una copia del mostrador para vender sin internet (más abajo).

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      // Se borran las copias de versiones anteriores de este archivo.
      for (const c of await caches.keys()) if (c.startsWith("vecired-sin-conexion-") && c !== CACHE) await caches.delete(c);
      await self.clients.claim();
    })(),
  ),
);

// ---------------------------------------------------------------------
// Vender sin internet: se guarda una copia del mostrador y de los archivos
// que usa, para poder abrirlo aunque se corte la conexión (las ventas quedan
// en el equipo y se mandan al volver; ver components/gestion/pendientes.tsx).
// Siempre se prueba primero la red: la copia se usa solo si no hay conexión.
// ---------------------------------------------------------------------
const CACHE = "vecired-sin-conexion-v1";
const PAGINAS = ["/panel/mostrador"];
const MAXIMO = 400; // archivos guardados como mucho (se van borrando los más viejos)

async function guardarCopia(clave, respuesta) {
  const c = await caches.open(CACHE);
  await c.put(clave, respuesta);
  const claves = await c.keys();
  for (const k of claves.slice(0, Math.max(0, claves.length - MAXIMO))) await c.delete(k);
}

self.addEventListener("fetch", (e) => {
  const pedido = e.request;
  if (pedido.method !== "GET") return;
  const url = new URL(pedido.url);
  if (url.origin !== self.location.origin) return;
  const esPagina = pedido.mode === "navigate" && PAGINAS.includes(url.pathname);
  const esArchivo = url.pathname.startsWith("/_next/static/");
  if (!esPagina && !esArchivo) return;
  const clave = esPagina ? url.pathname : pedido;
  e.respondWith(
    fetch(pedido)
      .then((r) => {
        // Solo si la respuesta es buena (no un error ni la página de ingresar).
        if (r.ok && !r.redirected && r.type === "basic") e.waitUntil(guardarCopia(clave, r.clone()));
        return r;
      })
      .catch(async () => (await caches.match(clave, { cacheName: CACHE })) || Response.error()),
  );
});

self.addEventListener("push", (e) => {
  let datos = {};
  try {
    datos = e.data ? e.data.json() : {};
  } catch {
    datos = { titulo: e.data ? e.data.text() : "" };
  }
  const titulo = datos.titulo || "VeciRed";
  e.waitUntil(
    self.registration.showNotification(titulo, {
      body: datos.cuerpo || "",
      icon: "/icono-192",
      badge: "/icono-192",
      tag: datos.id ? `aviso-${datos.id}` : undefined,
      lang: "es-AR",
      data: { enlace: datos.enlace || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const destino = new URL(e.notification.data?.enlace || "/", self.location.origin).href;
  e.waitUntil(
    (async () => {
      const ventanas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const v of ventanas) {
        if (new URL(v.url).origin === self.location.origin) {
          await v.focus();
          return v.navigate(destino);
        }
      }
      return self.clients.openWindow(destino);
    })(),
  );
});
