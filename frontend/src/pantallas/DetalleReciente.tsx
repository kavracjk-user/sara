/** Entrada «Detalle del caso»: abre el último caso visto; si no hay, el primero de la
 * lista en el orden de revisión. */
import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useVistas } from "../datos/vistas";
import { useSesionActiva } from "../sesion/sesion";
import { ordenar } from "./orden";

export function DetalleReciente() {
  const { cliente } = useSesionActiva();
  const { casoReciente } = useVistas();
  const [destino, setDestino] = useState<string | null>(casoReciente);
  const [vacio, setVacio] = useState<string | null>(null);

  useEffect(() => {
    if (destino) return;
    let vigente = true;
    cliente.listarCasos({ pagina: 1, tamano: 100 })
      .then((l) => {
        if (!vigente) return;
        const primero = ordenar(l.casos, "revision")[0];
        if (primero) setDestino(primero.id);
        else setVacio("Todavía no hay casos.");
      })
      .catch(() => vigente && setVacio("No se pudo leer la lista de casos."));
    return () => {
      vigente = false;
    };
  }, [cliente, destino]);

  if (destino) return <Navigate to={"/casos/" + encodeURIComponent(destino)} replace />;
  return (
    <main className="pagina" id="contenido" tabIndex={-1}>
      <h1>Detalle del caso</h1>
      <p role="status">{vacio ?? "Abriendo un caso…"}</p>
      <p><Link to="/casos">Ir a la lista de casos</Link></p>
    </main>
  );
}
