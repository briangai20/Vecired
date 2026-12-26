import { configARCA } from "@/lib/arca/api";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Mostrador, type CobroSinDevolver, type CobroSinVenta, type PedidoMostrador, type PresupuestoMostrador, type VentaHoy } from "@/components/gestion/mostrador";
import type { DetalleCobro } from "@/app/panel/mercadopago/acciones";
import { devueltaAparte, medioDeVenta } from "@/lib/mercadopago/piezas";
import { PanelTurno } from "@/components/gestion/turno";
import type { EstadoTurno } from "@/lib/panel/turnos";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { fechaAR } from "@/lib/formato";
import { accesoPanel, estadoSeccion, incluye, puede, usa } from "@/lib/panel/acceso";
import { comprometido, type Encargo } from "@/lib/panel/encargos";
import { aEncargo, COLUMNAS_ENCARGO } from "@/lib/panel/encargos-datos";
import type { Conocido } from "@/components/gestion/form-encargo";
import { aPresupuesto, COLUMNAS_PRESUPUESTO } from "@/lib/panel/presupuestos-datos";
import { alcanzaPara } from "@/lib/panel/recetas";
import { masVendidos } from "@/lib/panel/mas-vendidos";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { paginado } from "@/lib/supabase/todas";
import { cantidadDe } from "@/lib/panel/peso";

export const metadata: Metadata = { title: "Venta de mostrador" };

