import type { Metadata } from "next";
import Link from "next/link";
import { Encabezado } from "@/components/panel/partes";

export const metadata: Metadata = { title: "Muy pronto" };

const QUE: Record<string, { titulo: string; texto: string }> = {
  compras: { titulo: "Compras y proveedores", texto: "Cargá la mercadería que entra, a quién se la compraste y a qué costo. El stock sube solo y vas a saber qué reponer." },
  caja: { titulo: "Ventas y caja", texto: "Lo que entró en el día por cada medio de pago, el cierre de caja, los gastos y tus números del mes." },
  equipo: { titulo: "Equipo", texto: "Sumá a tus encargados y empleados, cada uno con su usuario, y elegí qué puede ver cada uno." },
};

export default async function Pronto({ searchParams }: { searchParams: Promise<{ que?: string }> }) {
  const { que } = await searchParams;
  const s = QUE[que ?? ""] ?? { titulo: "Muy pronto", texto: "Estamos armando esta parte del panel." };
  return (
    <>
      <Encabezado titulo={s.titulo} />
      <div className="caja max-w-xl p-6">
        <span className="rounded-full bg-marino/5 px-2.5 py-1 text-xs font-semibold">Muy pronto</span>
        <p className="mt-3 text-sm text-marino/80">{s.texto}</p>
        <Link href="/panel" className="mt-4 inline-block text-sm font-semibold text-[#c2410c] hover:underline">
          ← Volver al resumen
        </Link>
      </div>
    </>
  );
}
