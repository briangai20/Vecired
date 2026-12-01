import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { Suspense } from "react";
import { BarraCarga } from "@/components/barra-carga";
import { ElegirMapa } from "@/components/como-llegar";
import { PantallaInicio } from "@/components/pantalla-inicio";
import { DESCRIPCION_SITIO, SITIO } from "@/lib/sitio";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITIO),
  title: {
    default: "VeciRed | Conectá con el comercio de tu barrio",
    template: "%s | VeciRed",
  },
  description: DESCRIPCION_SITIO,
  openGraph: {
    siteName: "VeciRed",
    locale: "es_AR",
    type: "website",
    title: "VeciRed | Conectá con el comercio de tu barrio",
    description: DESCRIPCION_SITIO,
  },
  twitter: { card: "summary_large_image" },
  // Al agregarla a la pantalla de inicio del iPhone, se abre como app.
  appleWebApp: { capable: true, title: "VeciRed", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  // Ocupa toda la pantalla del celular (la barra de abajo respeta la zona del gesto de inicio).
  viewportFit: "cover",
  themeColor: "#14213D",
};

// Lo común a todo VeciRed. Cada parte suma lo suyo: (sitio) para el vecino y
// panel para el comercio.
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${geistSans.variable} h-full antialiased`} suppressHydrationWarning>
      <body className="flex min-h-full flex-col font-sans">
        <PantallaInicio />
        <Suspense fallback={null}>
          <BarraCarga />
        </Suspense>
        <ElegirMapa />
        {children}
      </body>
    </html>
  );
}
