import Link from "next/link";
import { Abierto } from "@/components/insignias";

export type OtroLocal = { id: number; nombre: string; direccion: string; abierto: boolean | null };

// "También estamos en": los otros locales que el dueño eligió mostrar
// (supabase/77_mostrar_sucursales.sql). Cada uno lleva a su propia página.
export function OtrosLocales({ locales }: { locales: OtroLocal[] }) {
  if (!locales.length) return null;
  return (
    <section className="mt-6">
      <h2 className="font-bold">También estamos en</h2>
      <ul className="mt-2 grid gap-2 sm:grid-cols-2">
        {locales.map((l) => (
          <li key={l.id} className="min-w-0">
            <Link href={`/comercio/${l.id}`} className="flex h-full flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-white/20 px-4 py-3 text-sm transition hover:border-white/60">
              <span className="min-w-0 flex-1 break-words">
                <span className="block font-semibold">{l.nombre}</span>
                <span className="block text-xs text-white/80">📍 {l.direccion}</span>
              </span>
              <Abierto abierto={l.abierto} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
