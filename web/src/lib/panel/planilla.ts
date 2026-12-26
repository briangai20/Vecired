import writeXlsxFile, { type Cell, type Row, type Sheet } from "write-excel-file/node";
import { nombrePago, partesPago } from "@/lib/panel/pagos";
import { nombreMedio } from "@/lib/panel/gestion";
import { unidadDe, UNIDADES, vaSuelto } from "@/lib/panel/peso";
import type { supabaseServidor } from "@/lib/supabase/servidor";
import { todas } from "@/lib/supabase/todas";

// Planilla de Excel de un mes para el contador: resumen, ventas del local (y
// su detalle), reservas retiradas de VeciRed, compras, fiado y caja.

type Cliente = Awaited<ReturnType<typeof supabaseServidor>>;

const HORA_AR = 3 * 3_600_000; // Argentina: UTC−3 todo el año
// Excel no tiene zona horaria: se escribe la hora de Argentina tal cual.
const enAR = (iso: string) => new Date(new Date(iso).getTime() - HORA_AR);
const FECHA = "dd/mm/yyyy hh:mm";
const PLATA = "#,##0.00";

const titulo = (t: string): Cell => ({ value: t, fontWeight: "bold", backgroundColor: "#E8ECF3" });
const fecha = (iso: string | null): Cell => (iso ? { value: enAR(iso), type: Date, format: FECHA } : null);
const plata = (n: number | null | undefined): Cell => (n == null ? null : { value: Number(n), type: Number, format: PLATA });
const num = (n: number | null | undefined): Cell => (n == null ? null : { value: Number(n), type: Number });
const txt = (s: string | null | undefined): Cell => (s ? { value: s, type: String } : null);

// "Queso (por kilo)": la cantidad de ese renglón son kilos.
const nombreDe = (i: { nombre: string; unidad: string }) => txt(vaSuelto(i.unidad) ? `${i.nombre} (${UNIDADES[unidadDe(i.unidad)].t.toLowerCase()})` : i.nombre);
const centavos = (n: number) => Math.round(n * 100) / 100;

// "2026-11" → el mes entero en hora de Argentina.
export function rangoMes(mes: string) {
  const [a, m] = mes.split("-").map(Number);
  const desde = new Date(Date.UTC(a, m - 1, 1) + HORA_AR).toISOString();
  const hasta = new Date(Date.UTC(a, m, 1) + HORA_AR).toISOString();
  return { desde, hasta };
}

export const nombreMes = (mes: string) => {
  const [a, m] = mes.split("-").map(Number);
  const t = new Date(Date.UTC(a, m - 1, 15)).toLocaleDateString("es-AR", { month: "long", year: "numeric", timeZone: "UTC" });
  return t.charAt(0).toUpperCase() + t.slice(1);
};

const hoja = (sheet: string, encabezado: string[], filas: Row[], anchos: number[]): Sheet<never> => ({
  sheet,
  data: [encabezado.map(titulo), ...filas],
  columns: anchos.map((width) => ({ width })),
  stickyRowsCount: 1,
});

