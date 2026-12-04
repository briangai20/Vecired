"use client";

import { useState, useSyncExternalStore } from "react";
import { plata } from "@/lib/formato";
import { DIAS_FIADO_VIEJO } from "@/lib/panel/fiado";
import { enlaceWhatsapp } from "@/lib/panel/gestion";

// Recordarle el fiado a un cliente por WhatsApp: el mensaje se arma solo
// (amable o más firme si la deuda es vieja), se puede corregir antes de
// mandarlo y queda anotado cuándo se le recordó. El alias y la fecha se
// guardan en este navegador (no en la base).

const claveAlias = (comercio: number) => `vecired-alias-${comercio}`;
const claveRecordado = (comercio: number, cliente: number) => `vecired-recordado-${comercio}-${cliente}`;
const DIA = 86_400_000;

const escuchar = (avisar: () => void) => {
  window.addEventListener("storage", avisar);
  return () => window.removeEventListener("storage", avisar);
};
const guardar = (clave: string, valor: string) => {
  localStorage.setItem(clave, valor);
  window.dispatchEvent(new StorageEvent("storage"));
};
const useGuardado = (clave: string) =>
  useSyncExternalStore(
    escuchar,
    () => localStorage.getItem(clave),
    () => null,
  );

function haceCuanto(fecha: string) {
  const dias = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(fecha).setHours(0, 0, 0, 0)) / DIA);
  return dias <= 0 ? "hoy" : dias === 1 ? "ayer" : `hace ${dias} días`;
}

const fechaLarga = (f: string) => new Date(f).toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "numeric", month: "long" });

type Tono = "amable" | "firme";

function mensajeFiado(d: { nombre: string; comercio: string; saldo: number; desde: string | null; dias: number; alias: string; tono: Tono }) {
  const nombre = d.nombre.trim().split(/\s+/)[0] ?? "";
  const desde = d.desde ? ` desde el ${fechaLarga(d.desde)}` : "";
  const alias = d.alias.trim() ? `\nSi te queda más cómodo transferir, el alias es ${d.alias.trim()}.` : "";
  if (d.tono === "firme")
    return `Hola ${nombre}, te escribo de ${d.comercio}. Tenés un saldo pendiente de ${plata(d.saldo)}${desde}${d.dias > 1 ? ` (hace ${d.dias} días)` : ""}. ¿Me decís cuándo podés pasar a cancelarlo?${alias}\nGracias.`;
  return `¡Hola ${nombre}! ¿Cómo andás? Te escribo de ${d.comercio}. Te paso el saldo de tu cuenta: son ${plata(d.saldo)}${desde}. Cuando puedas, pasá a abonarlo.${alias}\n¡Gracias!`;
}

export function RecordarFiado({
  comercio,
  cliente,
  saldo,
  desde,
  dias,
}: {
  comercio: { id: number; nombre: string };
  cliente: { id: number; nombre: string; telefono: string | null };
  saldo: number;
  desde: string | null;
  dias: number;
}) {
  const [abierto, setAbierto] = useState(false);
  const [tono, setTono] = useState<Tono>(dias >= DIAS_FIADO_VIEJO ? "firme" : "amable");
  const [editado, setEditado] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const alias = useGuardado(claveAlias(comercio.id)) ?? "";
  const recordado = useGuardado(claveRecordado(comercio.id, cliente.id));

  const armado = mensajeFiado({ nombre: cliente.nombre, comercio: comercio.nombre, saldo, desde, dias, alias, tono });
  const texto = editado ?? armado;
  const anotar = () => guardar(claveRecordado(comercio.id, cliente.id), new Date().toISOString());

  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      setCopiado(false);
    }
  }

  const chip = (activo: boolean) => `rounded-full border px-3 py-1 text-xs font-semibold ${activo ? "border-marino bg-marino text-white" : "border-marino/20 bg-white hover:bg-marino/5"}`;

  return (
    <div className="rounded-xl border border-[#25d366]/40 bg-[#25d366]/5 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={() => setAbierto((x) => !x)} aria-expanded={abierto} className="rounded-lg bg-[#25d366] px-3 py-2 text-sm font-semibold text-white">
          {abierto ? "Cerrar recordatorio" : "Recordar el pago por WhatsApp"}
        </button>
        <span className="text-xs text-marino/60">{recordado ? `Le recordaste ${haceCuanto(recordado)}` : "Todavía no le recordaste"}</span>
      </div>

      {abierto ? (
        <div className="mt-3 space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-semibold">Tono:</span>
            {(
              [
                ["amable", "Amable"],
                ["firme", "Más firme"],
              ] as const
            ).map(([v, t]) => (
              <button
                key={v}
                type="button"
                onClick={() => {
                  setTono(v);
                  setEditado(null);
                }}
                className={chip(tono === v)}
              >
                {t}
              </button>
            ))}
          </div>
          <label className="block text-xs font-semibold">
            Alias o CBU para transferir (opcional)
            <input
              value={alias}
              onChange={(e) => {
                guardar(claveAlias(comercio.id), e.target.value.slice(0, 60));
                setEditado(null);
              }}
              placeholder="ej.: merceria.aguja"
              className="campo mt-1 w-full"
            />
            <span className="mt-0.5 block font-normal text-marino/55">Queda guardado para los próximos mensajes.</span>
          </label>
          <label className="block text-xs font-semibold">
            Mensaje
            <textarea value={texto} onChange={(e) => setEditado(e.target.value)} rows={6} className="campo mt-1 w-full text-sm" />
          </label>
          {editado != null ? (
            <button type="button" onClick={() => setEditado(null)} className="text-xs text-marino/60 underline">
              Volver al mensaje armado
            </button>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <a href={enlaceWhatsapp(cliente.telefono, texto)} target="_blank" rel="noopener noreferrer" onClick={anotar} className="rounded-lg bg-[#25d366] px-3 py-2 text-sm font-semibold text-white">
              {cliente.telefono ? `Mandar a ${cliente.nombre.trim().split(/\s+/)[0]}` : "Abrir WhatsApp"}
            </a>
            <button type="button" onClick={copiar} className="rounded-lg border border-marino/20 bg-white px-3 py-2 text-sm font-semibold hover:bg-marino/5">
              {copiado ? "¡Copiado!" : "Copiar"}
            </button>
          </div>
          {cliente.telefono ? null : <p className="text-xs text-marino/60">No tiene teléfono cargado: en WhatsApp vas a elegir a quién mandárselo. Podés cargarlo con “Editar cliente”.</p>}
        </div>
      ) : null}
    </div>
  );
}

// En la lista: cuándo se le recordó por última vez.
export function UltimoRecordatorio({ comercio, cliente }: { comercio: number; cliente: number }) {
  const recordado = useGuardado(claveRecordado(comercio, cliente));
  if (!recordado) return null;
  return <span className="block text-[10px] font-semibold text-[#15803d]">Recordado {haceCuanto(recordado)}</span>;
}
