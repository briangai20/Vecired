"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { avisarNavegacion } from "./barra-carga";
import type { GeoJSONSource, Map as MapaMapLibre, Marker } from "maplibre-gl";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { enlaceComoLlegar } from "@/lib/ubicacion";
import { abrirComoLlegar } from "@/components/como-llegar";
import { EVENTO_ELEGIDO } from "@/components/comercio-al-instante";
import { iniciales } from "@/lib/formato";
import { reportarError } from "@/lib/reportar-error";

export type PuntoComercio = {
  id: number;
  nombre: string;
  rubro: string;
  direccion: string;
  lat: number;
  lng: number;
  logo_url?: string | null;
};

type Props = {
  centro: { lat: number; lng: number };
  comercios: PuntoComercio[];
  /** Dibuja el radio de búsqueda y el punto "Vos" en el centro. */
  radioKm?: number;
  /** Comercio resaltado (en su propia página o el elegido en el mapa). */
  seleccionado?: number;
  /** Al tocar un pin, muestra ese comercio en la lista de resultados (?comercio=id) en vez del cartelito. */
  elegirEnLista?: boolean;
  className?: string;
};

// Mapa gratuito de OpenFreeMap (datos de OpenStreetMap), sin clave.
const ESTILO = "https://tiles.openfreemap.org/styles/liberty";

// Polígono aproximado de un círculo de radio km alrededor del centro.
function circulo(lat: number, lng: number, km: number, pasos = 64) {
  const coords: [number, number][] = [];
  const dLat = km / 111.32;
  const dLng = km / (111.32 * Math.cos((lat * Math.PI) / 180));
  for (let i = 0; i <= pasos; i++) {
    const a = (i / pasos) * 2 * Math.PI;
    coords.push([lng + dLng * Math.cos(a), lat + dLat * Math.sin(a)]);
  }
  return {
    type: "Feature" as const,
    properties: {},
    geometry: { type: "Polygon" as const, coordinates: [coords] },
  };
}

// Pin redondo con el logo del comercio, o sus iniciales si no tiene logo.
// El botón de afuera lo ubica MapLibre moviéndolo con "transform": no se le
// puede poner ningún efecto que también use transform (como agrandarse con el
// mouse), porque pisa la ubicación y el pin salta de lugar. El efecto va en el
// círculo de adentro.
function pin(texto: string, resaltado: boolean, logo?: string | null) {
  const el = document.createElement("button");
  el.type = "button";
  el.className = "group grid h-11 w-11 cursor-pointer place-items-center rounded-full border-0 bg-transparent p-0";
  const circulo = document.createElement("span");
  circulo.className =
    "grid h-full w-full place-items-center overflow-hidden rounded-full border-2 border-white bg-marino text-xs font-black text-white shadow-lg transition-transform group-hover:scale-110" +
    (resaltado ? " ring-4 ring-naranja" : "");
  if (logo) {
    const img = document.createElement("img");
    img.src = logo;
    img.alt = "";
    img.className = "h-full w-full bg-white object-contain";
    // Si el logo no carga, quedan las iniciales.
    img.onerror = () => img.replaceWith(texto);
    circulo.append(img);
  } else circulo.textContent = texto;
  el.append(circulo);
  return el;
}

