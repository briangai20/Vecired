"use client";

import { useState } from "react";

// Los códigos no van en un campo de contraseña: en el celular, el
// administrador de contraseñas se mete (propone una "segura" o pone la de la
// cuenta) y no deja escribir los números. Es un campo común con los números
// tapados.
const TAPADO = { WebkitTextSecurity: "disc" } as React.CSSProperties;
const SIN_LLAVERO = { autoComplete: "off", autoCorrect: "off", spellCheck: false, "data-1p-ignore": true, "data-lpignore": "true", "data-bwignore": true } as const;
const soloNumeros = (t: string) => t.replace(/\D/g, "").slice(0, 8);

// Para crear un código: campo con los números tapados y botón para verlos.
export function CampoCodigo({ name, etiqueta }: { name: string; etiqueta: string }) {
  const [valor, setValor] = useState("");
  const [ver, setVer] = useState(false);
  return (
    <label className="block min-w-0 flex-1 basis-40">
      {etiqueta}
      <span className="relative mt-1 block">
        <input {...SIN_LLAVERO} name={name} type="text" inputMode="numeric" required minLength={4} maxLength={8} pattern="[0-9]{4,8}" title="De 4 a 8 números" placeholder="4 a 8 números" value={valor} onChange={(e) => setValor(soloNumeros(e.target.value))} style={ver ? undefined : TAPADO} className="campo h-11 pr-14" />
        <button type="button" onClick={() => setVer((v) => !v)} aria-label={ver ? "Tapar el código" : "Ver el código"} className="absolute inset-y-0 right-0 px-3 text-xs font-semibold text-marino/70 underline">
          {ver ? "Tapar" : "Ver"}
        </button>
      </span>
    </label>
  );
}

// Para poner un código: números grandes en la pantalla. No depende del
// teclado del celular; en la compu también se puede escribir.
export function TecladoCodigo({ valor, alCambiar, etiqueta = "Código del dueño o del encargado" }: { valor: string; alCambiar: (v: string) => void; etiqueta?: string }) {
  const tecla = "h-13 touch-manipulation rounded-xl border border-marino/15 bg-marino/[0.04] text-xl font-bold select-none hover:bg-marino/10 active:bg-marino/20";
  return (
    <div>
      <input
        {...SIN_LLAVERO}
        autoFocus
        type="text"
        inputMode="none"
        aria-label={etiqueta}
        value={valor}
        onChange={(e) => alCambiar(soloNumeros(e.target.value))}
        style={TAPADO}
        className="campo h-12 text-center text-2xl tracking-[0.4em]"
      />
      <div className="mt-2 grid grid-cols-3 gap-2">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((n) => (
          <button key={n} type="button" onClick={() => alCambiar(soloNumeros(valor + n))} className={tecla}>
            {n}
          </button>
        ))}
        <button type="button" onClick={() => alCambiar("")} className={`${tecla} text-sm!`}>
          Borrar todo
        </button>
        <button type="button" onClick={() => alCambiar(soloNumeros(valor + "0"))} className={tecla}>
          0
        </button>
        <button type="button" onClick={() => alCambiar(valor.slice(0, -1))} aria-label="Borrar el último número" className={tecla}>
          ⌫
        </button>
      </div>
    </div>
  );
}
