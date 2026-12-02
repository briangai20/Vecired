// Se muestra al instante cuando se toca una sección del menú, mientras el
// servidor arma la pantalla: el menú queda quieto y el contenido aparece en
// cuanto llega, en vez de quedar la pantalla anterior congelada.
export default function CargandoPanel() {
  return (
    <div role="status" aria-label="Cargando" className="animate-pulse">
      <div className="mb-5">
        <div className="h-7 w-56 rounded-lg bg-marino/10" />
        <div className="mt-2 h-4 w-80 max-w-full rounded bg-marino/[0.07]" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="caja h-24" />
        ))}
      </div>
      <div className="caja mt-5 h-64" />
    </div>
  );
}