export function MapaComercios({
  centro,
  comercios,
  radioKm,
  seleccionado,
  elegirEnLista,
  className = "h-[320px] sm:h-[420px]",
}: Props) {
  const router = useRouter();
  const contenedor = useRef<HTMLDivElement>(null);
  const mapa = useRef<MapaMapLibre | null>(null);
  const marcadores = useRef<Marker[]>([]);
  const [listo, setListo] = useState(false);
  const [sinMapa, setSinMapa] = useState(false);
  // Último encuadre aplicado: solo se vuelve a encuadrar si cambian el centro o el radio,
  // así elegir un comercio no mueve el mapa que la persona acercó o corrió.
  const encuadre = useRef("");
  // Lo que necesita el clic en el mapa (se registra una sola vez y lee siempre lo último).
  const actual = useRef<{ comercios: PuntoComercio[]; elegirEnLista?: boolean; elegir: (id: number) => void }>({
    comercios,
    elegirEnLista,
    elegir: () => {},
  });

  function elegir(id: number) {
    // Primero baja la pantalla y muestra el comercio con lo que ya sabe el
    // mapa (instantáneo); después llega la tarjeta completa.
    const c = actual.current.comercios.find((x) => x.id === id);
    if (c) window.dispatchEvent(new CustomEvent(EVENTO_ELEGIDO, { detail: { id: c.id, nombre: c.nombre, rubro: c.rubro, direccion: c.direccion, logo_url: c.logo_url } }));
    const p = new URLSearchParams(window.location.search);
    p.set("comercio", String(id));
    router.replace(`/?${p}`, { scroll: false });
  }

  useEffect(() => {
    actual.current = { comercios, elegirEnLista, elegir };
  });

  // Crea el mapa una sola vez.
  useEffect(() => {
    let cancelado = false;
    import("maplibre-gl").then((maplibregl) => {
      if (cancelado || !contenedor.current) return;
      maplibregl.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs"); // ver scripts/copiar-worker-mapa.mjs
      const m = new maplibregl.Map({
        container: contenedor.current,
        style: ESTILO,
        center: [centro.lng, centro.lat],
        zoom: 13,
        attributionControl: false,
        clickTolerance: 8, // un clic con el pulso un poco movido sigue siendo clic, no arrastre
        // En el celular, un dedo baja por la página y dos mueven o acercan el mapa
        // (si no, el mapa se queda con el gesto y la página no se puede mover).
        cooperativeGestures: window.matchMedia("(pointer: coarse)").matches,
        locale: {
          "CooperativeGesturesHandler.MobileHelpText": "Usá dos dedos para mover el mapa",
          "CooperativeGesturesHandler.WindowsHelpText": "Usá Ctrl + rueda del mouse para acercar el mapa",
          "CooperativeGesturesHandler.MacHelpText": "Usá ⌘ + rueda del mouse para acercar el mapa",
        },
      });
      m.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");

      // Con el mapa alejado los pines quedan chicos y juntos: un clic cerca de
      // uno (hasta 30 px) lo elige igual, el más cercano.
      m.on("click", (e) => {
        const { comercios, elegirEnLista, elegir } = actual.current;
        if (!elegirEnLista) return;
        let mejor: { id: number; d: number } | null = null;
        for (const c of comercios) {
          const p = m.project([c.lng, c.lat]);
          const d = Math.hypot(p.x - e.point.x, p.y - e.point.y);
          if (d <= 30 && (!mejor || d < mejor.d)) mejor = { id: c.id, d };
        }
        if (mejor) elegir(mejor.id);
      });
      mapa.current = m;
      m.on("load", () => setListo(true));
    }).catch((e) => {
      if (cancelado) return;
      setSinMapa(true);
      reportarError(e, "No cargó el mapa");
    });
    return () => {
      cancelado = true;
      mapa.current?.remove();
      mapa.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function dibujar() {
    const m = mapa.current;
    if (!m) return;
    const maplibregl = await import("maplibre-gl");

    marcadores.current.forEach((x) => x.remove());
    marcadores.current = [];

    if (radioKm) {
      const datos = circulo(centro.lat, centro.lng, radioKm);
      const fuente = m.getSource("radio") as GeoJSONSource | undefined;
      if (fuente) fuente.setData(datos);
      else {
        m.addSource("radio", { type: "geojson", data: datos });
        m.addLayer({ id: "radio-relleno", type: "fill", source: "radio", paint: { "fill-color": "#14213D", "fill-opacity": 0.08 } });
        m.addLayer({
          id: "radio-borde",
          type: "line",
          source: "radio",
          paint: { "line-color": "#14213D", "line-width": 2, "line-dasharray": [2, 2] },
        });
      }
      const yo = document.createElement("div");
      yo.className = "h-4 w-4 rounded-full border-2 border-white bg-naranja shadow";
      yo.title = "Vos";
      marcadores.current.push(new maplibregl.Marker({ element: yo }).setLngLat([centro.lng, centro.lat]).addTo(m));
    }

    for (const c of comercios) {
      const el = pin(iniciales(c.nombre) || c.nombre.charAt(0), c.id === seleccionado, c.logo_url);
      el.setAttribute("aria-label", c.nombre);

      if (elegirEnLista) {
        // Apretar un pin no arrastra el mapa: el arrastre empieza en el mapa, no en los pines.
        // (Solo acá: en la página del comercio el cartelito se abre con el clic del mapa.)
        for (const tipo of ["mousedown", "touchstart", "pointerdown"]) el.addEventListener(tipo, (e) => e.stopPropagation());
        el.onclick = (e) => {
          e.stopPropagation(); // que no lo tome también el clic del mapa
          elegir(c.id);
        };
        marcadores.current.push(new maplibregl.Marker({ element: el }).setLngLat([c.lng, c.lat]).addTo(m));
        continue;
      }

      const tarjeta = document.createElement("div");
      tarjeta.className = "text-marino";
      const nombre = document.createElement("p");
      nombre.className = "font-semibold";
      nombre.textContent = c.nombre;
      const detalle = document.createElement("p");
      detalle.className = "text-xs";
      detalle.textContent = `${c.rubro} · ${c.direccion}`;
      tarjeta.append(nombre, detalle);
      if (c.id !== seleccionado) {
        const ver = document.createElement("button");
        ver.type = "button";
        ver.className = "mt-2 rounded-lg bg-naranja px-3 py-1 text-xs font-semibold text-white";
        ver.textContent = "Ver catálogo";
        ver.onclick = () => {
          avisarNavegacion();
          router.push(`/comercio/${c.id}`);
        };
        tarjeta.append(ver);
      }
      const ir = document.createElement("a");
      ir.className = "mt-1 block text-xs underline";
      ir.href = enlaceComoLlegar(c);
      // Al tocar, elegís con qué app ir (Google Maps, Waze o Apple).
      ir.onclick = (e) => {
        e.preventDefault();
        abrirComoLlegar({ lat: c.lat, lng: c.lng });
      };
      ir.target = "_blank";
      ir.rel = "noopener noreferrer";
      ir.textContent = "Cómo llegar";
      tarjeta.append(ir);

      const popup = new maplibregl.Popup({ offset: 24, closeButton: false }).setDOMContent(tarjeta);
      marcadores.current.push(new maplibregl.Marker({ element: el }).setLngLat([c.lng, c.lat]).setPopup(popup).addTo(m));
    }

    // Encuadre: el radio completo, o el comercio y su zona.
    const clave = `${centro.lat},${centro.lng},${radioKm ?? ""}`;
    if (clave === encuadre.current) return;
    encuadre.current = clave;
    if (radioKm) {
      const dLat = radioKm / 111.32;
      const dLng = radioKm / (111.32 * Math.cos((centro.lat * Math.PI) / 180));
      m.fitBounds(
        [
          [centro.lng - dLng, centro.lat - dLat],
          [centro.lng + dLng, centro.lat + dLat],
        ],
        { padding: 24, duration: 0 },
      );
    } else {
      m.jumpTo({ center: [centro.lng, centro.lat], zoom: 15 });
    }
  }

  // Dibuja pines y radio cuando el mapa termina de cargar y cada vez que cambian los datos.
  useEffect(() => {
    if (listo) dibujar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listo, centro.lat, centro.lng, radioKm, seleccionado, comercios]);

  return (
    <>
      <div
        ref={contenedor}
        className={`w-full overflow-hidden rounded-2xl border border-white/20 bg-[#d8d1c4] ${sinMapa ? "hidden" : ""} ${className}`}
        role="region"
        aria-label="Mapa de comercios"
      />
      {sinMapa ? (
        <div className={`grid w-full place-items-center rounded-2xl border border-white/20 bg-[#d8d1c4] p-6 text-center text-sm font-semibold text-marino ${className}`}>
          No pudimos cargar el mapa en este navegador.
        </div>
      ) : null}
      {/* Crédito de los datos del mapa (lo pide la licencia de OpenStreetMap): debajo, no adentro. */}
      <p className="mt-1 text-right text-[10px] text-white/45">
        Mapa: ©{" "}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="hover:underline">
          OpenStreetMap
        </a>{" "}
        · OpenFreeMap
      </p>
    </>
  );
}
