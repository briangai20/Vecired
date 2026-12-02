"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { GRUPOS, type Seccion } from "@/lib/panel/secciones";
import { IconoPanel } from "./iconos";

export type SeccionMenu = Seccion & { disponible: "ok" | "sin-permiso" | "fuera-del-plan"; aviso?: number };

const activaEn = (ruta: string, s: Seccion) => (s.href === "/panel" ? ruta === "/panel" : ruta.startsWith(s.href.split("?")[0]));

// Menú del panel: lateral en la compu, pestañas que se deslizan en el celular.
// Las secciones sin permiso no se muestran; las que no incluye el plan, con candado.
export function MenuPanel({ secciones, forma }: { secciones: SeccionMenu[]; forma: "lateral" | "pestanas" }) {
  const ruta = usePathname();
  // La sección tocada se marca al instante, sin esperar a que llegue la página.
  const [tocada, setTocada] = useState<{ id: string; desde: string } | null>(null);
  const activa = (_: string, s: Seccion) => (tocada && tocada.desde === ruta ? tocada.id === s.id : activaEn(ruta, s));
  const visibles = secciones.filter((s) => s.disponible !== "sin-permiso");

  if (forma === "pestanas") {
    return (
      <nav aria-label="Secciones del panel" className="sin-barra flex gap-1.5 overflow-x-auto px-4 pb-2.5">
        {visibles.map((s) => {
          const act = activa(ruta, s);
          return (
            <Link
              key={s.id}
              href={s.href}
              onClick={() => setTocada({ id: s.id, desde: ruta })}
              aria-current={act ? "page" : undefined}
              className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] whitespace-nowrap transition ${
                act ? "border-crema bg-crema font-semibold text-marino" : "border-white/20 text-white/80 active:bg-white/10"
              }`}
            >
              {s.disponible === "fuera-del-plan" ? <IconoPanel nombre="candado" className="h-3 w-3" /> : null}
              {s.corto ?? s.nombre}
              {s.estado === "actual" ? <span aria-hidden className="opacity-50">↗</span> : null}
              {s.aviso ? <span className="grid h-4 min-w-4 place-items-center rounded-full bg-naranja px-1 text-[10px] font-bold text-white">{s.aviso}</span> : null}
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <nav aria-label="Secciones del panel" className="flex flex-col gap-0.5">
      {GRUPOS.map((g) => {
        const delGrupo = visibles.filter((s) => s.grupo === g);
        if (!delGrupo.length) return null;
        return (
          <div key={g} className="flex flex-col gap-0.5">
            <p className="px-2.5 pt-3 pb-1 text-[11px] tracking-[0.1em] text-white/50 uppercase">{g}</p>
            {delGrupo.map((s) => {
              const act = activa(ruta, s);
              return (
                <Link
                  key={s.id}
                  href={s.href}
                  onClick={() => setTocada({ id: s.id, desde: ruta })}
                  aria-current={act ? "page" : undefined}
                  className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[14.5px] transition ${
                    act ? "bg-marino-claro text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.16)]" : "text-white/75 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <IconoPanel nombre={s.icono} />
                  <span className="min-w-0 flex-1 truncate">{s.nombre}</span>
                  {s.estado === "actual" ? (
                    <span aria-label="se abre en el panel de siempre" title="Se abre en el panel de siempre" className="text-xs text-white/45">
                      ↗
                    </span>
                  ) : null}
                  {s.aviso ? <span className="grid h-5 min-w-5 place-items-center rounded-full bg-naranja px-1.5 text-[11px] font-bold text-white">{s.aviso}</span> : null}
                  {s.disponible === "fuera-del-plan" ? <IconoPanel nombre="candado" className="h-3.5 w-3.5 opacity-60" /> : null}
                  {s.estado === "pronto" ? <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] text-white/70">Pronto</span> : null}
                </Link>
              );
            })}
          </div>
        );
      })}
    </nav>
  );
}
