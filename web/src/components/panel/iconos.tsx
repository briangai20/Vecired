import type { Icono } from "@/lib/panel/secciones";

// Íconos simples de línea para el menú del panel (sin librerías).
const TRAZOS: Record<Icono | "candado" | "comprar" | "salir" | "web", string> = {
  inicio: "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  reservas: "M6 2h12v20l-6-4-6 4z",
  mostrador: "M4 4h16v12H4zM8 20h8M12 16v4M8 9h3M8 12h6",
  preguntas: "M4 4h16v12H8l-4 4zM9.5 8.5a2.5 2.5 0 1 1 3 2.4V12M12 14.5v.01",
  resenas: "M12 3l2.6 5.6 6 .7-4.5 4.1 1.3 6L12 16.4 6.6 19.4l1.3-6L3.4 9.3l6-.7z",
  caja: "M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10",
  historial: "M3 12a9 9 0 1 0 3-6.7M3 4v5h5M12 7v5l3 3",
  ofertas: "M3 12V4h8l10 10-8 8zM7.5 7.5v.01",
  camion: "M2 6h11v10H2zM13 10h4l4 4v2h-8zM6 19a1.5 1.5 0 1 0 0-.01M17 19a1.5 1.5 0 1 0 0-.01",
  grafico: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  ajustes: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3.1 14H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 10 3.1V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
  gente: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a6 6 0 0 1 12 0v1M16 3.1a4 4 0 0 1 0 7.8M22 21v-1a6 6 0 0 0-4-5.6",
  tilde: "M4 5h16v14H4zM8 12l3 3 5-6",
  fiado: "M3 6h18v12H3zM3 10h18M7 15h4",
  alerta: "M12 3l10 18H2zM12 10v5M12 18v.01",
  plata: "M2 7h20v10H2zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 12h.01M18 12h.01",
  calendario: "M4 5h16v16H4zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4",
  estrella: "M12 2l3 7h7l-5.5 4.5L18.5 21 12 16.8 5.5 21l2-7.5L2 9h7z",
  candado: "M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4",
  comprar: "M6 6h15l-1.5 8.5a2 2 0 0 1-2 1.5H9a2 2 0 0 1-2-1.6L5 3H2M9 21a1 1 0 1 0 0-.01M18 21a1 1 0 1 0 0-.01",
  salir: "M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 17l5-5-5-5M15 12H3",
  web: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18",
};

export function IconoPanel({ nombre, className = "h-[18px] w-[18px]" }: { nombre: keyof typeof TRAZOS; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={TRAZOS[nombre]} />
    </svg>
  );
}
