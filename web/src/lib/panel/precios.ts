// Precio nuevo: el porcentaje y después el redondeo (para arriba si sube, al
// más cercano si baja). Primero se corta en centavos, porque 1000 × 1,1 da
// 1100,0000000000002 y redondear para arriba lo pasaría a 1101.
export function precioNuevo(precio: number, porcentaje: number, paso: number) {
  const crudo = Math.round(precio * (1 + porcentaje / 100) * 100) / 100;
  const n = porcentaje >= 0 ? Math.ceil(crudo / paso) * paso : Math.round(crudo / paso) * paso;
  return Math.max(0, n);
}
