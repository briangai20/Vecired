"use client";

import { useState } from "react";
import { aCampo, deCampo, type Encargo } from "@/lib/panel/encargos";

export type Conocido = { nombre: string; telefono: string | null; direccion: string | null };
export type DatosForm = { tipo: "retira" | "envio"; nombre: string; telefono: string; direccion: string; para: string | null; nota: string };

// Los datos de un pedido para llevar o con envío. Los productos, el medio de
// pago y con cuánto paga salen de la venta que está armada en el mostrador.
export function FormEncargo({
  inicial,
  sugerido,
  conocidos,
  envio,
  alCambiarEnvio,
  alGuardar,
  alCerrar,
  guardando,
  pago,
}: {
  inicial: Encargo | null;
  sugerido?: { nombre: string; telefono?: string | null } | null; // el cliente elegido en el mostrador
  conocidos: Conocido[]; // los de pedidos anteriores: se completan solos
  envio: number | null; // lo que se cobra el envío (es un renglón de la venta)
  alCambiarEnvio: (n: number | null) => void;
  alGuardar: (d: DatosForm) => void;
  alCerrar?: () => void;
  guardando: boolean;
  pago: string;
}) {
  const [tipo, setTipo] = useState<"retira" | "envio">(inicial?.tipo ?? "retira");
  const [nombre, setNombre] = useState(inicial?.nombre ?? sugerido?.nombre ?? "");
  const conocido = (n: string) => conocidos.find((c) => c.nombre.trim().toLocaleLowerCase("es") === n.trim().toLocaleLowerCase("es"));
  const primero = inicial ? undefined : conocido(nombre);
  const [telefono, setTelefono] = useState(inicial?.telefono ?? sugerido?.telefono ?? primero?.telefono ?? "");
  const [direccion, setDireccion] = useState(inicial?.direccion ?? primero?.direccion ?? "");
  const [conHora, setConHora] = useState(!!inicial?.para);
  const [para, setPara] = useState(aCampo(inicial?.para ?? null));
  const [nota, setNota] = useState(inicial?.nota ?? "");

  function escribirNombre(n: string) {
    setNombre(n);
    const c = conocido(n);
    if (!c) return;
    if (!telefono && c.telefono) setTelefono(c.telefono);
    if (!direccion && c.direccion) setDireccion(c.direccion);
  }
  function elegirTipo(t: "retira" | "envio") {
    setTipo(t);
    if (t === "retira") alCambiarEnvio(null);
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        alGuardar({ tipo, nombre: nombre.trim(), telefono: telefono.trim(), direccion: direccion.trim(), para: conHora ? deCampo(para) : null, nota: nota.trim() });
      }}
      className="mt-3 space-y-2.5 rounded-xl border border-naranja-vivo/50 bg-white/70 p-3 text-xs"
    >
      <p className="text-sm font-bold">{inicial ? `Pedido N.º ${inicial.numero}` : "Anotar como pedido"}</p>
      <div role="radiogroup" aria-label="Cómo se entrega" className="grid grid-cols-2 gap-1.5">
        {(["retira", "envio"] as const).map((t) => (
          <button key={t} type="button" role="radio" aria-checked={tipo === t} onClick={() => elegirTipo(t)} className={`rounded-xl border px-2 py-2 font-semibold ${tipo === t ? "border-naranja-vivo bg-naranja/25" : "border-(--t-borde) hover:bg-(--t-capa-2)"}`}>
            {t === "retira" ? "🛍 Lo pasa a buscar" : "🛵 Con envío"}
          </button>
        ))}
      </div>
      <datalist id="conocidos-pedido">
        {conocidos.map((c) => (
          <option key={c.nombre} value={c.nombre} />
        ))}
      </datalist>
      <div className="grid grid-cols-2 gap-2">
        <label>
          A nombre de
          <input value={nombre} onChange={(e) => escribirNombre(e.target.value)} list="conocidos-pedido" required maxLength={80} autoComplete="off" className="campo mt-1 py-1.5" />
        </label>
        <label>
          Teléfono
          <input value={telefono} onChange={(e) => setTelefono(e.target.value)} inputMode="tel" maxLength={30} autoComplete="off" className="campo mt-1 py-1.5" />
        </label>
      </div>
      {tipo === "envio" ? (
        <div className="space-y-2.5">
          <label className="block">
            Dirección
            <input value={direccion} onChange={(e) => setDireccion(e.target.value)} required maxLength={200} autoComplete="off" placeholder="Calle, número, piso, entre calles" className="campo mt-1 py-1.5" />
          </label>
          <label className="flex items-center gap-2">
            Envío $
            <input value={envio ?? ""} onChange={(e) => alCambiarEnvio(Number(e.target.value.replace(/\D/g, "").slice(0, 7)) || null)} inputMode="numeric" placeholder="Gratis" className="campo w-28 py-1.5" />
          </label>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span>¿Para cuándo?</span>
        <label className="flex items-center gap-1.5">
          <input type="radio" name="cuando" checked={!conHora} onChange={() => setConHora(false)} /> Lo antes posible
        </label>
        <label className="flex items-center gap-1.5">
          <input
            type="radio"
            name="cuando"
            checked={conHora}
            onChange={() => {
              setConHora(true);
              // De entrada, dentro de una hora.
              if (!para) setPara(aCampo(new Date(Math.ceil((Date.now() + 3_600_000) / 900_000) * 900_000).toISOString()));
            }}
          />{" "}
          A una hora
        </label>
        {conHora ? <input type="datetime-local" value={para} onChange={(e) => setPara(e.target.value)} required aria-label="Día y hora del pedido" className="campo w-auto py-1.5" /> : null}
      </div>
      <label className="block">
        Nota para prepararlo o entregarlo
        <input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={300} placeholder="Sin sal, tocar timbre 2…" className="campo mt-1 py-1.5" />
      </label>
      <p className="text-(--t-suave)">{pago}</p>
      <div className="flex items-center gap-3">
        <button disabled={guardando} className="boton flex-1 rounded-xl py-2.5 text-sm font-bold">
          {guardando ? "Guardando…" : inicial ? "Guardar cambios" : "Anotar el pedido"}
        </button>
        {alCerrar ? (
          <button type="button" onClick={alCerrar} className="underline">
            No es un pedido
          </button>
        ) : null}
      </div>
    </form>
  );
}
