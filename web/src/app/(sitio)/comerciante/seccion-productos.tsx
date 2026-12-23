import { HistorialStock, type Movimiento } from "@/components/gestion/historial-stock";
import { disponibilidad } from "@/lib/formato";
import { connection } from "next/server";
import { supabaseServidor } from "@/lib/supabase/servidor";
import type { Tabla } from "@/lib/supabase/tipos";
import { FotosEnLote } from "./fotos-en-lote";
import { HerramientasProductos } from "./herramientas-productos";
import { ImportarProductos } from "./importar-productos";
import { ProductoFila, type InicialProducto } from "./producto-fila";

// Todo lo que se puede editar de un producto: si algo cambia, su formulario se
// vuelve a armar con los valores nuevos.
const claveProducto = (p: Tabla<"productos">) =>
  [p.id, p.actualizado_en, p.nombre, p.precio, p.stock, p.unidad, p.modo, p.semaforo, p.activo, p.marca, p.medida, p.material, p.color, p.grupo, p.codigo, p.descripcion, p.foto_url, (p.fotos ?? []).length].join("|");

// Productos y stock del comercio: cargar (a mano, Excel o fotos), control de
// stock e historial. La usan el panel de siempre y el panel nuevo.
// nuevo: se abre directo en "Agregar un producto a mano" (el botón "Cargar producto" del inicio).
// inicial: lo que ya se sabe del producto nuevo (el código que leyó el lector en el mostrador).
export async function SeccionProductos({
  comercio,
  usuarioId,
  conTitulo = true,
  conHistorial = true,
  nuevo = false,
  inicial,
  conPeso = false,
}: {
  comercio: { id: number };
  usuarioId: string;
  conTitulo?: boolean;
  conHistorial?: boolean;
  nuevo?: boolean;
  inicial?: InicialProducto;
  conPeso?: boolean; // usa la venta por peso (Mi gestión)
}) {
  await connection(); // usa la hora actual: siempre en el momento del pedido
  const supabase = await supabaseServidor();
  const ahora = new Date();
  const [{ data: productos }, { data: movs }] = await Promise.all([
    supabase.from("productos").select("*").eq("comercio_id", comercio.id).order("nombre"),
    conHistorial
      ? supabase
          .from("stock_movimientos")
          .select("id, producto_nombre, cantidad, unidad, stock_resultante, motivo, autor_id, creado_en")
          .eq("comercio_id", comercio.id)
          .order("creado_en", { ascending: false })
          .limit(300)
      : Promise.resolve({ data: [] }),
  ]);
  const movimientos = movs ?? [];
  const usuario = { id: usuarioId };
  const horaAR = (f: string, conFecha = false) =>
    new Date(f).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", ...(conFecha ? { day: "numeric", month: "numeric" } : {}), hour: "2-digit", minute: "2-digit" });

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
          Mantené el stock al día: si no lo tocás en 7 días (3 si usás hay/poco), el producto aparece como &quot;Stock sin confirmar&quot;.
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
        <details className="mt-4 scroll-mt-4 border-t border-(--t-borde) pt-4" id="nuevo" open={nuevo || !(productos ?? []).length}>
          <summary className="cursor-pointer font-semibold">➕ Agregar un producto a mano</summary>
          <ProductoFila comercioId={comercio.id} ahora={ahora} inicial={inicial} conPeso={conPeso} />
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
                  <ProductoFila key={claveProducto(p)} p={p} comercioId={comercio.id} ahora={ahora} conPeso={conPeso} />
                ))}
              </HerramientasProductos>
            </div>
          </details>
        ) : null}
        <details className="mt-4 border-t border-(--t-borde) pt-4" id="historial">
          <summary className="cursor-pointer font-semibold">📜 Historial de stock</summary>
          <p className="mt-2 text-xs text-(--t-suave)">Cada cambio de stock con su motivo: ventas en el local, reservas de VeciRed, devoluciones y cambios a mano.</p>
          <div className="mt-3">
            <HistorialStock
              movimientos={movimientos.map(
                (m): Movimiento => ({
                  id: m.id,
                  fecha: horaAR(m.creado_en, true),
                  producto: m.producto_nombre,
                  cantidad: m.cantidad,
                  unidad: m.unidad,
                  quedo: m.stock_resultante,
                  motivo: m.motivo,
                  quien: !m.autor_id ? "Automático" : m.autor_id === usuario.id ? "Vos" : "Un vecino",
                }),
              )}
            />
          </div>
        </details>
    </>
  );
}
