// El Instagram del comercio se guarda solo como usuario ("mi.comercio"), aunque
// lo peguen con @ o como enlace. Probado en instagram.test.ts; la base exige lo mismo.
export function usuarioInstagram(texto: string): { usuario: string | null; error?: string } {
  const t = texto.trim();
  if (!t) return { usuario: null };
  const enlace = /^(?:https?:\/\/)?(?:www\.|m\.)?instagram\.com\/([^/?#\s]+)/i.exec(t);
  const usuario = (enlace ? enlace[1] : t.replace(/^@\s*/, "")).toLowerCase();
  if (!/^[a-z0-9._]{1,30}$/.test(usuario) || (!enlace && /\.com?$/.test(usuario))) {
    return { usuario: null, error: "Escribí solo tu usuario de Instagram, por ejemplo @mi.comercio." };
  }
  return { usuario };
}
