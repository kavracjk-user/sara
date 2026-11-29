import { NavLink } from "react-router-dom";
import { useSesion, useSesionActiva } from "../sesion/sesion";
import "./cabecera.css";

export function Cabecera() {
  const sesion = useSesionActiva();
  const { salir } = useSesion();
  const caidas = Object.entries(sesion.salud.dependencias)
    .filter(([, estado]) => estado !== "disponible")
    .map(([nombre]) => nombre);

  return (
    <header className="cabecera">
      <div className="cabecera__marca">
        <span className="cabecera__sara">SARA</span>
        <span className="etiqueta">Expedientes de investigación inicial</span>
      </div>
      <nav className="cabecera__nav" aria-label="Secciones">
        <NavLink to="/casos">Casos</NavLink>
        <NavLink to="/exportacion">Exportación</NavLink>
      </nav>
      <span className="cabecera__estado mono">
        Wazuh: solo lectura · Analista: {sesion.analista}
        {caidas.length > 0 && <> · No disponible: {caidas.join(", ")}</>}
      </span>
      <button className="boton boton--secundario" type="button" onClick={salir}>Salir</button>
    </header>
  );
}
