import { ABRIR_CAJON, bytesTicket, renglonesTicket, type AnchoRollo, type DatosTicket, type Renglon } from "./ticket";

// La impresora de tickets de ESTE equipo: la configuración queda guardada en
// el navegador (cada caja tiene la suya), no en la base.
// - "sistema": imprime como cualquier página, con la impresora instalada en
//   Windows, Mac o el celular. El cajón lo abre el programa de la impresora.
// - "usb" y "serie": VeciRed le habla directo (ESC/POS): sale sin preguntar y
//   el cajón se abre solo en efectivo. En Windows las USB no dejan (las tiene
//   tomadas Windows); las de puerto serie o Bluetooth, sí.

export type ModoImpresora = "no" | "sistema" | "usb" | "serie";
export type ConfigImpresora = { modo: ModoImpresora; ancho: AnchoRollo; auto: boolean; cajon: boolean; pie: string; velocidad: number };
export const SIN_IMPRESORA: ConfigImpresora = { modo: "no", ancho: 80, auto: true, cajon: true, pie: "", velocidad: 9600 };
export const VELOCIDADES = [9600, 19200, 38400, 115200];

const CLAVE = "vecired-impresora";
let cache: { texto: string | null; conf: ConfigImpresora } = { texto: null, conf: SIN_IMPRESORA };

export function leerImpresora(): ConfigImpresora {
  if (typeof window === "undefined") return SIN_IMPRESORA;
  let texto: string | null = null;
  try {
    texto = localStorage.getItem(CLAVE);
  } catch {}
  if (texto === cache.texto) return cache.conf;
  let conf = SIN_IMPRESORA;
  try {
    const v = texto ? JSON.parse(texto) : null;
    if (v && typeof v === "object")
      conf = {
        modo: ["sistema", "usb", "serie"].includes(v.modo) ? v.modo : "no",
        ancho: v.ancho === 58 ? 58 : 80,
        auto: v.auto !== false,
        cajon: v.cajon !== false,
        pie: String(v.pie ?? "").slice(0, 120),
        velocidad: VELOCIDADES.includes(v.velocidad) ? v.velocidad : 9600,
      };
  } catch {}
  cache = { texto, conf };
  return conf;
}

export function guardarImpresora(cambio: Partial<ConfigImpresora>) {
  localStorage.setItem(CLAVE, JSON.stringify({ ...leerImpresora(), ...cambio }));
  window.dispatchEvent(new StorageEvent("storage", { key: CLAVE }));
}

export function escucharImpresora(avisar: () => void) {
  const f = (e: StorageEvent) => (!e.key || e.key === CLAVE) && avisar();
  window.addEventListener("storage", f);
  return () => window.removeEventListener("storage", f);
}
export const impresoraServidor = () => SIN_IMPRESORA;
export const esDirecta = (c: ConfigImpresora) => c.modo === "usb" || c.modo === "serie";

// ---------------------------------------------------------------------
// Directo a la impresora (WebUSB y Web Serial, en Chrome y Edge)
// ---------------------------------------------------------------------
type Extremo = { endpointNumber: number; direction: "in" | "out"; type: string };
type DispositivoUSB = {
  opened: boolean;
  configuration: { interfaces: { interfaceNumber: number; alternates: { alternateSetting: number; interfaceClass: number; endpoints: Extremo[] }[] }[] } | null;
  open(): Promise<void>;
  close(): Promise<void>;
  forget?(): Promise<void>;
  selectConfiguration(n: number): Promise<void>;
  claimInterface(n: number): Promise<void>;
  selectAlternateInterface(i: number, a: number): Promise<void>;
  transferOut(n: number, datos: Uint8Array<ArrayBuffer>): Promise<{ status: string }>;
};
type PuertoSerie = { writable: WritableStream<Uint8Array> | null; open(o: { baudRate: number }): Promise<void>; close(): Promise<void>; forget?(): Promise<void> };
type ConEquipos = {
  usb?: { getDevices(): Promise<DispositivoUSB[]>; requestDevice(o: { filters: { classCode: number }[] }): Promise<DispositivoUSB> };
  serial?: { getPorts(): Promise<PuertoSerie[]>; requestPort(): Promise<PuertoSerie> };
};
const equipos = () => navigator as unknown as ConEquipos;

