/**
 * Estructura de la aplicación: menú lateral (desplegado, en rail o en cajón según la
 * anchura), barra superior en el teléfono y el área principal.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useSesion, useSesionActiva } from "../../sesion/sesion";
import {
  IconoCasos, IconoCerrar, IconoComo, IconoContraer, IconoEnVivo, IconoEvaluacion,
  IconoExportar, IconoMenu, IconoSalir,
} from "./iconos";
import { guardarPreferencia, leerPreferencia, type EstadoMenu } from "./preferenciaMenu";
import { useAnchura } from "./useAnchura";
import { useDialogo } from "./useDialogo";
import "./shell.css";

export const SECCIONES = [
  { ruta: "/casos", nombre: "Casos", Icono: IconoCasos },
  { ruta: "/en-vivo", nombre: "En vivo", Icono: IconoEnVivo },
  { ruta: "/como-funciona", nombre: "Cómo funciona", Icono: IconoComo },
  { ruta: "/evaluacion", nombre: "Evaluación", Icono: IconoEvaluacion },
  { ruta: "/exportacion", nombre: "Exportación", Icono: IconoExportar },
] as const;

const ID_MENU = "menu-principal";

export function AppShell({ herramientas, children }: { herramientas?: ReactNode; children: ReactNode }) {
  const anchura = useAnchura();
  const movil = anchura === "movil";
  const [preferencia, setPreferencia] = useState<EstadoMenu | null>(leerPreferencia);
  const [cajon, setCajon] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();

  // La elección del analista manda; sin ella, desplegado en grande y rail en mediana.
  const estado: EstadoMenu = preferencia ?? (anchura === "grande" ? "expandido" : "contraido");
  const contraido = !movil && estado === "contraido";
  const abierto = movil && cajon;

  const [rutaVista, setRutaVista] = useState(pathname);
  if (rutaVista !== pathname) { // al cambiar de sección se cierra el cajón
    setRutaVista(pathname);
    setCajon(false);
  }
  useDialogo(abierto, menu, () => setCajon(false));

  useEffect(() => {
    document.body.style.overflow = abierto ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [abierto]);

  function alternar() {
    const nuevo: EstadoMenu = contraido ? "expandido" : "contraido";
    setPreferencia(nuevo);
    guardarPreferencia(nuevo);
  }

  return (
    <div className={`shell${contraido ? " shell--rail" : ""}${movil ? " shell--movil" : ""}`}>
      {movil && (
        <header className="topbar">
          <button type="button" className="topbar__boton" aria-expanded={cajon}
                  aria-controls={ID_MENU} aria-label="Abrir el menú" onClick={() => setCajon(true)}>
            <IconoMenu />
          </button>
          <span className="shell__marca">SARA</span>
        </header>
      )}
      {abierto && <div className="shell__velo" data-testid="velo" onClick={() => setCajon(false)} />}
      {(!movil || cajon) && (
        <div id={ID_MENU} ref={menu} className={`menu${abierto ? " menu--cajon" : ""}`}
             {...(abierto ? { role: "dialog", "aria-modal": true, "aria-label": "Menú" } : {})}>
          <Menu contraido={contraido} movil={movil} alAlternar={alternar}
                alCerrar={() => setCajon(false)} />
        </div>
      )}
      <div className="shell__principal" inert={abierto}>
        {herramientas}
        {children}
      </div>
    </div>
  );
}

function Menu({ contraido, movil, alAlternar, alCerrar }: {
  contraido: boolean;
  movil: boolean;
  alAlternar: () => void;
  alCerrar: () => void;
}) {
  const sesion = useSesionActiva();
  const { salir } = useSesion();
  const caidas = Object.entries(sesion.salud.dependencias)
    .filter(([, estado]) => estado !== "disponible")
    .map(([nombre]) => nombre);
  const oculto = contraido ? "visualmente-oculto" : undefined;

  return (
    <>
      <div className="menu__cabeza">
        <span className={contraido ? "visualmente-oculto" : "shell__marca"}>SARA</span>
        {movil ? (
          <button type="button" className="menu__icono-boton" aria-label="Cerrar el menú"
                  onClick={alCerrar}>
            <IconoCerrar />
          </button>
        ) : (
          <button type="button" className="menu__icono-boton" aria-expanded={!contraido}
                  aria-controls={ID_MENU} aria-label={contraido ? "Expandir el menú" : "Contraer el menú"}
                  title={contraido ? "Expandir el menú" : "Contraer el menú"} onClick={alAlternar}>
            <IconoContraer contraido={contraido} />
          </button>
        )}
      </div>
      <nav className="menu__nav" aria-label="Secciones">
        {SECCIONES.map(({ ruta, nombre, Icono }) => (
          <NavLink key={ruta} to={ruta} title={contraido ? nombre : undefined}
                   onClick={movil ? alCerrar : undefined}>
            <Icono />
            <span className={oculto}>{nombre}</span>
          </NavLink>
        ))}
      </nav>
      <div className="menu__pie">
        <p className={contraido ? "visualmente-oculto" : "menu__estado mono"}>
          Wazuh: solo lectura · Analista: {sesion.analista}
          {caidas.length > 0 && <> · No disponible: {caidas.join(", ")}</>}
        </p>
        <button className="boton boton--secundario menu__salir" type="button" onClick={salir}
                title={contraido ? "Salir" : undefined} aria-label="Salir">
          {contraido ? <IconoSalir /> : "Salir"}
        </button>
      </div>
    </>
  );
}