export async function armarPlanilla(supabase: Cliente, comercio: { id: number; nombre: string }, mes: string) {
  const { desde, hasta } = rangoMes(mes);
  const c = comercio.id;
  const [ventas, reservas, compras, cuenta, caja, cierres, devoluciones] = await Promise.all([
    todas((d, h) =>
      supabase
        .from("ventas")
        .select("id, numero, total, medio_pago, medio2, monto2, creada_en, anulada_en, cliente:clientes(nombre), venta_items(nombre, cantidad, unidad, precio_unitario)")
        .eq("comercio_id", c)
        .gte("creada_en", desde)
        .lt("creada_en", hasta)
        .order("numero")
        .range(d, h),
    ),
    // Las retiradas en el mes (la fecha es la del último cambio: cuando se marcó retirada).
    todas((d, h) =>
      supabase
        .from("reservas")
        .select("id, pedido, producto_nombre, cantidad, precio_unitario, descuento, medio_pago, actualizada_en")
        .eq("comercio_id", c)
        .eq("estado", "retirada")
        .gte("actualizada_en", desde)
        .lt("actualizada_en", hasta)
        .order("id")
        .range(d, h),
    ),
    todas((d, h) =>
      supabase
        .from("compras")
        .select("id, remito, total, creada_en, proveedor:proveedores(nombre), compra_items(nombre, cantidad, unidad, costo_unitario)")
        .eq("comercio_id", c)
        .gte("creada_en", desde)
        .lt("creada_en", hasta)
        .order("id")
        .range(d, h),
    ),
    todas((d, h) =>
      supabase
        .from("cuenta_movimientos")
        .select("id, tipo, monto, medio_pago, nota, venta_id, creado_en, cliente:clientes(nombre)")
        .eq("comercio_id", c)
        .gte("creado_en", desde)
        .lt("creado_en", hasta)
        .order("id")
        .range(d, h),
    ),
    todas((d, h) => supabase.from("caja_movimientos").select("id, tipo, monto, medio_pago, concepto, creado_en").eq("comercio_id", c).gte("creado_en", desde).lt("creado_en", hasta).order("id").range(d, h)),
    todas((d, h) =>
      supabase
        .from("caja_cierres")
        .select("id, desde, hasta, total_ventas, fondo_inicial, efectivo_esperado, efectivo_contado, deja_en_caja, nota, cajero")
        .eq("comercio_id", c)
        .gte("hasta", desde)
        .lt("hasta", hasta)
        .order("hasta")
        .range(d, h),
    ),
    todas((d, h) =>
      supabase
        .from("devoluciones")
        .select("id, total, medio_pago, motivo, creada_en, venta:ventas(numero), devolucion_items(nombre, cantidad, unidad, precio_unitario, al_stock)")
        .eq("comercio_id", c)
        .gte("creada_en", desde)
        .lt("creada_en", hasta)
        .order("id")
        .range(d, h),
    ),
  ]);

  const validas = ventas.filter((v) => !v.anulada_en);
  const anuladas = ventas.filter((v) => v.anulada_en);
  const numeroVenta = new Map(ventas.map((v) => [v.id, v.numero]));
  const totalReserva = (r: (typeof reservas)[number]) => (r.precio_unitario == null ? null : Math.max(0, Number(r.precio_unitario) * r.cantidad - Number(r.descuento ?? 0)));
  const suma = (xs: number[]) => xs.reduce((t, x) => t + x, 0);

  // --- Resumen ---
  const porMedio = new Map<string, { n: number; total: number }>();
  for (const v of validas) {
    // Con dos medios de pago, cada parte suma en su medio (y la venta cuenta en los dos).
    for (const p of partesPago(v)) {
      const m = porMedio.get(p.medio) ?? { n: 0, total: 0 };
      porMedio.set(p.medio, { n: m.n + 1, total: m.total + p.monto });
    }
  }
  const pagos = cuenta.filter((m) => m.tipo === "pago");
  const cobrosPorMedio = new Map<string, number>();
  for (const p of pagos) cobrosPorMedio.set(p.medio_pago ?? "efectivo", (cobrosPorMedio.get(p.medio_pago ?? "efectivo") ?? 0) + -Number(p.monto));
  const fiados = cuenta.filter((m) => m.tipo === "fiado");
  const porTipoCaja = (t: string) => suma(caja.filter((m) => m.tipo === t).map((m) => Number(m.monto)));

  const resumen: Row[] = [
    [{ value: `${comercio.nombre} · ${nombreMes(mes)}`, fontWeight: "bold", fontSize: 14 }],
    [txt("Generada con VeciRed. No es un comprobante fiscal."), null],
    [],
    [titulo("Ventas del local"), titulo("Cantidad"), titulo("Total")],
    ...[...porMedio].sort((x, y) => y[1].total - x[1].total).map(([m, x]): Row => [txt(nombreMedio(m)), num(x.n), plata(x.total)]),
    [{ value: "Total vendido", fontWeight: "bold" }, num(validas.length), { value: suma(validas.map((v) => Number(v.total))), type: Number, format: PLATA, fontWeight: "bold" }],
    [txt("Anuladas (no suman)"), num(anuladas.length), plata(suma(anuladas.map((v) => Number(v.total))))],
    [txt("Devoluciones en el mes (restan)"), num(devoluciones.length), plata(-suma(devoluciones.map((x) => Number(x.total))))],
    [{ value: "Vendido menos devoluciones", fontWeight: "bold" }, null, { value: suma(validas.map((v) => Number(v.total))) - suma(devoluciones.map((x) => Number(x.total))), type: Number, format: PLATA, fontWeight: "bold" }],
    [],
    [titulo("Cuenta corriente"), titulo("Cantidad"), titulo("Total")],
    [txt("Vendido a cuenta corriente en el mes"), num(fiados.length), plata(suma(fiados.map((m) => Number(m.monto))))],
    ...[...cobrosPorMedio].map(([m, t]): Row => [txt(`Cobros de cuenta corriente (${nombreMedio(m).toLowerCase()})`), num(pagos.filter((p) => (p.medio_pago ?? "efectivo") === m).length), plata(t)]),
    [],
    [titulo("Reservas de VeciRed retiradas"), titulo("Cantidad"), titulo("Total")],
    [txt("Retiradas en el mes"), num(reservas.length), plata(suma(reservas.map((r) => totalReserva(r) ?? 0)))],
    [],
    [titulo("Compras y caja"), titulo("Cantidad"), titulo("Total")],
    [txt("Compras a proveedores"), num(compras.length), plata(suma(compras.map((x) => Number(x.total))))],
    [txt("Gastos pagados de la caja"), num(caja.filter((m) => m.tipo === "gasto").length), plata(porTipoCaja("gasto"))],
    [txt("Retiros de la caja"), num(caja.filter((m) => m.tipo === "retiro").length), plata(porTipoCaja("retiro"))],
    [txt("Ingresos a la caja"), num(caja.filter((m) => m.tipo === "ingreso").length), plata(porTipoCaja("ingreso"))],
    [txt("Cierres de caja"), num(cierres.length), null],
  ];

  const hojas: Sheet<never>[] = [
    { sheet: "Resumen", data: resumen, columns: [{ width: 38 }, { width: 12 }, { width: 16 }] },
    hoja(
      "Ventas",
      ["N.º", "Fecha", "Medio de pago", "Cliente", "Total", "Estado"],
      ventas.map((v) => [num(v.numero), fecha(v.creada_en), txt(nombrePago(v)), txt(v.cliente?.nombre), plata(v.total), txt(v.anulada_en ? "Anulada" : "Válida")]),
      [8, 18, 16, 24, 14, 10],
    ),
    hoja(
      "Detalle de ventas",
      ["N.º", "Fecha", "Producto", "Cantidad", "Precio unitario", "Subtotal", "Estado"],
      ventas.flatMap((v) =>
        v.venta_items.map((i): Row => [
          num(v.numero),
          fecha(v.creada_en),
          nombreDe(i),
          num(i.cantidad),
          plata(i.precio_unitario),
          plata(centavos(Number(i.cantidad) * Number(i.precio_unitario))),
          txt(v.anulada_en ? "Anulada" : "Válida"),
        ]),
      ),
      [8, 18, 36, 10, 15, 14, 10],
    ),
    hoja(
      "Devoluciones",
      ["Fecha", "Venta N.º", "Producto", "Cantidad", "Precio unitario", "Subtotal", "Volvió al stock", "Se devolvió por", "Motivo"],
      devoluciones.flatMap((x) =>
        x.devolucion_items.map((i): Row => [
          fecha(x.creada_en),
          num(x.venta?.numero ?? null),
          nombreDe(i),
          num(i.cantidad),
          plata(i.precio_unitario),
          plata(centavos(Number(i.cantidad) * Number(i.precio_unitario))),
          txt(i.al_stock ? "Sí" : "No"),
          txt(x.medio_pago === "cuenta" ? "Cuenta del cliente" : nombreMedio(x.medio_pago)),
          txt(x.motivo),
        ]),
      ),
      [18, 10, 36, 10, 15, 14, 14, 18, 30],
    ),
    hoja(
      "Reservas VeciRed",
      ["Reserva", "Pedido", "Retirada", "Producto", "Cantidad", "Precio unitario", "Descuento", "Total", "Pago"],
      reservas.map((r) => [
        num(r.id),
        num(r.pedido),
        fecha(r.actualizada_en),
        txt(r.producto_nombre),
        num(r.cantidad),
        plata(r.precio_unitario),
        plata(Number(r.descuento ?? 0)),
        plata(totalReserva(r)),
        txt(r.medio_pago === "online" ? "Online" : "En el local"),
      ]),
      [9, 9, 18, 36, 10, 15, 12, 14, 12],
    ),
    hoja(
      "Compras",
      ["Compra", "Fecha", "Proveedor", "Remito o factura", "Producto", "Cantidad", "Costo unitario", "Subtotal"],
      compras.flatMap((x) =>
        x.compra_items.map((i): Row => [
          num(x.id),
          fecha(x.creada_en),
          txt(x.proveedor?.nombre ?? "Sin proveedor"),
          txt(x.remito),
          nombreDe(i),
          num(i.cantidad),
          plata(i.costo_unitario),
          plata(centavos(Number(i.cantidad) * Number(i.costo_unitario))),
        ]),
      ),
      [9, 18, 22, 18, 36, 10, 15, 14],
    ),
    hoja(
      "Cuenta corriente",
      ["Fecha", "Cliente", "Movimiento", "Medio de pago", "Monto", "Venta N.º", "Nota"],
      cuenta.map((m) => [
        fecha(m.creado_en),
        txt(m.cliente?.nombre),
        txt(m.tipo === "pago" ? "Pagó" : m.tipo === "anulacion" ? "Venta anulada" : m.tipo === "devolucion" ? "Devolución" : "Compra a cuenta corriente"),
        txt(m.medio_pago ? nombreMedio(m.medio_pago) : null),
        plata(m.monto),
        num(m.venta_id ? (numeroVenta.get(m.venta_id) ?? null) : null),
        txt(m.nota),
      ]),
      [18, 24, 14, 16, 14, 10, 30],
    ),
    hoja(
      "Caja",
      ["Fecha", "Tipo", "Concepto", "Medio de pago", "Monto"],
      caja.map((m) => [fecha(m.creado_en), txt(m.tipo === "gasto" ? "Gasto" : m.tipo === "retiro" ? "Retiro" : m.tipo === "absorbido" ? "Absorbido" : "Ingreso"), txt(m.concepto), txt(nombreMedio(m.medio_pago)), plata(m.monto)]),
      [18, 10, 36, 16, 14],
    ),
    hoja(
      "Cierres de caja",
      ["Desde", "Hasta", "Cajero", "Vendido", "Fondo inicial", "Efectivo esperado", "Efectivo contado", "Diferencia", "Quedó en la caja", "Nota"],
      cierres.map((x) => [
        fecha(x.desde),
        fecha(x.hasta),
        txt(x.cajero),
        plata(x.total_ventas),
        plata(x.fondo_inicial),
        plata(x.efectivo_esperado),
        plata(x.efectivo_contado),
        plata(Number(x.efectivo_contado) - Number(x.efectivo_esperado)),
        plata(x.deja_en_caja),
        txt(x.nota),
      ]),
      [18, 18, 16, 14, 14, 16, 16, 13, 16, 30],
    ),
  ];

  return writeXlsxFile(hojas, { fontFamily: "Calibri", fontSize: 11 }).toBuffer();
}
