"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { GRUPOS, SECCIONES, type Seccion } from "@/lib/panel/secciones";
import { IconoPanel } from "./iconos";

export type SeccionMenu = Seccion & { disponible: "ok" | "sin-permiso" | "apagada" | "fuera-del-plan"; aviso?: number };

const enSeccion = (ruta: string, s: Seccion) => (s.href === "/panel" ? ruta === "/panel" : ruta.startsWith(s.href.split("?")[0]));
// También queda marcada si se está en una de sus partes (Contar stock marca Productos y stock).
const activaEn = (ruta: string, s: Seccion) => enSeccion(ruta, s) || SECCIONES.some((x) => x.dentroDe === s.id && enSeccion(ruta, x));

// La sección tocada se marca al instante, sin esperar a que llegue la página.
// Cuando la página cambia (por este menú o por otro, como la barra de abajo),
// se olvida y manda la página en la que se está.
function useTocada(ruta: string) {
  const [tocada, setTocada] = useState<{ id: string; desde: string } | null>(null);
  const [rutaVista, setRutaVista] = useState(ruta);
  if (rutaVista !== ruta) {
    setRutaVista(ruta);
    setTocada(null);
  }
  const activa = (s: Seccion) => (tocada && tocada.desde === ruta ? tocada.id === s.id : activaEn(ruta, s));
  return { activa, tocar: (id: string) => setTocada({ id, desde: ruta }) };
}

// Menú del panel: lateral en la compu, pestañas que se deslizan en el celular.
// Las secciones sin permiso no se muestran; las que no incluye el plan, con candado.
export function MenuPanel({ secciones, forma }: { secciones: SeccionMenu[]; forma: "lateral" | "pestanas" }) {
  const ruta = usePathname();
  const { activa, tocar } = useTocada(ruta);
  const visibles = secciones.filter((s) => !s.dentroDe && s.disponible !== "sin-permiso" && s.disponible !== "apagada");
  // Celular: la pestaña de la página en la que se está queda a la vista.
  const fila = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = fila.current?.querySelector<HTMLElement>("[aria-current=page]");
    const f = fila.current;
    if (el && f && (el.offsetLeft < f.scrollLeft || el.offsetLeft + el.offsetWidth > f.scrollLeft + f.clientWidth)) f.scrollTo({ left: el.offsetLeft - 16, behavior: "smooth" });
  }, [ruta]);

  if (forma === "pestanas") {
    return (
      <nav ref={fila} aria-label="Secciones del panel" className="sin-barra flex gap-1.5 overflow-x-auto px-4 pb-2.5">
        {visibles.map((s) => {
          const act = activa(s);
          return (
            <Link
              key={s.id}
              href={s.href}
              onClick={() => tocar(s.id)}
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
              const act = activa(s);
              return (
                <Link
                  key={s.id}
                  href={s.href}
                  onClick={() => tocar(s.id)}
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

// Celular: barra fija abajo con lo que más se usa en el día, a un toque.
// Si alguna no está en el plan o no tiene permiso, entra la siguiente.
const RAPIDAS = ["resumen", "mostrador", "tareas", "reponer", "caja", "reservas", "productos"];

export function BarraRapida({ secciones }: { secciones: SeccionMenu[] }) {
  const ruta = usePathname();
  const { activa, tocar } = useTocada(ruta);
  // Con el teclado abierto la barra se esconde, para no tapar lo que se escribe.
  const [escribiendo, setEscribiendo] = useState(false);
  useEffect(() => {
    const esCampo = (e: Event) => {
      const t = e.target as HTMLElement | null;
      return !!t && (t.tagName === "TEXTAREA" || t.tagName === "SELECT" || (t.tagName === "INPUT" && !["checkbox", "radio", "button", "submit", "file", "range", "color"].includes((t as HTMLInputElement).type)));
    };
    // Lo marca en la página para que otras barras fijas (la del mostrador) bajen también.
    const marcar = (si: boolean) => {
      setEscribiendo(si);
      if (si) document.documentElement.dataset.teclado = "";
      else delete document.documentElement.dataset.teclado;
    };
    const entra = (e: FocusEvent) => esCampo(e) && marcar(true);
    const sale = (e: FocusEvent) => esCampo(e) && marcar(false);
    document.addEventListener("focusin", entra);
    document.addEventListener("focusout", sale);
    return () => {
      document.removeEventListener("focusin", entra);
      document.removeEventListener("focusout", sale);
      delete document.documentElement.dataset.teclado;
    };
  }, []);
  const lista = RAPIDAS.map((id) => secciones.find((s) => s.id === id && s.disponible === "ok"))
    .filter((s): s is SeccionMenu => !!s)
    .slice(0, 5);
  if (lista.length < 2) return null;
  return (
    <nav
      aria-label="Accesos rápidos"
      className={`fixed inset-x-0 bottom-0 z-40 border-t border-marino/10 bg-white/95 pb-[env(safe-area-inset-bottom)] text-marino shadow-[0_-4px_16px_rgb(0_0_0/0.08)] backdrop-blur transition-transform lg:hidden print:hidden ${escribiendo ? "translate-y-[calc(100%+1rem)]" : ""}`}
    >
      <ul className="mx-auto flex h-16 max-w-lg">
        {lista.map((s) => {
          const act = activa(s);
          return (
            <li key={s.id} className="flex-1">
              <Link
                href={s.href}
                onClick={() => tocar(s.id)}
                aria-current={act ? "page" : undefined}
                className={`relative flex h-full flex-col items-center justify-center gap-0.5 text-[11px] transition active:bg-marino/5 ${act ? "font-bold text-[#c2410c]" : "text-marino/70"}`}
              >
                {act ? <span aria-hidden className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-[#c2410c]" /> : null}
                <span className="relative">
                  <IconoPanel nombre={s.icono} className="h-6 w-6" />
                  {s.aviso ? (
                    <span className="absolute -top-1.5 -right-2.5 grid h-4 min-w-4 place-items-center rounded-full bg-naranja px-1 text-[10px] font-bold text-white">{s.aviso}</span>
                  ) : null}
                </span>
                {s.id === "resumen" ? "Inicio" : s.id === "mostrador" ? "Vender" : (s.corto ?? s.nombre)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