export const hayUSB = () => typeof navigator !== "undefined" && !!equipos().usb;
export const haySerie = () => typeof navigator !== "undefined" && !!equipos().serial;

// Un error que ya está escrito para mostrar.
class ErrorImpresora extends Error {}

function motivoImpresora(e: unknown, modo: ModoImpresora) {
  if (e instanceof ErrorImpresora) return e.message;
  const nombre = (e as Error)?.name;
  if (nombre === "NotFoundError") return "No elegiste ninguna impresora.";
  if (modo === "usb" && (nombre === "SecurityError" || nombre === "NetworkError"))
    return "El sistema tiene tomada la impresora y no deja hablarle directo (en Windows pasa siempre con las USB). Elegí “Por el sistema”.";
  if (modo === "serie") return "No pudimos hablar con la impresora. Fijate que esté prendida y que no la esté usando otro programa.";
  return "No pudimos imprimir. Fijate que la impresora esté prendida, conectada y con papel.";
}

function conLimite<T>(p: Promise<T>, ms = 8000): Promise<T> {
  let t: ReturnType<typeof setTimeout>;
  const limite = new Promise<never>((_, no) => {
    t = setTimeout(() => no(new ErrorImpresora("La impresora no contesta. Fijate que esté prendida y con papel.")), ms);
  });
  return Promise.race([p, limite]).finally(() => clearTimeout(t));
}

// Pide permiso para usar la impresora (tiene que salir de un toque) y olvida la anterior.
export async function conectarImpresora(modo: "usb" | "serie"): Promise<{ error?: string }> {
  try {
    if (modo === "usb") {
      const { usb } = equipos();
      if (!usb) throw new ErrorImpresora("Este navegador no puede hablarle a la impresora. Usá Chrome o Edge.");
      const nueva = await usb.requestDevice({ filters: [{ classCode: 7 }] });
      for (const d of await usb.getDevices()) if (d !== nueva) await d.forget?.();
    } else {
      const { serial } = equipos();
      if (!serial) throw new ErrorImpresora("Este navegador no puede hablarle a la impresora. Usá Chrome o Edge en la compu.");
      const nuevo = await serial.requestPort();
      for (const p of await serial.getPorts()) if (p !== nuevo) await p.forget?.();
    }
    return {};
  } catch (e) {
    return { error: motivoImpresora(e, modo) };
  }
}

const SIN_CONECTAR = "La impresora no está conectada en este equipo. Entrá en Impresora y cajón y tocá “Conectar”.";

async function mandarUSB(datos: Uint8Array<ArrayBuffer>) {
  const d = (await equipos().usb?.getDevices())?.[0];
  if (!d) throw new ErrorImpresora(SIN_CONECTAR);
  await d.open();
  try {
    if (!d.configuration) await d.selectConfiguration(1);
    for (const i of d.configuration?.interfaces ?? [])
      for (const a of i.alternates) {
        const salida = a.interfaceClass === 7 ? a.endpoints.find((x) => x.direction === "out" && x.type === "bulk") : undefined;
        if (!salida) continue;
        await d.claimInterface(i.interfaceNumber);
        if (a.alternateSetting) await d.selectAlternateInterface(i.interfaceNumber, a.alternateSetting);
        for (let k = 0; k < datos.length; k += 4096) {
          const r = await d.transferOut(salida.endpointNumber, datos.slice(k, k + 4096));
          if (r.status !== "ok") throw new Error("transferencia");
        }
        return;
      }
    throw new ErrorImpresora("Ese equipo no parece una impresora de tickets.");
  } finally {
    await d.close().catch(() => {});
  }
}

async function mandarSerie(datos: Uint8Array<ArrayBuffer>, velocidad: number) {
  const p = (await equipos().serial?.getPorts())?.[0];
  if (!p) throw new ErrorImpresora(SIN_CONECTAR);
  await p.open({ baudRate: velocidad });
  try {
    const w = p.writable!.getWriter();
    try {
      await w.write(datos);
    } finally {
      w.releaseLock();
    }
  } finally {
    await p.close().catch(() => {});
  }
}

