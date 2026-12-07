import { ImageResponse } from "next/og";
import { fechaAR, plata } from "@/lib/formato";
import { hastaCorto } from "@/lib/ofertas";
import { supabasePublico } from "@/lib/supabase/publico";

// Imagen para compartir (WhatsApp, Facebook…) un comercio, un producto sin
// foto o una oferta sin imagen: una tarjeta con el nombre, el precio y dónde
// está. La usan las vistas previas de cada página (lib/sitio.ts).
const ANCHO = 1200;
const ALTO = 630;

// El logo se dibuja solo si es PNG o JPG (el generador no lee otros formatos).
async function imagenSegura(url: string | null | undefined) {
  if (!url) return null;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(4000) });
    const tipo = r.headers.get("content-type") ?? "";
    if (!r.ok || !/^image\/(png|jpe?g)$/.test(tipo)) return null;
    const datos = await r.arrayBuffer();
    if (datos.byteLength > 1_500_000) return null;
    return `data:${tipo};base64,${Buffer.from(datos).toString("base64")}`;
  } catch {
    return null;
  }
}

type Tarjeta = { arriba: string; titulo: string; destacado?: string | null; abajo: string; logo?: string | null };

async function datos(tipo: string, id: number): Promise<Tarjeta | null> {
  const db = supabasePublico();
  if (tipo === "comercio") {
    const { data: c } = await db.from("comercios").select("nombre, rubro, direccion, logo_url").eq("id", id).eq("aprobado", true).maybeSingle();
    if (!c) return null;
    return { arriba: c.rubro, titulo: c.nombre, abajo: c.direccion, logo: await imagenSegura(c.logo_url), destacado: "Mirá precios y reservá" };
  }
  if (tipo === "producto") {
    const { data: p } = await db
      .from("productos")
      .select("nombre, precio, comercio:comercios!inner(nombre, direccion, logo_url, aprobado)")
      .eq("id", id)
      .eq("activo", true)
      .eq("comercio.aprobado", true)
      .maybeSingle();
    if (!p) return null;
    return {
      arriba: p.comercio.nombre,
      titulo: p.nombre,
      destacado: p.precio == null ? "Consultá el precio" : plata(p.precio),
      abajo: p.comercio.direccion,
      logo: await imagenSegura(p.comercio.logo_url),
    };
  }
  if (tipo === "oferta") {
    const { data: o } = await db
      .from("ofertas")
      .select("titulo, hasta, comercio:comercios!inner(nombre, direccion, logo_url, aprobado)")
      .eq("id", id)
      .eq("comercio.aprobado", true)
      .gte("hasta", fechaAR(new Date()))
      .maybeSingle();
    if (!o) return null;
    return {
      arriba: `Oferta de ${o.comercio.nombre}`,
      titulo: o.titulo ?? "Oferta",
      destacado: hastaCorto(o.hasta),
      abajo: o.comercio.direccion,
      logo: await imagenSegura(o.comercio.logo_url),
    };
  }
  return null;
}

export async function GET(_: Request, { params }: { params: Promise<{ tipo: string; id: string }> }) {
  const { tipo, id } = await params;
  const n = Number(id);
  const t = Number.isInteger(n) && n > 0 ? await datos(tipo, n) : null;
  if (!t) return new Response("No encontrado", { status: 404 });
  const largo = t.titulo.length;
  const imagen = new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "64px 80px", background: "#14213d", color: "#fff8ec" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
          {t.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={t.logo} alt="" width={110} height={110} style={{ borderRadius: 24, objectFit: "cover", background: "#fff" }} />
          ) : null}
          <div style={{ display: "flex", fontSize: 36, color: "rgba(255,248,236,0.85)", maxWidth: 900 }}>{t.arriba}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: largo > 60 ? 54 : largo > 32 ? 68 : 84, fontWeight: 800, lineHeight: 1.1, letterSpacing: -1 }}>{t.titulo}</div>
          {t.destacado ? (
            <div style={{ display: "flex", marginTop: 24 }}>
              <div style={{ display: "flex", background: "#ff6b2c", color: "#ffffff", borderRadius: 20, padding: "10px 28px", fontSize: 52, fontWeight: 800 }}>{t.destacado}</div>
            </div>
          ) : null}
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 32 }}>
          <div style={{ display: "flex", color: "rgba(255,248,236,0.85)", maxWidth: 820 }}>{t.abajo}</div>
          <div style={{ display: "flex", fontSize: 48, fontWeight: 900, letterSpacing: -2 }}>
            <span style={{ color: "#ffffff" }}>Veci</span>
            <span style={{ color: "#ff6b2c" }}>Red</span>
          </div>
        </div>
      </div>
    ),
    { width: ANCHO, height: ALTO },
  );
  // Que WhatsApp y compañía la guarden un rato (cambia poco).
  imagen.headers.set("Cache-Control", "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400");
  return imagen;
}
