import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { seccionApagada } from "@/lib/panel/modulos";
import { supabaseAdmin } from "@/lib/supabase/admin";

// El enlace del contador (supabase/84_carpeta_del_contador.sql). La clave son
// 32 bytes al azar: no se puede adivinar, y en la base queda solo su huella.

export const claveNueva = () => randomBytes(32).toString("base64url");
export const huella = (clave: string) => createHash("sha256").update(clave).digest("hex");

const UN_RATO = 10 * 60_000;
// Las vistas previas de WhatsApp y los buscadores no son el contador entrando.
const ROBOTS = /bot|whatsapp|facebook|preview|crawl|spider/i;

// Si el enlace sirve, devuelve el comercio y con qué leer sus datos. Todo lo
// que se lea con ese cliente tiene que filtrar por comercio.id.
export async function abrirCarpeta(clave: string, navegador: string | null) {
  if (!/^[\w-]{43}$/.test(clave)) return null;
  const db = supabaseAdmin();
  if (!db) return null;
  const { data: acceso } = await db.from("accesos_contador").select("id, comercio_id, ultimo_ingreso").eq("clave_hash", huella(clave)).gt("vence", new Date().toISOString()).maybeSingle();
  if (!acceso) return null;
  const [{ data: comercio }, { data: gestion }] = await Promise.all([
    db.from("comercios").select("id, nombre, creado_en").eq("id", acceso.comercio_id).is("dado_de_baja_en", null).maybeSingle(),
    db.from("gestion_comercio").select("funciones").eq("comercio_id", acceso.comercio_id).maybeSingle(),
  ]);
  if (!comercio || seccionApagada(gestion?.funciones ?? null, "contador")) return null;
  if (!ROBOTS.test(navegador ?? "") && (!acceso.ultimo_ingreso || Date.now() - new Date(acceso.ultimo_ingreso).getTime() > UN_RATO))
    await db.from("accesos_contador").update({ ultimo_ingreso: new Date().toISOString() }).eq("id", acceso.id);
  return { db, comercio };
}
