"use client";

import { useState } from "react";
import { BotonWhatsapp } from "@/components/panel/boton-whatsapp";
import { BotonEnviar } from "@/components/boton-enviar";
import { borrarProveedor } from "../../../gestion-acciones";
import { plataExacta } from "@/lib/formato";
import { textoDias } from "@/lib/panel/gestion";
import { VerMas } from "@/components/panel/ver-mas";
import { BarraGuardar, CampoPrecio, usePreciosPendientes } from "../../campo-precio";
import { FormProveedor, type Proveedor } from "../../form-proveedor";

type Producto = { id: number; nombre: string; codigo: string | null; precio: number | null; actualizado: string | null };

// Datos del proveedor y lo que trae, para mirar. Con "Editar" se pueden
// cambiar los datos y los precios de compra.
export function FichaProveedor({ comercio, proveedor: pv, productos }: { comercio: string; proveedor: Proveedor; productos: Producto[] }) {
  const [editando, setEditando] = useState(false);
  const conPrecio = productos.filter((p) => p.precio != null);
  const pendientes = usePreciosPendientes(productos);

  return (
    <>
      <section className="caja mt-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-black">{pv.nombre}</h1>
            {pv.razon_social ? <p className="text-sm text-marino/65">{pv.razon_social}</p> : null}
          </div>
          <div className="flex flex-wrap gap-2">
            {pv.whatsapp ? (
              <BotonWhatsapp telefono={pv.whatsapp} texto={`Hola${pv.contacto ? ` ${pv.contacto}` : ""}, te escribo de ${comercio}.`} className="rounded-xl bg-[#25d366] px-4 py-2 text-sm font-semibold text-white">
                WhatsApp
              </BotonWhatsapp>
            ) : null}
            <button
              type="button"
              onClick={() => {
                if (editando && pendientes.cuantos && !confirm("Tenés precios sin guardar. ¿Salir sin guardarlos?")) return;
                if (editando) pendientes.descartar();
                setEditando((e) => !e);
              }}
              className={`rounded-xl px-4 py-2 text-sm font-semibold ${editando ? "boton" : "border border-marino/20 hover:bg-marino/5"}`}
            >
              {editando ? "Terminar de editar" : "Editar"}
            </button>
          </div>
        </div>

        {editando ? (
          <>
            <FormProveedor proveedor={pv} textoBoton="Editar" abierto alCerrar={() => setEditando(false)} />
            <form action={borrarProveedor} onSubmit={(e) => !confirm(`¿Borrar a ${pv.nombre}? Sus productos y compras quedan, pero sin proveedor.`) && e.preventDefault()} className="mt-3">
              <input type="hidden" name="id" value={pv.id} />
              <input type="hidden" name="volver" value="1" />
              <BotonEnviar enviando="Borrando…" className="rounded-lg px-3 py-1.5 text-xs text-[#a61e1e] hover:bg-[#c92a2a]/10">
                Borrar proveedor
              </BotonEnviar>
            </form>
          </>
        ) : (
          <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <Dato titulo="Contacto" valor={pv.contacto} />
            <Dato titulo="WhatsApp" valor={pv.whatsapp} />
            <Dato titulo="Pasa" valor={pv.dias.length ? textoDias(pv.dias) : null} />
            <Dato titulo="CUIT" valor={pv.cuit ?? null} />
            <Dato titulo="Mail" valor={pv.email ?? null} />
            <Dato titulo="Dirección" valor={pv.direccion ?? null} />
            {pv.nota ? (
              <div className="sm:col-span-2 lg:col-span-3">
                <dt className="text-xs text-marino/60">Nota</dt>
                <dd>{pv.nota}</dd>
              </div>
            ) : null}
          </dl>
        )}
      </section>

      <section className="caja mt-5 p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-bold">Productos que te trae</h2>
          <p className="text-xs text-marino/60">
            {productos.length} {productos.length === 1 ? "producto" : "productos"} · {conPrecio.length} con precio de compra
          </p>
        </div>
        {editando ? <p className="mt-1 text-xs text-marino/60">Escribí los precios de compra y tocá “Guardar cambios” abajo.</p> : null}
        {productos.length ? (
          <VerMas inicial={30} paso={30} className="mt-2 divide-y divide-marino/10">
            {productos.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{p.nombre}</span>
                  {p.codigo ? <span className="text-xs text-marino/60">{p.codigo}</span> : null}
                </span>
                {editando ? (
                  <CampoPrecio producto={p.id} nombre={p.nombre} precio={p.precio} pendientes={pendientes} />
                ) : (
                  <span className={`shrink-0 font-bold ${p.precio == null ? "font-normal text-marino/40" : ""}`}>{p.precio == null ? "sin precio" : plataExacta(p.precio)}</span>
                )}
              </li>
            ))}
          </VerMas>
        ) : (
          <p className="mt-2 text-sm text-marino/65">
            Todavía no tiene productos asignados. Asignáselos en Qué reponer → “Mínimos y proveedores”, o con la columna “Proveedor” al cargar tu planilla.
          </p>
        )}
        <BarraGuardar pendientes={pendientes} />
      </section>
    </>
  );
}

function Dato({ titulo, valor }: { titulo: string; valor: string | null }) {
  return (
    <div>
      <dt className="text-xs text-marino/60">{titulo}</dt>
      <dd className={valor ? "font-semibold" : "text-marino/40"}>{valor || "—"}</dd>
    </div>
  );
}
