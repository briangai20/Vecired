"use client";

import { useEffect, useRef, useState } from "react";

// Lector de códigos de barras con la cámara del celular (o de la compu).
// Usa el lector que trae el navegador (BarcodeDetector: Chrome en Android y en
// Mac, entre otros). Donde no hay (iPhone, Windows), carga la librería
// barcode-detector, que lee con WebAssembly; su archivo .wasm lo servimos
// nosotros (scripts/copiar-lector.mjs), no un CDN de afuera.
// Queda abierto para leer varios seguidos: cada código que lee se lo pasa a
// onCodigo, que devuelve el nombre del producto que sumó o null si no hay
// ninguno con ese código.

type Detectado = { rawValue: string };
type Detector = { detect: (v: HTMLVideoElement) => Promise<Detectado[]> };
type ClaseDetector = { new (o?: { formats?: string[] }): Detector; getSupportedFormats?: () => Promise<string[]> };

const FORMATOS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "code_93", "itf", "codabar", "qr_code"];
const ESPERA_MISMO = 2000; // ms antes de volver a aceptar el mismo código

// El del navegador si lee algo; si no, la librería (se baja recién acá).
async function claseDetector(): Promise<ClaseDetector> {
  const nativo = (window as unknown as { BarcodeDetector?: ClaseDetector }).BarcodeDetector;
  if (nativo) {
    try {
      const formatos = await nativo.getSupportedFormats?.();
      if (!formatos || formatos.length) return nativo;
    } catch {}
  }
  const m = await import("barcode-detector/ponyfill");
  await m.prepareZXingModule({
    overrides: { locateFile: (archivo: string, prefijo: string) => (archivo.endsWith(".wasm") ? `/lector/${m.ZXING_WASM_VERSION}/${archivo}` : prefijo + archivo) },
    fireImmediately: true,
  });
  return m.BarcodeDetector as unknown as ClaseDetector;
}

type Estado = { tipo: "iniciando" } | { tipo: "leyendo" } | { tipo: "error"; texto: string };
type Lectura = { codigo: string; nombre: string | null; error?: string; n: number };
// El nombre de lo que se sumó, null si nadie tiene ese código, o por qué no se pudo sumar.
export type RespuestaLector = string | null | { error: string };

// textoSiempre: muestra "Cámara" también en el celular (si el botón tiene lugar).
// unaVez: se cierra solo después de leer el primer código (para llenar un campo).
export function BotonLector({
  onCodigo,
  className = "",
  textoSiempre = false,
  unaVez = false,
  etiqueta = "Leer código de barras con la cámara",
}: {
  onCodigo: (codigo: string) => RespuestaLector;
  className?: string;
  textoSiempre?: boolean;
  unaVez?: boolean;
  etiqueta?: string;
}) {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setAbierto(true)} aria-label={etiqueta} title="Leer con la cámara" className={className}>
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2" />
          <path d="M8 8v8M11 8v8M14 8v8M17 8v8" />
        </svg>
        <span className={textoSiempre ? "" : "sr-only sm:not-sr-only"}>Cámara</span>
      </button>
      {abierto ? <Lector onCodigo={onCodigo} cerrar={() => setAbierto(false)} unaVez={unaVez} /> : null}
    </>
  );
}

