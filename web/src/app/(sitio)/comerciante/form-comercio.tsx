"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { ElegirUbicacion } from "@/components/elegir-ubicacion";
import { ErrorCampo, MarcoError } from "@/components/error-campo";
import { useListo } from "@/components/use-listo";
import type { Tabla } from "@/lib/supabase/tipos";
import { MEDIOS_PARA_ELEGIR } from "@/lib/panel/gestion";
import { CENTROS, ZONA_INICIAL } from "@/lib/zonas";
import type { Franja } from "@/lib/formato";
import { guardarComercio, type Estado } from "./acciones";
import { EstadoCambioNombre } from "./cambio-nombre";
import { HorarioSemanal } from "./horario-semanal";
import { ImagenComercio } from "./imagen-comercio";

const RUBROS = ["Ferretería", "Mercería", "Herrajes", "Librería", "Kiosco", "Almacén", "Farmacia", "Indumentaria", "Bazar", "Electricidad", "Pinturería"];

// A qué error corresponde cada campo del formulario (los del horario y el mapa son varios).
function campoDe(name: string) {
  if (/^h\d/.test(name) || name === "abre_feriados") return "horario";
  if (name === "lat" || name === "lng") return "ubicacion";
  if (name === "logo_url") return "logo";
  if (name === "redes" || name === "foto_local_url") return "verificacion";
  return name;
}

