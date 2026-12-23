// Conecta a La Aguja (comercio 3, inventado) con la cuenta de PRUEBA de Mercado
// Pago de .env.local, para probar cobros en la compu. Desde web/: node scripts/mp-conectar-prueba.mjs
// Al terminar, borrar sus filas de mp_cuentas y gestion_comercio.
import { createClient } from "@supabase/supabase-js";
import { cifrar } from "../src/lib/mercadopago/piezas.ts";
process.loadEnvFile(".env.local");
const e=k=>process.env[k].replace(/\s/g,"");
const db=createClient(e("NEXT_PUBLIC_SUPABASE_URL"),e("SUPABASE_SECRET_KEY"),{auth:{persistSession:false}});
const y=await (await fetch("https://api.mercadopago.com/users/me",{headers:{Authorization:"Bearer "+e("MP_PRUEBA_TOKEN")}})).json();
if(!y.tags?.includes("test_user")) process.exit(1);
const a=await db.from("mp_cuentas").insert({comercio_id:3,mp_usuario:y.id,token_cifrado:cifrar(e("MP_PRUEBA_TOKEN"),process.env.MP_CLAVE_TOKENS.trim()),vence_en:new Date(Date.now()+170*864e5).toISOString()});
const b=await db.from("gestion_comercio").insert({comercio_id:3,funciones:["pago_online"]});
console.log(a.error?.message??"cuenta ok",b.error?.message??"función ok");
