"use client";

import { useEffect, useRef, useState } from "react";

const CLAVE_TURNSTILE = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
const SCRIPT_TURNSTILE = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

type Turnstile = {
  render: (caja: HTMLElement, opciones: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

// El script de Cloudflare se carga a mano y una sola vez (con <Script> de Next
// no llegaba a cargar cuando se entraba directo a "Crear cuenta").
let cargando: Promise<Turnstile> | null = null;
function cargarTurnstile(): Promise<Turnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  cargando ??= new Promise<Turnstile>((listo, fallo) => {
    const s = document.createElement("script");
    s.src = SCRIPT_TURNSTILE;
    s.async = true;
    s.onload = () => (window.turnstile ? listo(window.turnstile) : fallo(new Error("sin turnstile")));
    s.onerror = () => {
      cargando = null; // para poder probar de nuevo
      s.remove();
      fallo(new Error("no cargó"));
    };
    document.head.appendChild(s);
  });
  return cargando;
}

// Va dentro de un formulario para frenar cuentas falsas hechas por programas:
// - un campo escondido que una persona nunca completa (los robots sí);
// - cuándo se abrió el formulario (un robot lo manda en menos de 3 segundos);
// - si está configurado, el control de Cloudflare Turnstile (casi siempre
//   invisible: solo a veces pide tocar una casilla).
export function Antibots() {
  const [abierto, setAbierto] = useState("");
  useEffect(() => {
    // Se marca al cargar en el navegador (no al armar la página en el servidor).
    const t = setTimeout(() => setAbierto(String(Date.now())), 0);
    return () => clearTimeout(t);
  }, []);

  // Turnstile se dibuja a mano: el formulario de "Crear cuenta" puede aparecer
  // recién al elegir la pestaña, cuando la página ya había cargado.
  const caja = useRef<HTMLDivElement>(null);
  const [sinVerificacion, setSinVerificacion] = useState(false);
  useEffect(() => {
    if (!CLAVE_TURNSTILE) return;
    let vivo = true;
    let quitar = () => {};
    cargarTurnstile()
      .then((t) => {
        const el = caja.current;
        if (!vivo || !el) return;
        const id = t.render(el, { sitekey: CLAVE_TURNSTILE, language: "es", theme: "light" });
        // Cada verificación sirve una sola vez: al mandar el formulario se pide
        // otra, por si vuelve con un error y hay que mandarlo de nuevo.
        const form = el.closest("form");
        const alMandar = () => setTimeout(() => t.reset(id), 0);
        form?.addEventListener("submit", alMandar);
        quitar = () => {
          form?.removeEventListener("submit", alMandar);
          t.remove(id);
        };
      })
      .catch(() => vivo && setSinVerificacion(true));
    return () => {
      vivo = false;
      quitar();
    };
  }, []);

  return (
    <>
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>
          No completar
          <input type="text" name="sitio_web" tabIndex={-1} autoComplete="off" defaultValue="" />
        </label>
      </div>
      <input type="hidden" name="abierto_en" value={abierto} />
      {CLAVE_TURNSTILE ? (
        <>
          <div ref={caja} className="min-h-[65px]" />
          {sinVerificacion ? (
            <p role="alert" className="text-xs">
              No se pudo cargar la verificación de seguridad. Si tenés un bloqueador de anuncios, pausalo para esta página y recargala.
            </p>
          ) : null}
        </>
      ) : null}
    </>
  );
}