export function FormComercio({
  comercio,
  zonas,
  franjas,
  verificacion,
  cambioNombre,
  sucursalDe,
}: {
  comercio: Tabla<"comercios"> | null;
  sucursalDe?: Tabla<"comercios">; // al abrir una sucursal: se completa con los datos de este local
  zonas: Tabla<"zonas">[];
  franjas: Franja[];
  verificacion?: Tabla<"verificaciones_comercio"> | null;
  cambioNombre?: Tabla<"cambios_nombre"> | null; // el último cambio de nombre que pidió
}) {
  const [estado, accion, guardando] = useActionState<Estado, FormData>(guardarComercio, {});
  const listo = useListo();
  const base = comercio ?? sucursalDe;
  const [zona, setZona] = useState(base?.zona_id ?? ZONA_INICIAL);
  const form = useRef<HTMLFormElement>(null);

  // El rojo de un campo se va apenas la persona lo corrige.
  const [corregidos, setCorregidos] = useState<{ de: Estado; campos: string[] }>({ de: estado, campos: [] });
  if (corregidos.de !== estado) setCorregidos({ de: estado, campos: [] });
  const error = (campo: string) => (corregidos.campos.includes(campo) ? undefined : estado.campos?.[campo]);
  const corregir = (campo: string) => {
    if (estado.campos?.[campo] && !corregidos.campos.includes(campo)) setCorregidos({ de: estado, campos: [...corregidos.campos, campo] });
  };
  // Props de un campo: lo marca en rojo y lo une con su explicación (para lectores de pantalla).
  const marcar = (campo: string) => ({ "aria-invalid": error(campo) ? true : undefined, "aria-describedby": error(campo) ? `error-${campo}` : undefined });

  // Después de un error, lleva la pantalla al primer campo marcado.
  useEffect(() => {
    if (!estado.campos) return;
    const primero = form.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-error]');
    primero?.scrollIntoView({ behavior: "smooth", block: "center" });
    if (primero instanceof HTMLInputElement || primero instanceof HTMLSelectElement) primero.focus({ preventScroll: true });
  }, [estado]);

  return (
    <form
      ref={form}
      noValidate
      // Se envía a mano (no con action=) para que React no vacíe el formulario si hay un error.
      onSubmit={(e) => {
        e.preventDefault();
        const datos = new FormData(e.currentTarget);
        startTransition(() => accion(datos));
      }}
      onInput={(e) => corregir(campoDe((e.target as Partial<HTMLInputElement>).name ?? ""))}
      onChange={(e) => corregir(campoDe((e.target as Partial<HTMLInputElement>).name ?? ""))}
      className="grid gap-4 md:grid-cols-2"
    >
      {comercio ? <input type="hidden" name="id" value={comercio.id} /> : null}
      {comercio ? <input type="hidden" name="logo_url_antes" value={comercio.logo_url ?? ""} /> : null}
      {verificacion ? <input type="hidden" name="hay_verificacion" value="1" /> : null}
      {sucursalDe ? <input type="hidden" name="sucursal_de" value={sucursalDe.id} /> : null}
      <div className="text-xs">
        <label className="block">
          Nombre del comercio
          <input name="nombre" required maxLength={80} defaultValue={base?.nombre} className="campo mt-1" {...marcar("nombre")} />
          <ErrorCampo id="error-nombre">{error("nombre")}</ErrorCampo>
        </label>
        {comercio?.aprobado ? <EstadoCambioNombre comercio={comercio.id} cambio={cambioNombre ?? null} /> : null}
      </div>
      <label className="block text-xs">
        Rubro
        <input name="rubro" required list="rubros" defaultValue={base?.rubro} className="campo mt-1" placeholder="Ferretería, mercería…" {...marcar("rubro")} />
        <datalist id="rubros">
          {RUBROS.map((r) => (
            <option key={r} value={r} />
          ))}
        </datalist>
        <ErrorCampo id="error-rubro">{error("rubro")}</ErrorCampo>
      </label>
      <label className="block text-xs">
        Dirección (calle y número)
        <input name="direccion" required defaultValue={comercio?.direccion} className="campo mt-1" placeholder="San Martín 780" {...marcar("direccion")} />
        <ErrorCampo id="error-direccion">{error("direccion")}</ErrorCampo>
      </label>
      <label className="block text-xs">
        Zona
        <select name="zona_id" value={zona} onChange={(e) => setZona(e.target.value)} className="campo mt-1" {...marcar("zona_id")}>
          {zonas.map((z) => (
            <option key={z.id} value={z.id}>
              {z.nombre}
            </option>
          ))}
        </select>
        <ErrorCampo id="error-zona_id">{error("zona_id")}</ErrorCampo>
      </label>
      <label className="block text-xs">
        WhatsApp del comercio (los vecinos te consultan por acá)
        <input name="whatsapp" type="tel" required defaultValue={base?.whatsapp ?? ""} className="campo mt-1" placeholder="11 2345 6789" {...marcar("whatsapp")} />
        <ErrorCampo id="error-whatsapp">{error("whatsapp")}</ErrorCampo>
      </label>
      <fieldset className="border-t border-(--t-borde) pt-4 md:col-span-2">
        <legend className="px-1 text-sm font-semibold">Sobre el comercio</legend>
        <p className="text-xs text-(--t-suave)">Se ve en tu página. Todo es opcional: lo que dejes vacío no aparece.</p>
        <input type="hidden" name="hay_sobre" value="1" />
        <label className="mt-4 block text-xs">
          Contá en pocas palabras qué hacés
          <textarea name="descripcion" rows={2} maxLength={300} defaultValue={base?.descripcion ?? ""} className="campo mt-1" placeholder="Mercería de barrio desde 1985. Hacemos arreglos y tenemos lanas todo el año." {...marcar("descripcion")} />
          <ErrorCampo id="error-descripcion">{error("descripcion")}</ErrorCampo>
        </label>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div role="group" aria-labelledby="medios-pago" className="text-xs">
            <p id="medios-pago">Con qué te pueden pagar en el local</p>
            <div className="mt-1 flex flex-wrap gap-2">
              {MEDIOS_PARA_ELEGIR.map((m) => (
                <label key={m.v} className="flex cursor-pointer items-center gap-2 rounded-xl border border-(--t-borde-fuerte) px-3 py-2 text-sm">
                  <input type="checkbox" name="medios_pago" value={m.v} defaultChecked={base?.medios_pago?.includes(m.v)} className="h-4 w-4 accent-[#d9480f]" />
                  {m.t}
                </label>
              ))}
            </div>
          </div>
          <label className="block text-xs">
            Tu Instagram
            <input name="instagram" maxLength={120} autoCapitalize="none" defaultValue={base?.instagram ? `@${base.instagram}` : ""} className="campo mt-1" placeholder="@mi.comercio" {...marcar("instagram")} />
            <ErrorCampo id="error-instagram">{error("instagram")}</ErrorCampo>
          </label>
        </div>
      </fieldset>
      <fieldset className="border-t border-(--t-borde) pt-4 md:col-span-2">
        <legend className="px-1 text-sm font-semibold">Logo y verificación del local</legend>
        <p className="text-xs text-(--t-suave)">
          El logo se ve en el inicio, en el mapa y en tu página. Con el CUIT, tus redes y una foto del frente comprobamos que el local existe y lo
          publicamos más rápido. Estos datos (salvo el logo) no se muestran a los vecinos.
        </p>
        {comercio ? (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <MarcoError error={error("logo")} className="text-xs">
              <p className="mb-1">Logo del comercio</p>
              <ImagenComercio comercioId={comercio.id} name="logo_url" inicial={comercio.logo_url} tipo="logo" />
            </MarcoError>
            <MarcoError error={error("verificacion")} className="text-xs">
              <p className="mb-1">Foto del frente del local (con el cartel, si tiene)</p>
              <ImagenComercio comercioId={comercio.id} name="foto_local_url" inicial={verificacion?.foto_local_url ?? null} tipo="frente" />
            </MarcoError>
          </div>
        ) : (
          <p className="mt-3 text-xs text-(--t-suave)">Cuando crees el comercio vas a poder subir el logo y la foto del frente.</p>
        )}
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <label className="block text-xs">
            CUIT del comercio o del titular
            <input
              name="cuit"
              inputMode="numeric"
              defaultValue={verificacion?.cuit ?? ""}
              className="campo mt-1"
              placeholder="20-12345678-9"
              {...marcar("cuit")}
            />
            <ErrorCampo id="error-cuit">{error("cuit")}</ErrorCampo>
          </label>
          <label className="block text-xs">
            Instagram, Facebook o página web (opcional)
            <input name="redes" maxLength={200} defaultValue={verificacion?.redes ?? ""} className="campo mt-1" placeholder="@mi.comercio" />
          </label>
        </div>
      </fieldset>
      <MarcoError error={error("horario")} className="md:col-span-2">
        <HorarioSemanal franjas={franjas} abreFeriados={base?.abre_feriados ?? false} />
      </MarcoError>
      <MarcoError error={error("ubicacion")} className="md:col-span-2">
        {/* El mapa no avisa cambios con eventos del formulario: tocarlo ya cuenta como corregido. */}
        <div onClick={() => corregir("ubicacion")}>
          <ElegirUbicacion
            inicial={comercio?.lat != null && comercio?.lng != null ? { lat: comercio.lat, lng: comercio.lng } : null}
            centroZona={CENTROS[zona] ?? CENTROS[ZONA_INICIAL]}
          />
        </div>
      </MarcoError>
      <div className="space-y-3 md:col-span-2">
        {sucursalDe ? (
          <>
          <label className="flex items-start gap-2 rounded-xl bg-(--t-capa) px-3 py-2.5 text-sm">
            <input type="checkbox" name="copiar_productos" defaultChecked className="mt-0.5 h-4 w-4 accent-naranja" />
            <span>
              Copiar los productos de {sucursalDe.nombre}, con su precio y su costo, sin stock.
              <span className="block text-xs text-(--t-suave)">Después se piden mercadería entre sucursales en “Pases entre sucursales”.</span>
            </span>
          </label>
          <p className="rounded-xl bg-(--t-capa) px-3 py-2.5 text-sm">
            ✔ Se copian solos los proveedores de {sucursalDe.nombre} (con a quién se le compra cada producto), las tareas del día, qué acciones piden código y tu código de dueño.
            <span className="block text-xs text-(--t-suave)">Los clientes, sus cuentas corrientes, la caja y las ventas son de cada local.</span>
          </p>
          </>
        ) : null}
        {estado.error ? (
          <div role="alert" className="flex items-start gap-3 rounded-2xl border-2 border-[#ff6b6b] bg-[#ff6b6b]/10 p-4 text-sm">
            <span aria-hidden className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#ff6b6b] font-black text-marino">
              !
            </span>
            <div>
              <p className="font-semibold">{estado.error.startsWith("Guardamos") ? "Se guardó solo una parte" : "No se guardaron los cambios"}</p>
              <p className="mt-1 text-(--t-suave)">{estado.error}</p>
            </div>
          </div>
        ) : estado.ok ? (
          <p role="status" className="rounded-2xl border border-[#8ce99a] bg-[#8ce99a]/10 p-4 text-sm">
            ✔ {estado.ok}
          </p>
        ) : null}
        <button disabled={guardando || !listo} className="boton rounded-xl px-5 py-2.5 text-sm font-semibold">
          {guardando ? "Guardando…" : comercio ? "Guardar cambios" : sucursalDe ? "Abrir la sucursal" : "Crear mi comercio"}
        </button>
      </div>
    </form>
  );
}
