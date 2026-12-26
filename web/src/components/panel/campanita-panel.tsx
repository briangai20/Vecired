"use client";

import { useSyncExternalStore } from "react";
import { Campanita } from "@/components/campanita";

const COMPU = "(min-width: 64rem)"; // lo mismo que "lg:" en el marco del panel

const mirar = (alCambiar: () => void) => {
  const m = window.matchMedia(COMPU);
  m.addEventListener("change", alCambiar);
  return () => m.removeEventListener("change", alCambiar);
};

// La campanita del panel. El marco tiene dos lugares (el menú de la compu y el
// encabezado del celular) y se arma solo en el que se está viendo: con dos a la
// vez, cada aviso sonaría y aparecería dos veces.
export function CampanitaPanel({ yo, lugar }: { yo: string; lugar: "compu" | "celular" }) {
  const esCompu = useSyncExternalStore<boolean | null>(
    mirar,
    () => window.matchMedia(COMPU).matches,
    () => null,
  );
  // Mientras carga se guarda el lugar, para que no se corra lo de al lado.
  if (esCompu !== (lugar === "compu")) return <span aria-hidden className="block h-10 w-10 shrink-0" />;
  return <Campanita yo={yo} lugar={lugar === "compu" ? "menu" : "panel"} />;
}