// De a un trabajo por vez: dos ventas seguidas no se pisan.
let turno: Promise<unknown> = Promise.resolve();
function mandar(datos: Uint8Array<ArrayBuffer>, c: ConfigImpresora): Promise<{ error?: string }> {
  const trabajo = turno.then(async () => {
    try {
      // Por puerto serie, el papel tarda según la velocidad.
      if (c.modo === "usb") await conLimite(mandarUSB(datos));
      else await conLimite(mandarSerie(datos, c.velocidad), 8000 + (datos.length * 10_000) / c.velocidad);
      return {};
    } catch (e) {
      return { error: motivoImpresora(e, c.modo) };
    }
  });
  turno = trabajo;
  return trabajo;
}

// ---------------------------------------------------------------------
// Por el sistema: el ticket se pone en la página, escondido, y al imprimir
// sale solo eso, en una hoja del ancho del rollo y del largo justo.
// ---------------------------------------------------------------------
function imprimirPorSistema(renglones: Renglon[], ancho: AnchoRollo) {
  document.getElementById("ticket-rollo")?.remove();
  const util = ancho === 58 ? 48 : 72; // lo que de verdad imprime el cabezal
  const caja = document.createElement("div");
  caja.id = "ticket-rollo";
  caja.setAttribute("aria-hidden", "true");
  const estilo = document.createElement("style");
  const papel = document.createElement("div");
  papel.className = "papel";
  for (const r of renglones) {
    const p = document.createElement("div");
    p.textContent = r.texto || " ";
    p.className = [r.centro && "centro", r.negrita && "negrita", r.grande && "grande"].filter(Boolean).join(" ");
    papel.append(p);
  }
  caja.append(estilo, papel);
  const base = `
    #ticket-rollo .papel { box-sizing: border-box; width: ${ancho}mm; padding: 2mm ${(ancho - util) / 2}mm 4mm; background: #fff; color: #000; font: 2.45mm/1.3 "Courier New", Courier, monospace; }
    #ticket-rollo .papel div { white-space: pre; }
    #ticket-rollo .centro { text-align: center; }
    #ticket-rollo .negrita { font-weight: 700; }
    #ticket-rollo .grande { font-size: 4.9mm; line-height: 1.15; }
    @media screen { #ticket-rollo { position: fixed; left: -200mm; top: 0; } }`;
  estilo.textContent = base;
  document.body.append(caja);
  const largo = Math.ceil((papel.getBoundingClientRect().height * 25.4) / 96) + 2;
  estilo.textContent = `${base}
    @page { size: ${ancho}mm ${Math.max(largo, ancho + 1)}mm; margin: 0; }
    @media print { html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; min-height: 0 !important; } body > *:not(#ticket-rollo) { display: none !important; } }`;
  window.addEventListener("afterprint", () => caja.remove(), { once: true });
  window.print();
}

// ---------------------------------------------------------------------
// Lo que usan las pantallas
// ---------------------------------------------------------------------
export async function imprimirTicket(d: DatosTicket, { cajon = false } = {}): Promise<{ error?: string }> {
  const c = leerImpresora();
  return imprimirRenglones(renglonesTicket(d, c.ancho, c.pie), { cajon });
}

// Cualquier papel armado en renglones (un ticket, la comanda de un pedido).
export async function imprimirRenglones(renglones: Renglon[], { cajon = false } = {}): Promise<{ error?: string }> {
  const c = leerImpresora();
  if (esDirecta(c)) return mandar(bytesTicket(renglones, { cajon }), c);
  try {
    imprimirPorSistema(renglones, c.ancho);
    return {};
  } catch (e) {
    return { error: motivoImpresora(e, c.modo) };
  }
}

export async function abrirCajon(): Promise<{ error?: string }> {
  const c = leerImpresora();
  if (!esDirecta(c)) return { error: "El cajón se abre desde acá solo con la impresora conectada directo." };
  return mandar(new Uint8Array(ABRIR_CAJON), c);
}

// Al cobrar: el ticket (si está en automático) y el cajón (solo si pagó en efectivo).
export async function alCobrar(d: DatosTicket, efectivo: boolean): Promise<{ error?: string }> {
  const c = leerImpresora();
  if (c.modo === "no") return {};
  const cajon = esDirecta(c) && c.cajon && efectivo;
  if (c.auto) return imprimirTicket(d, { cajon });
  return cajon ? abrirCajon() : {};
}
