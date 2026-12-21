"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { accesoPanel, COOKIE_LOCAL } from "@/lib/panel/acceso";

// Cambia el local con el que se trabaja en el panel (solo uno de los suyos).
export async function elegirLocal(d: FormData) {
  const id = Number(d.get("local"));
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  if (r.acceso.locales.some((l) => l.id === id)) await guardarLocal(id);
  const volver = String(d.get("volver") ?? "");
  redirect(volver.startsWith("/panel") ? volver : "/panel");
}

export async function guardarLocal(id: number) {
  (await cookies()).set(COOKIE_LOCAL, String(id), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 365 });
}
