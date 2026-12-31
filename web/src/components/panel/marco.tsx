import Link from "next/link";
import { salir } from "@/app/(sitio)/ingresar/acciones";
import { LogoVeciRed } from "@/components/logo";
import { CampanitaPanel } from "./campanita-panel";
import { Flecha } from "./elegir-dia";
import { IconoPanel } from "./iconos";
import { BarraRapida, MenuPanel, type SeccionMenu } from "./menu-panel";
import { SelectorLocal } from "./selector-local";

const enMas = "flex min-h-11 w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-sm font-medium transition active:bg-naranja/70";

// Marco del panel: menú azul marino (al costado en la compu, abajo en el
// celular) y la parte de trabajo clara con tarjetas blancas.
export function MarcoPanel({
  yo,
  comercio: c,
  rolNombre,
  secciones,
  locales = [],
  fijo = false,
  children,
}: {
  yo: string; // para sus avisos (la campanita)
  comercio: { id: number; nombre: string; direccion: string };
  rolNombre: string;
  secciones: SeccionMenu[];
  locales?: { id: number; nombre: string; direccion: string }[];
  fijo?: boolean; // equipo fijo en esta sucursal: no se puede cambiar de local
  children: React.ReactNode;
}) {
  const varios = locales.length > 1;
  return (
    <div className="panel-claro flex min-h-screen flex-1 bg-[#eef1f6] print:bg-white">
      {/* Compu: menú lateral fijo */}
      <aside className="sticky top-0 z-40 hidden print:hidden h-screen w-64 shrink-0 flex-col gap-4 overflow-y-auto bg-marino px-3 py-5 text-white lg:flex">
        <div className="flex items-center gap-1">
          <Link href="/" aria-label="Volver al inicio de VeciRed" title="Volver al inicio de VeciRed" className="grid h-9 w-8 shrink-0 place-items-center rounded-xl text-white/80 hover:bg-white/10 hover:text-white">
            <Flecha hacia="atras" />
          </Link>
          <Link href="/panel" className="flex items-center gap-2">
            <LogoVeciRed className="h-9 w-9" />
            <span className="text-xl font-black tracking-tight">
              Veci<span className="text-naranja-vivo">Red</span>
            </span>
            <span className="rounded-md bg-naranja px-1.5 py-0.5 text-[10px] font-bold tracking-wider">PANEL</span>
          </Link>
        </div>
        <div className="flex items-center gap-2.5 rounded-xl bg-white/5 px-2.5 py-2">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-crema text-xs font-black text-marino">{iniciales(c.nombre)}</span>
          <span className="min-w-0 text-sm leading-tight">
            <span className="block truncate font-semibold">{c.nombre}</span>
            <span className="block truncate text-xs text-white/65">{varios || fijo ? c.direccion : rolNombre}</span>
          </span>
          <span className="ml-auto">
            <CampanitaPanel yo={yo} lugar="compu" />
          </span>
        </div>
        {fijo ? <p className="-mt-2 px-2 text-[11px] text-white/60">📌 Equipo fijo en esta sucursal</p> : null}
        {varios ? <SelectorLocal locales={locales} actual={c.id} className="-mt-2 px-1" /> : null}
        <MenuPanel secciones={secciones} />
        <div className="mt-auto flex flex-col gap-0.5 border-t border-white/10 pt-3 text-sm">
          <Link href={`/comercio/${c.id}`} className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-white/75 hover:bg-white/10 hover:text-white">
            <IconoPanel nombre="web" /> Ver mi página
          </Link>
          <Link href="/" className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-white/75 hover:bg-white/10 hover:text-white">
            <IconoPanel nombre="comprar" /> Ir a comprar
          </Link>
          <form action={salir}>
            <button className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-white/75 hover:bg-white/10 hover:text-white">
              <IconoPanel nombre="salir" /> Salir
            </button>
          </form>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Celular: encabezado con el comercio (las secciones van abajo, en BarraRapida) */}
        {/* iPhone: el contenido baja debajo de la franja que el sistema difumina bajo la hora (igual que en el sitio). */}
        <header className="sticky top-0 z-30 bg-marino pt-[calc(env(safe-area-inset-top)+min(env(safe-area-inset-top),2.25rem))] text-white shadow-lg shadow-black/20 lg:hidden print:hidden">
          <div className="flex items-center gap-2.5 px-4 py-2.5">
            <Link href="/" aria-label="Volver al inicio de VeciRed" className="-mr-1.5 -ml-2.5 grid h-10 w-8 shrink-0 place-items-center rounded-xl active:bg-white/10">
              <Flecha hacia="atras" />
            </Link>
            <Link href="/panel" aria-label="Inicio del panel" className="shrink-0">
              <LogoVeciRed className="h-8 w-8" />
            </Link>
            <span className="min-w-0 flex-1 leading-tight">
              {varios ? (
                <SelectorLocal locales={locales} actual={c.id} />
              ) : (
                <>
                  <span className="block truncate text-sm font-semibold">{c.nombre}</span>
                  <span className="block text-[11px] text-white/65">{fijo ? "📌 Equipo fijo" : `Panel · ${rolNombre}`}</span>
                </>
              )}
            </span>
            <Link href="/" className="flex shrink-0 items-center gap-1.5 rounded-xl border border-white/25 px-2.5 py-1.5 text-xs font-semibold active:bg-white/10">
              <IconoPanel nombre="comprar" className="h-4 w-4" /> Ir a comprar
            </Link>
            <CampanitaPanel yo={yo} lugar="celular" />
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl px-4 py-5 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:px-8 lg:py-8 lg:pb-8 print:p-0">{children}</main>
        <BarraRapida secciones={secciones}>
          <Link href={`/comercio/${c.id}`} className={enMas}>
            <IconoPanel nombre="web" /> Ver mi página
          </Link>
          <form action={salir}>
            <button className={enMas}>
              <IconoPanel nombre="salir" /> Salir
            </button>
          </form>
        </BarraRapida>
      </div>
    </div>
  );
}

const iniciales = (n: string) =>
  n
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