function Lector({ onCodigo, cerrar, unaVez }: { onCodigo: (codigo: string) => RespuestaLector; cerrar: () => void; unaVez: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [estado, setEstado] = useState<Estado>({ tipo: "iniciando" });
  const [lecturas, setLecturas] = useState<Lectura[]>([]);
  // El último onCodigo (cambia en cada render del mostrador).
  const avisar = useRef(onCodigo);
  const cerrarYa = useRef(cerrar);
  useEffect(() => {
    avisar.current = onCodigo;
    cerrarYa.current = cerrar;
  }, [onCodigo, cerrar]);

  useEffect(() => {
    let flujo: MediaStream | null = null;
    let temporizador: ReturnType<typeof setTimeout> | undefined;
    let vivo = true;
    const ultimo = { codigo: "", hora: 0 };
    let n = 0;

    async function empezar() {
      if (!navigator.mediaDevices?.getUserMedia) return setEstado({ tipo: "error", texto: "No encontramos una cámara en este dispositivo." });
      // El lector se prepara mientras se abre la cámara.
      const cargando = claseDetector().catch(() => null);
      try {
        flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      } catch (e) {
        const nombre = (e as { name?: string }).name;
        return setEstado({
          tipo: "error",
          texto:
            nombre === "NotAllowedError"
              ? "No diste permiso para usar la cámara. Habilitalo en el candado de la barra de direcciones y probá de nuevo."
              : "No pudimos abrir la cámara. Fijate que no la esté usando otra aplicación.",
        });
      }
      if (!vivo || !video.current) return flujo.getTracks().forEach((t) => t.stop());
      video.current.srcObject = flujo;
      await video.current.play().catch(() => {});
      const Clase = await cargando;
      if (!vivo) return;
      if (!Clase) return setEstado({ tipo: "error", texto: "No pudimos preparar el lector de códigos. Revisá la conexión a internet y probá de nuevo." });
      let formatos = FORMATOS;
      try {
        const soportados = (await Clase.getSupportedFormats?.()) ?? FORMATOS;
        formatos = FORMATOS.filter((f) => soportados.includes(f));
      } catch {}
      const detector = new Clase(formatos.length ? { formats: formatos } : undefined);
      if (!vivo) return;
      setEstado({ tipo: "leyendo" });

      const mirar = async () => {
        if (!vivo || !video.current) return;
        try {
          if (video.current.readyState >= 2) {
            const [d] = await detector.detect(video.current);
            const codigo = d?.rawValue?.trim();
            const ahora = Date.now();
            if (codigo && (codigo !== ultimo.codigo || ahora - ultimo.hora > ESPERA_MISMO)) {
              ultimo.codigo = codigo;
              ultimo.hora = ahora;
              const r = avisar.current(codigo);
              const nombre = typeof r === "string" ? r : null;
              const error = r && typeof r === "object" ? r.error : undefined;
              if (unaVez) {
                navigator.vibrate?.(60);
                vivo = false;
                return cerrarYa.current();
              }
              navigator.vibrate?.(nombre ? 60 : [60, 60, 60]);
              n += 1;
              setLecturas((ls) => [{ codigo, nombre, error, n }, ...ls].slice(0, 5));
            } else if (codigo) {
              ultimo.hora = ahora;
            }
          }
        } catch {}
        temporizador = setTimeout(mirar, 180);
      };
      mirar();
    }
    empezar();

    return () => {
      vivo = false;
      clearTimeout(temporizador);
      flujo?.getTracks().forEach((t) => t.stop());
    };
  }, [unaVez]);

  // Escape cierra.
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && cerrar();
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [cerrar]);

  const ultima = lecturas[0];

  return (
    <div role="dialog" aria-modal="true" aria-label="Leer código de barras" className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4">
      <div className="w-full max-w-md overflow-hidden rounded-t-2xl bg-white text-marino shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between gap-2 px-4 py-3">
          <p className="text-base font-bold">Leer código de barras</p>
          <button type="button" onClick={cerrar} className="rounded-lg bg-marino px-3 py-1.5 text-sm font-semibold text-white">
            Listo
          </button>
        </div>
        <div className="relative aspect-[4/3] bg-black">
          <video ref={video} muted playsInline className="h-full w-full object-cover" />
          {estado.tipo === "leyendo" ? (
            <div className="pointer-events-none absolute inset-x-8 top-1/2 h-24 -translate-y-1/2 rounded-xl border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.25)]">
              <div className="absolute inset-x-2 top-1/2 h-0.5 -translate-y-1/2 bg-[#ef4444]/80" />
            </div>
          ) : null}
          {estado.tipo === "iniciando" ? <p className="absolute inset-0 grid place-items-center text-sm text-white/80">Preparando la cámara y el lector…</p> : null}
          {estado.tipo === "error" ? <p className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-white">{estado.texto}</p> : null}
        </div>
        <div className="min-h-24 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]" aria-live="polite">
          {ultima ? (
            <>
              <p key={ultima.n} className={`rounded-xl px-3 py-2 text-sm font-semibold ${ultima.nombre ? "bg-[#15803d]/10 text-[#15803d]" : "bg-[#b42318]/10 text-[#b42318]"}`}>
                {ultima.nombre ? `✓ Sumaste ${ultima.nombre}` : ultima.error ? ultima.error : `El código ${ultima.codigo} no está cargado. Tocá “Listo” para cargarlo.`}
              </p>
              {lecturas.length > 1 ? (
                <ul className="mt-2 space-y-0.5 text-xs text-marino/60">
                  {lecturas.slice(1).map((l) => (
                    <li key={l.n}>{l.nombre ? `✓ ${l.nombre}` : `✗ ${l.codigo} (${l.error ? "no se sumó" : "no está"})`}</li>
                  ))}
                </ul>
              ) : null}
            </>
          ) : estado.tipo === "error" ? null : (
            <p className="text-sm text-marino/65">{unaVez ? "Apuntá al código de barras." : "Apuntá al código de barras. Podés leer varios seguidos; cuando termines, tocá “Listo”."}</p>
          )}
        </div>
      </div>
    </div>
  );
}
