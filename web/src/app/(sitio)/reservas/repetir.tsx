"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { datosCarrito } from "@/app/(sitio)/carrito/acciones";
import { avisarNavegacion } from "@/components/barra-carga";
import { ponerEnCarrito } from "@/lib/carrito";
import { planRepetir, type ItemRepetir } from "@/lib/repetir";

// "Reservar de nuevo": pone lo mismo en el carrito, con precio y stock de hoy.
// No reserva solo: el cliente revisa, elige el horario y confirma ahí.
export function Repetir({ comercio, items }: { comercio: { id: number; nombre: string }; items: ItemRepetir[] }) {
  const router = useRouter();
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; carrito: boolean } | null>(null);

  async function repetir() {
    if (ocupado) return;
    setOcupado(true);
    setAviso(null);
    try {
      const ids = items.flatMap((i) => (i.id == null ? [] : [i.id]));
      const datos = ids.length ? await datosCarrito([comercio.id], ids) : {};
      const { van, faltan, menos } = planRepetir(items, datos[comercio.id]?.productos ?? {});
      if (van.length) ponerEnCarrito(comercio, van);
      if (van.length && !faltan.length && !menos.length) {
        setOcupado(false); // al volver atrás la página sigue como estaba
        avisarNavegacion();
        router.push("/carrito");
        return;
      }
      const partes = [
        faltan.length ? `Ahora no se puede reservar: ${faltan.join(", ")}.` : "",
        ...menos.map((m) => `De ${m.nombre} ${m.cantidad === 1 ? "queda 1" : `podés llevar hasta ${m.cantidad}`}.`),
        van.length ? "El resto ya está en tu carrito." : "",
      ];
      if (van.length && !faltan.length) partes[partes.length - 1] = "Ya está en tu carrito.";
      setAviso({ texto: partes.filter(Boolean).join(" "), carrito: van.length > 0 });
    } catch {
      setAviso({ texto: "No pudimos revisar el stock. Probá de nuevo.", carrito: false });
    }
    setOcupado(false);
  }

  return (
    <div className="mt-3">
      {aviso?.carrito ? (
        <Link href="/carrito" className="boton block rounded-xl px-4 py-2.5 text-center text-sm font-semibold">
          🛒 Ver carrito
        </Link>
      ) : (
        <button
          type="button"
          onClick={repetir}
          disabled={ocupado}
          className="w-full rounded-xl border border-white/50 px-4 py-2.5 text-sm font-semibold hover:bg-white/10 disabled:opacity-60"
        >
          {ocupado ? "Revisando el stock…" : "🔁 Reservar de nuevo"}
        </button>
      )}
      {aviso ? (
        <p role="status" className="mt-2 text-xs text-white/85">
          {aviso.texto}
        </p>
      ) : null}
    </div>
  );
}
