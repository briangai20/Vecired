"use client";

import { useState, useTransition } from "react";
import { BotonWhatsapp } from "@/components/panel/boton-whatsapp";
import { useConCodigo } from "@/components/panel/codigo";
import { darAccesoContador, sacarAccesoContador } from "../gestion-acciones";

type Acceso = { id: number; nombre: string; vence: string; ultimo_ingreso: string | null };
const dia = (f: string) => new Date(f).toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "numeric", month: "long", year: "numeric" });

export function AccesosContador({ accesos, comercio }: { accesos: Acceso[]; comercio: string }) {
  const [nombre, setNombre] = useState("");
  const [nuevo, setNuevo] = useState<{ nombre: string; enlace: string } | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [haciendo, empezar] = useTransition();
  const conCodigo = useConCodigo();

  function dar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    empezar(async () => {
      try {
        const r = await conCodigo(() => darAccesoContador(nombre));
        if (r.error || !r.enlace) return setError(r.error ?? "No se pudo crear el enlace.");
        setNuevo({ nombre: nombre.trim(), enlace: r.enlace });
        setCopiado(false);
        setNombre("");
      } catch {
        setError("No se pudo crear el enlace. Revisá la conexión.");
      }
    });
  }
  function sacar(a: Acceso) {
    if (!confirm(`¿Sacarle el acceso a ${a.nombre}? Su enlace deja de funcionar.`)) return;
    setError(null);
    empezar(async () => {
      try {
        const r = await conCodigo(() => sacarAccesoContador(a.id));
        if (r.error) setError(r.error);
        else setNuevo(null);
      } catch {
        setError("No se pudo sacar. Revisá la conexión.");
      }
    });
  }
  return (
    <section className="caja min-w-0 p-4 sm:p-5">
      <h2 className="text-base font-bold">Acceso para tu contador</h2>
      <p className="mt-0.5 text-xs text-marino/65">Un enlace privado para ver esta carpeta y bajar el Excel, sin crear una cuenta. No puede cambiar nada ni entrar a tu panel, y no ve los nombres de tus clientes, salvo en las facturas.</p>
      {nuevo ? (
        <div className="mt-3 rounded-xl bg-[#15803d]/10 p-3 text-sm text-[#166534]">
          <p className="font-semibold">Listo el enlace de {nuevo.nombre}</p>
          <p className="text-xs">Mandáselo ahora: por seguridad no se vuelve a mostrar. Si se pierde, sacás este y hacés otro.</p>
          <input readOnly value={nuevo.enlace} onFocus={(e) => e.target.select()} aria-label="Enlace para el contador" className="campo mt-2 py-1.5 text-xs" />
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                navigator.clipboard.writeText(nuevo.enlace).then(
                  () => setCopiado(true),
                  () => setError("No se pudo copiar: mantené apretado el enlace y copialo."),
                )
              }
              className="boton rounded-lg px-4 py-2 text-xs font-semibold"
            >
              {copiado ? "Copiado" : "Copiar enlace"}
            </button>
            <BotonWhatsapp
              texto={`Hola ${nuevo.nombre}, te paso el enlace para ver y bajar lo de cada mes de ${comercio}: ${nuevo.enlace}\nEs privado, no lo compartas.`}
              className="rounded-lg bg-[#25d366] px-4 py-2 text-xs font-bold text-[#0b3d20]"
            >
              Mandar por WhatsApp
            </BotonWhatsapp>
          </div>
        </div>
      ) : null}
      {accesos.length ? (
        <ul className="mt-3 divide-y divide-marino/10 text-sm">
          {accesos.map((a) => (
            <li key={a.id} className="flex items-start justify-between gap-3 py-2">
              <span className="min-w-0">
                <span className="block font-semibold break-words">{a.nombre}</span>
                <span className="block text-xs text-marino/65">
                  {a.ultimo_ingreso ? `Entró por última vez el ${dia(a.ultimo_ingreso)}` : "Todavía no entró"} · Sirve hasta el {dia(a.vence)}
                </span>
              </span>
              <button type="button" disabled={haciendo} onClick={() => sacar(a)} className="shrink-0 py-1 text-xs text-[#a61e1e] underline">
                Sacar
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {accesos.length < 3 ? (
        <form onSubmit={dar} className="mt-3 space-y-2 text-xs">
          <label className="block">
            Nombre de tu contador o del estudio
            <input value={nombre} onChange={(e) => setNombre(e.target.value)} required maxLength={60} className="campo mt-1 py-1.5" />
          </label>
          <button disabled={haciendo} className="boton rounded-lg px-4 py-2 font-semibold">
            {haciendo ? "Un momento…" : "Crear enlace"}
          </button>
        </form>
      ) : (
        <p className="mt-2 text-xs text-marino/65">Podés tener hasta 3 accesos a la vez.</p>
      )}
      {error ? (
        <p role="alert" className="mt-2 text-xs text-[#a61e1e]">
          {error}
        </p>
      ) : null}
    </section>
  );
}
