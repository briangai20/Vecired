"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { ErrorCampo } from "@/components/error-campo";
import { cambiarContrasena, cambiarMail, type EstadoPerfil } from "./acciones";

function CampoClave({ name, etiqueta, nueva, error }: { name: string; etiqueta: string; nueva?: boolean; error?: string }) {
  const [ver, setVer] = useState(false);
  return (
    <label className="block text-xs">
      {etiqueta}
      <span className="relative mt-1 block">
        <input name={name} type={ver ? "text" : "password"} autoComplete={nueva ? "new-password" : "current-password"} className="campo pr-16" aria-invalid={error ? true : undefined} />
        <button type="button" onClick={() => setVer((v) => !v)} aria-label={ver ? "Tapar la contraseña" : "Ver la contraseña"} className="absolute inset-y-0 right-0 px-3 text-xs font-semibold underline">
          {ver ? "Tapar" : "Ver"}
        </button>
      </span>
      <ErrorCampo>{error}</ErrorCampo>
    </label>
  );
}

// Un renglón con el dato y "Cambiar", que abre su formulario.
function Bloque({ titulo, valor, accion, children }: { titulo: string; valor: string; accion: string; children: React.ReactNode }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <div className="border-t border-white/20 py-4 first:border-0 first:pt-0 last:pb-0">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-white/70">{titulo}</p>
          <p className="text-sm font-semibold break-all">{valor}</p>
        </div>
        <button type="button" aria-expanded={abierto} onClick={() => setAbierto((v) => !v)} className="shrink-0 rounded-xl border border-white/30 px-4 py-2.5 text-sm font-semibold hover:bg-white/10">
          {abierto ? "Cerrar" : accion}
        </button>
      </div>
      {abierto ? children : null}
    </div>
  );
}

function Formulario({ accion, boton, enviando, children }: { accion: (e: EstadoPerfil, d: FormData) => Promise<EstadoPerfil>; boton: string; enviando: string; children: (campos: Record<string, string>) => React.ReactNode }) {
  const [estado, enviar, guardando] = useActionState<EstadoPerfil, FormData>(accion, {});
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado.ok) form.current?.reset();
  }, [estado]);
  return (
    <form
      ref={form}
      noValidate
      // Se envía a mano (no con action=) para que React no vacíe el formulario si hay un error.
      onSubmit={(e) => {
        e.preventDefault();
        const datos = new FormData(e.currentTarget);
        startTransition(() => enviar(datos));
      }}
      className="mt-4 max-w-md space-y-4"
    >
      {children(estado.campos ?? {})}
      <button disabled={guardando} className="boton rounded-xl px-5 py-2.5 text-sm font-semibold">
        {guardando ? enviando : boton}
      </button>
      {estado.ok ? (
        <p role="status" className="text-sm text-[#8ce99a]">
          ✔ {estado.ok}
        </p>
      ) : estado.error && !Object.keys(estado.campos ?? {}).length ? (
        <ErrorCampo>{estado.error}</ErrorCampo>
      ) : null}
    </form>
  );
}

// Mail y contraseña: los dos piden la contraseña actual, por si alguien
// encuentra la cuenta abierta en otra compu o celular.
export function CambiarAcceso({ email, pendiente }: { email: string; pendiente: string | null }) {
  return (
    <div className="mt-4">
      <Bloque titulo="Mail" valor={email} accion="Cambiar mail">
        <Formulario accion={cambiarMail} boton="Cambiar mail" enviando="Mandando…">
          {(campos) => (
            <>
              <p className="text-xs text-white/75">Te mandamos un link para confirmarlo. Hasta que lo confirmes, seguís entrando con el mail de siempre.</p>
              <label className="block text-xs">
                Mail nuevo
                <input name="email" type="email" autoComplete="email" maxLength={200} className="campo mt-1" aria-invalid={campos.email ? true : undefined} />
                <ErrorCampo>{campos.email}</ErrorCampo>
              </label>
              <CampoClave name="actual" etiqueta="Tu contraseña" error={campos.actual} />
            </>
          )}
        </Formulario>
      </Bloque>
      {pendiente ? (
        <p role="status" className="info mb-4 text-sm">
          Falta confirmar <b className="break-all">{pendiente}</b>. Buscá el mail de VeciRed en las dos casillas (la de siempre y la nueva) y tocá el link de cada una. Revisá también el spam.
        </p>
      ) : null}
      <Bloque titulo="Contraseña" valor="••••••••" accion="Cambiar contraseña">
        <Formulario accion={cambiarContrasena} boton="Guardar contraseña" enviando="Guardando…">
          {(campos) => (
            <>
              <input type="email" name="usuario" autoComplete="username" value={email} readOnly hidden />
              <CampoClave name="actual" etiqueta="Contraseña actual" error={campos.actual} />
              <CampoClave name="nueva" etiqueta="Contraseña nueva (mínimo 8 caracteres)" nueva error={campos.nueva} />
              <CampoClave name="repetida" etiqueta="Repetí la nueva" nueva error={campos.repetida} />
              <label className="flex items-start gap-2 text-xs">
                <input type="checkbox" name="cerrar_otras" className="mt-0.5 h-4 w-4 shrink-0" />
                Cerrar la sesión en los otros aparatos (si creés que alguien más entró a tu cuenta)
              </label>
              <p className="text-xs text-white/75">
                ¿No te acordás la actual?{" "}
                <a href="/recuperar" className="underline">
                  Te mandamos un link por mail
                </a>
                .
              </p>
            </>
          )}
        </Formulario>
      </Bloque>
    </div>
  );
}
