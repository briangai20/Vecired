import Link from "next/link";
import { DIAS_STOCK, disponibilidad, plata } from "@/lib/formato";
import { esperasDe } from "@/lib/panel/esperas";
import { diasParaVencer } from "@/lib/panel/revisar-stock";
import { connection } from "next/server";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { paginado } from "@/lib/supabase/todas";
import { esAlicuota } from "@/lib/arca/iva";
import type { Tabla } from "@/lib/supabase/tipos";
import { AlDuplicar } from "./al-duplicar";
import { FotosEnLote } from "./fotos-en-lote";
import { HerramientasProductos } from "./herramientas-productos";
import { ImportarProductos } from "./importar-productos";
import { ProductoFila, type InicialProducto } from "./producto-fila";

// Todo lo que se puede editar de un producto: si algo cambia, su formulario se
// vuelve a armar con los valores nuevos.
const claveProducto = (p: Tabla<"productos">) =>
  [p.id, p.actualizado_en, p.nombre, p.precio, p.stock, p.unidad, p.modo, p.semaforo, p.activo, p.marca, p.medida, p.material, p.color, p.grupo, p.codigo, p.descripcion, p.iva, p.foto_url, (p.fotos ?? []).length].join("|");

// Productos y stock del comercio: cargar (a mano, Excel o fotos) y control de
// stock. El historial es otra parte de la sección (/panel/historial).
// nuevo: se abre directo en "Agregar un producto a mano" (el botón "Cargar producto" del inicio).
// inicial: lo que ya se sabe del producto nuevo (el código que leyó el lector en el mostrador).
export async function SeccionProductos({
  comercio,
  conTitulo = true,
  nuevo = false,
  inicial,
  conPeso = false,
  conRevision = false,
  conEspera = false,
  copiar,
}: {
  comercio: { id: number };
  conTitulo?: boolean;
  nuevo?: boolean;
  inicial?: InicialProducto;
  conPeso?: boolean; // usa la venta por peso (Mi gestión)
  conRevision?: boolean; // usa el aviso para revisar el stock (Mi gestión)
  conEspera?: boolean; // usa "Avisame cuando haya" (Mi gestión)
  copiar?: number; // "Duplicar": el producto del que salen los datos del nuevo
}) {
  await connection(); // usa la hora actual: siempre en el momento del pedido
  const supabase = await supabaseServidor();
  const ahora = new Date();
  const [{ data: productos }, esperas, { data: fiscal }] = await Promise.all([
    paginado((d, h) => supabase.from("productos").select("*").eq("comercio_id", comercio.id).order("nombre").order("id").range(d, h)),
    conEspera ? esperasDe(supabase, comercio.id) : new Map<number, number>(),
    supabase.from("arca_datos").select("condicion, iva_defecto").eq("comercio_id", comercio.id).maybeSingle(),
  ]);
  // El IVA de cada producto se pide solo a los responsables inscriptos (facturas A y B).
  const iva = fiscal?.condicion === "responsable_inscripto" ? (esAlicuota(fiscal.iva_defecto) ? fiscal.iva_defecto : "21") : undefined;
  const original = copiar ? (productos ?? []).find((p) => p.id === copiar) : undefined;
  // La cantidad, el código y la foto son de cada producto: no se copian.
  const copia: InicialProducto | undefined = original && {
    nombre: original.nombre,
    precio: original.precio,
    unidad: original.unidad,
    modo: original.modo,
    semaforo: original.semaforo,
    marca: original.marca,
    medida: original.medida,
    material: original.material,
    color: original.color,
    grupo: original.grupo,
    ubicacion: original.ubicacion,
    descripcion: original.descripcion,
    iva: original.iva,
  };
  const porRevisar = conRevision ? (productos ?? []).filter((p) => p.activo && diasParaVencer(p, ahora) != null).length : 0;

  return (
    <>
        {conTitulo ? <h2 className="titulo-seccion">🛍️ Productos</h2> : null}
        {/* Los lugares ya usados, para elegirlos al escribir "Dónde está en el local". */}
        <datalist id="ubicaciones">
          {[...new Set((productos ?? []).map((p) => p.ubicacion?.trim()).filter((u): u is string => !!u))]
            .sort((a, b) => a.localeCompare(b, "es", { numeric: true }))
            .map((u) => (
              <option key={u} value={u} />
            ))}
        </datalist>
        <p className="info mt-2 text-sm">
          Mantené el stock al día: si no lo tocás en {DIAS_STOCK.exacto} días ({DIAS_STOCK.semaforo} si usás hay/poco), el producto aparece como &quot;Stock sin confirmar&quot;.
          {porRevisar ? (
            <>
              {" "}
              <Link href="/panel/productos/revisar" className="font-semibold underline">
                Revisar {porRevisar === 1 ? "1 producto" : `${porRevisar} productos`}
              </Link>
            </>
          ) : null}
        </p>
        <details className="mt-4 border-t border-(--t-borde) pt-4" open={!(productos ?? []).length}>
          <summary className="cursor-pointer font-semibold">Cargar o actualizar desde Excel</summary>
          <div className="mt-3">
            <ImportarProductos conPeso={conPeso} comercioId={comercio.id} existentes={(productos ?? []).map((p) => ({ id: p.id, codigo: p.codigo, nombre: p.nombre }))} />
          </div>
        </details>
        {(productos ?? []).length ? (
          <details className="mt-4 border-t border-(--t-borde) pt-4" id="fotos">
            <summary className="cursor-pointer font-semibold">
              Cargar fotos de varios productos
              {(() => {
                const sin = (productos ?? []).filter((p) => !p.foto_url).length;
                return sin ? <span className="font-normal text-(--t-suave)"> · {sin} sin foto</span> : null;
              })()}
            </summary>
            <div className="mt-3">
              <FotosEnLote
                comercioId={comercio.id}
                productos={(productos ?? []).map((p) => ({ id: p.id, codigo: p.codigo, nombre: p.nombre, foto_url: p.foto_url }))}
              />
            </div>
          </details>
        ) : null}
        {/* Cada parte se abre al tocar el título, para que la sección no sea larguísima. */}
        <details className="mt-4 scroll-mt-4 border-t border-(--t-borde) pt-4" id="nuevo" open={nuevo || !!copia || !(productos ?? []).length}>
          <summary className="cursor-pointer font-semibold">➕ Agregar un producto a mano</summary>
          {original ? <AlDuplicar key={`aviso-${original.id}`} nombre={original.nombre} /> : null}
          <ProductoFila
            iva={iva}
            key={original?.id ?? "nuevo"}
            comercioId={comercio.id}
            ahora={ahora}
            inicial={copia ?? inicial}
            conPeso={conPeso}
            propios={(productos ?? []).map((p) => ({
              id: p.id,
              nombre: p.nombre,
              marca: p.marca,
              medida: p.medida,
              color: p.color,
              detalle: [p.medida, p.color, plata(p.precio), p.activo ? disponibilidad(p, ahora).texto : "Oculto"].filter(Boolean).join(" · "),
            }))}
          />
        </details>
        {(productos ?? []).length ? (
          <details className="mt-4 border-t border-(--t-borde) pt-4" id="stock">
            <summary className="cursor-pointer font-semibold">
              📦 Control de stock
              <span className="font-normal text-(--t-suave)"> · {(productos ?? []).length} productos</span>
            </summary>
            <p className="mt-2 text-xs text-(--t-suave)">Buscá un producto o filtralo, cambiá el stock o el precio y guardá. Con las casillas cambiás varios de una vez.</p>
            <div className="mt-3">
              <HerramientasProductos
                iva={iva}
                items={(productos ?? []).map((p) => {
                  const d = disponibilidad(p, ahora);
                  return {
                    id: p.id,
                    texto: [p.nombre, p.marca, p.codigo, p.grupo, p.medida, p.material, p.color].filter(Boolean).join(" "),
                    marca: p.marca?.trim() ?? "",
                    grupo: p.grupo?.trim() ?? "",
                    activo: p.activo ? "1" : "0",
                    stock: d.texto === "Stock sin confirmar" ? "sin-confirmar" : d.tono === "no" ? "sin-stock" : d.tono === "poco" ? "poco" : "ok",
                    foto: p.foto_url ? "1" : "0",
                  } as const;
                })}
              >
                {(productos ?? []).map((p) => (
                  // La clave cambia con los datos guardados: así, al guardar (uno, varios o
                  // en bloque) los campos muestran enseguida lo nuevo, sin recargar.
                  <ProductoFila key={claveProducto(p)} iva={iva} p={p} esperan={esperas.get(p.id)} comercioId={comercio.id} ahora={ahora} conPeso={conPeso} />
                ))}
              </HerramientasProductos>
            </div>
          </details>
        ) : null}
    </>
  );
}
