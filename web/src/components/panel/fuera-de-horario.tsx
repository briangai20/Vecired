"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { entrarConCodigo } from "@/app/panel/ingreso-acciones";
import { LogoVeciRed } from "@/components/logo";
import { AVISAR_ANTES, cuandoAbre, horaDe } from "@/lib/panel/ingreso";
import { SelectorLocal } from "./selector-local";
import { TecladoCodigo } from "./teclado-codigo";

// Lo que ve alguien del equipo fuera del horario del local: cuándo puede volver
// a entrar, o poner el código que le da el dueño.
export function FueraDeHorario({ comercio, abre, locales }: { comercio: { id: number; nombre: string; direccion: string }; abre: string | null; locales: { id: number; nombre: string; direccion: string }[] }) {
  const [codigo, setCodigo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [entrando, empezar] = useTransition();
  return (
    <div className="panel-claro grid min-h-screen flex-1 place-items-center bg-[#eef1f6] p-4">
      <div className="caja w-full max-w-sm p-6 text-center text-marino">
        <LogoVeciRed className="mx-auto h-14 w-14 rounded-2xl bg-marino p-1.5" />
        <h1 className="mt-3 text-xl font-bold">El local está cerrado</h1>
        <p className="mt-2 text-sm text-marino/75">
          El panel de <b>{comercio.nombre}</b> ({comercio.direccion}) se abre para el equipo una hora antes y se cierra una hora después del horario del local.
          {abre ? (
            <>
              {" "}
              Vas a poder entrar <b>{cuandoAbre(abre)}</b>.
            </>
          ) : null}
        </p>
        {locales.length > 1 ? (
          <div className="mt-3 rounded-xl bg-marino p-2">
            <SelectorLocal locales={locales} actual={comercio.id} />
          </div>
        ) : null}
        <form
          className="mt-4 border-t border-marino/10 pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            empezar(async () => {
              const r = await entrarConCodigo(comercio.id, codigo).catch(() => ({ error: "Sin conexión. Probá de nuevo." }));
              if (r.error) {
                setError(r.error);
                setCodigo("");
              }
            });
          }}
        >
          <p className="mb-2 text-sm font-semibold">¿Tenés que entrar ahora? Pedile un código al dueño.</p>
          <TecladoCodigo valor={codigo} alCambiar={setCodigo} etiqueta="Código de ingreso" />
          {error ? (
            <p role="alert" className="mt-2 text-sm font-semibold text-[#c92a2a]">
              {error}
            </p>
          ) : null}
          <button disabled={entrando || codigo.length !== 6} className="boton mt-3 w-full rounded-xl py-3 font-bold disabled:opacity-50">
            {entrando ? "Entrando…" : "Entrar"}
          </button>
        </form>
        <Link href="/" className="mt-4 inline-block text-sm underline">
          Ir a VeciRed
        </Link>
      </div>
    </div>
  );
}

// Con el panel abierto: avisa un rato antes de que termine el horario y, cuando
// termina, vuelve a cargar (ahí aparece la pantalla de arriba).
export function AvisoCierre({ hasta }: { hasta: string }) {
  const router = useRouter();
  const [faltan, setFaltan] = useState<number | null>(null); // minutos
  useEffect(() => {
    const mirar = () => {
      const m = (new Date(hasta).getTime() - Date.now()) / 60_000;
      setFaltan(m);
      if (m <= 0) router.refresh();
    };
    const primera = setTimeout(mirar, 0);
    const reloj = setInterval(mirar, 30_000);
    return () => {
      clearTimeout(primera);
      clearInterval(reloj);
    };
  }, [hasta, router]);
  if (faltan == null || faltan > AVISAR_ANTES) return null;
  return (
    <p role="status" className="mb-4 rounded-xl border-l-4 border-[#b45309] bg-[#b45309]/10 px-3 py-2 text-sm print:hidden">
      ⏰ El local ya cerró: podés usar el panel hasta las <b>{horaDe(hasta)}</b>. Si necesitás más tiempo, pedile un código al dueño.
    </p>
  );
}
