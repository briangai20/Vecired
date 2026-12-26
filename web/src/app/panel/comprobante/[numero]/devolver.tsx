"use client";

import { useConCodigo } from "@/components/panel/codigo";
import { useState, useTransition } from "react";
import { plataExacta } from "@/lib/formato";
import { cuentaCambio, mediosDevolucion, totalADevolver } from "@/lib/panel/devoluciones";
import { MEDIOS } from "@/lib/panel/gestion";
import { redondeoDe } from "@/lib/panel/redondeo";
import { useRouter } from "next/navigation";
import { cambiarProductos, devolverVenta } from "../../gestion-acciones";
import { QueSeLleva, type Nuevo } from "./que-se-lleva";
import { porUnidad, sumarCantidades, textoCantidad, vaSuelto } from "@/lib/panel/peso";
import { CampoCantidad } from "@/components/gestion/campo-cantidad";

type Item = { id: number; nombre: string; cantidad: number; unidad: string; quedan: number; precio_unitario: number; producto: boolean };

// Devolver productos de una venta: cuáles y cuántos, si vuelven al stock y cómo
// se devuelve la plata, o por qué productos se cambian. Se abre desde el comprobante (o con ?devolver=1 desde el mostrador).
export function Devolver({ venta, items, abierto, conCambios = false, cambiando = false, redondeo = 0 }: { venta: { id: number; medio_pago: string; cliente: string | null; cobrado: number; mp?: boolean }; items: Item[]; abierto: boolean; conCambios?: boolean; cambiando?: boolean; redondeo?: number }) {
  const router = useRouter();
  const [ver, setVer] = useState(abierto);
  const [cambio, setCambio] = useState(conCambios && cambiando);
  const [nuevos, setNuevos] = useState<Nuevo[]>([]);
  const [cant, setCant] = useState<Record<number, number>>({});
  // Lo devuelto vuelve al stock salvo que se destilde (vino fallado, roto…).
  const [sinStock, setSinStock] = useState<Record<number, boolean>>({});
  const [elegido, setMedio] = useState<string | null>(null);
  const [motivo, setMotivo] = useState("");
  const [msj, setMsj] = useState<{ error?: string; ok?: string }>({});
  const [enviando, empezar] = useTransition();
  const conCodigo = useConCodigo();

  const quedan = new Map(items.map((i) => [i.id, i.quedan]));
  // Nunca más de lo que se cobró (si hubo redondeo, se cobró un poco menos).
  const total = Math.min(totalADevolver(items, cant, quedan), Math.round(venta.cobrado * 100) / 100);
  const precios = nuevos.map((n) => ({ precio: Number(n.precio), cantidad: n.cantidad }));
  const { nuevo, diferencia } = cuentaCambio(total, precios);
  // En un cambio solo se mueve la diferencia, y Mercado Pago no puede devolver una parte así.
  const medios = mediosDevolucion({ medio_pago: venta.medio_pago, cliente: !!venta.cliente, mp: !cambio && venta.mp }).filter((m) => !(cambio && venta.mp && diferencia < 0 && m === venta.medio_pago));
  const medio = elegido && medios.includes(elegido) ? elegido : medios[0];
  const redondeado = cambio && medio === "efectivo" && diferencia > 0 ? redondeoDe(diferencia, redondeo) : 0;
  const faltaPrecio = nuevos.some((n) => n.precio === "" || !Number.isFinite(Number(n.precio)));
  const elegidos = items.map((i) => ({ cantidad: Math.min(cant[i.id] ?? 0, i.quedan), unidad: i.unidad })).filter((i) => i.cantidad > 0);
  const unidades = elegidos.length;
  const poner = (id: number, n: number, max: number) => setCant((c) => ({ ...c, [id]: Math.max(0, Math.min(max, n)) }));
  const nombre = (m: string) => (!cambio && venta.mp && m === venta.medio_pago ? "Mercado Pago" : m === "cuenta" ? `A la cuenta de ${venta.cliente ?? "el cliente"}` : (MEDIOS.find((x) => x.v === m)?.t ?? m));

  // Un solo producto devuelto: se puede cambiar "al mismo precio que pagó".
  const devueltos = items.filter((i) => Math.min(cant[i.id] ?? 0, i.quedan) > 0);
  const precioPagado = devueltos.length === 1 ? Math.round(devueltos[0].precio_unitario * 100) / 100 : null;

  function enviar() {
    setMsj({});
    empezar(async () => {
      const lista = items.filter((i) => (cant[i.id] ?? 0) > 0).map((i) => ({ item: i.id, cantidad: Math.min(cant[i.id], i.quedan), stock: i.producto && !sinStock[i.id] }));
      if (cambio) {
        const r = await conCodigo(() => cambiarProductos({ venta: venta.id, items: lista, nuevos: nuevos.map((n) => ({ producto: n.producto.id, cantidad: n.cantidad, precio: Number(n.precio) })), medio, motivo }));
        if (r.error || !r.numero) return setMsj({ error: r.error ?? "No pudimos anotar el cambio." });
        // El comprobante de lo que se llevó, con la cuenta del cambio.
        return router.push(`/panel/comprobante/${r.numero}`);
      }
      const r = await conCodigo(() => devolverVenta({
        venta: venta.id,
        items: lista,
        medio,
        motivo,
      }));
      if (r.error) return setMsj({ error: r.error });
      setMsj({ ok: r.ok });
      setCant({});
      setSinStock({});
      setMotivo("");
      setVer(false);
    });
  }

  if (!ver)
    return (
      <div className="flex flex-wrap gap-2">
        {msj.ok ? <p className="w-full rounded-xl bg-[#15803d]/10 px-3 py-2 text-sm font-semibold text-[#15803d]">{msj.ok}</p> : null}
        <button
          type="button"
          onClick={() => {
            setCambio(false);
            setVer(true);
          }}
          className="rounded-xl border border-marino/20 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-marino/5">
          ↩ Devolver productos
        </button>
        {conCambios ? (
          <button
            type="button"
            onClick={() => {
              setCambio(true);
              setVer(true);
            }}
            className="rounded-xl border border-marino/20 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-marino/5"
          >
            ⇄ Cambiar por otro producto
          </button>
        ) : null}
      </div>
    );

  return (
    <section className="caja space-y-4 p-4 text-sm" aria-labelledby="titulo-devolver">
      {conCambios ? (
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-marino/5 p-1 text-xs font-semibold" role="group" aria-label="Qué querés hacer">
          {[false, true].map((x) => (
            <button key={String(x)} type="button" aria-pressed={cambio === x} onClick={() => setCambio(x)} className={`rounded-lg px-2 py-2 ${cambio === x ? "bg-white shadow-sm" : "text-marino/60"}`}>
              {x ? "Cambiar por otro" : "Devolver la plata"}
            </button>
          ))}
        </div>
      ) : null}
      <div>
        <h2 id="titulo-devolver" className="text-base font-bold">
          ¿Qué te devuelven?
        </h2>
        <p className="text-xs text-marino/60">Elegí cuánto de cada producto. Lo que vuelve sano se suma al stock.</p>
      </div>

      <ul className="divide-y divide-marino/10">
        {items.map((i) => {
          const n = Math.min(cant[i.id] ?? 0, i.quedan);
          return (
            <li key={i.id} className={`py-2.5 ${i.quedan ? "" : "opacity-50"}`}>
              <div className="flex items-center gap-3">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{i.nombre}</span>
                  <span className="text-xs text-marino/60">
                    {plataExacta(i.precio_unitario)}
                    {porUnidad(i.unidad) || " c/u"} · {i.quedan === i.cantidad ? `vendiste ${textoCantidad(i.cantidad, i.unidad)}` : i.quedan ? `quedan ${textoCantidad(i.quedan)} de ${textoCantidad(i.cantidad, i.unidad)}` : "ya se devolvió todo"}
                  </span>
                </span>
                {i.quedan && vaSuelto(i.unidad) ? (
                  <CampoCantidad valor={n} alCambiar={(x) => poner(i.id, x, i.quedan)} unidad={i.unidad} cero vacio placeholder="0" aria-label={`Cuánto devuelve de ${i.nombre}`} className="campo w-20 px-2 py-1.5 text-right font-bold" />
                ) : i.quedan ? (
                  <span className="flex shrink-0 items-center gap-1">
                    <button type="button" onClick={() => poner(i.id, n - 1, i.quedan)} disabled={!n} aria-label={`Uno menos de ${i.nombre}`} className="grid h-9 w-9 place-items-center rounded-lg border border-marino/20 text-lg font-bold disabled:opacity-40">
                      −
                    </button>
                    <span className="w-7 text-center text-base font-bold" aria-live="polite">
                      {n}
                    </span>
                    <button type="button" onClick={() => poner(i.id, n + 1, i.quedan)} disabled={n >= i.quedan} aria-label={`Uno más de ${i.nombre}`} className="grid h-9 w-9 place-items-center rounded-lg border border-marino/20 text-lg font-bold disabled:opacity-40">
                      +
                    </button>
                  </span>
                ) : null}
              </div>
              {n && i.producto ? (
                <label className="mt-1.5 flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={!sinStock[i.id]} onChange={(e) => setSinStock((s) => ({ ...s, [i.id]: !e.target.checked }))} className="h-4 w-4 accent-[#d9480f]" />
                  Vuelve al stock (destildalo si vino fallado o roto)
                </label>
              ) : null}
            </li>
          );
        })}
      </ul>
      {items.some((i) => i.quedan) ? (
        <button type="button" onClick={() => setCant(Object.fromEntries(items.map((i) => [i.id, i.quedan])))} className="text-xs font-semibold text-marino/70 underline">
          Devolver todo lo que queda
        </button>
      ) : null}

      {cambio ? <QueSeLleva nuevos={nuevos} alCambiar={setNuevos} precioPagado={precioPagado} /> : null}

      {cambio && (!unidades || !nuevos.length || faltaPrecio || !diferencia) ? null : <fieldset>
        <legend className="mb-1.5 text-xs font-semibold text-marino/70">{!cambio ? "¿Cómo le devolvés la plata?" : diferencia > 0 ? "¿Cómo paga la diferencia?" : "¿Cómo le devolvés la diferencia?"}</legend>
        {medios.length === 1 && medios[0] === "cuenta" ? (
          <p className="rounded-xl bg-marino/5 px-3 py-2 text-xs">Fue a cuenta corriente: {!cambio || diferencia < 0 ? "se descuenta de" : "se suma a"} lo que debe {venta.cliente ?? "el cliente"}.</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {medios.map((m) => (
              <label key={m} className="cursor-pointer rounded-xl border border-marino/15 px-3 py-1.5 text-xs font-semibold has-[:checked]:border-naranja has-[:checked]:bg-naranja/10">
                <input type="radio" name="medio-devolucion" value={m} checked={medio === m} onChange={() => setMedio(m)} className="sr-only" />
                {nombre(m)}
              </label>
            ))}
          </div>
        )}
        {!cambio && venta.mp && medio === venta.medio_pago ? <p className="mt-1 text-xs text-marino/60">Pagó con Mercado Pago: la plata le vuelve sola al medio con que pagó.</p> : null}
        {medio === "cuenta" && venta.medio_pago !== "fiado" ? <p className="mt-1 text-xs text-marino/60">{cambio && diferencia > 0 ? "La diferencia se suma a lo que debe." : "Le queda a favor para su próxima compra."}</p> : null}
      </fieldset>}

      <label className="block">
        <span className="mb-1 block text-xs font-semibold text-marino/70">Motivo (opcional)</span>
        <input value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={200} placeholder="Ej.: vino fallado, no era el talle" className="campo w-full py-2 text-sm" />
      </label>

      {msj.error ? (
        <p role="alert" className="rounded-xl bg-[#c92a2a]/10 px-3 py-2 text-sm font-semibold text-[#c92a2a]">
          {msj.error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-marino/10 pt-3">
        <p>
          {cambio ? (
            unidades && nuevos.length && !faltaPrecio ? (
              <>
                {diferencia ? (
                  <>
                    {medio === "cuenta" ? (diferencia > 0 ? "Se suma a su cuenta" : "Se descuenta de su cuenta") : diferencia > 0 ? "Te paga" : "Le devolvés"} <b className="text-lg">{plataExacta(Math.abs(diferencia) - redondeado)}</b>
                  </>
                ) : (
                  <b>Es un cambio sin diferencia</b>
                )}
                <span className="block text-xs text-marino/60">
                  Trae {plataExacta(total)} · se lleva {plataExacta(nuevo)}
                  {redondeado ? ` · redondeo ${plataExacta(redondeado)}` : ""}
                </span>
              </>
            ) : (
              <span className="text-xs text-marino/60">{!unidades ? "Elegí qué trae." : !nuevos.length ? "Elegí qué se lleva." : "Falta un precio."}</span>
            )
          ) : unidades ? (
            <>
              Le devolvés <b className="text-lg">{plataExacta(total)}</b>
              <span className="block text-xs text-marino/60">
                {sumarCantidades(elegidos)}
                {medio === "cuenta" ? " · a su cuenta" : venta.mp && medio === venta.medio_pago ? " · por Mercado Pago" : ` · en ${nombre(medio).toLowerCase()}`}
              </span>
            </>
          ) : (
            <span className="text-xs text-marino/60">Todavía no elegiste nada.</span>
          )}
        </p>
        <span className="flex gap-2">
          <button type="button" onClick={() => setVer(false)} className="rounded-xl border border-marino/20 px-4 py-2.5 font-semibold hover:bg-marino/5">
            Cancelar
          </button>
          <button type="button" onClick={enviar} disabled={!unidades || enviando || (cambio && (!nuevos.length || faltaPrecio))} className="boton rounded-xl px-4 py-2.5 font-semibold disabled:opacity-50">
            {cambio ? (enviando ? "Anotando…" : "Anotar cambio") : venta.mp && medio === venta.medio_pago ? (enviando ? "Devolviendo…" : "Devolver") : enviando ? "Anotando…" : "Anotar devolución"}
          </button>
        </span>
      </div>
    </section>
  );
}
