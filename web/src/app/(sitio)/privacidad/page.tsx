import type { Metadata } from "next";
import Link from "next/link";
import { Seccion, TextoLegal } from "@/components/texto-legal";
import { CUIT, DOMICILIO, MAIL_CONTACTO, TITULAR } from "@/lib/legal";

export const metadata: Metadata = { title: "Política de privacidad" };

export default function PaginaPrivacidad() {
  return (
    <TextoLegal titulo="Política de privacidad">
      <p>
        Esta política explica qué datos personales usa VeciRed, para qué los usa y qué derechos tenés sobre ellos, según la Ley
        25.326 de Protección de Datos Personales. Complementa los <Link href="/terminos">términos y condiciones</Link>.
      </p>

      <Seccion titulo="1. Responsable de los datos">
        <p>
          El responsable de la base de datos es {TITULAR}, CUIT {CUIT}, con domicilio en {DOMICILIO}. Para cualquier consulta sobre
          tus datos escribinos a {MAIL_CONTACTO}.
        </p>
        <p>
          La inscripción de esta base de datos en el Registro Nacional de Bases de Datos Personales de la Agencia de Acceso a la
          Información Pública está en trámite.
        </p>
      </Seccion>

      <Seccion titulo="2. Qué datos usamos">
        <ul>
          <li>
            <strong>Datos de tu cuenta:</strong> nombre y apellido, mail, contraseña (guardada cifrada: nadie puede leerla, ni
            nosotros), si usás VeciRed para comprar o para vender, la fecha en que te registraste y la de tu último ingreso y, si
            los cargás, tu teléfono y tu foto de perfil.
          </li>
          <li>
            <strong>Reservas:</strong> qué producto reservaste, cantidad, precio, comercio, horario de retiro elegido, la aclaración que dejes y en qué
            estado está la reserva.
          </li>
          <li>
            <strong>Reseñas:</strong> las estrellas y el texto que escribas, junto con tu nombre y la inicial de tu apellido.
          </li>
          <li>
            <strong>Mensajes, preguntas y favoritos:</strong> los mensajes que intercambiás con un comercio dentro de una reserva,
            las preguntas que hacés en un producto (se publican sin tu nombre) y los productos y comercios que guardás en
            favoritos (con el precio que tenía el producto, para avisarte si baja).
          </li>
          <li>
            <strong>Productos que esperás:</strong> si tocás “Avisame cuando haya”, guardamos qué producto esperás para avisarte
            cuando vuelva. Se borra cuando te avisamos o si lo cancelás. El comercio ve cuántas personas lo esperan, no quiénes son.
          </li>
          <li>
            <strong>Avisos:</strong> los avisos que te mandamos dentro de VeciRed (se borran solos a los 7 días) y, si activás los
            avisos en tu celular o compu, los datos técnicos que tu navegador nos da para poder mandártelos.
          </li>
          <li>
            <strong>Datos del comercio:</strong> nombre, rubro, dirección, ubicación en el mapa, WhatsApp, horarios, días cerrados,
            descripción, medios de pago e Instagram si los carga, productos, precios, stock y fotos. Si el comercio pide la verificación, también su CUIT, sus redes sociales y una
            foto del local, que solo ve el equipo de VeciRed.
          </li>
          <li>
            <strong>Si trabajás en un comercio:</strong> tu rol, tus permisos, el mail al que te invitaron y qué ventas, cobros o
            cambios registraste.
          </li>
          <li>
            <strong>Si sos cliente de un comercio que usa VeciRed para su gestión:</strong> lo que el comercio anote para
            atenderte, aunque no tengas cuenta. Puede ser tu nombre, teléfono, DNI o CUIT, tus compras, pagos y cuenta corriente, una nota y,
            si hacés un pedido o te hacen un presupuesto, los productos, la forma de pago y la dirección de entrega. El presupuesto se
            puede ver con el enlace que te manda el comercio, sin tu teléfono.
          </li>
          <li>
            <strong>Si sos proveedor de un comercio:</strong> nombre, razón social, CUIT, contacto, WhatsApp, mail, dirección, días
            de visita y notas.
          </li>
          <li>
            <strong>Tu ubicación:</strong> solo si tocás “Usar mi ubicación”, para mostrarte los comercios más cercanos. No la
            guardamos en tu cuenta. Podés buscar por zona sin compartirla.
          </li>
          <li>
            <strong>Tu voz:</strong> solo si tocás el micrófono para buscar hablando. La convierte en texto tu navegador o su
            proveedor (por ejemplo, Google, Microsoft o Apple), según sus propias políticas. VeciRed no recibe ni guarda el audio: solo usa el
            texto para buscar, igual que si lo escribieras.
          </li>
          <li>
            <strong>Visitas:</strong> contamos cuántas veces se ve cada comercio y producto, sin registrar quién lo vio, para
            mostrarle estadísticas al comercio.
          </li>
          <li>
            <strong>Datos técnicos:</strong> como en cualquier sitio web, nuestros proveedores registran la dirección IP, el
            navegador y las páginas pedidas, para que la app funcione y sea segura.
          </li>
        </ul>
      </Seccion>

      <Seccion titulo="3. Datos que cargan los comercios">
        <p>
          Cada comercio decide qué datos de sus clientes y proveedores carga y para qué, y es el responsable de esos datos.
          VeciRed los guarda y procesa por cuenta del comercio, solo para que funcionen sus herramientas de gestión. No los usamos
          para otra cosa ni se los mostramos a otros comercios.
        </p>
        <p>
          Los ven el comercio y las personas de su equipo, según sus permisos. Si el comercio abre una dirección en el mapa o te
          escribe por WhatsApp, ese dato pasa por Google Maps o WhatsApp, que tienen sus propias políticas.
        </p>
        <p>
          Para ver, corregir o borrar esos datos, pedíselo al comercio. También podés escribirnos a {MAIL_CONTACTO} y nos ocupamos
          de que tu pedido le llegue y se resuelva.
        </p>
      </Seccion>

      <Seccion titulo="4. Para qué los usamos">
        <ul>
          <li>Crear y mantener tu cuenta y dejarte ingresar.</li>
          <li>Que puedas buscar productos, reservarlos y seguir tus reservas.</li>
          <li>Que el comercio pueda gestionar las reservas que recibe.</li>
          <li>Mandarte mails necesarios: confirmar tu cuenta, recuperar tu contraseña y avisos sobre tus reservas.</li>
          <li>Prevenir abusos y fraudes y cumplir con la ley.</li>
          <li>
            Dar soporte y administrar VeciRed: solo las personas autorizadas del equipo de VeciRed pueden ver los datos de las
            cuentas (por ejemplo, para verificar un comercio o resolver un reclamo), con deber de confidencialidad.
          </li>
        </ul>
        <p>No vendemos tus datos ni los usamos para publicidad de terceros.</p>
      </Seccion>

      <Seccion titulo="5. Con quién los compartimos">
        <ul>
          <li>
            <strong>Con el comercio donde reservás:</strong> ve tu nombre, tu teléfono si lo cargaste y los datos de la reserva,
            para poder prepararla y contactarte.
          </li>
          <li>
            <strong>Con el público:</strong> los datos del comercio y sus productos, y las reseñas con el nombre e inicial de quien
            las escribió.
          </li>
          <li>
            <strong>Con los proveedores que hacen funcionar la app</strong>, que solo pueden usar los datos para prestarnos su
            servicio: Supabase (base de datos, cuentas y fotos), Vercel (servidores del sitio), OpenFreeMap (mapas: tu
            navegador les pide las imágenes del mapa) y Resend (envío de mails).
          </li>
          <li>Con autoridades, cuando una ley u orden judicial nos obligue.</li>
        </ul>
      </Seccion>

      <Seccion titulo="6. Dónde se guardan">
        <p>
          Los datos se guardan en servidores de Supabase y Vercel ubicados en Estados Unidos, y los mails salen por servidores de
          Resend en Brasil. Al usar VeciRed aceptás esta transferencia internacional. Elegimos proveedores que aplican medidas de seguridad adecuadas, como cifrado de las
          comunicaciones y control de acceso a los datos.
        </p>
      </Seccion>

      <Seccion titulo="7. Cookies">
        <p>
          Usamos solo las cookies necesarias para mantener tu sesión iniciada. No usamos cookies de publicidad ni de
          seguimiento.
        </p>
      </Seccion>

      <Seccion titulo="8. Cuánto tiempo los guardamos">
        <p>
          Guardamos tus datos mientras tengas la cuenta. Si la das de baja, los borramos, salvo lo que la ley nos obligue a
          conservar o lo necesario para resolver un reclamo pendiente. También se borran las reseñas que escribiste.
        </p>
        <p>
          En los pedidos para llevar y con envío, el teléfono, la dirección y la nota se borran solos a los 90 días de entregado o
          cancelado el pedido. En los presupuestos, el teléfono y la nota se borran a los 90 días de vencidos. Quedan el nombre, los productos y el importe. Los demás datos que carga un comercio se guardan
          hasta que los borre o se elimine la cuenta de su dueño, salvo lo que la ley obligue a conservar.
        </p>
      </Seccion>

      <Seccion titulo="9. Tus derechos">
        <p>
          Podés borrar tu cuenta y tus datos cuando quieras desde <Link href="/cuenta">Mi perfil</Link>. También podés pedir
          ver, corregir, actualizar o borrar tus datos escribiéndonos a {MAIL_CONTACTO} desde el mail de tu cuenta.
          El teléfono, el mail y la contraseña los cambiás vos desde Mi perfil; si tu nombre tiene un error, pedinos que lo corrijamos. Respondemos los pedidos de acceso en un máximo de 10 días
          corridos y los de corrección o borrado en un máximo de 5 días hábiles.
        </p>
        <p>
          El titular de los datos personales tiene la facultad de ejercer el derecho de acceso a los mismos en forma gratuita a
          intervalos no inferiores a seis meses, salvo que se acredite un interés legítimo al efecto conforme lo establecido en
          el artículo 14, inciso 3 de la Ley Nº 25.326.
        </p>
        <p>
          La Agencia de Acceso a la Información Pública, en su carácter de Órgano de Control de la Ley Nº 25.326, tiene la
          atribución de atender las denuncias y reclamos que interpongan quienes resulten afectados en sus derechos por
          incumplimiento de las normas vigentes en materia de protección de datos personales.
        </p>
      </Seccion>

      <Seccion titulo="10. Seguridad">
        <p>
          Las comunicaciones con VeciRed viajan cifradas, las contraseñas se guardan cifradas y cada persona solo puede ver los
          datos que le corresponden. Ningún sistema es infalible: si detectamos un problema de seguridad que afecte tus datos, te
          vamos a avisar.
        </p>
      </Seccion>

      <Seccion titulo="11. Menores de edad">
        <p>VeciRed es para mayores de 18 años. Si sabemos que una cuenta es de un menor, la damos de baja.</p>
      </Seccion>

      <Seccion titulo="12. Cambios en esta política">
        <p>
          Si cambiamos esta política te vamos a avisar por mail o en la app antes de que el cambio entre en vigencia. Arriba de
          todo está la fecha de la última versión.
        </p>
      </Seccion>
    </TextoLegal>
  );
}
