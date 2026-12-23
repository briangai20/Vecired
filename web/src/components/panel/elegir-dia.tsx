"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

// Flecha dibujada: con la letra "←" cada celular mostraba una distinta.
export function Flecha({ hacia }: { hacia: "atras" | "adelante" }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d={hacia === "atras" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
    </svg>
  );
}

// Día anterior, elegir en el almanaque y día siguiente, los tres del mismo alto.
export function ElegirDia({ ruta, dia, hoy, anterior, siguiente }: { ruta: string; dia: string; hoy: string; anterior: string; siguiente: string }) {
  const router = useRouter();
  const boton = "grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-marino/20 bg-white text-marino";
  return (
    <div className="flex w-full items-center gap-2 sm:w-auto">
      <Link href={`${ruta}?dia=${anterior}`} scroll={false} className={`${boton} hover:bg-marino/5 active:bg-marino/10`} aria-label="Día anterior">
        <Flecha hacia="atras" />
      </Link>
      <input
        key={dia}
        type="date"
        defaultValue={dia}
        max={hoy}
        aria-label="Elegir día"
        onChange={(e) => {
          const v = e.target.value;
          if (/^20\d\d-\d\d-\d\d$/.test(v) && v <= hoy && v !== dia) router.push(`${ruta}?dia=${v}`, { scroll: false });
        }}
        className="campo h-11 min-w-0 flex-1 appearance-none py-0 text-center text-sm sm:w-44 sm:flex-none"
      />
      {dia < hoy ? (
        <Link href={`${ruta}?dia=${siguiente}`} scroll={false} className={`${boton} hover:bg-marino/5 active:bg-marino/10`} aria-label="Día siguiente">
          <Flecha hacia="adelante" />
        </Link>
      ) : (
        <span className={`${boton} opacity-35`} aria-hidden>
          <Flecha hacia="adelante" />
        </span>
      )}
    </div>
  );
}
