import Link from "next/link";
import type { ReactNode } from "react";
import { PLANES, type Plan } from "@/lib/panel/secciones";
import { IconoPanel } from "./iconos";

// Título de cada pantalla del panel, con una línea que explica para qué sirve.
export function Encabezado({ titulo, detalle, acciones }: { titulo: string; detalle?: string; acciones?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-black tracking-tight text-marino lg:text-[1.7rem]">{titulo}</h1>
        {detalle ? <p className="mt-1 max-w-[60ch] text-sm text-marino/70">{detalle}</p> : null}
      </div>
      {acciones ? <div className="flex flex-wrap gap-2">{acciones}</div> : null}
    </div>
  );
}

// Cuando la persona no tiene permiso, el comercio la apagó en "Mi gestión" o el plan no la incluye.
export function Bloqueado({ motivo, plan }: { motivo: "sin-permiso" | "apagada" | "fuera-del-plan"; plan?: Plan }) {
  return (
    <div className="caja mx-auto max-w-lg p-8 text-center">
      <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-marino/5 text-marino">
        <IconoPanel nombre="candado" className="h-6 w-6" />
      </span>
      {motivo === "sin-permiso" ? (
        <>
          <h2 className="mt-3 text-lg font-bold">Esta parte es del dueño</h2>
          <p className="mt-1 text-sm text-marino/70">Si la necesitás, pedile al dueño del comercio que te dé acceso.</p>
        </>
      ) : motivo === "apagada" ? (
        <>
          <h2 className="mt-3 text-lg font-bold">Esta función está apagada</h2>
          <p className="mt-1 text-sm text-marino/70">No se borró nada: el dueño la puede volver a prender en Mi gestión y está todo como quedó.</p>
          <Link href="/panel/gestion" className="boton mt-4 inline-block rounded-xl px-5 py-2.5 text-sm font-semibold">
            Ir a Mi gestión
          </Link>
        </>
      ) : (
        <>
          <h2 className="mt-3 text-lg font-bold">No está en tu plan</h2>
          <p className="mt-1 text-sm text-marino/70">
            Viene con el {PLANES.pro.nombre}. {plan ? `Hoy tenés el ${PLANES[plan].nombre}.` : ""}
          </p>
          <Link href="/panel/plan" className="boton mt-4 inline-block rounded-xl px-5 py-2.5 text-sm font-semibold">
            Ver planes
          </Link>
        </>
      )}
    </div>
  );
}

// Número destacado del resumen.
export function Dato({ titulo, valor, detalle, href, alerta }: { titulo: string; valor: string; detalle?: string; href?: string; alerta?: boolean }) {
  const cuerpo = (
    <>
      <p className="text-xs font-medium text-marino/65">{titulo}</p>
      <p className={`mt-1 text-2xl font-black ${alerta ? "text-[#c2410c]" : "text-marino"}`}>{valor}</p>
      {detalle ? <p className="mt-0.5 text-xs text-marino/60">{detalle}</p> : null}
    </>
  );
  const clase = `caja block p-4 ${alerta ? "ring-2 ring-[#c2410c]/30" : ""}`;
  return href ? (
    <Link href={href} className={`${clase} transition hover:-translate-y-0.5 hover:shadow-lg`}>
      {cuerpo}
    </Link>
  ) : (
    <div className={clase}>{cuerpo}</div>
  );
}
