"use client";

import { startTransition, useActionState, useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition, type ComponentProps } from "react";
import { ConVoz } from "@/components/con-voz";
import { ElegirCliente } from "@/components/gestion/elegir-cliente";
import { AvisoCorreccion } from "@/components/aviso-correccion";
import { buscarCorrigiendo, normalizar } from "@/lib/busqueda";
import { plata, plataExacta } from "@/lib/formato";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MEDIOS_PARA_ELEGIR, nombreMedio } from "@/lib/panel/gestion";
import { BotonPDF } from "@/components/panel/boton-pdf";
import { BotonWhatsapp } from "@/components/panel/boton-whatsapp";
import { BotonVerMas } from "@/components/panel/ver-mas";
import { useConCodigo } from "@/components/panel/codigo";
import { anularVenta, registrarVenta, type ItemVenta, type MedioPago } from "@/app/(sitio)/comerciante/acciones";
import { guardarCliente } from "@/app/panel/gestion-acciones";
import { esFaltaDeConexion, idPendiente, sumarPendiente } from "@/lib/panel/ventas-pendientes";
import { cantidadDeEtiqueta, esDeBalanza, leerEtiqueta, productoDeEtiqueta, textoValor, type FormatoBalanza, type LecturaEtiqueta } from "@/lib/panel/balanza";
import { nombrePago, partesPago, restoDe, textoPartes, type Parte } from "@/lib/panel/pagos";
import { redondeoDe } from "@/lib/panel/redondeo";
import { calcularVuelto, pagosSugeridos } from "@/lib/panel/vuelto";
import { CARACTERISTICAS, caracteristicas, ordenarOpciones, type Caracteristica } from "@/lib/panel/caracteristicas";
import { CodigoNuevo } from "./codigo-nuevo";
import { BotonLector, type RespuestaLector } from "./lector-codigo";
import { abrirCajonSinVenta } from "./cajon";
import { VentasPendientes } from "./pendientes";
import { EnEspera } from "./en-espera";
import { cambiarEspera, dejarEnEspera, escucharEspera, esperaServidor, leerEspera, MAX_ESPERA, sacarDeEspera, type VentaEspera } from "@/lib/panel/ventas-espera";
import { CobroQR } from "./cobro-qr";
import { crearCobroQR, resolverDevolucion, resolverParte, type DetalleCobro } from "@/app/panel/mercadopago/acciones";
import { precioEnLista, textoAjuste, type ListaPrecios } from "@/lib/panel/listas";
import { aplicarPromos, hoyEnArgentina, type Promo } from "@/lib/panel/promos-mostrador";
import { alCobrar, escucharImpresora, esDirecta, impresoraServidor, imprimirTicket, leerImpresora } from "@/lib/panel/impresora";
import type { DatosTicket } from "@/lib/panel/ticket";
import { cantidadDe, importe, porUnidad, redondear3, sumarCantidades, textoCantidad, vaSuelto } from "@/lib/panel/peso";
import { CampoCantidad } from "@/components/gestion/campo-cantidad";
import { ENVIO, esEnvio, paraCuando, type Encargo } from "@/lib/panel/encargos";
import { guardarEncargo } from "@/app/panel/pedidos/acciones";
import { FormEncargo, type Conocido, type DatosForm } from "./form-encargo";
import { PedirPeso } from "@/components/gestion/pedir-peso";
import { guardarPresupuesto } from "@/app/panel/presupuestos/acciones";
import { fechaVence, numeroPresupuesto, type Presupuesto } from "@/lib/panel/presupuestos";
import { FormPresupuesto, type DatosFormPresupuesto } from "./form-presupuesto";

export type ProductoMostrador = {
  id: number;
  nombre: string;
  precio: number | null;
  stock: number | null;
  unidad?: string; // "kg", "metro" o "litro": al tocarlo se pone cuánto pesa
  exacto: boolean; // con cantidad exacta (los de hay/poco, a consultar o a pedido no bajan stock)
  alcanza?: { cuanto: number; limita: string } | null; // se arma al vender: para cuántos dan los ingredientes
  codigo: string | null;
  grupo: string | null;
  texto: string; // nombre, marca, código… para buscar
  activo: boolean;
  minimo: number | null;
  marca?: string | null;
  medida?: string | null; // también el talle
  color?: string | null;
  material?: string | null;
  ubicacion?: string | null; // dónde está en el local
};
export type VentaHoy = {
  id: number;
  numero: number;
  total: number;
  medio: MedioPago;
  medio2?: string | null; // pagada con dos medios: monto2 va con este
  monto2?: number | null;
  hora: string;
  anulada: boolean;
  detalle: string;
  cliente?: string | null;
  fecha?: string; // AAAA-MM-DD (para separar las de hoy)
  hoy?: boolean;
  vendedor?: string | null; // solo se lo pasan al dueño
  absorbido?: number;
  devuelto?: number;
  cobroMP?: number; // lo que pagó con el QR de Mercado Pago (se puede devolver al anular)
};
// Un cobro de Mercado Pago que se pagó pero no quedó registrado como venta
// (por ejemplo, se cerró la pantalla mientras esperaba).
export type CobroSinVenta = { id: number; monto: number; creado: string; medio: MedioPago; detalle: DetalleCobro };

// Falta devolverle al cliente lo que pagó con Mercado Pago: una venta anulada
// (id del cobro) o, con "parte", productos sueltos (id de la devolución).
export type CobroSinDevolver = { id: number; monto: number; venta: number; parte?: boolean };

export type ClienteMostrador = { id: number; nombre: string; saldo: number; limite: number | null; telefono?: string | null; lista?: number | null };
type Ultima = { numero: number; total: number; absorbido: number; pagos: Parte[]; lineas: { nombre: string; cantidad: number; unidad?: string; importe: number }[]; cliente: { nombre: string; telefono?: string | null } | null; ticket: DatosTicket };

// El pedido para llevar o con envío que se anota, se cambia o se cobra.
export type PedidoMostrador = { encargo: Encargo | null; modo: "nuevo" | "cambiar" | "cobrar" | "entregar" };

// El presupuesto que se hace, se cambia o se cobra.
export type PresupuestoMostrador = { presupuesto: Presupuesto | null; modo: "nuevo" | "cambiar" | "vender" };

type Linea = { clave: string; producto?: ProductoMostrador; nombre: string; cantidad: number; precio: number; etiquetas?: string[] }; // etiquetas: las de balanza ya leídas

const POR_TANDA = 25; // productos que se ven de entrada (después, "Ver más")

type Orden = "nombre" | "barato" | "caro" | "stock";
type Filtros = Record<Caracteristica, string> & { grupo: string; stock: "" | "con" | "bajo" | "sin"; hasta: string; orden: Orden };
const SIN_FILTROS: Filtros = { marca: "", talle: "", medida: "", color: "", material: "", grupo: "", stock: "", hasta: "", orden: "nombre" };

// Venta de mostrador: todos los productos a la vista para tocar (o buscar, o
// leer el código de barras con la pistola), elegir cómo pagó (o fiarle a un
// cliente) y cobrar. Baja el mismo stock que las reservas de VeciRed.
export function Mostrador(props: Omit<ComponentProps<typeof MostradorAdentro>, "alTerminar">) {
  // La pantalla queda en memoria al irse: al guardar un presupuesto se arranca
  // de cero, para que al volver no siga cargado.
  const [vuelta, setVuelta] = useState(0);
  return <MostradorAdentro key={vuelta} {...props} alTerminar={() => setVuelta((v) => v + 1)} />;
}

