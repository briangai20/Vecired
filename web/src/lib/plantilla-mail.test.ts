import { describe, expect, it } from "vitest";
import { esc, mailInvitacion, mensajeInvitacion } from "./plantilla-mail";

const base = { sitio: "https://vecired.com.ar", email: "ana@gmail.com", comercio: "Mercería La Aguja", quien: "Brian", rol: "encargado" as const, permisos: [], yaTieneCuenta: false };

it("la invitación por WhatsApp dice con qué mail entrar y a dónde", () => {
  expect(mensajeInvitacion(base)).toContain("con este mismo mail (ana@gmail.com)");
  expect(mensajeInvitacion(base)).toContain("https://vecired.com.ar/ingresar?modo=crear&siguiente=/panel");
  expect(mensajeInvitacion({ ...base, yaTieneCuenta: true })).not.toContain("ana@gmail.com");
});

describe("mailInvitacion", () => {
  it("sin cuenta: le pide crearla con el mismo mail", () => {
    const m = mailInvitacion(base);
    expect(m.asunto).toBe("Te sumaron al equipo de Mercería La Aguja en VeciRed");
    expect(m.html).toContain("<b>Brian</b> te sumó como <b>encargado</b> de <b>Mercería La Aguja</b>");
    expect(m.html).toContain("con <b>este mismo mail</b> (ana@gmail.com)");
    expect(m.html).toContain('href="https://vecired.com.ar/ingresar?modo=crear&siguiente=/panel"');
  });
  it("con cuenta: lo manda a entrar al panel", () => {
    const m = mailInvitacion({ ...base, rol: "empleado", yaTieneCuenta: true, permisos: ["numeros"] });
    expect(m.html).toContain("como <b>empleado</b>");
    expect(m.html).toContain("También: números y estadísticas.");
    expect(m.html).toContain('href="https://vecired.com.ar/ingresar?siguiente=/panel"');
    expect(m.html).not.toContain("este mismo mail");
  });
  it("no deja meter código en el nombre del comercio ni de quien invita", () => {
    const m = mailInvitacion({ ...base, comercio: "<script>x</script>", quien: '"><img src=x>' });
    expect(m.html).not.toContain("<script>");
    expect(m.html).not.toContain("<img");
    expect(m.html).toContain(esc("<script>x</script>"));
  });
  it("sin nombre de quien invita dice 'El dueño'", () => {
    expect(mailInvitacion({ ...base, quien: null }).html).toContain("El dueño te sumó");
  });
});
