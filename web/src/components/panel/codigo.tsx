"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { bloquear, desbloquear } from "@/app/panel/codigos-acciones";
import { pideCodigo } from "@/lib/panel/codigos";

// Códigos de autorización en el panel: cuando la base corta una acción porque
// pide código (mensaje con 🔒), se abre esta ventanita, se pone el código del
// dueño o del encargado, se desbloquea por 3 minutos y la acción se repite
// sola. Después de hacerla se vuelve a bloquear.

type Pedido = { motivo: string; resolver: (ok: boolean) => void };
type Ctx = { pedirCodigo: (motivo?: string) => Promise<boolean>; hayCodigos: boolean };

const Contexto = createContext<Ctx>({ pedirCodigo: async () => false, hayCodigos: false });

export const useCodigo = () => useContext(Contexto);

// Corre la acción; si pide código, lo pide y la repite. Sirve para cualquier
// acción que devuelva { error?: string } (o lo que diga "error").
export function useConCodigo() {
  const { pedirCodigo } = useCodigo();
  return useCallback(
    async <T,>(accion: () => Promise<T>, errorDe: (r: T) => string | null | undefined = (r) => (r as { error?: string } | null)?.error): Promise<T> => {
      let r = await accion();
      const e = errorDe(r);
      if (pideCodigo(e) && (await pedirCodigo(e ?? undefined))) {
        r = await accion();
        bloquear().catch(() => {});
      }
      return r;
    },
    [pedirCodigo],
  );
}

export function ProveedorCodigo({ hayCodigos, puedeConfigurar, children }: { hayCodigos: boolean; puedeConfigurar: boolean; children: ReactNode }) {
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const pedirCodigo = useCallback(
    (motivo?: string) =>
      new Promise<boolean>((resolver) => {
        setPedido({ motivo: motivo ?? "", resolver });
      }),
    [],
  );
  return (
    <Contexto.Provider value={{ pedirCodigo, hayCodigos }}>
      {children}
      <ErrorEnLaDireccion />
      {pedido ? (
        <VentanaCodigo
          motivo={pedido.motivo}
          hayCodigos={hayCodigos}
          puedeConfigurar={puedeConfigurar}
          alTerminar={(ok) => {
            pedido.resolver(ok);
            setPedido(null);
          }}
        />
      ) : null}
    </Contexto.Provider>
  );
}

// Los formularios que vuelven con ?error=🔒…: se pide el código ahí mismo y
// se avisa que vuelvan a guardar (queda desbloqueado 3 minutos).
function ErrorEnLaDireccion() {
  const sp = useSearchParams();
  const router = useRouter();
  const ruta = usePathname();
  const { pedirCodigo } = useCodigo();
  const [listo, setListo] = useState(false);
  const error = sp.get("error");
  const visto = useRef<string | null>(null);
  useEffect(() => {
    if (!pideCodigo(error) || visto.current === error) return;
    visto.current = error;
    pedirCodigo(error ?? undefined).then((ok) => {
      const resto = new URLSearchParams(sp.toString());
      resto.delete("error");
      router.replace(`${ruta}${resto.size ? `?${resto}` : ""}`, { scroll: false });
      if (ok) setListo(true);
    });
  }, [error, pedirCodigo, router, ruta, sp]);
  if (!listo) return null;
  return (
    <div role="status" className="fixed inset-x-3 bottom-24 z-[95] mx-auto max-w-md rounded-2xl bg-[#15803d] px-4 py-3 text-sm font-semibold text-white shadow-2xl lg:bottom-6">
      🔓 Desbloqueado por 3 minutos: volvé a tocar Guardar.
      <button type="button" onClick={() => setListo(false)} className="float-right underline">
        Listo
      </button>
    </div>
  );
}

function VentanaCodigo({ motivo, hayCodigos, puedeConfigurar, alTerminar }: { motivo: string; hayCodigos: boolean; puedeConfigurar: boolean; alTerminar: (ok: boolean) => void }) {
  const [codigo, setCodigo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [revisando, setRevisando] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setRevisando(true);
    try {
      const r = await desbloquear(codigo);
      if (r.error) {
        setError(r.error);
        setCodigo("");
      } else alTerminar(true);
    } catch {
      setError("No pudimos revisar el código. Revisá la conexión.");
    } finally {
      setRevisando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[100] grid place-items-center bg-black/55 p-4" onClick={() => alTerminar(false)}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-codigo"
        onSubmit={enviar}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl bg-white p-5 text-marino shadow-2xl"
      >
        <p id="titulo-codigo" className="flex items-center gap-2 text-lg font-bold">
          <span aria-hidden>🔒</span> Hace falta un código
        </p>
        <p className="mt-1 text-sm text-marino/75">{motivo.replace(/^🔒\s*/, "") || "Esta acción necesita el código del dueño o del encargado."}</p>
        {hayCodigos ? (
          <>
            <label className="mt-4 block text-sm font-semibold">
              Código del dueño o del encargado
              <input
                autoFocus
                type="password"
                inputMode="numeric"
                autoComplete="off"
                maxLength={8}
                value={codigo}
                onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))}
                className="campo mt-1 text-center text-2xl tracking-[0.5em]"
              />
            </label>
            {error ? (
              <p role="alert" className="mt-2 text-sm font-semibold text-[#c92a2a]">
                {error}
              </p>
            ) : null}
            <p className="mt-2 text-xs text-marino/60">Queda anotado en el registro quién lo hizo y con qué código.</p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => alTerminar(false)} className="rounded-xl border border-marino/25 px-4 py-2 text-sm hover:bg-marino/5">
                Cancelar
              </button>
              <button disabled={revisando || codigo.length < 4} className="boton rounded-xl px-5 py-2 text-sm font-bold disabled:opacity-50">
                {revisando ? "Revisando…" : "Autorizar"}
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="mt-3 rounded-xl bg-naranja/12 px-3 py-2 text-sm">
              Tu cuenta no tiene permiso para esto. {puedeConfigurar ? "Creá los códigos en Seguridad para poder autorizarlo." : "Pedile al dueño que lo haga o que cree los códigos en Seguridad."}
            </p>
            <div className="mt-4 flex justify-end gap-2">
              {puedeConfigurar ? (
                <Link href="/panel/seguridad" onClick={() => alTerminar(false)} className="boton rounded-xl px-4 py-2 text-sm font-semibold">
                  Ir a Seguridad
                </Link>
              ) : null}
              <button type="button" onClick={() => alTerminar(false)} className="rounded-xl border border-marino/25 px-4 py-2 text-sm hover:bg-marino/5">
                Cerrar
              </button>
            </div>
          </>
        )}
      </form>
    </div>
  );
}
