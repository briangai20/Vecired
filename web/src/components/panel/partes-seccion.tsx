import Link from "next/link";
import { estadoSeccion, type Acceso } from "@/lib/panel/acceso";
import { seccionConPartes } from "@/lib/panel/secciones";
import { IconoPanel } from "./iconos";

// Cómo se llama cada parte acá adentro (en Mi gestión y en su título sigue el nombre completo).
const TEXTOS: Record<string, { nombre?: string; detalle: string }> = {
  productos: { nombre: "Productos", detalle: "Cargar, precios y cantidades" },
  conteo: { detalle: "Revisar lo que hay en el local" },
  perdidas: { detalle: "Lo que se rompe, falta o vence" },
  historial: { detalle: "Cada cambio y su motivo" },
  promos: { detalle: "Se aplican solas al cobrar en el local" },
  compras: { nombre: "Compras", detalle: "Lo que llega y tus proveedores" },
  deudas: { nombre: "Cuánto les debo", detalle: "Qué vence y los pagos" },
  ganancia: { nombre: "Por producto", detalle: "Qué te deja cada uno" },
  ganancia_mes: { nombre: "Cuánto gané", detalle: "El mes, con todos los gastos" },
  ofertas: { nombre: "Ofertas en VeciRed", detalle: "Las ven los vecinos en la página" },
};

// Las partes de una sección del menú (Productos y stock, Ofertas, Compras, Ganancia), para pasar de
// una a otra. Las que la persona no puede ver o el comercio apagó no aparecen.
export function PartesSeccion({ acceso, actual }: { acceso: Acceso; actual: string }) {
  const partes = seccionConPartes(actual)
    .map((s) => ({ s, estado: estadoSeccion(acceso, s) }))
    .filter((p) => p.estado === "ok" || p.estado === "fuera-del-plan");
  if (partes.length < 2) return null;
  return (
    <nav aria-label="Partes de esta sección" className={`mb-6 grid grid-cols-2 gap-3 print:hidden ${partes.length === 4 ? "lg:grid-cols-4" : partes.length === 3 ? "lg:grid-cols-3" : ""}`}>
      {partes.map(({ s, estado }) => {
        const act = s.id === actual;
        const t = TEXTOS[s.id];
        return (
          <Link
            key={s.id}
            href={s.href}
            aria-current={act ? "page" : undefined}
            className={`flex items-center gap-3 rounded-2xl border p-3 transition sm:p-4 ${act ? "border-marino bg-marino text-white" : "border-marino/15 bg-white text-marino hover:border-marino/40"}`}
          >
            <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${act ? "bg-white/15" : "bg-marino/5"}`}>
              <IconoPanel nombre={estado === "ok" ? s.icono : "candado"} />
            </span>
            <span className="min-w-0">
              <span className="block text-sm leading-tight font-bold">{t?.nombre ?? s.nombre}</span>
              {t ? <span className={`mt-0.5 hidden text-xs sm:block ${act ? "text-white/75" : "text-marino/65"}`}>{t.detalle}</span> : null}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
