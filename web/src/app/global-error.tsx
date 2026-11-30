"use client";

import { useEffect } from "react";
import { reportarError } from "@/lib/reportar-error";

// Si falla hasta el armado general de la página (encabezado, menú): una
// pantalla mínima, con sus propios estilos porque acá no cargan los de siempre.
export default function ErrorGeneral({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => reportarError(error, "Pantalla de error general"), [error]);
  return (
    <html lang="es">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "#14213d", color: "#fff", fontFamily: "system-ui, sans-serif" }}>
        <title>Algo salió mal | VeciRed</title>
        <div style={{ maxWidth: 420, padding: 24, textAlign: "center" }}>
          <p style={{ fontSize: 40, margin: 0 }} aria-hidden>
            😕
          </p>
          <h1 style={{ fontSize: 22, margin: "8px 0" }}>Algo salió mal</h1>
          <p style={{ fontSize: 15, opacity: 0.85 }}>No pudimos cargar VeciRed. Ya nos llegó el aviso. Probá de nuevo en un momento.</p>
          <button
            type="button"
            onClick={() => retry()}
            style={{ marginTop: 20, background: "#d9480f", color: "#fff", border: 0, borderRadius: 12, padding: "12px 22px", fontSize: 15, fontWeight: 600 }}
          >
            Probar de nuevo
          </button>
        </div>
      </body>
    </html>
  );
}
