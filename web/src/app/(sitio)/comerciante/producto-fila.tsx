import Link from "next/link";
import { disponibilidad, plata } from "@/lib/formato";
import { ALICUOTAS, LISTA_ALICUOTAS, type Alicuota } from "@/lib/arca/iva";
import type { Tabla } from "@/lib/supabase/tipos";
import { FotoProducto } from "@/components/foto-producto";
import { Stock } from "@/components/insignias";
import { confirmarStock, guardarProducto } from "./acciones";
import { AvisoRepetido, type ProductoPropio } from "./aviso-repetido";
import { BotonGuardar } from "./boton-guardar";
import { textoEsperan } from "@/lib/panel/esperas";
import { porUnidad, vaSuelto } from "@/lib/panel/peso";
import { CampoCodigo } from "./campo-codigo";
import { CampoUnidad } from "./campo-unidad";
import { FotoNuevoProducto, FotosExtra, SubirFoto } from "./subir-foto";

// Un producto editable (o el formulario de alta, si no se pasa producto).
// En el celular, con un producto ya cargado: oculto salvo con "Más datos" abierto.
const SOLO_ABIERTO = "max-sm:hidden max-sm:group-has-[details[data-mas][open]]:block";
// Al dar de alta, se ve solo el campo del modo elegido (cantidad o semáforo).
const SOLO_EXACTO = "group-has-[option[value=semaforo]:checked]:hidden group-has-[option[value=consultar]:checked]:hidden group-has-[option[value=pedido]:checked]:hidden";
const SOLO_SEMAFORO = "group-has-[option[value=exacto]:checked]:hidden group-has-[option[value=consultar]:checked]:hidden group-has-[option[value=pedido]:checked]:hidden";

