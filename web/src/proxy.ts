import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Renueva la sesión de Supabase en cada pedido, para que no venza mientras
// el usuario navega. No decide permisos: eso lo hacen las páginas y la base.
export async function proxy(request: NextRequest) {
  let respuesta = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (lista) => {
          lista.forEach(({ name, value }) => request.cookies.set(name, value));
          respuesta = NextResponse.next({ request });
          lista.forEach(({ name, value, options }) => respuesta.cookies.set(name, value, options));
        },
      },
    },
  );

  // Renueva la sesión si venció y verifica la firma localmente (sin viajar al
  // servidor de Auth en cada clic, como hacía getUser).
  await supabase.auth.getClaims();
  return respuesta;
}

export const config = {
  // Todo menos archivos estáticos e imágenes.
  // /sw.js, /api/push y /api/errores no usan la sesión: se saltean para no hacer viajes de más.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|sw\\.js|api/push|api/errores|api/resumen-semanal|api/mercadopago|.*\\.(?:svg|png|jpg|jpeg|gif|webp|wasm)$).*)"],
};