export default async function PaginaMostrador({ searchParams }: { searchParams: Promise<{ pedido?: string; presupuesto?: string; para?: string }> }) {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "mostrador")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const { pedido: pedidoTxt, presupuesto: presuTxt, para } = await searchParams;
  // Lo apagado en "Mi gestión" no se ve ni se aplica acá.
  const conClientes = usa(a, "clientes");
  const conFiado = incluye(a, "gestion") && conClientes;
  const nada = Promise.resolve({ data: [] });
  const esDueno = a.rol === "dueno";
  const supabase = await supabaseServidor();
  // Pedidos para llevar y con envío: los abiertos, y los últimos para completar solos los datos del cliente.
  const conEncargos = usa(a, "encargos") && incluye(a, "gestion");
  const encargosAbiertos = conEncargos ? supabase.from("encargos").select(COLUMNAS_ENCARGO).eq("comercio_id", a.comercio.id).in("estado", ["anotado", "listo", "en_camino"]).is("venta_id", null).limit(500) : null;
  const encargosViejos = conEncargos ? supabase.from("encargos").select("nombre, telefono, direccion").eq("comercio_id", a.comercio.id).order("creado_en", { ascending: false }).limit(400) : null;
  // Presupuestos: solo el que se está cambiando o cobrando.
  const conPresupuestos = usa(a, "presupuestos") && incluye(a, "gestion");
  const presuPedido = conPresupuestos && Number.isInteger(Number(presuTxt)) && Number(presuTxt) > 0 ? supabase.from("presupuestos").select(COLUMNAS_PRESUPUESTO).eq("comercio_id", a.comercio.id).eq("numero", Number(presuTxt)).maybeSingle() : null;
  const ahora = new Date();
  const hoy = fechaAR(ahora);
  // Las ventas de los últimos 7 días: las de hoy se listan y todas sirven para buscar una devolución.
  const inicioHoy = new Date(`${hoy}T00:00:00-03:00`).getTime();
  const hace7 = new Date(inicioHoy - 6 * 86_400_000).toISOString();
  const [{ data: productos }, { data: ventas }, { data: clientes }, { data: saldos }, { data: personas }, { data: conexionMP }, { data: cobrosMP }, { data: cobrosConVenta }, { data: partesMP }, { data: listas }, { data: fijos }, { data: promos }, { data: promoItems }, { data: turno }, { data: recetas }, { data: recetaItems }, { data: ventasDelMes }] = await Promise.all([
    paginado((d, h) => supabase
      .from("productos")
      .select("id, nombre, precio, stock, stock_minimo, unidad, modo, codigo, marca, grupo, medida, material, color, ubicacion, activo")
      .eq("comercio_id", a.comercio.id)
      .order("nombre").range(d, h)),
    supabase
      .from("ventas")
      .select("id, numero, total, medio_pago, medio2, monto2, creada_en, anulada_en, absorbido, autor_id, cliente:clientes(nombre), venta_items(nombre, cantidad, unidad), devoluciones(total)")
      .eq("comercio_id", a.comercio.id)
      .gte("creada_en", hace7)
      .order("creada_en", { ascending: false })
      .limit(600),
    // El cliente se puede elegir con cualquier medio de pago (los saldos, solo con fiado).
    conClientes ? paginado((d, h) => supabase.from("clientes").select("id, nombre, limite, telefono, lista_id").eq("comercio_id", a.comercio.id).order("nombre").range(d, h)) : nada,
    conFiado ? paginado((d, h) => supabase.from("saldos_clientes").select("cliente_id, saldo").eq("comercio_id", a.comercio.id).order("cliente_id").range(d, h)) : Promise.resolve({ data: [] }),
    // Quién vendió: solo lo ve el dueño.
    esDueno ? supabase.rpc("personas_comercio", { p_comercio: a.comercio.id }) : Promise.resolve({ data: [] }),
    // Mercado Pago: si está conectado y si quedó algún cobro pagado sin venta.
    supabase.rpc("mp_conexion", { p_comercio: a.comercio.id }),
    supabase.from("mp_cobros").select("id, monto, creado_en, medio, detalle").eq("comercio_id", a.comercio.id).eq("estado", "pagado").is("venta_id", null).gte("creado_en", hace7).order("creado_en").limit(20),
    // Los que ya son una venta: al anularla hay que devolver la plata.
    supabase.from("mp_cobros").select("id, monto, venta_id, detalle").eq("comercio_id", a.comercio.id).eq("estado", "pagado").not("venta_id", "is", null).gte("creado_en", hace7).order("creado_en", { ascending: false }).limit(600),
    // Devoluciones de productos que Mercado Pago todavía no pudo pagar.
    supabase.from("devoluciones").select("id, mp_monto, venta:ventas(numero)").eq("comercio_id", a.comercio.id).eq("mp_estado", "pendiente").order("id").limit(50),
    // Listas de precios (supabase/54_listas_de_precios.sql) y sus precios fijos.
    usa(a, "listas") ? supabase.from("listas_precios").select("id, nombre, ajuste, redondeo").eq("comercio_id", a.comercio.id).order("creada_en") : nada,
    !usa(a, "listas") ? nada : paginado((d, h) => supabase.from("lista_precios_items").select("lista_id, producto_id, precio").eq("comercio_id", a.comercio.id).order("lista_id").order("producto_id").range(d, h)),
    // Promos del mostrador (supabase/56_promos.sql): las activas, para mostrar la rebaja antes de cobrar.
    usa(a, "promos") ? supabase.from("promos").select("*").eq("comercio_id", a.comercio.id).eq("activa", true).order("id") : nada,
    supabase.from("promo_items").select("promo_id, producto_id, cantidad").eq("comercio_id", a.comercio.id).order("producto_id"),
    // Turnos por cajero (supabase/59_turnos_por_cajero.sql), si el comercio los usa.
    usa(a, "turnos") ? supabase.rpc("estado_turno", { p_comercio: a.comercio.id }) : Promise.resolve({ data: null }),
    // Recetas de lo que se arma al vender: para cuántos alcanzan los ingredientes.
    usa(a, "recetas") ? paginado((d, h) => supabase.from("recetas").select("producto_id, rinde").eq("comercio_id", a.comercio.id).eq("forma", "venta").order("producto_id").range(d, h)) : nada,
    usa(a, "recetas") ? paginado((d, h) => supabase.from("receta_items").select("producto_id, insumo_id, cantidad").eq("comercio_id", a.comercio.id).order("producto_id").order("insumo_id").range(d, h)) : nada,
    // Lo más vendido: el último mes hasta ayer, así los botones no cambian de lugar durante el día.
    usa(a, "mas_vendidos")
      ? supabase
          .from("ventas")
          .select("venta_items(producto_id)")
          .eq("comercio_id", a.comercio.id)
          .is("anulada_en", null)
          .gte("creada_en", new Date(inicioHoy - 30 * 86_400_000).toISOString())
          .lt("creada_en", new Date(inicioHoy).toISOString())
          .order("creada_en", { ascending: false })
          .limit(1000)
      : nada,
  ]);
  const [abiertos, viejos, presuLeido] = await Promise.all([encargosAbiertos, encargosViejos, presuPedido]);
  const elPresu = presuLeido?.data ? aPresupuesto(presuLeido.data) : null;
  const presupuesto: PresupuestoMostrador | null =
    conPresupuestos && presuTxt === "nuevo" ? { presupuesto: null, modo: "nuevo" } : elPresu && elPresu.venta == null ? { presupuesto: elPresu, modo: para === "vender" ? "vender" : "cambiar" } : null;
  const encargos: Encargo[] = (abiertos?.data ?? []).map(aEncargo);
  const elegido = encargos.find((e) => e.id === Number(pedidoTxt)) ?? null;
  const pedido: PedidoMostrador | null = !conEncargos
    ? null
    : pedidoTxt === "nuevo"
      ? { encargo: null, modo: "nuevo" }
      : elegido
        ? { encargo: elegido, modo: para === "entregar" || para === "cobrar" ? para : "cambiar" }
        : null;
  const conocidos = new Map<string, Conocido>();
  for (const c of [...(viejos?.data ?? []), ...(conEncargos ? (clientes ?? []).map((x) => ({ nombre: x.nombre, telefono: x.telefono, direccion: null })) : [])]) {
    const clave = c.nombre.trim().toLocaleLowerCase("es");
    const ya = conocidos.get(clave);
    conocidos.set(clave, ya ? { ...ya, telefono: ya.telefono ?? c.telefono, direccion: ya.direccion ?? c.direccion } : c);
  }
  const cobrosSinVenta = (cobrosMP ?? []).map((c): CobroSinVenta => ({ id: c.id, monto: Number(c.monto), creado: c.creado_en, medio: medioDeVenta(c.medio), detalle: c.detalle as unknown as DetalleCobro }));
  const cobroDe = new Map((cobrosConVenta ?? []).map((c) => [c.venta_id!, c]));
  const partes = (partesMP ?? []).map((d): CobroSinDevolver => ({ id: d.id, monto: Number(d.mp_monto), venta: d.venta?.numero ?? 0, parte: true }));
  const sinDevolver = (ventas ?? []).flatMap((v): CobroSinDevolver[] => {
    const c = v.anulada_en ? cobroDe.get(v.id) : null;
    return c && !devueltaAparte(c.detalle) ? [{ id: c.id, monto: Number(c.monto), venta: v.numero }] : [];
  });
  const nombreDe = new Map((personas ?? []).map((p) => [p.usuario_id, p.nombre]));
  const saldo = new Map((saldos ?? []).map((s) => [s.cliente_id, Number(s.saldo)]));
  const insumos = new Map((productos ?? []).map((p) => [p.id, { nombre: p.nombre, stock: p.stock, exacto: p.modo === "exacto" }]));
  const unidadDeProducto = new Map((productos ?? []).map((p) => [p.id, p.unidad]));
  const alcanza = new Map(
    (recetas ?? []).map((r) => [
      r.producto_id,
      alcanzaPara({ rinde: Number(r.rinde), items: (recetaItems ?? []).filter((i) => i.producto_id === r.producto_id).map((i) => ({ insumo: i.insumo_id, cantidad: Number(i.cantidad) })) }, insumos, unidadDeProducto.get(r.producto_id)),
    ]),
  );
  const hora = (f: string) => new Date(f).toLocaleTimeString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hour: "2-digit", minute: "2-digit" });
  return (
    <>
      <Encabezado
        titulo="Venta de mostrador"
        detalle="Tocá los productos (o leé el código de barras), elegí cómo pagó y cobrá. Baja el mismo stock que las reservas de VeciRed."
      />
      <div className="caja p-4 sm:p-5">
        {turno ? (
          <div className="mb-4">
            <PanelTurno comercioId={a.comercio.id} estado={turno as unknown as EstadoTurno} />
          </div>
        ) : null}
        <Mostrador
          // Otro pedido: se arranca de cero.
          key={`${pedidoTxt ?? ""}-${presuTxt ?? ""}-${presupuesto?.presupuesto?.fecha ?? ""}-${para ?? ""}`}
          pedidoInicial={pedido}
          conEncargos={conEncargos}
          presupuestoInicial={presupuesto}
          conPresupuestos={conPresupuestos}
          conocidos={[...conocidos.values()]}
          prometido={comprometido(encargos.filter((e) => e.id !== elegido?.id))}
          turno={!usa(a, "turnos") ? "no-usa" : (turno as unknown as EstadoTurno | null)?.turno ? "abierto" : "cerrado"}
          comercioId={a.comercio.id}
          comercioNombre={a.comercio.nombre}
          comercioDatos={{ direccion: a.comercio.direccion, whatsapp: a.comercio.whatsapp }}
          puedeAnular={puede(a, "productos")}
          puedeCargar={puede(a, "productos")}
          conMP={!!conexionMP?.length}
          conFactura={!!configARCA()}
          cobrosSinVenta={cobrosSinVenta}
          sinDevolver={[...sinDevolver, ...partes]}
          conFiado={conFiado}
          conClientes={conClientes}
          conTicket={usa(a, "ticket")}
          verVendedor={esDueno}
          conCambios={usa(a, "cambios")}
          conDosMedios={usa(a, "dos_medios")}
          conEspera={usa(a, "ventas_espera")}
          masVendidos={masVendidos(ventasDelMes ?? [], new Set((productos ?? []).map((p) => p.id)))}
          redondeo={a.redondeo}
          balanza={a.balanza}
          clientes={(clientes ?? []).map((c) => ({ id: c.id, nombre: c.nombre, limite: c.limite == null ? null : Number(c.limite), saldo: saldo.get(c.id) ?? 0, telefono: c.telefono, lista: c.lista_id }))}
          promos={(promos ?? []).map((p) => ({
            id: p.id,
            nombre: p.nombre,
            tipo: p.tipo,
            producto: p.producto_id,
            modo: p.modo,
            lleva: p.lleva,
            paga: p.paga,
            porcentaje: p.porcentaje,
            precio: p.precio == null ? null : Number(p.precio),
            items: (promoItems ?? []).filter((i) => i.promo_id === p.id).map((i) => ({ producto: i.producto_id, cantidad: i.cantidad })),
            medios: p.medios,
            dias: p.dias,
            minimo: Number(p.minimo),
            hasta: p.hasta,
          }))}
          listas={(listas ?? []).map((l) => ({
            id: l.id,
            nombre: l.nombre,
            ajuste: Number(l.ajuste),
            redondeo: l.redondeo,
            fijos: Object.fromEntries((fijos ?? []).filter((f) => f.lista_id === l.id).map((f) => [f.producto_id, Number(f.precio)])),
          }))}
          productos={(productos ?? []).map((p) => ({
            id: p.id,
            nombre: p.nombre,
            precio: p.precio,
            stock: p.stock,
            unidad: p.unidad,
            minimo: usa(a, "compras") ? p.stock_minimo : null,
            exacto: p.modo === "exacto",
            alcanza: p.modo === "exacto" ? null : (alcanza.get(p.id) ?? null),
            codigo: p.codigo,
            grupo: p.grupo,
            marca: p.marca,
            medida: p.medida,
            color: p.color,
            material: p.material,
            ubicacion: p.ubicacion,
            texto: [p.nombre, p.marca, p.codigo, p.grupo, p.medida, p.material, p.color, p.ubicacion].filter(Boolean).join(" "),
            activo: p.activo,
          }))}
          ventasHoy={(ventas ?? []).map(
            (v): VentaHoy => ({
              id: v.id,
              numero: v.numero,
              total: Number(v.total),
              medio: v.medio_pago,
              medio2: v.medio2,
              monto2: v.monto2,
              hora: hora(v.creada_en),
              anulada: !!v.anulada_en,
              cliente: v.cliente?.nombre ?? null,
              fecha: fechaAR(new Date(v.creada_en)),
              hoy: fechaAR(new Date(v.creada_en)) === hoy,
              absorbido: Number(v.absorbido) || 0,
              devuelto: (v.devoluciones ?? []).reduce((t, d) => t + Number(d.total), 0),
              cobroMP: cobroDe.has(v.id) ? Number(cobroDe.get(v.id)!.monto) : undefined,
              vendedor: esDueno && v.autor_id ? (nombreDe.get(v.autor_id) ?? "Otra cuenta") : null,
              detalle: (v.venta_items ?? []).map((i) => cantidadDe(i.cantidad, i.unidad, i.nombre)).join(", "),
            }),
          )}
        />
      </div>
    </>
  );
}
