"use client";

import Script from "next/script";
import { useEffect, useState } from "react";

const CLAVE_TURNSTILE = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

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
          <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="afterInteractive" />
          <div className="cf-turnstile" data-sitekey={CLAVE_TURNSTILE} data-language="es" data-theme="light" />
        </>
      ) : null}
    </>
  );
}
