// Venta de prueba de la página para comercios (/comercios): todo inventado y
// en la memoria del navegador. No guarda nada ni toca la base.

export type ProductoPrueba = { nombre: string; precio: number; stock: number; minimo: number };
export type RubroPrueba = { nombre: string; pide: string; productos: ProductoPrueba[] };

const p = (nombre: string, precio: number, stock: number, minimo: number): ProductoPrueba => ({ nombre, precio, stock, minimo });

// Los primeros cuatro productos de cada rubro son "lo que más vendés".
export const RUBROS_PRUEBA: RubroPrueba[] = [
  {
    nombre: "Almacén",
    pide: "Hola, ¿me das una yerba y dos alfajores?",
    productos: [p("Yerba 1 kg", 4800, 12, 4), p("Alfajor de chocolate", 1200, 24, 6), p("Gaseosa cola 2 L", 3900, 4, 4), p("Galletitas surtidas", 1900, 8, 3), p("Fideos 500 g", 1600, 15, 5)],
  },
  {
    nombre: "Ferretería",
    pide: "Hola, necesito un martillo y dos lamparitas",
    productos: [p("Lamparita LED 9 W", 2800, 20, 6), p("Tornillos x 50", 3500, 15, 5), p("Martillo", 14500, 5, 2), p("Cinta métrica 5 m", 6900, 3, 3), p("Enchufe doble", 4200, 9, 3)],
  },
  {
    nombre: "Mascotas",
    pide: "Hola, un alimento para perro y una pelota",
    productos: [p("Alimento perro 3 kg", 18900, 6, 3), p("Hueso de cuero", 2600, 14, 5), p("Pelota de goma", 3200, 10, 3), p("Champú para perro", 5600, 3, 3), p("Piedritas 4 kg", 4900, 11, 4)],
  },
  {
    nombre: "Ropa",
    pide: "Hola, me llevo una remera y dos pares de medias",
    productos: [p("Remera lisa", 15900, 7, 3), p("Medias (par)", 3400, 18, 6), p("Gorra", 9800, 3, 3), p("Jean clásico", 38500, 5, 2), p("Cinturón", 12500, 8, 2)],
  },
];

export type MedioPrueba = "efectivo" | "transferencia" | "debito" | "credito" | "qr" | "fiado";
export type Resumen = {
  medio: MedioPrueba;
  total: number;
  vuelto: number;
  debiaAntes: number;
  bajas: { nombre: string; antes: number; ahora: number; reponer: boolean }[];
};
export type VentaPrueba = {
  rubro: number;
  venta: Record<number, number>; // producto → cantidad
  stock: number[][]; // por rubro y producto
  vendido: number;
  efectivo: number;
  deben: number;
  cliente: number; // lo que debe la clienta de la cuenta corriente
  hechas: number;
  resumen: Resumen | null;
};

export const ventaPruebaNueva = (): VentaPrueba => ({
  rubro: 0,
  venta: {},
  stock: RUBROS_PRUEBA.map((r) => r.productos.map((x) => x.stock)),
  vendido: 62400,
  efectivo: 38900,
  deben: 21500,
  cliente: 8500,
  hechas: 0,
  resumen: null,
});

export const lineasPrueba = (v: VentaPrueba) =>
  Object.entries(v.venta).map(([i, cantidad]) => ({ i: Number(i), cantidad, ...RUBROS_PRUEBA[v.rubro].productos[Number(i)] }));

export const totalPrueba = (v: VentaPrueba) => lineasPrueba(v).reduce((t, l) => t + l.precio * l.cantidad, 0);

// Suma o saca de la venta, sin pasarse del stock. En cero, sale de la venta.
export function sumarPrueba(v: VentaPrueba, i: number, cuanto: number): VentaPrueba {
  const cantidad = Math.min(v.stock[v.rubro][i], Math.max(0, (v.venta[i] ?? 0) + cuanto));
  const venta = { ...v.venta };
  if (cantidad) venta[i] = cantidad;
  else delete venta[i];
  return { ...v, venta };
}

// Registra la venta. Sin productos, o si la plata no alcanza, queda como estaba.
export function cobrarPrueba(v: VentaPrueba, medio: MedioPrueba, pagaCon = 0): VentaPrueba {
  const total = totalPrueba(v);
  if (!total || (medio === "efectivo" && pagaCon > 0 && pagaCon < total)) return v;
  const stock = v.stock.map((fila) => [...fila]);
  const bajas = lineasPrueba(v).map((l) => {
    const antes = stock[v.rubro][l.i];
    const ahora = antes - l.cantidad;
    stock[v.rubro][l.i] = ahora;
    return { nombre: l.nombre, antes, ahora, reponer: ahora <= l.minimo };
  });
  const fiado = medio === "fiado" ? total : 0;
  return {
    ...v,
    venta: {},
    stock,
    vendido: v.vendido + total,
    efectivo: v.efectivo + (medio === "efectivo" ? total : 0),
    deben: v.deben + fiado,
    cliente: v.cliente + fiado,
    hechas: v.hechas + 1,
    resumen: { medio, total, vuelto: medio === "efectivo" && pagaCon ? pagaCon - total : 0, debiaAntes: v.cliente, bajas },
  };
}
