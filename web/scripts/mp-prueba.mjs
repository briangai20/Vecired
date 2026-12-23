// Prueba si Mercado Pago deja retener la plata de una reserva y liberarla
// (cobrarla) o cancelarla después. Usa SOLO claves de prueba y las tarjetas de
// prueba que publica Mercado Pago: no se mueve plata.
//
//   Desde web/:  node scripts/mp-prueba.mjs
//
// Lee MP_PRUEBA_TOKEN de .env.local (el "Access Token" de prueba) y no lo muestra.

import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";

const API = "https://api.mercadopago.com";
const archivo = new URL("../.env.local", import.meta.url);
if (existsSync(archivo)) process.loadEnvFile(archivo);
const token = (process.env.MP_PRUEBA_TOKEN ?? "").replace(/\s/g, "");
if (!token) {
  console.log("Falta MP_PRUEBA_TOKEN en web/.env.local.");
  process.exit(1);
}

// https://www.mercadopago.com.ar/developers/es/docs/your-integrations/test/cards
const TARJETAS = {
  "crédito Visa": { numero: "4509953566233704", id: "visa", tipo: "credit_card" },
  "crédito Mastercard": { numero: "5031755734530604", id: "master", tipo: "credit_card" },
  "débito Visa": { numero: "4002768694395619", id: "debvisa", tipo: "debit_card" },
};

async function llamar(metodo, ruta, cuerpo) {
  const r = await fetch(`${API}${ruta}`, {
    method: metodo,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...(metodo === "GET" ? {} : { "X-Idempotency-Key": randomUUID() }) },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    signal: AbortSignal.timeout(20_000),
  });
  return { ok: r.ok, http: r.status, d: await r.json().catch(() => null) };
}

// Las claves de prueba nuevas empiezan igual que las reales (APP_USR): se
// reconocen porque la cuenta es un usuario de prueba. Ante la duda, no sigue.
const yo = await llamar("GET", "/users/me");
if (!yo.ok) {
  console.log(`Mercado Pago no aceptó la clave (respuesta ${yo.http}). Revisá que esté copiada entera.`);
  process.exit(1);
}
if (!token.startsWith("TEST-") && !yo.d?.tags?.includes("test_user")) {
  console.log("FRENADO: esta clave parece ser de una cuenta real. Hace falta la de prueba. No se hizo ningún cobro.");
  process.exit(1);
}
console.log(`Clave de prueba correcta (país ${yo.d?.site_id}).\n`);

const falla = (r) => `falló (${r.http}): ${JSON.stringify(r.d?.errors ?? r.d?.cause ?? r.d?.message ?? r.d).slice(0, 400)}`;

async function tokenTarjeta(t) {
  const r = await llamar("POST", "/v1/card_tokens", {
    card_number: t.numero,
    security_code: "123",
    expiration_month: 11,
    expiration_year: 2030,
    cardholder: { name: "APRO", identification: { type: "DNI", number: "12345678" } },
  });
  if (!r.ok) throw new Error(`token de la tarjeta: ${falla(r)}`);
  return r.d.id;
}

// Las dos maneras que documenta Mercado Pago. Cada una sabe retener, cobrar,
// cancelar y decir en qué estado quedó.
const MANERAS = {
  "Orders (la nueva)": {
    retener: async (t) =>
      llamar("POST", "/v1/orders", {
        type: "online",
        processing_mode: "automatic",
        capture_mode: "manual",
        external_reference: `vr-prueba-${Date.now()}`,
        total_amount: "1500.00",
        payer: { email: "test_vecired@testuser.com" },
        transactions: { payments: [{ amount: "1500.00", payment_method: { id: t.id, type: t.tipo, token: await tokenTarjeta(t), installments: 1 } }] },
      }),
    cobrar: (id) => llamar("POST", `/v1/orders/${id}/capture`),
    cancelar: (id) => llamar("POST", `/v1/orders/${id}/cancel`),
    leer: (id) => llamar("GET", `/v1/orders/${id}`),
    retenida: (d) => d?.status_detail === "waiting_capture",
    cobrada: (d) => d?.status === "processed",
  },
  "Payments (la anterior)": {
    retener: async (t) =>
      llamar("POST", "/v1/payments", {
        transaction_amount: 1500,
        token: await tokenTarjeta(t),
        description: "Prueba de retención",
        installments: 1,
        payment_method_id: t.id,
        capture: false,
        payer: { email: "test_vecired@testuser.com" },
      }),
    cobrar: (id) => llamar("PUT", `/v1/payments/${id}`, { capture: true }),
    cancelar: (id) => llamar("PUT", `/v1/payments/${id}`, { status: "cancelled" }),
    leer: (id) => llamar("GET", `/v1/payments/${id}`),
    retenida: (d) => d?.status === "authorized" && d?.captured === false,
    cobrada: (d) => d?.status === "approved" && d?.captured === true,
  },
};
const cancelada = (d) => /^cancell?ed$/.test(d?.status ?? "");

for (const [manera, m] of Object.entries(MANERAS)) {
  console.log(`== ${manera}`);
  for (const [nombre, t] of Object.entries(TARJETAS)) {
    for (const [final, accion, quedo] of [
      ["el cliente retira → se cobra", m.cobrar, m.cobrada],
      ["el cliente no retira → se cancela", m.cancelar, cancelada],
    ]) {
      const titulo = `${nombre}, ${final}`;
      try {
        const a = await m.retener(t);
        if (!a.ok) {
          console.log(`  ✗ ${titulo}: retener ${falla(a)}`);
          break; // la otra prueba con esta tarjeta daría lo mismo
        }
        if (!m.retenida(a.d)) {
          console.log(`  ✗ ${titulo}: no quedó retenida (${a.d.status} / ${a.d.status_detail})`);
          break;
        }
        const b = await accion(a.d.id);
        if (!b.ok) {
          console.log(`  ✗ ${titulo}: ${falla(b)}`);
          continue;
        }
        const c = await m.leer(a.d.id);
        console.log(`  ${quedo(c.d) ? "✓" : "✗"} ${titulo}: ${c.d?.status} / ${c.d?.status_detail}`);
      } catch (e) {
        console.log(`  ✗ ${titulo}: ${e.message}`);
      }
    }
  }
}
