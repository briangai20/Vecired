"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";

const CLAVE_TURNSTILE = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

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
  // Turnstile se dibuja a mano: el formulario de "Crear cuenta" aparece recién
  // al elegir la pestaña, cuando el script de Cloudflare ya había cargado.
  const caja = useRef<HTMLDivElement>(null);
  const [cargado, setCargado] = useState(false);
  useEffect(() => {
    const t = window.turnstile;
    if (!CLAVE_TURNSTILE || !cargado || !caja.current || !t) return;
    const id = t.render(caja.current, { sitekey: CLAVE_TURNSTILE, language: "es", theme: "light" });
    // Cada verificación sirve una sola vez: al mandar el formulario se pide
    // otra, por si vuelve con un error y hay que mandarlo de nuevo.
    const form = caja.current.closest("form");
    const alMandar = () => setTimeout(() => t.reset(id), 0);
    form?.addEventListener("submit", alMandar);
    return () => {
      form?.removeEventListener("submit", alMandar);
      t.remove(id);
    };
  }, [cargado]);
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
          <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="afterInteractive" onReady={() => setCargado(true)} />
          <div ref={caja} className="min-h-[65px]" />
        </>
      ) : null}
    </>
  );
}
