// Aclaración opcional del cliente al reservar (supabase/75_aclaracion_al_reservar.sql).
export function CampoAclaracion({ valor, alCambiar }: { valor?: string; alCambiar?: (v: string) => void }) {
  return (
    <label className="mt-3 block text-xs">
      Aclaración para el comercio (opcional)
      <input name="nota" maxLength={200} autoComplete="off" value={valor} onChange={alCambiar ? (e) => alCambiar(e.target.value) : undefined} placeholder="Ej.: si no hay azul, llevo negro" className="campo mt-1" />
    </label>
  );
}
