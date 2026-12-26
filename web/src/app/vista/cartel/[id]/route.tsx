import { ImageResponse } from "next/og";
import QRCode from "qrcode";
import { iniciales } from "@/lib/formato";
import { imagenSegura } from "@/lib/imagen-segura";
import { SITIO } from "@/lib/sitio";
import { supabasePublico } from "@/lib/supabase/publico";

// Cartel para el local en una hoja A4: el logo, el nombre y un QR que abre la
// página del comercio. Se imprime o se manda desde Mi comercio › Cartel con QR.
// Fondo blanco, para no gastar tinta.
const ANCHO = 1240;
const ALTO = 1754;

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const { data: c } =
    Number.isInteger(id) && id > 0
      ? await supabasePublico().from("comercios").select("nombre, direccion, logo_url").eq("id", id).eq("aprobado", true).maybeSingle()
      : { data: null };
  if (!c) return new Response("No encontrado", { status: 404 });
  const direccion = `${SITIO}/comercio/${id}`;
  const [logo, qr] = await Promise.all([
    imagenSegura(c.logo_url),
    // Corrección alta: se lee aunque el cartel se ensucie o se raye.
    QRCode.toDataURL(direccion, { margin: 0, width: 1240, errorCorrectionLevel: "Q", color: { dark: "#14213d", light: "#ffffff" } }),
  ]);
  const largo = c.nombre.length;
  const imagen = new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "space-between", padding: "90px 90px 80px", background: "#ffffff", color: "#14213d", textAlign: "center" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt="" width={210} height={210} style={{ borderRadius: 105, objectFit: "contain", border: "4px solid #14213d", background: "#fff" }} />
          ) : (
            <div style={{ display: "flex", width: 210, height: 210, borderRadius: 105, alignItems: "center", justifyContent: "center", background: "#14213d", color: "#fff8ec", fontSize: 84 }}>
              {iniciales(c.nombre) || c.nombre.charAt(0).toUpperCase()}
            </div>
          )}
          <div style={{ display: "flex", justifyContent: "center", marginTop: 34, maxWidth: 1060, fontSize: largo > 45 ? 56 : largo > 26 ? 70 : 88, lineHeight: 1.1, letterSpacing: -1 }}>{c.nombre}</div>
          <div style={{ display: "flex", marginTop: 26, background: "#d9480f", color: "#ffffff", borderRadius: 24, padding: "14px 40px", fontSize: 50 }}>Mirá precios y reservá desde tu celular</div>
        </div>
        <div style={{ display: "flex", padding: 34, border: "8px solid #14213d", borderRadius: 48 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="" width={660} height={660} />
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
          <div style={{ display: "flex", fontSize: 46 }}>Apuntá con la cámara y retirá en el local</div>
          <div style={{ display: "flex", marginTop: 12, fontSize: 34, color: "#475069" }}>{direccion.replace("https://", "")}</div>
          <div style={{ display: "flex", marginTop: 40, fontSize: 64, letterSpacing: -2 }}>
            <span>Veci</span>
            <span style={{ color: "#d9480f" }}>Red</span>
          </div>
        </div>
      </div>
    ),
    { width: ANCHO, height: ALTO },
  );
  // Poco tiempo guardado: si cambia el logo o el nombre, el cartel sale al día.
  imagen.headers.set("Cache-Control", "public, max-age=60, s-maxage=60");
  return imagen;
}
