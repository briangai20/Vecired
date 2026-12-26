// "No encontramos “martiyo”. Te mostramos “martillo”.": va arriba de los
// resultados cuando la búsqueda se corrigió (ver buscarCorrigiendo).
export function AvisoCorreccion({ q, corregida, alCorregir, className = "mt-2" }: { q: string; corregida: string | null; alCorregir?: (q: string) => void; className?: string }) {
  return (
    <p role="status" className={`text-xs opacity-80 ${className}`}>
      No encontramos “{q.trim()}”.{" "}
      {corregida ? (
        <>
          Te mostramos{" "}
          {alCorregir ? (
            <button type="button" onClick={() => alCorregir(corregida)} className="font-bold underline">
              “{corregida}”
            </button>
          ) : (
            <b>“{corregida}”</b>
          )}
          .
        </>
      ) : (
        "Te mostramos lo más parecido."
      )}
    </p>
  );
}