function MostradorAdentro({
  alTerminar,
  comercioId,
  comercioNombre,
  comercioDatos,
  productos,
  ventasHoy,
  clientes,
  puedeAnular = true,
  conFiado = true,
  conClientes = true,
  conTicket = true,
  turno = "no-usa",
  verVendedor = false,
  puedeCargar = false,
  conMP = false,
  conFactura = false,
  cobrosSinVenta = [],
  sinDevolver = [],
  listas = [],
  promos = [],
  masVendidos = [],
  conEspera = false,
  conDosMedios = false,
  conCambios = false,
  redondeo = 0,
  balanza = [],
  pedidoInicial = null,
  conEncargos = false,
  presupuestoInicial = null,
  conPresupuestos = false,
  conocidos = [],
  prometido = {},
}: {
  alTerminar: () => void;
  comercioId: number;
  comercioNombre: string;
  comercioDatos?: { direccion: string | null; whatsapp: string | null }; // para el ticket
  productos: ProductoMostrador[];
  ventasHoy: VentaHoy[];
  clientes: ClienteMostrador[];
  puedeAnular?: boolean; // los empleados no anulan ventas (el dueño y los encargados, sí)
  conFiado?: boolean;
  conClientes?: boolean; // el comercio usa "Clientes y cuenta corriente" (Mi gestión)
  turno?: "no-usa" | "abierto" | "cerrado"; // turnos por cajero: cerrado, no se cobra
  conTicket?: boolean; // el comercio usa "Ticket y cajón" (Mi gestión)
  verVendedor?: boolean; // solo el dueño ve quién hizo cada venta
  puedeCargar?: boolean; // puede cargar productos (guardar un código nuevo)
  conMP?: boolean; // tiene Mercado Pago conectado: "QR" muestra el QR con el monto
  conFactura?: boolean; // VeciRed tiene la factura de ARCA habilitada: ofrece "Hacer factura"
  cobrosSinVenta?: CobroSinVenta[];
  sinDevolver?: CobroSinDevolver[];
  listas?: ListaPrecios[]; // listas de precios (mayorista, etc.)
  balanza?: FormatoBalanza[]; // cómo son las etiquetas de su balanza (vacío: no usa)
  redondeo?: number; // de a cuánto baja el total en efectivo (0: no redondea)
  pedidoInicial?: PedidoMostrador | null; // se abrió desde Pedidos y envíos
  conEncargos?: boolean; // el comercio usa "Pedidos para llevar y con envío"
  presupuestoInicial?: PresupuestoMostrador | null; // se abrió desde Presupuestos
  conPresupuestos?: boolean; // el comercio usa "Presupuestos"
  conocidos?: Conocido[]; // datos de pedidos anteriores
  prometido?: Record<number, number>; // cuánto de cada producto está en pedidos sin cobrar
  masVendidos?: number[]; // ids de lo que más se vende (vacío: no usa la función)
  conCambios?: boolean; // cambiar un producto por otro en un paso (Mi gestión)
  conDosMedios?: boolean; // puede cobrar una parte con cada medio (Mi gestión)
  conEspera?: boolean; // puede dejar una venta en espera (Mi gestión)
  promos?: Promo[]; // promos activas (2x1, combos, descuentos): las aplica la base al registrar
}) {
  const [busca, setBusca] = useState("");
  const [filtros, setFiltros] = useState<Filtros>(SIN_FILTROS);
  const [verFiltros, setVerFiltros] = useState(false);
  const [cuantos, setCuantos] = useState(POR_TANDA);
  const [devolver, setDevolver] = useState<false | "devolver" | "cambiar">(false);
  const [verHoy, setVerHoy] = useState(8);
  // Lo que el comercio no cobra porque no tiene cambio (queda anotado y lo descuenta la caja).
  const [absorbido, setAbsorbido] = useState("");
  const conCodigo = useConCodigo();
  const router = useRouter();
  const [pedido, setPedido] = useState<PedidoMostrador | null>(pedidoInicial);
  const [volverAPedidos, setVolverAPedidos] = useState(false);
  const delPedido = pedidoInicial?.encargo;
  const [presu, setPresu] = useState<PresupuestoMostrador | null>(presupuestoInicial);
  const delPresu = presupuestoInicial?.presupuesto;
  const inicial = delPedido ?? delPresu; // de dónde salen los productos con que se abre
  const [lineas, setLineas] = useState<Linea[]>(() =>
    (inicial?.items ?? []).map((i, n) => {
      const producto = i.producto ? productos.find((p) => p.id === i.producto) : undefined;
      return { clave: producto ? `p${producto.id}` : esEnvio(i) ? "envio" : `l${n}`, producto, nombre: i.nombre, cantidad: i.cantidad, precio: i.precio };
    }),
  );
  const [medio, setMedio] = useState<MedioPago>(() => (inicial?.medio && (inicial.medio !== "fiado" || conFiado) ? (inicial.medio as MedioPago) : "efectivo"));
  // Dos medios de pago: "parte" es lo que pone con el primero; el resto va con el segundo.
  const [segundo, setSegundo] = useState<MedioPago | null>(null);
  const [parte, setParte] = useState("");
  // Con cuánto paga (solo efectivo), para calcular el vuelto.
  const [pagaCon, setPagaCon] = useState(delPedido?.pagaCon ? String(Math.round(delPedido.pagaCon)) : "");
  const [clienteId, setClienteId] = useState<number | null>(conClientes ? (inicial?.cliente ?? null) : null);
  // Con qué lista de precios se cobra (null = precio normal).
  const [listaId, setListaId] = useState<number | null>(inicial?.lista ?? null);
  const lista = listas.find((l) => l.id === listaId) ?? null;
  const precioDe = (p: ProductoMostrador, l: ListaPrecios | null = lista) => precioEnLista(p.precio, l, l?.fijos?.[p.id]) ?? 0;
  // Cambiar de lista: los productos ya sumados pasan al precio de la lista nueva.
  const elegirLista = (id: number | null) => {
    const nueva = listas.find((l) => l.id === id) ?? null;
    setListaId(nueva?.id ?? null);
    setLineas((ls) => ls.map((x) => (x.producto ? { ...x, precio: precioDe(x.producto, nueva) } : x)));
  };
  // Elegir un cliente con su lista la pone sola.
  const elegirCliente = (id: number | null) => {
    setClienteId(id);
    const c = [...clientes, ...extraClientes].find((x) => x.id === id);
    if (c?.lista && listas.some((l) => l.id === c.lista)) elegirLista(c.lista);
  };
  const [nuevoCliente, setNuevoCliente] = useState(false);
  const [extraClientes, setExtraClientes] = useState<ClienteMostrador[]>([]);
  const [aviso, setAviso] = useState<{ tono: "bien" | "mal"; texto: string } | null>(null);
  const [cobrando, empezar] = useTransition();
  const [qr, setQr] = useState<{ id: number; texto: string; monto: number } | null>(null);
  const [cobrosHechos, setCobrosHechos] = useState<number[]>([]);
  const [anulando, setAnulando] = useState<VentaHoy | null>(null);
  const [devolverMP, setDevolverMP] = useState(true); // al anular una cobrada con QR
  const [libre, setLibre] = useState<{ nombre: string; precio: string } | null>(null);
  // Un código de barras leído que ningún producto tiene.
  const [codigoNuevo, setCodigoNuevo] = useState<{ codigo: string; etiqueta?: LecturaEtiqueta } | null>(null);
  const [avisoEtiqueta, setAvisoEtiqueta] = useState<{ tono: "bien" | "mal"; texto: string } | null>(null);
  // La última venta cobrada, para mandar o imprimir el comprobante.
  const [ultima, setUltima] = useState<Ultima | null>(null);
  // La impresora de tickets de este equipo (Impresora y cajón).
  const impresora = useSyncExternalStore(escucharImpresora, leerImpresora, impresoraServidor);
  const [errorImpresora, setErrorImpresora] = useState<string | null>(null);
  // La venta ya quedó registrada: si la impresora falla, solo se avisa.
  // Va un instante después, para que la pantalla ya muestre la venta cobrada
  // (la ventana de imprimir la deja congelada mientras está abierta).
  const conImpresora = (trabajo: () => Promise<{ error?: string }>) => {
    setErrorImpresora(null);
    setTimeout(() => trabajo().then((r) => setErrorImpresora(r.error ?? null)), 60);
  };
  const campo = useRef<HTMLInputElement>(null);
  const zonaCobro = useRef<HTMLDivElement>(null);

  const todosClientes = useMemo(() => [...clientes, ...extraClientes.filter((e) => !clientes.some((c) => c.id === e.id))], [clientes, extraClientes]);
  const cliente = todosClientes.find((c) => c.id === clienteId) ?? null;

  // Marca, talle, medida, color y material de cada producto (de la ficha o, si falta, del nombre).
  const datos = useMemo(() => new Map(productos.map((p) => [p.id, caracteristicas(p)])), [productos]);
  // Opciones de cada filtro, con cuántos productos tiene cada una.
  const opciones = useMemo(() => {
    const o = {} as Record<Caracteristica | "grupo", [string, number][]>;
    for (const k of [...CARACTERISTICAS.map((c) => c.k), "grupo" as const]) {
      const cuenta = new Map<string, number>();
      for (const p of productos) {
        const v = k === "grupo" ? (p.grupo ?? "").trim() : (datos.get(p.id)?.[k] ?? "");
        if (v) cuenta.set(v, (cuenta.get(v) ?? 0) + 1);
      }
      o[k] = [...cuenta.entries()].sort((a, b) => (k === "grupo" ? a[0].localeCompare(b[0], "es", { numeric: true }) : ordenarOpciones(k, a[0], b[0])));
    }
    return o;
  }, [productos, datos]);
  const filtrosUsados = CARACTERISTICAS.filter(({ k }) => filtros[k]).length + (filtros.grupo ? 1 : 0) + (filtros.stock ? 1 : 0) + (filtros.hasta ? 1 : 0);
  const faltanDatos = CARACTERISTICAS.filter(({ k }) => !opciones[k].length).map(({ t }) => t.toLowerCase());

  // Todos los productos (los visibles en la web primero), filtrados por lo que se escribe y los filtros.
  const { lista: filtrados, ...hallado } = useMemo(() => {
    const hasta = Number(filtros.hasta) || 0;
    const estado = (p: ProductoMostrador) => (!p.exacto ? "con" : (p.stock ?? 0) <= 0 ? "sin" : (p.stock ?? 0) <= (p.minimo ?? 0) ? "bajo" : "con");
    const orden = productos
      .filter(
        (p) =>
          CARACTERISTICAS.every(({ k }) => !filtros[k] || datos.get(p.id)?.[k] === filtros[k]) &&
          (!filtros.grupo || (p.grupo ?? "").trim() === filtros.grupo) &&
          (!filtros.stock || (filtros.stock === "con" ? estado(p) !== "sin" : estado(p) === filtros.stock)) &&
          (!hasta || (p.precio ?? 0) <= hasta),
      )
      .sort((a, b) => {
        if (filtros.orden === "barato") return (a.precio ?? Infinity) - (b.precio ?? Infinity);
        if (filtros.orden === "caro") return (b.precio ?? -1) - (a.precio ?? -1);
        if (filtros.orden === "stock") return (a.exacto ? (a.stock ?? 0) : Infinity) - (b.exacto ? (b.stock ?? 0) : Infinity);
        return Number(b.activo) - Number(a.activo) || a.nombre.localeCompare(b.nombre, "es");
      });
    return buscarCorrigiendo(orden, (p) => `${p.texto} ${Object.values(datos.get(p.id) ?? {}).join(" ")}`, busca);
  }, [busca, filtros, productos, datos]);
  const enLista = filtrados.slice(0, cuantos);
  // Los botones de lo más vendido: mientras no se esté buscando ni filtrando.
  const frecuentes =
    busca.trim() || filtrosUsados
      ? []
      : masVendidos.flatMap((id) => {
          const p = productos.find((x) => x.id === id);
          return p ? [p] : [];
        });
  const filtrar = <K extends keyof Filtros>(k: K, v: Filtros[K]) => {
    setFiltros((x) => ({ ...x, [k]: v }));
    setCuantos(POR_TANDA);
  };

  // Con el QR de Mercado Pago el monto lo cobra la app entero: no se combina. Tampoco la cuenta corriente.
  const puedeDos = conDosMedios && medio !== "fiado" && !(medio === "qr" && conMP) && !presu && !(pedido && !(pedido.modo === "cobrar" || pedido.modo === "entregar"));
  const segundos = MEDIOS_PARA_ELEGIR.filter((m) => m.v !== medio && !(m.v === "qr" && conMP));
  const medio2 = segundo && puedeDos ? (segundos.find((m) => m.v === segundo) ?? segundos[0]).v : null;

  const bruto = Math.round(lineas.reduce((t, l) => t + importe(l.precio, l.cantidad), 0) * 100) / 100;
  // Las promos, con la misma cuenta que hace la base al registrar la venta.
  const comoPaga = `${medio}${medio2 ? `+${medio2}` : ""}`;
  const conPromos = useMemo(
    () => aplicarPromos(lineas.map((l) => ({ producto: l.producto?.id ?? null, cantidad: l.cantidad, precio: l.precio })), promos, { medio: comoPaga, ...hoyEnArgentina() }),
    [lineas, promos, comoPaga],
  );
  const total = Math.round((bruto - conPromos.descuento) * 100) / 100;
  // Lo que no se cobra: el redondeo en efectivo (solo) y lo que se perdona por no tener cambio (a mano).
  const nRedondeo = medio === "efectivo" && !medio2 ? redondeoDe(total, redondeo) : 0;
  const nSinCambio = medio === "fiado" || medio2 ? 0 : Math.max(0, Math.min(total - nRedondeo, Number(absorbido.replace(",", ".")) || 0));
  const nAbsorbido = Math.round((nRedondeo + nSinCambio) * 100) / 100;
  const aCobrar = Math.round((total - nAbsorbido) * 100) / 100;
  const monto2 = medio2 ? restoDe(total, parte) : null;
  const partes: Parte[] = partesPago({ total, medio_pago: medio, medio2, monto2 });
  // La parte que paga en efectivo: de ahí sale el vuelto.
  const enEfectivo = medio2 ? (monto2 == null ? 0 : (partes.find((p) => p.medio === "efectivo")?.monto ?? 0)) : medio === "efectivo" ? aCobrar : 0;
  const vuelto = enEfectivo > 0 ? calcularVuelto(enEfectivo, Number(pagaCon)) : null;
  const cuanto = sumarCantidades(lineas.filter((l) => l.clave !== "envio").map((l) => ({ cantidad: l.cantidad, unidad: l.producto?.unidad })));
  const enVenta = (id: number) => lineas.find((l) => l.producto?.id === id)?.cantidad ?? 0;

  // Lo que va por peso: primero se pregunta cuánto.
  const [pesando, setPesando] = useState<ProductoMostrador | null>(null);
  function sumarPesado(p: ProductoMostrador, cantidad: number) {
    setLineas((ls) => {
      const ya = ls.find((l) => l.producto?.id === p.id);
      if (ya) return ls.map((l) => (l === ya ? { ...l, cantidad: Math.min(9999, redondear3(l.cantidad + cantidad)) } : l));
      return [...ls, { clave: `p${p.id}`, producto: p, nombre: p.nombre, cantidad, precio: precioDe(p) }];
    });
    setPesando(null);
    campo.current?.focus();
  }

  // Una etiqueta de la balanza: suma el producto con el peso (o el importe) que trae.
  function sumarEtiqueta(p: ProductoMostrador, l: LecturaEtiqueta): RespuestaLector {
    setAviso(null);
    const r = cantidadDeEtiqueta(l, p);
    if ("error" in r) {
      setAvisoEtiqueta({ tono: "mal", texto: r.error });
      return r;
    }
    const repetida = lineas.some((x) => x.etiquetas?.includes(l.codigo));
    setLineas((ls) => {
      const ya = ls.find((x) => x.producto?.id === p.id);
      if (ya) return ls.map((x) => (x === ya ? { ...x, cantidad: Math.min(9999, redondear3(x.cantidad + r.cantidad)), etiquetas: [...(x.etiquetas ?? []), l.codigo] } : x));
      return [...ls, { clave: `p${p.id}`, producto: p, nombre: p.nombre, cantidad: r.cantidad, precio: precioDe(p), etiquetas: [l.codigo] }];
    });
    const que = cantidadDe(r.cantidad, p.unidad, p.nombre);
    const cobra = importe(precioDe(p), r.cantidad);
    const difiere = l.valor !== "peso" && Math.abs(cobra - l.cuanto) >= 1 ? ` (la etiqueta dice ${textoValor(l)})` : "";
    setAvisoEtiqueta(
      repetida
        ? { tono: "mal", texto: `Sumaste ${que}, pero esa misma etiqueta ya estaba en la venta. Si no son dos paquetes iguales, corregí la cantidad.` }
        : { tono: "bien", texto: `Sumaste ${que}: ${plataExacta(cobra)}${difiere}.` },
    );
    return repetida ? `${que} (ojo: etiqueta repetida)` : que;
  }
  // null: no es una etiqueta de la balanza del comercio.
  function porEtiqueta(codigo: string): { respuesta: RespuestaLector } | null {
    const l = leerEtiqueta(codigo, balanza);
    if (!l) return null;
    const p = productoDeEtiqueta(productos, l);
    if (p) return { respuesta: sumarEtiqueta(p, l) };
    setAvisoEtiqueta(null);
    setCodigoNuevo({ codigo: l.producto, etiqueta: l });
    return { respuesta: { error: `Ningún producto tiene el número ${l.producto} de la balanza. Tocá “Listo” para ponérselo.` } };
  }

  function agregar(p: ProductoMostrador, limpiar = false) {
    setAviso(null);
    setAvisoEtiqueta(null);
    if (vaSuelto(p.unidad)) {
      setPesando(p);
      if (limpiar) setBusca("");
      return;
    }
    setLineas((ls) => {
      const ya = ls.find((l) => l.producto?.id === p.id);
      if (ya) return ls.map((l) => (l === ya ? { ...l, cantidad: Math.min(9999, l.cantidad + 1) } : l));
      return [...ls, { clave: `p${p.id}`, producto: p, nombre: p.nombre, cantidad: 1, precio: precioDe(p) }];
    });
    if (limpiar) {
      setBusca("");
      campo.current?.focus();
    }
  }

  // Enter: si es un código de barras exacto (pistola lectora) o hay un solo resultado, se agrega.
  function enter() {
    const t = normalizar(busca).replace(/\s/g, "");
    const porCodigo = t ? productos.find((p) => p.codigo && normalizar(p.codigo).replace(/\s/g, "") === t) : undefined;
    if (porCodigo) return agregar(porCodigo, true);
    if (porEtiqueta(t)) {
      setBusca("");
      campo.current?.focus();
      return;
    }
    if (filtrados.length === 1 && !hallado.aprox) return agregar(filtrados[0], true);
    // Parece un código de barras (solo números) y no hay ningún producto así.
    if (!filtrados.length && /^\d{6,14}$/.test(t)) {
      setAvisoEtiqueta(null);
      setCodigoNuevo({ codigo: t });
      setBusca("");
    }
  }

  // Con la cámara: suma el producto con ese código (devuelve su nombre para el aviso).
  function porCamara(codigo: string): RespuestaLector {
    const t = normalizar(codigo).replace(/\s/g, "");
    const p = productos.find((x) => x.codigo && normalizar(x.codigo).replace(/\s/g, "") === t);
    const etiqueta = p ? null : porEtiqueta(t);
    if (etiqueta) return etiqueta.respuesta;
    if (!p) {
      setAvisoEtiqueta(null);
      setCodigoNuevo({ codigo: codigo.trim() });
      return null;
    }
    agregar(p);
    return p.nombre;
  }

  const cambiar = (clave: string, cambio: Partial<Linea>) => setLineas((ls) => ls.map((l) => (l.clave === clave ? { ...l, ...cambio } : l)));
  const sacar = (clave: string) => setLineas((ls) => ls.filter((l) => l.clave !== clave));

  function agregarLibre() {
    if (!libre) return;
    const precio = Number(libre.precio.replace(",", "."));
    if (!Number.isFinite(precio) || precio < 0) return setAviso({ tono: "mal", texto: "Poné un precio válido para el ítem." });
    setLineas((ls) => [...ls, { clave: `l${Date.now()}`, nombre: libre.nombre.trim() || "Varios", cantidad: 1, precio }]);
    setLibre(null);
  }

  const pasaLimite = medio === "fiado" && cliente?.limite != null && cliente.saldo + total > cliente.limite;
  const opcionesPago = [...MEDIOS_PARA_ELEGIR.map((m) => ({ v: m.v as MedioPago, t: `${m.icono} ${m.t}` })), ...(conFiado ? [{ v: "fiado" as MedioPago, t: "📒 Cta. corriente" }] : [])];


  const itemsVenta = (): ItemVenta[] => lineas.map((l) => (l.producto ? { producto: l.producto.id, cantidad: l.cantidad, precio: l.precio } : { nombre: l.nombre, cantidad: l.cantidad, precio: l.precio }));

  // El costo de envío es un renglón más de la venta.
  const envio = lineas.find((l) => l.clave === "envio")?.precio ?? null;
  const cambiarEnvio = (n: number | null) =>
    setLineas((ls) => {
      const resto = ls.filter((l) => l.clave !== "envio");
      return n ? [...resto, { clave: "envio", nombre: ENVIO, cantidad: 1, precio: n }] : resto;
    });
  const cobroDeEncargo = pedido?.encargo && (pedido.modo === "cobrar" || pedido.modo === "entregar") ? { id: pedido.encargo.id, entregado: pedido.modo === "entregar" } : null;

  function guardarPedido(d: DatosForm) {
    setAviso(null);
    if (!lineas.some((l) => l.clave !== "envio")) return setAviso({ tono: "mal", texto: "Sumá al menos un producto al pedido." });
    if (medio === "fiado" && !cliente) return setAviso({ tono: "mal", texto: "Si va a cuenta corriente, elegí de qué cliente." });
    empezar(async () => {
      try {
        const r = await guardarEncargo(
          comercioId,
          pedido?.encargo?.id ?? null,
          { ...d, cliente: clienteId, lista: listaId, medio, pagaCon: medio === "efectivo" ? Number(pagaCon) || null : null, total: Math.round((total - nRedondeo) * 100) / 100 },
          itemsVenta(),
        );
        if (r.error) return setAviso({ tono: "mal", texto: r.error });
        if (pedido?.encargo) return router.push("/panel/pedidos");
        setPedido(null);
        setLineas([]);
        setMedio("efectivo");
        setPagaCon("");
        setAbsorbido("");
        setSegundo(null);
        setParte("");
        setClienteId(null);
        setListaId(null);
        setUltima(null);
        setVolverAPedidos(true);
        setAviso({ tono: "bien", texto: `Pedido N.º ${r.numero} de ${d.nombre} anotado. El stock baja cuando lo cobrás.` });
      } catch {
        setAviso({ tono: "mal", texto: "Sin conexión no se puede guardar el pedido. Probá de nuevo cuando vuelva internet." });
      }
    });
  }

  // Ventas en espera: se guarda la actual y se atiende al siguiente.
  const todasEnEspera = useSyncExternalStore(escucharEspera, leerEspera, esperaServidor);
  const enEspera = conEspera ? todasEnEspera.filter((v) => v.comercio === comercioId) : [];
  const paraEspera = (): VentaEspera => ({
    id: idPendiente(),
    comercio: comercioId,
    desde: new Date().toISOString(),
    lineas: lineas.map((l) => ({ producto: l.producto?.id ?? null, nombre: l.nombre, cantidad: l.cantidad, precio: l.precio, etiquetas: l.etiquetas })),
    total,
    cliente: clienteId,
    clienteNombre: cliente?.nombre ?? null,
    lista: listaId,
  });
  const empezarCon = (v: VentaEspera | null) => {
    setLineas(
      (v?.lineas ?? []).map((l, n) => {
        const producto = l.producto ? productos.find((p) => p.id === l.producto) : undefined;
        return { clave: producto ? `p${producto.id}` : `e${n}-${v!.id}`, producto, nombre: l.nombre, cantidad: l.cantidad, precio: l.precio, etiquetas: l.etiquetas };
      }),
    );
    setClienteId(v?.cliente != null && todosClientes.some((c) => c.id === v.cliente) ? v.cliente : null);
    setListaId(v?.lista != null && listas.some((l) => l.id === v.lista) ? v.lista : null);
    setMedio("efectivo");
    setPagaCon("");
    setAbsorbido("");
    setSegundo(null);
    setParte("");
    setUltima(null);
    setVolverAPedidos(false);
    setAvisoEtiqueta(null);
  };
  const NO_GUARDA = "Este navegador no deja guardar la venta. La dejamos como estaba.";
  function ponerEnEspera() {
    if (!lineas.length) return;
    if (enEspera.length >= MAX_ESPERA) return setAviso({ tono: "mal", texto: `Ya tenés ${MAX_ESPERA} ventas en espera: cobrá o borrá alguna.` });
    if (!dejarEnEspera(paraEspera())) return setAviso({ tono: "mal", texto: NO_GUARDA });
    empezarCon(null);
    setAviso({ tono: "bien", texto: "La venta quedó en espera. Cuando vuelva el cliente, tocá Retomar." });
    campo.current?.focus();
  }
  // Si hay otra venta empezada, queda en espera en su lugar: no se pierde ninguna.
  function retomar(v: VentaEspera) {
    const cambia = lineas.length > 0;
    if (!cambiarEspera(v.id, cambia ? paraEspera() : null)) return setAviso({ tono: "mal", texto: NO_GUARDA });
    empezarCon(v);
    setAviso(cambia ? { tono: "bien", texto: "Retomaste la venta. La que estabas haciendo quedó en espera." } : null);
  }

  const listaEnEspera = enEspera.length ? <EnEspera ventas={enEspera} alRetomar={retomar} alBorrar={(v) => sacarDeEspera(v.id)} bloqueada={!!pedido || !!presu || !!qr || cobrando} /> : null;

  const haciendoPresu = !!presu && presu.modo !== "vender";
  const presuVendido = presu?.modo === "vender" ? presu.presupuesto?.id : undefined;

  function guardarPresu(d: DatosFormPresupuesto) {
    setAviso(null);
    if (!lineas.length) return setAviso({ tono: "mal", texto: "Sumá al menos un producto al presupuesto." });
    empezar(async () => {
      try {
        const r = await guardarPresupuesto(comercioId, presu?.presupuesto?.id ?? null, { ...d, cliente: clienteId, lista: listaId, medio, total }, itemsVenta());
        if (r.error || !r.numero) return setAviso({ tono: "mal", texto: r.error ?? "No pudimos guardar el presupuesto. Probá de nuevo." });
        startTransition(() => {
          router.push(`/panel/presupuestos/${r.numero}`);
          alTerminar();
        });
      } catch {
        setAviso({ tono: "mal", texto: "Sin conexión no se puede guardar el presupuesto. Probá de nuevo cuando vuelva internet." });
      }
    });
  }

  function cobrar() {
    if (!lineas.length) return;
    if (haciendoPresu) return setAviso({ tono: "mal", texto: "Estás haciendo un presupuesto: guardalo, o tocá “Cancelar” para cobrar ahora." });
    // Con el formulario del pedido abierto, F4 no cobra por error.
    if (pedido && !cobroDeEncargo) return setAviso({ tono: "mal", texto: pedido.encargo ? "Estás cambiando un pedido: guardá los cambios y cobralo desde Pedidos." : "Estás anotando un pedido: guardalo, o tocá “No es un pedido” para cobrar ahora." });
    if (turno === "cerrado") return setAviso({ tono: "mal", texto: "Para cobrar, primero abrí el turno (arriba de todo)." });
    if (medio === "fiado" && !cliente) return setAviso({ tono: "mal", texto: "Para cobrarlo a cuenta corriente, elegí el cliente." });
    if (medio2 && monto2 == null) return setAviso({ tono: "mal", texto: `Poné cuánto paga con ${nombreMedio(medio).toLowerCase()}: tiene que ser menos que ${plataExacta(total)}.` });
    if (medio === "qr" && conMP) return pedirQR();
    registrar(medio);
  }

  // QR de Mercado Pago con el monto: la venta se registra cuando se paga.
  function pedirQR() {
    setAviso(null);
    const monto = aCobrar;
    if (monto <= 0) return setAviso({ tono: "mal", texto: "No hay nada para cobrar con QR." });
    empezar(async () => {
      try {
        const r = await crearCobroQR(comercioId, monto, { items: itemsVenta(), cliente: clienteId, absorbido: nAbsorbido, lista: listaId, encargo: cobroDeEncargo });
        if (r.error || !r.id || !r.qr) return setAviso({ tono: "mal", texto: r.error ?? "No pudimos crear el QR. Probá de nuevo." });
        setQr({ id: r.id, texto: r.qr, monto });
      } catch {
        setAviso({ tono: "mal", texto: "Sin conexión no se puede cobrar con QR. Probá de nuevo o elegí otro medio." });
      }
    });
  }

  // Un cobro de Mercado Pago que quedó pagado sin venta: se registra ahora.
  function registrarCobro(c: CobroSinVenta) {
    setAviso(null);
    empezar(async () => {
      try {
        const r = await conCodigo(() => registrarVenta(comercioId, c.detalle.items, c.medio, c.detalle.cliente, c.detalle.absorbido ?? 0, c.id, c.detalle.lista ?? null, c.detalle.encargo ?? null));
        if (r.error) return setAviso({ tono: "mal", texto: r.error });
        setCobrosHechos((x) => [...x, c.id]);
        setAviso({ tono: "bien", texto: `Venta N.º ${String(r.numero ?? "").padStart(5, "0")} registrada: ${plataExacta(r.total ?? c.monto)}, cobrada con Mercado Pago.` });
      } catch {
        setAviso({ tono: "mal", texto: "No pudimos registrar la venta. Probá de nuevo." });
      }
    });
  }

  function registrar(medio: MedioPago, cobro?: number) {
    const abs = nAbsorbido;
    const dos = !cobro && medio2 && monto2 != null ? { medio: medio2, monto: monto2 } : null;
    const pagos = (t: number) => partesPago({ total: t, medio_pago: medio, medio2: dos?.medio, monto2: dos?.monto });
    const conEfectivo = medio === "efectivo" || dos?.medio === "efectivo";
    setAviso(null);
    const items = itemsVenta();
    const ticket = (numero: number | null, totalVenta: number): DatosTicket => ({
      comercio: comercioNombre,
      ...comercioDatos,
      numero,
      fecha: new Date().toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).replace(",", ""),
      items: lineas.map((l, i) => {
        const descuento = conPromos.lineas[i]?.descuento ?? 0;
        return { nombre: l.nombre, cantidad: l.cantidad, unidad: l.producto?.unidad, precio: l.precio, importe: importe(l.precio, l.cantidad) - descuento, descuento, promo: conPromos.lineas[i]?.etiquetas.join(" + ") || null };
      }),
      total: totalVenta,
      descuento: conPromos.descuento,
      absorbido: abs,
      medio: nombreMedio(medio),
      pagos: dos ? pagos(totalVenta) : undefined,
      cliente: cliente?.nombre ?? null,
      pagaCon: conEfectivo && vuelto != null ? Number(pagaCon) : null,
      vuelto,
    });
    // Sin internet (o si se corta al mandarla): queda guardada en este equipo
    // y se registra sola cuando vuelve la conexión.
    const guardarSinConexion = (dudosa: boolean) => {
      sumarPendiente({
        id: idPendiente(),
        comercio: comercioId,
        items,
        medio,
        cliente: clienteId,
        clienteNombre: cliente?.nombre ?? null,
        lista: listaId,
        total,
        absorbido: abs,
        segundo: dos,
        encargo: cobroDeEncargo,
        creada: new Date().toISOString(),
        dudosa,
      });
      const suTicket = ticket(null, total);
      if (conTicket) conImpresora(() => alCobrar(suTicket, conEfectivo));
      setUltima(null);
      setPedido(null);
      setPresu(null);
      setLineas([]);
      setMedio("efectivo");
      setPagaCon("");
      setAbsorbido("");
      setSegundo(null);
      setParte("");
      setClienteId(null);
      setListaId(null);
      setAviso({ tono: "bien", texto: `Sin internet: la venta de ${plataExacta(aCobrar)} quedó guardada en este equipo. Se registra sola cuando vuelva la conexión.` });
      campo.current?.focus();
    };
    // Ya cobrado con Mercado Pago: no se guarda en el equipo (queda en "cobros sin registrar").
    const sinConexionCobrado = () =>
      setAviso({ tono: "mal", texto: "El cliente ya pagó con Mercado Pago, pero sin internet no se pudo registrar la venta. Cuando vuelva la conexión, recargá la página: va a aparecer arriba para registrarla." });
    if (typeof navigator !== "undefined" && !navigator.onLine) return cobro ? sinConexionCobrado() : guardarSinConexion(false);
    empezar(async () => {
      let r: Awaited<ReturnType<typeof registrarVenta>>;
      try {
        r = await conCodigo(() => registrarVenta(comercioId, items, medio, clienteId, abs, cobro, listaId, cobroDeEncargo, presuVendido, dos));
      } catch (e) {
        if (cobro) return sinConexionCobrado();
        if (esFaltaDeConexion(e)) return guardarSinConexion(true);
        return setAviso({ tono: "mal", texto: "No pudimos registrar la venta. Probá de nuevo." });
      }
      if (r.error) return setAviso({ tono: "mal", texto: r.error });
      // Lo que quedó bajo el mínimo con esta venta (el aviso también le llega al dueño a la campanita).
      const bajos = lineas
        .filter((l) => l.producto?.exacto)
        .filter((l) => {
          const queda = Math.max(0, redondear3((l.producto!.stock ?? 0) - l.cantidad));
          return queda <= (l.producto!.minimo ?? 0) && (l.producto!.stock ?? 0) > (l.producto!.minimo ?? 0);
        })
        .map((l) => l.nombre);
      const suTicket = ticket(r.numero ?? null, r.total ?? total);
      if (conTicket) conImpresora(() => alCobrar(suTicket, conEfectivo));
      setUltima({
        ticket: suTicket,
        numero: r.numero ?? 0,
        total: r.total ?? total,
        absorbido: abs,
        pagos: pagos(r.total ?? total),
        lineas: lineas.map((l, i) => ({ nombre: l.nombre, cantidad: l.cantidad, unidad: l.producto?.unidad, importe: importe(l.precio, l.cantidad) - (conPromos.lineas[i]?.descuento ?? 0) })),
        cliente: cliente ? { nombre: cliente.nombre, telefono: cliente.telefono } : pedido?.encargo ? { nombre: pedido.encargo.nombre, telefono: pedido.encargo.telefono } : null,
      });
      if (pedido) setVolverAPedidos(true);
      setPedido(null);
      setPresu(null);
      setLineas([]);
      setMedio("efectivo");
      setPagaCon("");
      setAbsorbido("");
      setSegundo(null);
      setParte("");
      setClienteId(null);
      setListaId(null);
      setAviso({
        tono: "bien",
        texto: `Venta N.º ${String(r.numero ?? "").padStart(5, "0")} registrada: ${plataExacta(r.total ?? 0)}${conPromos.descuento ? ` (con ${plataExacta(conPromos.descuento)} de promos)` : ""}${medio === "fiado" && cliente ? `, a la cuenta corriente de ${cliente.nombre}` : ""}${cobro ? `, cobrada con Mercado Pago (${nombreMedio(medio)})` : ""}${dos ? `: ${textoPartes(pagos(r.total ?? total))}` : ""}.${
          r.faltantes ? ` Ojo: vendiste ${Number.isInteger(r.faltantes) && !lineas.some((l) => vaSuelto(l.producto?.unidad)) ? sumarCantidades([{ cantidad: r.faltantes }]) : "más de lo"} que ${Number.isInteger(r.faltantes) && !lineas.some((l) => vaSuelto(l.producto?.unidad)) ? "no figuraban" : "figuraba"} en el stock: revisá el stock de esos productos.` : ""
        }${nRedondeo ? ` Redondeo a favor del cliente: ${plataExacta(nRedondeo)}.` : ""}${nSinCambio ? ` El comercio absorbió ${plataExacta(nSinCambio)} por no tener cambio (queda anotado en la caja).` : ""}${abs ? ` Cobraste ${plataExacta(aCobrar)}.` : ""}${vuelto ? ` Vuelto: ${plataExacta(vuelto)}.` : ""}${bajos.length ? ` Hay que reponer: ${bajos.join(", ")}.` : ""}`,
      });
      campo.current?.focus();
    });
  }

  function confirmarAnular() {
    if (!anulando) return;
    const v = anulando;
    empezar(async () => {
      const r: Awaited<ReturnType<typeof anularVenta>> = await conCodigo(() => anularVenta(v.id, v.cobroMP && devolverMP ? "mp" : "aparte")).catch(() => ({ error: "Se cortó la conexión. Recargá la página para ver si la venta quedó anulada." }));
      setAnulando(null);
      setUltima(null);
      if (r.error) return setAviso({ tono: "mal", texto: r.error });
      const hecho = `Venta N.º ${String(v.numero).padStart(5, "0")} anulada. El stock volvió`;
      if (r.devuelta === false) return setAviso({ tono: "mal", texto: `${hecho}, pero Mercado Pago no pudo devolver la plata. Quedó arriba para reintentar.` });
      setAviso({ tono: "bien", texto: r.devuelta ? `${hecho} y Mercado Pago le devolvió ${plataExacta(v.cobroMP ?? v.total)} al cliente.` : `${hecho}.` });
    });
  }

  // Venta anulada con la plata sin devolver: reintentar, o avisar que ya se la dieron.
  function resolverPlata(c: CobroSinDevolver, como: "mp" | "aparte") {
    setAviso(null);
    empezar(async () => {
      const r = await (c.parte ? resolverParte : resolverDevolucion)(comercioId, c.id, como).catch(() => ({ error: "Sin conexión. Probá de nuevo." }));
      if (r.error) return setAviso({ tono: "mal", texto: r.error });
      setAviso({ tono: "bien", texto: como === "mp" ? `Mercado Pago le devolvió ${plataExacta(c.monto)} al cliente.` : "Anotado: la plata ya se devolvió por otro medio." });
    });
  }

  const deHoy = ventasHoy.filter((v) => v.hoy !== false);
  const hoyValidas = deHoy.filter((v) => !v.anulada);
  const totalHoy = hoyValidas.reduce((t, v) => t + v.total, 0);

  // Atajos de teclado (en la compu): F2 busca, Alt + número elige cómo pagó,
  // F4 o Ctrl + Enter cobra. Se vuelve a enganchar en cada cambio para usar
  // siempre la venta actual.
  useEffect(() => {
    function tecla(e: KeyboardEvent) {
      if (e.key === "F2") {
        e.preventDefault();
        campo.current?.focus();
        campo.current?.select();
        return;
      }
      if (e.key === "F4" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) {
        e.preventDefault();
        if (!cobrando) cobrar();
        return;
      }
      if (e.altKey && !e.ctrlKey && /^Digit[1-9]$/.test(e.code)) {
        const m = opcionesPago[Number(e.code.slice(5)) - 1];
        if (m) {
          e.preventDefault();
          setMedio(m.v);
        }
      }
    }
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  });

  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_23rem]">
      <VentasPendientes comercioId={comercioId} />
      {cobrosSinVenta.filter((c) => !cobrosHechos.includes(c.id)).length ? (
        <div role="alert" className="rounded-xl border-l-4 border-[#c2410c] bg-[#c2410c]/10 px-3 py-2 text-sm xl:col-span-full">
          <p className="font-bold">Cobros con Mercado Pago que no quedaron registrados como venta</p>
          <ul className="mt-1 space-y-1.5">
            {cobrosSinVenta
              .filter((c) => !cobrosHechos.includes(c.id))
              .map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <b>{plataExacta(c.monto)}</b> · {new Date(c.creado).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" })} · {c.detalle.items.length}{" "}
                    {c.detalle.items.length === 1 ? "producto" : "productos"}
                  </span>
                  <button type="button" onClick={() => registrarCobro(c)} disabled={cobrando} className="boton rounded-xl px-3 py-1.5 text-xs font-bold">
                    Registrar la venta
                  </button>
                </li>
              ))}
          </ul>
        </div>
      ) : null}
      {sinDevolver.length ? (
        <div role="alert" className="rounded-xl border-l-4 border-[#b42318] bg-[#b42318]/10 px-3 py-2 text-sm xl:col-span-full">
          <p className="font-bold">Falta devolverle la plata al cliente</p>
          <ul className="mt-1 space-y-2">
            {sinDevolver.map((c) => (
              <li key={`${c.parte ? "p" : "v"}${c.id}`} className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  <b>{plataExacta(c.monto)}</b> · {c.parte ? "productos devueltos de la" : "anulaste la"} venta N.º {String(c.venta).padStart(5, "0")}, pagada con Mercado Pago
                </span>
                {puedeAnular ? (
                  <span className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => resolverPlata(c, "mp")} disabled={cobrando} className="boton rounded-xl px-3 py-1.5 text-xs font-bold disabled:opacity-60">
                      {cobrando ? "Un momento…" : "Devolver ahora"}
                    </button>
                    <button type="button" onClick={() => resolverPlata(c, "aparte")} disabled={cobrando} className="rounded-xl border border-(--t-borde) px-3 py-1.5 text-xs font-medium disabled:opacity-60">
                      Ya se la devolví
                    </button>
                  </span>
                ) : (
                  <span className="text-xs">Avisale al dueño o al encargado.</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {pedido?.encargo ? (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-l-4 border-naranja-vivo bg-naranja/10 px-3 py-2 text-sm xl:col-span-full">
          <p className="min-w-0">
            <b>
              {pedido.modo === "cambiar" ? "Cambiando" : "Cobrando"} el pedido N.º {pedido.encargo.numero} de {pedido.encargo.nombre}
            </b>{" "}
            ({pedido.modo === "entregar" ? "queda como entregado" : pedido.modo === "cobrar" ? "queda pagado, falta entregarlo" : paraCuando(pedido.encargo.para)})
          </p>
          <Link href="/panel/pedidos" className="text-xs font-semibold underline">
            Dejarlo como está
          </Link>
        </div>
      ) : null}
      {presu?.presupuesto ? (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-l-4 border-naranja-vivo bg-naranja/10 px-3 py-2 text-sm xl:col-span-full">
          <p className="min-w-0">
            <b>
              {presu.modo === "cambiar" ? "Cambiando" : "Cobrando"} el presupuesto N.º {numeroPresupuesto(presu.presupuesto.numero)}
              {presu.presupuesto.nombre ? ` de ${presu.presupuesto.nombre}` : ""}
            </b>{" "}
            (vale hasta el {fechaVence(presu.presupuesto.vence)}). Tiene los precios del presupuesto.
          </p>
          <span className="flex flex-wrap gap-3 text-xs font-semibold">
            <button type="button" onClick={() => setLineas((ls) => ls.map((x) => (x.producto ? { ...x, precio: precioDe(x.producto) } : x)))} className="underline">
              Poner los precios de hoy
            </button>
            <Link href={`/panel/presupuestos/${presu.presupuesto.numero}`} className="underline">
              Dejarlo como está
            </Link>
          </span>
        </div>
      ) : null}
      {/* En el celular, las ventas en espera van arriba: la venta queda debajo de los productos. */}
      <div className="empty:hidden xl:hidden">{listaEnEspera}</div>
      {/* Productos para elegir */}
      <div className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="block text-xs text-(--t-suave)" htmlFor="buscar-mostrador">
            Tocá un producto para sumarlo, buscalo o leé el código de barras
          </label>
          <span className="flex flex-wrap gap-2">
          {conCambios ? (
            <button
              type="button"
              onClick={() => setDevolver(devolver === "cambiar" ? false : "cambiar")}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${devolver === "cambiar" ? "border-[#c92a2a] bg-[#c92a2a]/10 text-[#a61e1e]" : "border-(--t-borde) hover:bg-(--t-capa-2)"}`}
            >
              ⇄ Cambio de un producto
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setDevolver(devolver === "devolver" ? false : "devolver")}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${devolver === "devolver" ? "border-[#c92a2a] bg-[#c92a2a]/10 text-[#a61e1e]" : "border-(--t-borde) hover:bg-(--t-capa-2)"}`}
          >
            ↩ Devolución de un producto
          </button>
          </span>
        </div>
        {devolver ? <BuscarParaDevolver cambio={devolver === "cambiar"} ventas={ventasHoy} alCerrar={() => setDevolver(false)} /> : null}
        {/* En el celular el buscador va solo en su fila (entra el texto de ayuda entero); Filtros y Cámara, debajo. */}
        <div className="mt-1 flex flex-wrap gap-2 sm:flex-nowrap">
          <ConVoz className="min-w-0 basis-full sm:flex-1 sm:basis-auto">
            <input
              id="buscar-mostrador"
              ref={campo}
              type="search"
              value={busca}
              onChange={(e) => {
                setBusca(e.target.value);
                setCuantos(POR_TANDA);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.ctrlKey && !e.metaKey) {
                  e.preventDefault();
                  enter();
                } else if (e.key === "Escape" && busca) {
                  e.preventDefault();
                  setBusca("");
                }
              }}
              aria-keyshortcuts="F2"
              autoComplete="off"
              placeholder="Nombre, marca, talle, color o código…"
              className="campo text-base pr-12"
            />
          </ConVoz>
          <button
            type="button"
            onClick={() => setVerFiltros(!verFiltros)}
            aria-expanded={verFiltros}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-sm font-semibold sm:flex-none sm:shrink-0 sm:py-0 ${verFiltros || filtrosUsados ? "border-naranja-vivo bg-naranja/15 text-marino" : "border-marino/20 bg-white text-marino hover:bg-marino/5"}`}
          >
            Filtros{filtrosUsados ? ` (${filtrosUsados})` : ""}
          </button>
          <BotonLector onCodigo={porCamara} textoSiempre className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-marino/20 bg-white px-3 py-2.5 text-sm font-semibold text-marino hover:bg-marino/5 sm:flex-none sm:shrink-0 sm:py-0" />
        </div>

        {pesando ? (
          <PedirPeso
            key={pesando.id}
            producto={{ nombre: pesando.nombre, unidad: pesando.unidad ?? "unidad", stock: pesando.stock, exacto: pesando.exacto }}
            precio={precioDe(pesando)}
            lleva={enVenta(pesando.id)}
            alSumar={(cantidad) => sumarPesado(pesando, cantidad)}
            cerrar={() => {
              setPesando(null);
              campo.current?.focus();
            }}
          />
        ) : null}

        {avisoEtiqueta && (lineas.length || avisoEtiqueta.tono === "mal") ? (
          <p role={avisoEtiqueta.tono === "mal" ? "alert" : "status"} className={`mt-2 rounded-xl px-3 py-2 text-sm font-semibold ${avisoEtiqueta.tono === "bien" ? "bg-(--t-bien)/15 text-(--t-bien)" : "bg-(--t-mal)/15 text-(--t-mal)"}`}>
            {avisoEtiqueta.texto}
          </p>
        ) : null}
        {codigoNuevo ? (
          <CodigoNuevo
            key={codigoNuevo.codigo}
            codigo={codigoNuevo.codigo}
            pista={
              codigoNuevo.etiqueta
                ? `Es el número de producto de la etiqueta de tu balanza (${textoValor(codigoNuevo.etiqueta)}).`
                : esDeBalanza(codigoNuevo.codigo)
                  ? "Parece una etiqueta de balanza: no se la guardes a un producto, porque cambia con cada peso. Para leerlas, el dueño las configura en Cuenta → Mi gestión → Etiquetas de balanza."
                  : undefined
            }
            productos={productos}
            puedeCargar={puedeCargar}
            cerrar={() => setCodigoNuevo(null)}
            alAsignar={(p) => {
              const { etiqueta } = codigoNuevo;
              setCodigoNuevo(null);
              if (etiqueta) return void sumarEtiqueta(p, etiqueta);
              agregar(p);
              setAviso({ tono: "bien", texto: `Listo: “${p.nombre}” ya tiene el código. La próxima vez se suma solo.` });
            }}
          />
        ) : null}

        {verFiltros ? (
          <div className="mt-2 grid grid-cols-2 gap-2 rounded-2xl border border-(--t-borde) bg-(--t-hundido) p-3 text-xs sm:grid-cols-3 lg:grid-cols-4">
            {CARACTERISTICAS.map(({ k, t }) => (
              <label key={k} className="min-w-0">
                {t}
                <select value={filtros[k]} onChange={(e) => filtrar(k, e.target.value)} disabled={!opciones[k].length} className="campo mt-1 py-1.5 disabled:opacity-60">
                  <option value="">{opciones[k].length ? "Todos" : "Sin datos"}</option>
                  {opciones[k].map(([v, n]) => (
                    <option key={v} value={v}>
                      {v} ({n})
                    </option>
                  ))}
                </select>
              </label>
            ))}
            {opciones.grupo.length > 1 ? (
              <label className="min-w-0">
                Variantes de
                <select value={filtros.grupo} onChange={(e) => filtrar("grupo", e.target.value)} className="campo mt-1 py-1.5">
                  <option value="">Todos</option>
                  {opciones.grupo.map(([v, n]) => (
                    <option key={v} value={v}>
                      {v} ({n})
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <label className="min-w-0">
              Stock
              <select value={filtros.stock} onChange={(e) => filtrar("stock", e.target.value as Filtros["stock"])} className="campo mt-1 py-1.5">
                <option value="">Todos</option>
                <option value="con">Con stock</option>
                <option value="bajo">Por debajo del mínimo</option>
                <option value="sin">Sin stock</option>
              </select>
            </label>
            <label className="min-w-0">
              Precio hasta
              <input value={filtros.hasta} onChange={(e) => filtrar("hasta", e.target.value.replace(/\D/g, "").slice(0, 9))} inputMode="numeric" placeholder="$" className="campo mt-1 py-1.5" />
            </label>
            <label className="min-w-0">
              Ordenar
              <select value={filtros.orden} onChange={(e) => filtrar("orden", e.target.value as Orden)} className="campo mt-1 py-1.5">
                <option value="nombre">Por nombre</option>
                <option value="barato">Más baratos primero</option>
                <option value="caro">Más caros primero</option>
                <option value="stock">Menos stock primero</option>
              </select>
            </label>
            {filtrosUsados || filtros.orden !== "nombre" ? (
              <button type="button" onClick={() => setFiltros(SIN_FILTROS)} className="self-end py-2 text-left font-semibold underline">
                Sacar filtros
              </button>
            ) : null}
            {faltanDatos.length ? (
              <p className="col-span-full text-(--t-suave)">
                Sin datos de {faltanDatos.join(", ").replace(/, ([^,]*)$/, " ni $1")}: cargalos en la ficha de cada producto (o en la planilla) y aparecen acá. La medida, el talle y el color también se leen del nombre, por ejemplo «Remera negra talle M» o «Comedero 19 x 7 cm».
              </p>
            ) : null}
          </div>
        ) : null}

        {frecuentes.length ? (
          <div role="group" aria-label="Lo que más vendés" className="mt-3">
            <p className="mb-1.5 text-xs text-(--t-suave)">⚡ Lo que más vendés</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {frecuentes.map((p, i) => {
                const lleva = enVenta(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => agregar(p)}
                    title={p.nombre}
                    // En el celular van seis, para no empujar tanto la lista.
                    className={`flex min-w-0 flex-col justify-between gap-1 rounded-xl border px-3 py-2 text-left text-marino transition active:bg-naranja/15 ${i >= 6 ? "max-sm:hidden" : ""} ${lleva ? "border-naranja-vivo bg-naranja/10" : "border-marino/20 bg-white hover:bg-naranja/8"}`}
                  >
                    <span className="line-clamp-2 text-xs font-semibold break-words">{p.nombre}</span>
                    <span className="flex items-center justify-between gap-2 text-sm font-black whitespace-nowrap">
                      <span>
                        {plata(p.precio == null ? null : precioDe(p))}
                        {p.precio != null && vaSuelto(p.unidad) ? <span className="text-[11px] font-semibold text-marino/60">{porUnidad(p.unidad)}</span> : null}
                      </span>
                      {lleva ? <span className="rounded-md bg-naranja-vivo px-1.5 text-xs text-white">{textoCantidad(lleva, p.unidad)}</span> : null}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {productos.length ? (
          <div className="mt-3">
            <p className="mb-1.5 text-xs text-(--t-suave)">
              {filtrados.length === productos.length ? `${productos.length} productos` : `${filtrados.length} de ${productos.length} productos`}
            </p>
            {hallado.aprox ? <AvisoCorreccion q={busca} corregida={hallado.corregida} alCorregir={setBusca} className="mb-1.5" /> : null}
            {enLista.length ? (
              <ul className="divide-y divide-(--t-borde) overflow-hidden rounded-2xl border border-(--t-borde) bg-white">
                {enLista.map((p) => {
                  const lleva = enVenta(p.id);
                  const sin = p.exacto ? (p.stock ?? 0) <= 0 : !!p.alcanza && p.alcanza.cuanto <= 0;
                  const textoStock = p.alcanza ? (sin ? `Falta ${p.alcanza.limita}` : `Alcanza para ${textoCantidad(p.alcanza.cuanto, p.unidad)}`) : null;
                  const bajo = p.exacto && !sin && (p.stock ?? 0) <= (p.minimo ?? 0);
                  const enPedidos = prometido[p.id] ? `${textoCantidad(prometido[p.id], p.unidad)} en pedidos` : null;
                  const datos = [p.marca, p.medida, p.color, p.material, p.codigo].filter(Boolean).join(" · ");
                  return (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => agregar(p)}
                        className={`flex w-full items-center gap-3 px-3 py-2.5 text-left text-marino transition hover:bg-naranja/8 active:bg-naranja/15 ${lleva ? "bg-naranja/10" : ""} ${p.activo ? "" : "opacity-70"}`}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="line-clamp-2 block text-sm font-semibold break-words">{p.nombre}</span>
                          {enPedidos ? <span className="block text-xs font-semibold text-[#b45309]">{enPedidos}</span> : null}
                          {datos || p.ubicacion ? (
                            <span className="block text-xs break-words text-marino/60">
                              {p.ubicacion ? <span className="font-semibold text-marino/75">📍 {p.ubicacion}</span> : null}
                              {p.ubicacion && datos ? " · " : null}
                              {datos}
                            </span>
                          ) : null}
                        </span>
                        <span
                          className={`hidden max-w-44 shrink-0 truncate rounded-md px-1.5 py-0.5 text-[11px] font-semibold whitespace-nowrap sm:inline ${
                            sin ? "bg-[#c92a2a]/12 text-[#c92a2a]" : bajo ? "bg-[#c2410c]/12 text-[#c2410c]" : "bg-marino/5 text-marino/60"
                          }`}
                        >
                          {textoStock ?? (p.exacto ? (sin ? "Sin stock" : `${bajo ? "Quedan " : "Stock "}${textoCantidad(p.stock ?? 0, p.unidad)}`) : "s/cant.")}
                        </span>
                        <span className="min-w-24 shrink-0 text-right text-base font-black whitespace-nowrap">
                          {plata(p.precio == null ? null : precioDe(p))}
                          {p.precio != null && vaSuelto(p.unidad) ? <span className="text-xs font-semibold text-marino/60">{porUnidad(p.unidad)}</span> : null}
                        </span>
                        <span
                          aria-hidden
                          className={`grid h-8 min-w-8 shrink-0 place-items-center rounded-lg px-1.5 text-sm font-black ${lleva ? "bg-naranja-vivo text-white" : "bg-marino/8 text-marino"}`}
                        >
                          {lleva ? textoCantidad(lleva, p.unidad) : "+"}
                        </span>
                      </button>
                      {sin || bajo ? (
                        <span className={`-mt-1.5 block px-3 pb-1.5 text-[11px] font-semibold sm:hidden ${sin ? "text-[#c92a2a]" : "text-[#c2410c]"}`}>
                          {textoStock ?? (sin ? "Sin stock" : `Quedan ${textoCantidad(p.stock ?? 0, p.unidad)}`)}
                        </span>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="rounded-2xl border border-(--t-borde) px-3 py-6 text-center text-sm text-(--t-suave)">No encontramos ese producto. Podés sumarlo como ítem suelto.</p>
            )}
            {filtrados.length > cuantos ? <BotonVerMas faltan={filtrados.length - cuantos} alTocar={() => setCuantos((n) => n + POR_TANDA)} /> : null}
          </div>
        ) : (
          <p className="mt-3 rounded-2xl border border-dashed border-(--t-borde) px-3 py-8 text-center text-sm text-(--t-suave)">
            Todavía no cargaste productos. Cargalos en Productos y stock, o vendé con “Ítem suelto”.
          </p>
        )}
      </div>

      {/* Venta actual y cobro */}
      <div ref={zonaCobro} className="scroll-mt-28 space-y-4 xl:sticky xl:top-4 xl:self-start">
        <div className="hidden xl:not-empty:block">{listaEnEspera}</div>
        <div className="rounded-2xl border border-(--t-borde)">
          <div className="flex items-center justify-between gap-2 border-b border-(--t-borde) px-3 py-2">
            <p className="text-sm font-semibold">🧾 {pedido?.encargo ? `Pedido N.º ${pedido.encargo.numero}` : pedido ? "Pedido nuevo" : "Venta actual"}</p>
            <button type="button" onClick={() => setLibre(libre ? null : { nombre: "", precio: "" })} className="text-xs underline">
              + Ítem suelto
            </button>
          </div>
          {libre ? (
            <div className="flex flex-wrap items-end gap-2 border-b border-(--t-borde) px-3 py-2 text-xs">
              <label className="min-w-0 flex-1">
                Qué es
                <input value={libre.nombre} onChange={(e) => setLibre({ ...libre, nombre: e.target.value })} placeholder="Varios" className="campo mt-1 py-1.5" />
              </label>
              <label className="w-24">
                Precio
                <input value={libre.precio} onChange={(e) => setLibre({ ...libre, precio: e.target.value })} inputMode="decimal" placeholder="$" className="campo mt-1 py-1.5" />
              </label>
              <button type="button" onClick={agregarLibre} className="boton rounded-xl px-3 py-2 font-semibold">
                Sumar
              </button>
            </div>
          ) : null}
          {lineas.length ? (
            <ul className="max-h-80 divide-y divide-(--t-borde) overflow-y-auto">
              {lineas.map((l, i) => {
                const promo = conPromos.lineas[i];
                const suelto = vaSuelto(l.producto?.unidad);
                const valor = importe(l.precio, l.cantidad);
                const pocos = l.producto?.exacto && (l.producto.stock ?? 0) < l.cantidad;
                return (
                  <li key={l.clave} className="px-3 py-2">
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 text-sm font-semibold">{l.nombre}</p>
                      <button type="button" onClick={() => sacar(l.clave)} aria-label={`Sacar ${l.nombre}`} className="-mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-lg text-(--t-tenue) hover:bg-(--t-capa-2) hover:text-(--t-texto)">
                        ✕
                      </button>
                    </div>
                    {pocos ? <p className="text-[11px] text-(--t-acento)">En el sistema quedan {textoCantidad(l.producto?.stock ?? 0, l.producto?.unidad)}: la venta se registra igual.</p> : null}
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-1">
                        {suelto ? null : (
                          <button type="button" aria-label="Uno menos" onClick={() => (l.cantidad > 1 ? cambiar(l.clave, { cantidad: l.cantidad - 1 }) : sacar(l.clave))} className="grid h-8 w-8 place-items-center rounded-lg bg-(--t-capa-2) text-lg">
                            −
                          </button>
                        )}
                        <CampoCantidad
                          valor={l.cantidad}
                          alCambiar={(cantidad) => cambiar(l.clave, { cantidad })}
                          unidad={l.producto?.unidad}
                          max={9999}
                          aria-label={`Cantidad de ${l.nombre}`}
                          className={`campo px-1 py-1 text-center ${suelto ? "w-16" : "w-12"}`}
                        />
                        {suelto ? null : (
                          <button type="button" aria-label="Uno más" onClick={() => cambiar(l.clave, { cantidad: Math.min(9999, l.cantidad + 1) })} className="grid h-8 w-8 place-items-center rounded-lg bg-(--t-capa-2) text-lg">
                            +
                          </button>
                        )}
                      </div>
                      <label className="flex items-center gap-1 text-xs text-(--t-suave)">
                        $
                        <input
                          value={l.precio}
                          onChange={(e) => cambiar(l.clave, { precio: Math.max(0, Number(e.target.value.replace(",", ".")) || 0) })}
                          inputMode="decimal"
                          aria-label={`Precio de ${l.nombre}`}
                          className="campo w-20 px-2 py-1"
                        />
                        {porUnidad(l.producto?.unidad)}
                      </label>
                      <span className="ml-auto text-right text-sm font-bold whitespace-nowrap">
                        {promo?.descuento ? <span className="block text-[11px] font-normal text-(--t-tenue) line-through">{plataExacta(valor)}</span> : null}
                        {plataExacta(valor - (promo?.descuento ?? 0))}
                      </span>
                    </div>
                    {promo?.descuento ? (
                      <p className="mt-1 text-[11px] font-semibold text-[#1d7a4f]">
                        🏷 {promo.etiquetas.join(" · ")}: −{plataExacta(promo.descuento)}
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="px-3 py-6 text-center text-sm text-(--t-tenue)">Tocá un producto para empezar la venta.</p>
          )}
        </div>

        <div className="rounded-2xl bg-(--t-hundido) p-4">
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-(--t-suave)">
              Total{lineas.length ? ` · ${cuanto}` : ""}
            </span>
            <span className="text-3xl font-black">{plataExacta(aCobrar)}</span>
          </div>
          {conPromos.descuento ? (
            <div className="mt-1 space-y-0.5 text-right text-xs">
              <p className="text-(--t-suave)">
                Sin promos: <span className="line-through">{plataExacta(bruto)}</span>
              </p>
              {conPromos.aplicadas.map((p) => (
                <p key={p.nombre} className="font-semibold text-[#1d7a4f]">
                  🏷 {p.nombre}: −{plataExacta(p.descuento)}
                </p>
              ))}
            </div>
          ) : null}
          {nRedondeo ? (
            <p className="text-right text-xs text-(--t-suave)">
              {plataExacta(total)} − {plataExacta(nRedondeo)} de redondeo en efectivo
            </p>
          ) : null}
          {nSinCambio ? (
            <p className="text-right text-xs text-[#b45309]">
              {plataExacta(total - nRedondeo)} − {plataExacta(nSinCambio)} que absorbe el comercio
            </p>
          ) : null}

          {/* Cliente: en cualquier medio de pago (de entrada, consumidor final) */}
          {conClientes || listas.length ? (
            <div className="mt-3 rounded-xl border border-(--t-borde) bg-white/60 p-2.5 text-xs">
              {conClientes ? (
                <div className="flex items-end gap-2">
                  <ElegirCliente
                    clientes={todosClientes}
                    elegido={cliente}
                    alElegir={elegirCliente}
                    etiqueta={medio === "fiado" ? "¿A la cuenta de quién va?" : "Cliente"}
                    vacio={medio === "fiado" ? "Elegí un cliente…" : "Consumidor final"}
                  />
                  {conFiado ? (
                    <button type="button" onClick={() => setNuevoCliente(!nuevoCliente)} className="shrink-0 rounded-lg border border-(--t-borde) px-2.5 py-2 font-semibold hover:bg-(--t-capa-2)">
                      + Nuevo
                    </button>
                  ) : null}
                </div>
              ) : null}
              {nuevoCliente ? (
                <ClienteRapido
                  alGuardar={(c) => {
                    setExtraClientes((xs) => [...xs, c]);
                    setClienteId(c.id);
                    setNuevoCliente(false);
                  }}
                />
              ) : null}
              {cliente && conFiado ? (
                <p className={`mt-2 ${pasaLimite ? "font-semibold text-[#c92a2a]" : "text-(--t-suave)"}`}>
                  {cliente.saldo > 0 ? `Ya debe ${plataExacta(cliente.saldo)}.` : cliente.saldo < 0 ? `Tiene ${plataExacta(-cliente.saldo)} a favor.` : "Está al día."}
                  {medio === "fiado" && total ? ` Con esta venta: ${plataExacta(cliente.saldo + total)}.` : ""}
                  {pasaLimite ? ` Pasa su límite de ${plataExacta(cliente.limite)}.` : ""}
                </p>
              ) : null}
              {listas.length ? (
                <label className={`block ${conClientes ? "mt-2" : ""}`}>
                  Lista de precios
                  <select value={listaId ?? ""} onChange={(e) => elegirLista(Number(e.target.value) || null)} className={`campo mt-1 py-1.5 ${lista ? "border-naranja font-semibold" : ""}`}>
                    <option value="">Precio normal</option>
                    {listas.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.nombre} ({textoAjuste(l.ajuste)})
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
            </div>
          ) : null}
          <p className="mt-3 text-xs text-(--t-suave)">{(pedido && !cobroDeEncargo) || haciendoPresu ? "¿Cómo va a pagar?" : "¿Cómo pagó?"}</p>
          <div role="radiogroup" aria-label="Medio de pago" className="mt-1 grid grid-cols-3 gap-1.5">
            {opcionesPago.map((m, i) => (
              <button
                key={m.v}
                type="button"
                role="radio"
                aria-checked={medio === m.v}
                aria-keyshortcuts={`Alt+${i + 1}`}
                title={`Alt + ${i + 1}`}
                onClick={() => setMedio(m.v)}
                className={`rounded-xl border px-1.5 py-2 text-xs font-semibold transition ${medio === m.v ? "border-naranja-vivo bg-naranja/25" : "border-(--t-borde) hover:bg-(--t-capa-2)"}`}
              >
                {m.t}
              </button>
            ))}
          </div>

          {puedeDos && total > 0 ? (
            medio2 ? (
              <div className="mt-2 rounded-xl border border-naranja-vivo/50 bg-white/60 p-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold">Paga con dos medios</p>
                  <button
                    type="button"
                    onClick={() => {
                      setSegundo(null);
                      setParte("");
                    }}
                    className="underline"
                  >
                    Usar uno solo
                  </button>
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <label htmlFor="parte-pago">{nombreMedio(medio)}</label>
                  <input
                    id="parte-pago"
                    autoFocus
                    value={parte}
                    onChange={(e) => setParte(e.target.value.replace(/[^\d.,]/g, "").slice(0, 12))}
                    inputMode="decimal"
                    placeholder="$ ¿Cuánto?"
                    className="campo w-32 px-2 py-1.5 text-right"
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <select aria-label="Segundo medio de pago" value={medio2} onChange={(e) => setSegundo(e.target.value as MedioPago)} className="campo w-auto min-w-0 py-1.5">
                    {segundos.map((m) => (
                      <option key={m.v} value={m.v}>
                        {m.t}
                      </option>
                    ))}
                  </select>
                  <b className="text-sm whitespace-nowrap" role="status">
                    {monto2 == null ? "el resto" : plataExacta(monto2)}
                  </b>
                </div>
                {parte && monto2 == null ? <p className="mt-1.5 font-semibold text-[#c92a2a]">Tiene que ser más que cero y menos que {plataExacta(total)}.</p> : null}
              </div>
            ) : (
              <button type="button" onClick={() => setSegundo(segundos[0].v)} className="mt-2 text-xs underline">
                + Paga con dos medios
              </button>
            )
          ) : null}

          {(medio2 ? enEfectivo > 0 : medio === "efectivo" && total > 0) ? (
            <div className="mt-3 rounded-xl border border-(--t-borde) bg-white/60 p-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <label htmlFor="paga-con">{medio2 ? `¿Con cuánto paga los ${plataExacta(enEfectivo)}?` : "¿Con cuánto paga?"}</label>
                <input
                  id="paga-con"
                  value={pagaCon}
                  onChange={(e) => setPagaCon(e.target.value.replace(/\D/g, "").slice(0, 8))}
                  inputMode="numeric"
                  placeholder="$"
                  className="campo w-24 px-2 py-1.5 text-right"
                />
                <button type="button" onClick={() => setPagaCon(String(Math.ceil(enEfectivo)))} className={`rounded-lg border px-2 py-1.5 font-semibold ${Number(pagaCon) === Math.ceil(enEfectivo) ? "border-naranja-vivo bg-naranja/25" : "border-(--t-borde) hover:bg-(--t-capa-2)"}`}>
                  Justo
                </button>
                {pagosSugeridos(enEfectivo).map((m) => (
                  <button key={m} type="button" onClick={() => setPagaCon(String(m))} className={`rounded-lg border px-2 py-1.5 font-semibold ${Number(pagaCon) === m ? "border-naranja-vivo bg-naranja/25" : "border-(--t-borde) hover:bg-(--t-capa-2)"}`}>
                    {plataExacta(m)}
                  </button>
                ))}
              </div>
              {pagaCon ? (
                vuelto != null ? (
                  <p className="mt-2 text-base font-black" role="status">
                    Vuelto: {plataExacta(vuelto)}
                  </p>
                ) : (
                  <div className="mt-2">
                    <p className="font-semibold text-[#c92a2a]">Faltan {plataExacta(enEfectivo - Number(pagaCon))}.</p>
                    {!medio2 && aCobrar - Number(pagaCon) <= Math.max(500, total * 0.1) ? (
                      <button type="button" onClick={() => setAbsorbido(String(Math.round((nSinCambio + aCobrar - Number(pagaCon)) * 100) / 100))} className="mt-1 text-left underline">
                        ¿No tiene más? Que el comercio absorba esos {plataExacta(aCobrar - Number(pagaCon))}
                      </button>
                    ) : null}
                  </div>
                )
              ) : null}
              <details className="mt-2" open={!!absorbido} hidden={!!medio2}>
                <summary className="cursor-pointer text-(--t-suave)">¿No tenés cambio? Anotá lo que absorbe el comercio</summary>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <label htmlFor="absorbido">El comercio absorbe</label>
                  <input
                    id="absorbido"
                    value={absorbido}
                    onChange={(e) => setAbsorbido(e.target.value.replace(/[^\d.,]/g, "").slice(0, 9))}
                    inputMode="decimal"
                    placeholder="$"
                    className="campo w-24 px-2 py-1.5 text-right"
                  />
                  {absorbido ? (
                    <button type="button" onClick={() => setAbsorbido("")} className="underline">
                      Sacar
                    </button>
                  ) : null}
                </div>
                <p className="mt-1 text-(--t-tenue)">Por ejemplo, si no tenés para darle el vuelto y le bonificás la diferencia. Queda anotado en la venta y se ve al cerrar la caja.</p>
              </details>
            </div>
          ) : null}

          {haciendoPresu ? (
            <FormPresupuesto
              inicial={presu.presupuesto}
              sugerido={cliente}
              alGuardar={guardarPresu}
              alCerrar={presu.presupuesto ? undefined : () => setPresu(null)}
              guardando={cobrando}
            />
          ) : pedido && !cobroDeEncargo ? (
            <FormEncargo
              inicial={pedido.encargo}
              sugerido={cliente}
              conocidos={conocidos}
              envio={envio}
              alCambiarEnvio={cambiarEnvio}
              alGuardar={guardarPedido}
              alCerrar={
                pedido.encargo
                  ? undefined
                  : () => {
                      cambiarEnvio(null);
                      setPedido(null);
                    }
              }
              guardando={cobrando}
              pago={`Paga con ${nombreMedio(medio).toLowerCase()}${medio === "efectivo" && Number(pagaCon) ? ` (${plataExacta(Number(pagaCon))})` : ""}: lo cambiás acá arriba. El stock baja recién al cobrarlo.`}
            />
          ) : (
          <button type="button" onClick={cobrar} disabled={!lineas.length || cobrando} aria-keyshortcuts="F4" className="boton mt-4 w-full rounded-xl py-3.5 text-base font-bold">
            {cobrando ? (medio === "qr" && conMP ? "Creando el QR…" : "Registrando…") : !lineas.length ? "Cobrar" : medio === "fiado" ? `Anotar a cuenta corriente ${plataExacta(total)}` : medio === "qr" && conMP ? `Mostrar QR de ${plataExacta(aCobrar)}` : `Cobrar ${plataExacta(aCobrar)}`}
          </button>
          )}
          {conEspera && !pedido && !presu && !qr && lineas.length ? (
            <button type="button" onClick={ponerEnEspera} disabled={cobrando} className="mt-2 w-full rounded-xl border border-(--t-borde) py-2.5 text-sm font-semibold hover:bg-(--t-capa-2) disabled:opacity-60">
              ⏸ Dejar en espera
            </button>
          ) : null}
          {conPresupuestos && !pedido && !presu && lineas.length ? (
            <button
              type="button"
              onClick={() => {
                setAviso(null);
                setPresu({ presupuesto: null, modo: "nuevo" });
              }}
              className="mt-2 w-full rounded-xl border border-(--t-borde) py-2.5 text-sm font-semibold hover:bg-(--t-capa-2)"
            >
              🧾 Hacer un presupuesto
            </button>
          ) : null}
          {conEncargos && !pedido && !presu && lineas.length ? (
            <button
              type="button"
              onClick={() => {
                setAviso(null);
                setVolverAPedidos(false);
                setPedido({ encargo: null, modo: "nuevo" });
              }}
              className="mt-2 w-full rounded-xl border border-(--t-borde) py-2.5 text-sm font-semibold hover:bg-(--t-capa-2)"
            >
              🛵 Anotar como pedido
            </button>
          ) : null}
          {lineas.length ? (
            <button
              type="button"
              onClick={() => {
                setLineas([]);
                setPagaCon("");
                setAbsorbido("");
                setSegundo(null);
                setParte("");
              }}
              className="mt-2 w-full text-xs text-(--t-suave) underline"
            >
              Vaciar la venta
            </button>
          ) : null}
          <p className="mt-2 hidden text-center text-[11px] text-(--t-tenue) lg:pointer-fine:block">
            Atajos: <kbd className="font-semibold">F2</kbd> buscar · <kbd className="font-semibold">Alt + 1…{opcionesPago.length}</kbd> cómo pagó ·{" "}
            <kbd className="font-semibold">F4</kbd> cobrar · <kbd className="font-semibold">Esc</kbd> borrar la búsqueda
          </p>
          {aviso ? (
            <p role={aviso.tono === "mal" ? "alert" : "status"} className={`mt-3 rounded-xl px-3 py-2 text-sm ${aviso.tono === "bien" ? "bg-(--t-bien)/15 text-(--t-bien)" : "bg-(--t-mal)/15 text-(--t-mal)"}`}>
              {aviso.texto}
              {volverAPedidos && aviso.tono === "bien" ? (
                <>
                  {" "}
                  <Link href="/panel/pedidos" className="font-semibold underline">
                    Ver los pedidos
                  </Link>
                </>
              ) : null}
            </p>
          ) : null}
          {errorImpresora ? (
            <p role="alert" className="mt-2 rounded-xl bg-(--t-mal)/15 px-3 py-2 text-sm text-(--t-mal)">
              Impresora: {errorImpresora}{" "}
              <Link href="/panel/impresora" className="underline">
                Revisar
              </Link>
            </p>
          ) : null}
          {ultima && ultima.numero && aviso?.tono === "bien" ? (
            <Comprobante ultima={ultima} comercio={comercioNombre} conFactura={conFactura} alImprimir={!conTicket || impresora.modo === "no" ? undefined : () => conImpresora(() => imprimirTicket(ultima.ticket))} />
          ) : null}
          {conTicket ? (
            <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-(--t-suave)">
              {esDirecta(impresora) ? (
                <button type="button" onClick={() => conImpresora(() => abrirCajonSinVenta(conCodigo, turno !== "no-usa"))} className="underline">
                  Abrir el cajón
                </button>
              ) : null}
              <Link href="/panel/impresora" className="underline">
                {impresora.modo === "no" ? "Configurar impresora de tickets" : "Impresora y cajón"}
              </Link>
            </div>
          ) : null}
        </div>

        <details className="rounded-2xl border border-(--t-borde) p-3" open={deHoy.length > 0}>
          <summary className="cursor-pointer text-sm font-semibold">
            Ventas de hoy · {plataExacta(totalHoy)} <span className="font-normal text-(--t-suave)">({hoyValidas.length})</span>
          </summary>
          {deHoy.length ? (
            <ul className="mt-2 divide-y divide-(--t-borde)">
              {deHoy.slice(0, verHoy).map((v) => (
                <li key={v.id} className={`py-2 text-xs ${v.anulada ? "opacity-60" : ""}`}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-semibold">
                      N.º {String(v.numero).padStart(5, "0")} · {v.hora}
                    </span>
                    <span className={`font-bold ${v.anulada ? "line-through" : ""}`}>{plataExacta(v.total)}</span>
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-(--t-suave)">{v.detalle}</p>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="text-(--t-tenue)">
                      {v.anulada ? "Anulada" : nombrePago({ total: v.total, medio_pago: v.medio, medio2: v.medio2, monto2: v.monto2 })}
                      {v.cliente ? ` · ${v.cliente}` : ""}
                      {v.absorbido ? ` · sin cobrar ${plataExacta(v.absorbido)}` : ""}
                      {verVendedor && v.vendedor ? ` · vendió ${v.vendedor}` : ""}
                    </span>
                    <span className="flex items-center gap-3">
                      <Link href={`/panel/comprobante/${v.numero}`} className="text-(--t-suave) underline hover:text-(--t-texto)">
                        Comprobante
                      </Link>
                      {v.anulada ? null : (
                        <>
                          <Link href={`/panel/comprobante/${v.numero}?devolver=1`} className="text-(--t-suave) underline hover:text-(--t-texto)">
                            Devolver
                          </Link>
                          {conCambios ? (
                            <Link href={`/panel/comprobante/${v.numero}?cambiar=1`} className="text-(--t-suave) underline hover:text-(--t-texto)">
                              Cambiar
                            </Link>
                          ) : null}
                          {v.devuelto ? null : (
                            <button
                              type="button"
                              onClick={() => {
                                setDevolverMP(true);
                                setAnulando(v);
                              }}
                              title={puedeAnular ? undefined : "Pide el código del dueño o del encargado"}
                              className="text-(--t-suave) underline hover:text-(--t-texto)"
                            >
                              Anular
                            </button>
                          )}
                        </>
                      )}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs text-(--t-tenue)">Todavía no vendiste nada hoy.</p>
          )}
          {deHoy.length > verHoy ? (
            <BotonVerMas faltan={deHoy.length - verHoy} alTocar={() => setVerHoy((n) => n + 10)} className="text-xs" />
          ) : null}
        </details>
      </div>

      {/* Celular: barra con el total para ir a cobrar sin buscar abajo (y lugar para que no tape lo último) */}
      {lineas.length ? <div aria-hidden className="h-14 xl:hidden" /> : null}
      {lineas.length ? (
        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 border-t border-marino/10 bg-white/95 px-4 py-2.5 [html[data-teclado]_&]:bottom-0 lg:bottom-0 lg:left-64 lg:pb-[calc(0.6rem+env(safe-area-inset-bottom))] text-marino shadow-[0_-6px_20px_rgb(0_0_0/0.12)] backdrop-blur xl:hidden">
          <button type="button" onClick={() => zonaCobro.current?.scrollIntoView({ behavior: "smooth", block: "start" })} className="flex w-full items-center justify-between gap-3">
            <span className="text-sm">
              {cuanto} · <b className="text-lg">{plataExacta(aCobrar)}</b>
            </span>
            <span className="boton rounded-xl px-4 py-2 text-sm font-bold">{pedido && !cobroDeEncargo ? "Completar el pedido" : "Ver venta y cobrar"}</span>
          </button>
        </div>
      ) : null}

      {qr ? (
        <CobroQR
          key={qr.id}
          comercioId={comercioId}
          cobro={qr.id}
          qr={qr.texto}
          monto={qr.monto}
          onPagado={(m) => {
            const id = qr.id;
            setQr(null);
            registrar(m, id);
          }}
          onCerrar={() => setQr(null)}
          onOtro={() => {
            setQr(null);
            pedirQR();
          }}
        />
      ) : null}

      {anulando ? (
        <div className="fixed inset-0 z-[90] grid place-items-center bg-black/50 p-4" onClick={() => setAnulando(null)}>
          <div role="alertdialog" aria-modal="true" aria-labelledby="titulo-anular" onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-2xl bg-white p-5 text-marino shadow-2xl">
            <p id="titulo-anular" className="text-lg font-bold">
              ¿Anular la venta N.º {String(anulando.numero).padStart(5, "0")}?
            </p>
            <p className="mt-2 text-sm text-marino/80">
              {plataExacta(anulando.total)} · {anulando.detalle}. Los productos vuelven al stock{anulando.medio === "fiado" ? " y se descuenta de la cuenta del cliente" : ""}. La venta queda en el historial como anulada.
            </p>
            {anulando.cobroMP ? (
              <>
                <label className="mt-3 flex items-start gap-2 rounded-xl border border-marino/15 p-3 text-sm">
                  <input type="checkbox" checked={devolverMP} onChange={(e) => setDevolverMP(e.target.checked)} disabled={cobrando} className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    <b>Devolverle {plataExacta(anulando.cobroMP)} por Mercado Pago</b>. Le vuelve al medio con que pagó.
                  </span>
                </label>
                {devolverMP ? null : <p className="mt-2 text-xs text-marino/70">La plata se la devolvés vos. Si se la das en efectivo, anotá el retiro en la caja.</p>}
              </>
            ) : null}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setAnulando(null)} className="rounded-xl border border-marino/25 px-4 py-2 text-sm font-medium hover:bg-marino/5">
                No
              </button>
              <button type="button" onClick={confirmarAnular} disabled={cobrando} className="rounded-xl bg-[#c92a2a] px-4 py-2 text-sm font-semibold text-white hover:bg-[#a61e1e]">
                {cobrando ? (anulando.cobroMP && devolverMP ? "Devolviendo…" : "Anulando…") : anulando.cobroMP && devolverMP ? "Anular y devolver" : "Sí, anular"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

// Alta rápida de un cliente sin salir del mostrador.
function ClienteRapido({ alGuardar }: { alGuardar: (c: ClienteMostrador) => void }) {
  const [estado, accion, guardando] = useActionState(guardarCliente, {});
  const tel = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (estado.id && estado.nombre) alGuardar({ id: estado.id, nombre: estado.nombre, saldo: 0, limite: null, telefono: tel.current?.value || null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado.id]);
  return (
    <form action={accion} className="mt-2 grid grid-cols-[1fr_8rem] gap-2">
      <input name="nombre" required maxLength={80} placeholder="Nombre" aria-label="Nombre del cliente" className="campo py-1.5" />
      <input ref={tel} name="telefono" maxLength={30} inputMode="tel" placeholder="WhatsApp" aria-label="WhatsApp del cliente" className="campo py-1.5" />
      <button disabled={guardando} className="boton col-span-2 rounded-lg py-2 font-semibold">
        {guardando ? "Guardando…" : "Guardar cliente"}
      </button>
      {estado.error ? <p className="col-span-2 text-[#c92a2a]">{estado.error}</p> : null}
    </form>
  );
}

// Después de cobrar: mandar el comprobante por WhatsApp (al cliente, si tiene
// número) o abrirlo para imprimir.
function Comprobante({ ultima, comercio, conFactura, alImprimir }: { ultima: Ultima; comercio: string; conFactura: boolean; alImprimir?: () => void }) {
  const n = String(ultima.numero).padStart(5, "0");
  const ahora = new Date().toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  const texto =
    `${ultima.cliente ? `¡Hola ${ultima.cliente.nombre.split(" ")[0]}! ` : ""}Te paso el comprobante de tu compra en ${comercio}:\n` +
    `Comprobante N.º ${n} · ${ahora}\n` +
    ultima.lineas.map((l) => `• ${cantidadDe(l.cantidad, l.unidad, l.nombre)}: ${plataExacta(l.importe)}`).join("\n") +
    `\n${ultima.absorbido ? `Redondeo a tu favor: -${plataExacta(ultima.absorbido)}\n` : ""}Total: ${plataExacta(ultima.total - ultima.absorbido)} (${textoPartes(ultima.pagos)})\n¡Gracias!`;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
      <span className="text-(--t-suave)">Comprobante:</span>
      <BotonWhatsapp telefono={ultima.cliente?.telefono} texto={texto} titulo="Comprobante por WhatsApp" className="rounded-lg bg-[#25d366] px-3 py-1.5 font-semibold text-white hover:bg-[#1ebe5a]">
        {ultima.cliente?.telefono ? `WhatsApp a ${ultima.cliente.nombre.split(" ")[0]}` : "Por WhatsApp"}
      </BotonWhatsapp>
      <BotonPDF ticket={ultima.ticket} nombre={`Comprobante ${n}`} className="rounded-lg border border-(--t-borde) px-3 py-1.5 font-semibold hover:bg-(--t-capa-2)">
        PDF
      </BotonPDF>
      {alImprimir ? (
        <button type="button" onClick={alImprimir} className="rounded-lg border border-(--t-borde) px-3 py-1.5 font-semibold hover:bg-(--t-capa-2)">
          Imprimir ticket
        </button>
      ) : (
        <a href={`/panel/comprobante/${ultima.numero}?imprimir=1`} target="_blank" rel="noopener" className="rounded-lg border border-(--t-borde) px-3 py-1.5 font-semibold hover:bg-(--t-capa-2)">
          Imprimir
        </a>
      )}
      {conFactura ? (
        <a href={`/panel/comprobante/${ultima.numero}?facturar=1`} className="rounded-lg border border-(--t-borde) px-3 py-1.5 font-semibold hover:bg-(--t-capa-2)">
          Hacer factura
        </a>
      ) : null}
    </div>
  );
}

// Devolución desde el mostrador: se busca la venta (por número, producto o
// cliente, de los últimos días) y se abre su comprobante para elegir qué
// devuelven. Ahí vuelve el stock, sale la plata de la caja (o baja lo que
// debe el cliente) y queda todo registrado.
function BuscarParaDevolver({ ventas, cambio, alCerrar }: { ventas: VentaHoy[]; cambio: boolean; alCerrar: () => void }) {
  const router = useRouter();
  const [busca, setBusca] = useState("");
  const [numero, setNumero] = useState("");
  const { lista, ...hallado } = buscarCorrigiendo(
    ventas.filter((v) => !v.anulada),
    (v) => `${v.numero} ${v.detalle} ${v.cliente ?? ""}`,
    busca,
  );
  const [cuantas, setCuantas] = useState(6);
  return (
    <div className="mt-2 rounded-2xl border border-[#c92a2a]/30 bg-[#c92a2a]/5 p-3 text-sm">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-bold">{cambio ? "Cambio de un producto" : "Devolución de un producto"}</p>
          <p className="text-xs text-(--t-suave)">{cambio ? "Buscá la venta del producto que trae. Después elegís qué se lleva, y solo se cobra o se devuelve la diferencia." : "Buscá la venta. Al devolver, el producto vuelve al stock (si está sano), la plata sale de la caja y queda todo registrado."}</p>
        </div>
        <button type="button" onClick={alCerrar} aria-label="Cerrar" className="grid h-7 w-7 shrink-0 place-items-center rounded-lg hover:bg-(--t-capa-2)">
          ✕
        </button>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <ConVoz className="min-w-0 flex-1 basis-40">
          <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Producto o cliente…" aria-label="Buscar la venta" className="campo py-1.5 pr-12" />
        </ConVoz>
        <form
          className="flex gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (Number(numero) > 0) router.push(`/panel/comprobante/${Number(numero)}?${cambio ? "cambiar" : "devolver"}=1`);
          }}
        >
          <input value={numero} onChange={(e) => setNumero(e.target.value.replace(/\D/g, "").slice(0, 7))} inputMode="numeric" placeholder="N.º de venta" aria-label="Número de venta" className="campo w-28 py-1.5" />
          <button className="boton rounded-lg px-3 py-1.5 text-xs font-semibold">Ir</button>
        </form>
      </div>
      {hallado.aprox ? <AvisoCorreccion q={busca} corregida={hallado.corregida} alCorregir={setBusca} /> : null}
      {lista.length ? (
        <ul className="mt-2 divide-y divide-(--t-borde) rounded-xl bg-white">
          {lista.slice(0, cuantas).map((v) => (
            <li key={v.id}>
              <Link href={`/panel/comprobante/${v.numero}?${cambio ? "cambiar" : "devolver"}=1`} className="flex items-center gap-2 px-3 py-2 text-xs hover:bg-(--t-capa-2)">
                <span className="min-w-0 flex-1">
                  <span className="font-semibold">
                    N.º {String(v.numero).padStart(5, "0")} · {v.hoy === false && v.fecha ? `${v.fecha.slice(8)}/${v.fecha.slice(5, 7)} ` : ""}
                    {v.hora}
                  </span>
                  <span className="block truncate text-(--t-suave)">
                    {v.detalle}
                    {v.cliente ? ` · ${v.cliente}` : ""}
                  </span>
                </span>
                <span className="font-bold">{plataExacta(v.total)}</span>
                <span className="rounded-lg bg-[#c92a2a] px-2 py-1 font-semibold text-white">{cambio ? "Cambiar" : "Devolver"}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-xs text-(--t-suave)">No hay ventas de los últimos 7 días con esa búsqueda. Si es más vieja, poné el número de venta del ticket.</p>
      )}
      {lista.length > cuantas ? <BotonVerMas faltan={lista.length - cuantas} alTocar={() => setCuantas((n) => n + 10)} className="bg-white text-xs" /> : null}
    </div>
  );
}
