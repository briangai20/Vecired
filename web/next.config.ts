import type { NextConfig } from "next";

// Sin estas variables la app compila pero se cae al abrir cualquier página.
// Mejor que falle el build: así Vercel no publica una versión rota.
const faltan = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"].filter((k) => !process.env[k]);
if (faltan.length) {
  throw new Error(
    `Faltan variables de entorno: ${faltan.join(", ")}. ` +
      "Cargalas en Vercel (Settings > Environment Variables) para Production, Preview y Development, o en web/.env.local.",
  );
}

// Protecciones del navegador para todas las páginas:
// - no se puede meter VeciRed escondido dentro de otra página (engaños de clics);
// - el navegador no interpreta archivos como algo que no son;
// - no se pasan datos de la dirección a otros sitios;
// - la página solo carga cosas de VeciRed y de los servicios que usa (Supabase,
//   el mapa, la búsqueda de direcciones y el captcha de Cloudflare);
// - wasm-unsafe-eval deja correr WebAssembly (el lector de códigos de barras
//   en iPhone), sin habilitar el eval común.
const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const enDesarrollo = process.env.NODE_ENV !== "production";
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://challenges.cloudflare.com${enDesarrollo ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${supabase} https://images.unsplash.com`,
  "font-src 'self' data:",
  `connect-src 'self' ${supabase} ${supabase.replace("https://", "wss://")} https://tiles.openfreemap.org https://photon.komoot.io https://apis.datos.gob.ar https://challenges.cloudflare.com${enDesarrollo ? " ws://localhost:*" : ""}`,
  "worker-src 'self' blob:",
  "frame-src https://challenges.cloudflare.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  ...(enDesarrollo ? [] : ["upgrade-insecure-requests"]),
].join("; ");
// Solo la página de pagar una reserva carga el formulario de Mercado Pago.
const MP = "https://*.mercadopago.com https://*.mercadolibre.com https://*.mercadolivre.com https://*.mlstatic.com";
const CSP_PAGAR = CSP.replace("script-src ", `script-src ${MP} `).replace("connect-src ", `connect-src ${MP} `).replace("frame-src ", `frame-src ${MP} `).replace("img-src ", `img-src ${MP} `);
const SEGURIDAD = [
  { key: "Content-Security-Policy", value: CSP },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Ubicación, cámara (para leer códigos de barras), micrófono (para buscar hablando) y USB o puerto serie (impresora de
  // tickets) solo para VeciRed; nada de pagos.
  { key: "Permissions-Policy", value: "camera=(self), geolocation=(self), microphone=(self), payment=(), usb=(self), serial=(self), browsing-topics=()" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    // Fotos de productos guardadas en Supabase Storage
    remotePatterns: [
      {
        protocol: "https",
        hostname: "yhiampnffbxbwwhhpmzl.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
      // Solo para las fotos de los datos de prueba (supabase/03_datos_prueba.sql)
      { protocol: "https", hostname: "images.unsplash.com" },
    ],
  },
  // El service worker de los avisos (public/sw.js) no se guarda en caché,
  // así cada arreglo llega enseguida a los celulares.
  async headers() {
    return [
      { source: "/:path*", headers: SEGURIDAD },
      { source: "/reservas/pagar/:id", headers: [{ key: "Content-Security-Policy", value: CSP_PAGAR }] },
      // El lector de códigos va en una carpeta con su versión: no cambia nunca.
      { source: "/lector/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