// inicial: datos para el alta (el código que leyó el lector y lo que se sabe de él).
// Con qué arranca un producto nuevo: el código que leyó el mostrador, o los datos del que se duplica.
export type InicialProducto = Partial<Pick<Tabla<"productos">, "nombre" | "precio" | "unidad" | "modo" | "semaforo" | "marca" | "medida" | "material" | "color" | "grupo" | "ubicacion" | "descripcion" | "iva">> & { codigo?: string };
// iva: el de siempre del comercio, si es responsable inscripto (si no, no se pregunta).
// propios: en el alta, los productos que ya tiene, para avisar si hay uno parecido.
export function ProductoFila({ p, comercioId, ahora, inicial, conPeso = false, esperan = 0, propios, iva }: { iva?: Alicuota; propios?: ProductoPropio[]; conPeso?: boolean; esperan?: number; p?: Tabla<"productos">; comercioId: number; ahora: Date; inicial?: InicialProducto }) {
  const d = p ? disponibilidad(p, ahora) : null;
  // Se puede elegir por kilo, metro o litro (o ya estaba así).
  const eligeUnidad = conPeso || vaSuelto(p?.unidad ?? inicial?.unidad);
  const plegar = (siempre: boolean) => (p && !siempre ? SOLO_ABIERTO : "");
  return (
    <form
      action={guardarProducto}
      // Tildado para cambiar en bloque: la fila se resalta en naranja.
      className="group -mx-2 rounded-xl px-2 py-3 transition-colors has-[input[data-elegir]:checked]:bg-naranja/15 sm:py-4"
      // Para que el control de stock muestre u oculte este producto.
      data-producto={p?.id}
    >
      {p ? <input type="hidden" name="id" value={p.id} /> : <input type="hidden" name="comercio_id" value={comercioId} />}
      <div className="flex flex-wrap items-start justify-between gap-2">
        {p ? (
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            {/* Casilla para los cambios en bloque (no se manda al guardar). */}
            <label className="flex shrink-0 cursor-pointer flex-col items-center gap-0.5 text-[10px] font-semibold text-(--t-suave)">
              <input type="checkbox" data-elegir value={p.id} aria-label={`Tildar ${p.nombre}`} className="h-6 w-6 accent-[#ff6b2c]" />
              Elegir
            </label>
            <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-(--t-borde) bg-(--t-hundido) sm:h-14 sm:w-14">
              <FotoProducto url={p.foto_url} nombre={p.nombre} sizes="56px" texto="text-xl" />
            </div>
            <div className="min-w-0">
              <p className="line-clamp-3 text-sm leading-snug font-semibold break-words sm:text-base">{p.nombre}</p>
              <p className="text-xs text-(--t-suave)">
                {plata(p.precio)}
                {porUnidad(p.unidad)} · {p.activo ? "Publicado" : "Oculto"}
              </p>
              {esperan ? <p className="text-xs font-semibold text-[#b45309]">{textoEsperan(esperan)}</p> : null}
              <div className={`mt-1 ${SOLO_ABIERTO}`}>
                <SubirFoto productoId={p.id} comercioId={comercioId} tieneFoto={!!p.foto_url} />
                <FotosExtra productoId={p.id} comercioId={comercioId} fotos={p.fotos ?? []} />
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="font-semibold">Agregar un producto</p>
            <FotoNuevoProducto comercioId={comercioId} />
          </div>
        )}
        {d ? <Stock d={d} /> : null}
      </div>

      <div className={`mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 ${p ? "max-sm:mt-2 max-sm:grid-cols-2 max-sm:gap-2" : ""}`}>
        {!p ? (
          <label className="block text-xs sm:col-span-2 lg:col-span-3 xl:col-span-5">
            Nombre
            <input name="nombre" required defaultValue={inicial?.nombre ?? ""} className="campo mt-1" placeholder="Taladro Bosch GSB 500 W" />
          </label>
        ) : null}
        {!p && propios?.length ? <AvisoRepetido propios={propios} alAbrir={!!inicial?.codigo} /> : null}
        <label className="block text-xs">
          Precio ($)
          {eligeUnidad ? (
            <>
              <span className="hidden group-has-[option[value=kg]:checked]:inline"> por kilo</span>
              <span className="hidden group-has-[option[value=metro]:checked]:inline"> por metro</span>
              <span className="hidden group-has-[option[value=litro]:checked]:inline"> por litro</span>
            </>
          ) : null}
          <input name="precio" type="number" min={0} step="0.01" defaultValue={p?.precio ?? inicial?.precio ?? ""} placeholder="A consultar" className="campo mt-1" />
        </label>
        {eligeUnidad ? <CampoUnidad valor={p?.unidad ?? inicial?.unidad ?? "unidad"} className={plegar(vaSuelto(p?.unidad))} /> : null}
        <label className={`block text-xs ${plegar(false)}`}>
          Cómo mostrás el stock
          <select name="modo" defaultValue={p?.modo ?? inicial?.modo ?? "exacto"} className="campo mt-1">
            <option value="exacto">Cantidad exacta</option>
            <option value="semaforo">Hay / poco / no hay</option>
            <option value="consultar">Consultar</option>
            <option value="pedido">Sobre pedido</option>
          </select>
        </label>
        <label className={`block text-xs ${p ? plegar(p.modo === "exacto") : SOLO_EXACTO}`}>
          Cantidad<span className="max-sm:hidden"> (si es exacta)</span>
          <input name="stock" type="number" min={0} step={vaSuelto(p?.unidad ?? inicial?.unidad) ? 0.001 : 1} defaultValue={p?.stock ?? ""} className="campo mt-1" />
        </label>
        <label className={`block text-xs ${p ? plegar(p.modo === "semaforo") : SOLO_SEMAFORO}`}>
          <span className="sm:hidden">Hay / poco</span>
          <span className="max-sm:hidden">Semáforo (si usás hay/poco)</span>
          <select name="semaforo" defaultValue={p?.semaforo ?? inicial?.semaforo ?? "hay"} className="campo mt-1">
            <option value="hay">Hay</option>
            <option value="poco">Poco</option>
            <option value="no">No hay</option>
          </select>
        </label>
        <label className={`flex items-center gap-2 self-end pb-2.5 text-xs ${p ? "max-sm:hidden max-sm:group-has-[details[data-mas][open]]:flex" : ""}`}>
          <input type="checkbox" name="activo" defaultChecked={p?.activo ?? true} className="h-4 w-4 accent-[#d9480f]" />
          Publicado
        </label>
      </div>

      <details data-mas className="mt-3 text-xs" open={!p}>
        <summary className="cursor-pointer text-(--t-suave)">
          {p ? <span className="sm:hidden">Más datos y fotos</span> : null}
          <span className={p ? "max-sm:hidden" : ""}>Más datos (marca, talle o medida, color, material, variantes, dónde está, descripción)</span>
        </summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {p ? (
            <label className="block sm:col-span-3">
              Nombre
              <input name="nombre" defaultValue={p.nombre} className="campo mt-1" />
            </label>
          ) : null}
          <label className="block">
            Marca
            <input name="marca" defaultValue={p?.marca ?? inicial?.marca ?? ""} className="campo mt-1" />
          </label>
          <label className="block">
            Talle o medida
            <input name="medida" defaultValue={p?.medida ?? inicial?.medida ?? ""} maxLength={60} className="campo mt-1" placeholder="20 cm, talle M, 1/2 pulgada" />
          </label>
          <label className="block">
            Color
            <input name="color" defaultValue={p?.color ?? inicial?.color ?? ""} maxLength={40} className="campo mt-1" placeholder="Negro, rojo, transparente" />
          </label>
          <label className="block">
            Material
            <input name="material" defaultValue={p?.material ?? inicial?.material ?? ""} maxLength={60} className="campo mt-1" placeholder="Acero, algodón, plástico" />
          </label>
          <label className="block">
            Grupo de variantes
            <input name="grupo" defaultValue={p?.grupo ?? inicial?.grupo ?? ""} className="campo mt-1" placeholder="Taladro percutor" />
          </label>
          <label className="block">
            Código de barras o de tu planilla
            <CampoCodigo valor={p?.codigo ?? inicial?.codigo} />
            {eligeUnidad ? <span className="mt-1 block text-xs text-(--t-suave)">Si tu balanza imprime etiquetas, poné el número que tiene en la balanza (PLU).</span> : null}
          </label>
          <label className="block">
            Dónde está en el local
            <input name="ubicacion" defaultValue={p?.ubicacion ?? inicial?.ubicacion ?? ""} maxLength={60} list="ubicaciones" className="campo mt-1" placeholder="Estante 3, depósito, vidriera" />
          </label>
          {iva ? (
            <label className="block">
              IVA
              <select name="iva" defaultValue={p?.iva ?? inicial?.iva ?? ""} className="campo mt-1">
                <option value="">El de siempre ({ALICUOTAS[iva].t})</option>
                {LISTA_ALICUOTAS.map((x) => (
                  <option key={x} value={x}>
                    {ALICUOTAS[x].t}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="block sm:col-span-3">
            Descripción
            <textarea name="descripcion" rows={2} defaultValue={p?.descripcion ?? inicial?.descripcion ?? ""} className="campo mt-1" />
          </label>
        </div>
      </details>

      <div className={`mt-4 flex flex-wrap gap-2 ${p ? "max-sm:mt-2" : ""}`}>
        <BotonGuardar texto={p ? "Guardar" : "Agregar producto"} listo={p ? "Guardado" : "Producto agregado"} producto={p?.id} />
        {p && d?.texto === "Stock sin confirmar" ? (
          <button formAction={confirmarStock} className="rounded-xl border border-(--t-borde-fuerte) px-4 py-2 text-sm hover:bg-(--t-capa-2)">
            El stock sigue igual
          </button>
        ) : null}
        {p ? (
          <Link href={`/panel/productos?copiar=${p.id}`} prefetch={false} className="rounded-xl border border-(--t-borde-fuerte) px-4 py-2 text-sm hover:bg-(--t-capa-2)">
            Duplicar
          </Link>
        ) : null}
      </div>
    </form>
  );
}
