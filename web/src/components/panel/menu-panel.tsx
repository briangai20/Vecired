"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ConVoz } from "@/components/con-voz";
import { buscarSecciones } from "@/lib/panel/buscar-secciones";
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

// Las que van en el menú: las sin permiso o apagadas no se muestran; las que no
// incluye el plan, con candado.
const enMenu = (secciones: SeccionMenu[]) => secciones.filter((s) => !s.dentroDe && s.disponible !== "sin-permiso" && s.disponible !== "apagada");

// Buscador de secciones, arriba del menú: mientras se busca, los resultados
// reemplazan a la lista (children).
function BuscadorSecciones({ secciones, alIr, alEntrar, children }: { secciones: SeccionMenu[]; alIr: (id: string) => void; alEntrar?: () => void; children: ReactNode }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const { lista, aprox } = buscarSecciones(secciones, q);
  const ir = (id: string) => {
    setQ("");
    alIr(id);
  };
  return (
    <>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          // Con Enter va al primero, salvo que sea solo "parecido" a lo escrito.
          const p = lista[0];
          if (!p || (aprox && lista.length > 1)) return;
          (document.activeElement as HTMLElement | null)?.blur();
          ir(p.seccion.id);
          router.push(p.href);
        }}
      >
        <ConVoz>
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              alEntrar?.();
            }}
            onFocus={alEntrar}
            onKeyDown={(e) => e.key === "Escape" && setQ("")}
            placeholder="Buscar sección…"
            aria-label="Buscar una sección del panel"
            autoComplete="off"
            className="campo w-full py-2 pr-11 text-base lg:text-sm"
          />
        </ConVoz>
      </form>
      {q.trim() ? (
        lista.length ? (
          <ul className="mt-1.5 flex flex-col gap-0.5" aria-label="Secciones encontradas">
            {lista.map((s) => (
              <li key={s.clave}>
                <Link href={s.href} onClick={() => ir(s.seccion.id)} className="flex min-h-11 items-center gap-2.5 rounded-xl px-2.5 py-2 text-[14.5px] text-white/85 transition hover:bg-white/10 hover:text-white active:bg-naranja/70">
                  <IconoPanel nombre={s.seccion.icono} />
                  <span className="min-w-0 flex-1 leading-tight">
                    {s.nombre}
                    {s.dentroDe ? <span className="block text-xs text-white/60">en {s.dentroDe}</span> : null}
                  </span>
                  {s.seccion.disponible === "fuera-del-plan" ? <IconoPanel nombre="candado" className="h-3.5 w-3.5 shrink-0 opacity-60" /> : null}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div role="status" className="px-2.5 py-3 text-sm text-white/70">
            <p>No hay ninguna sección con “{q.trim()}”.</p>
            <Link href={`/panel/ayuda?q=${encodeURIComponent(q.trim())}`} onClick={() => ir("ayuda")} className="mt-1 inline-block py-2 font-semibold text-white underline">
              Buscarlo en Ayuda
            </Link>
          </div>
        )
      ) : (
        children
      )}
    </>
  );
}

// Menú del panel en la compu, al costado (en el celular, ver BarraRapida).
export function MenuPanel({ secciones }: { secciones: SeccionMenu[] }) {
  const ruta = usePathname();
  const { activa, tocar } = useTocada(ruta);
  const visibles = enMenu(secciones);

  return (
    <nav aria-label="Secciones del panel" className="flex flex-col gap-0.5">
      <BuscadorSecciones secciones={secciones} alIr={tocar}>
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
      </BuscadorSecciones>
    </nav>
  );
}

const itemBarra =
  "relative flex h-full w-full flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium text-white/80 transition active:bg-naranja/70 aria-[current=page]:text-naranja-vivo";
const Globito = ({ n }: { n: number }) => (
  <span className="absolute -top-1.5 -right-2.5 grid h-4 min-w-4 place-items-center rounded-full bg-naranja px-1 text-[10px] font-bold text-white">{n > 99 ? "99+" : n}</span>
);

// Celular: barra fija abajo como la de la portada, con lo que más se usa en el
// día y "Más", que abre todas las secciones. Si alguna no está en el plan o no
// tiene permiso, entra la siguiente.
const RAPIDAS = ["resumen", "mostrador", "tareas", "reponer", "caja", "reservas", "productos"];

// "children": lo que va al final de "Más" (ver mi página, salir).
export function BarraRapida({ secciones, children }: { secciones: SeccionMenu[]; children?: ReactNode }) {
  const ruta = usePathname();
  const { activa, tocar } = useTocada(ruta);
  const [mas, setMas] = useState(false);
  // Al buscar, "Más" pasa arriba: abajo lo taparía el teclado del celular.
  const [buscando, setBuscando] = useState(false);
  if (buscando && !mas) setBuscando(false);
  const [rutaVista, setRutaVista] = useState(ruta);
  if (rutaVista !== ruta) {
    setRutaVista(ruta);
    setMas(false);
  }
  const caja = useRef<HTMLDivElement>(null);
  // Tocar afuera cierra "Más".
  useEffect(() => {
    if (!mas) return;
    const fuera = (e: PointerEvent) => !caja.current?.contains(e.target as Node) && setMas(false);
    document.addEventListener("pointerdown", fuera);
    return () => document.removeEventListener("pointerdown", fuera);
  }, [mas]);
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
    .slice(0, 4);
  const visibles = enMenu(secciones);
  // Lo pendiente de las secciones que no están en la barra.
  const avisosMas = visibles.filter((s) => !lista.includes(s)).reduce((t, s) => t + (s.aviso ?? 0), 0);
  return (
    <div ref={caja} className="lg:hidden print:hidden">
      {mas ? (
        <nav
          id="mas-panel"
          aria-label="Todas las secciones"
          className={`fixed inset-x-2 ${buscando ? "top-[calc(env(safe-area-inset-top)+min(env(safe-area-inset-top),2.25rem)+4rem)]" : "bottom-[calc(4.5rem+env(safe-area-inset-bottom))]"} z-50 max-h-[calc(100dvh-10rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] overflow-y-auto overscroll-contain rounded-2xl border border-white/20 bg-marino p-2 text-white shadow-2xl shadow-black/50 sm:left-auto sm:w-[28rem]`}
        >
          <BuscadorSecciones
            secciones={secciones}
            alEntrar={() => setBuscando(true)}
            alIr={(id) => {
              tocar(id);
              setMas(false);
            }}
          >
          {GRUPOS.map((g) => {
            const delGrupo = visibles.filter((s) => s.grupo === g);
            if (!delGrupo.length) return null;
            return (
              <div key={g}>
                <p className="px-2.5 pt-2.5 pb-1 text-[11px] tracking-[0.1em] text-white/60 uppercase">{g}</p>
                <div className="grid grid-cols-2 gap-1">
                  {delGrupo.map((s) => (
                    <Link
                      key={s.id}
                      href={s.href}
                      onClick={() => {
                        tocar(s.id);
                        setMas(false);
                      }}
                      aria-current={activa(s) ? "page" : undefined}
                      className="flex min-h-11 items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-medium transition active:bg-naranja/70 aria-[current=page]:text-naranja-vivo"
                    >
                      <IconoPanel nombre={s.icono} />
                      <span className="min-w-0 flex-1 leading-tight">{s.corto ?? s.nombre}</span>
                      {s.aviso ? <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-naranja px-1.5 text-[11px] font-bold text-white">{s.aviso}</span> : null}
                      {s.disponible === "fuera-del-plan" ? <IconoPanel nombre="candado" className="h-3.5 w-3.5 shrink-0 opacity-60" /> : null}
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
          </BuscadorSecciones>
          {children ? <div className="mt-2 grid grid-cols-2 gap-1 border-t border-white/15 pt-2">{children}</div> : null}
        </nav>
      ) : null}
      <nav
        aria-label="Accesos rápidos"
        className={`fixed inset-x-0 bottom-0 z-40 border-t border-white/15 bg-marino pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_-12px_rgb(0_0_0/0.5)] transition-transform ${escribiendo ? "translate-y-[calc(100%+1rem)]" : ""}`}
      >
        <ul className="mx-auto flex h-16 max-w-lg gap-1 px-2 py-1">
          {lista.map((s) => (
            <li key={s.id} className="flex-1">
              <Link
                href={s.href}
                onClick={() => {
                  tocar(s.id);
                  setMas(false);
                }}
                aria-current={activa(s) && !mas ? "page" : undefined}
                className={itemBarra}
              >
                <span className="relative">
                  <IconoPanel nombre={s.icono} className="h-6 w-6" />
                  {s.aviso ? <Globito n={s.aviso} /> : null}
                </span>
                {s.id === "resumen" ? "Inicio" : s.id === "mostrador" ? "Vender" : (s.corto ?? s.nombre)}
              </Link>
            </li>
          ))}
          <li className="flex-1">
            <button type="button" onClick={() => setMas((v) => !v)} aria-expanded={mas} aria-controls="mas-panel" aria-current={mas ? "page" : undefined} className={itemBarra}>
              <span className="relative">
                <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 7h16M4 12h16M4 17h16" />
                </svg>
                {avisosMas ? <Globito n={avisosMas} /> : null}
              </span>
              Más
            </button>
          </li>
        </ul>
      </nav>
    </div>
  );
}
