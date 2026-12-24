import { SITIO } from "./sitio";

// El WhatsApp que el comercio le manda al cliente según cómo va su reserva,
// para no depender del mail. Nunca lleva el código de retiro: el comercio no lo
// ve, se lo tiene que mostrar el cliente.
type Renglon = { estado: string; producto_nombre: string; cantidad: number; retiro: string };

const lista = (xs: Renglon[]) => xs.map((x) => `${x.producto_nombre} × ${x.cantidad}`).join(", ");

export function mensajeReserva(cliente: string, comercio: { nombre: string; direccion: string }, reservas: Renglon[]) {
  const de = (e: string) => reservas.filter((x) => x.estado === e);
  const [si, no, otra] = [de("aceptada"), de("rechazada"), de("alternativa")];
  const partes = [`¡Hola ${cliente.split(" ")[0]}! Te escribimos de ${comercio.nombre} por tu reserva en VeciRed.`];
  if (si.length) partes.push(`Ya te separamos ${lista(si)}. Retiralo ${si[0].retiro} en ${comercio.direccion}. Traé el código de retiro que te aparece en VeciRed.`);
  if (no.length) partes.push(`No tenemos ${lista(no)}.`);
  if (otra.length) partes.push(`No tenemos ${lista(otra)}, pero te ofrecemos otra opción: elegila en VeciRed.`);
  if (partes.length > 1) partes.push(`${SITIO}/reservas`);
  else partes.push(`Reservaste ${lista(reservas)}.`);
  return partes.join("\n");
}
