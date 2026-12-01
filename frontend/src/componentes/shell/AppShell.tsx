/**
 * Estructura de la aplicación (diseño Grafito): menú lateral solo de texto y área
 * principal. Desde 1280 px el menú va desplegado y se puede ocultar del todo; por debajo
 * es un cajón que abre el botón de la barra superior.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Recorrido } from "../../demo/recorrido/Recorrido";
import type { ClienteSara } from "../../api/cliente";
import { useVistas } from "../../datos/vistas";
import { useSesion, useSesionActiva } from "../../sesion/sesion";
import { SelectorTema } from "../../tema/SelectorTema";
import { IconoMenu } from "./iconos";
import { guardarPreferencia, leerPreferencia, type EstadoMenu } from "./preferenciaMenu";
import { useMenuAmplio } from "./useAnchura";
import { useDialogo } from "./useDialogo";
import "./shell.css";

export const SECCIONES = [
  { ruta: "/casos", nombre: "Casos", activa: (r: string) => r === "/casos" },
  { ruta: "/detalle", nombre: "Detalle del caso", activa: (r: string) => r === "/detalle" || r.startsWith("/casos/") },
  { ruta: "/en-vivo", nombre: "En vivo", activa: (r: string) => r === "/en-vivo" },
  { ruta: "/como-funciona", nombre: "Cómo funciona", activa: (r: string) => r === "/como-funciona" },
  { ruta: "/evaluacion", nombre: "Evaluación", activa: (r: string) => r === "/evaluacion" },
] as const;

const ID_MENU = "menu-principal";

type Restablecible = ClienteSara & { restablecer: () => void };

export function AppShell({ modoDemo, alRestablecer, children }: {
  modoDemo: boolean;
  alRestablecer: () => void;
  children: ReactNode;
}) {
  const amplio = useMenuAmplio();
  const [preferencia, setPreferencia] = useState<EstadoMenu | null>(leerPreferencia);
  const [cajon, setCajon] = useState(false);
  const [recorriendo, setRecorriendo] = useState(false);
  const [aviso, setAviso] = useState("");
  const menu = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  const navegar = useNavigate();
  const { cliente } = useSesionActiva();

  const desplegado = amplio && preferencia !== "contraido";
  const abierto = !amplio && cajon;
  const [rutaVista, setRutaVista] = useState(pathname);
  if (rutaVista !== pathname) { // al cambiar de vista se cierra el cajón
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

  function fijar(estado: EstadoMenu) {
    setPreferencia(estado);
    guardarPreferencia(estado);
  }
  const cerrarRecorrido = useCallback(() => setRecorriendo(false), []);

  const restablecer = (cliente as Partial<Restablecible>).restablecer ? () => {
    (cliente as Restablecible).restablecer();
    setRecorriendo(false);
    setCajon(false);
    navegar("/casos");
    alRestablecer();
    setAviso("Datos de demostración restablecidos.");
  } : null;

  return (
    <div className={`shell${desplegado ? " shell--menu" : ""}`}>
      {(desplegado || abierto) && (
        <div id={ID_MENU} ref={menu} className={`menu${abierto ? " menu--cajon" : ""}`}
             {...(abierto ? { role: "dialog", "aria-modal": true, "aria-label": "Menú" } : {})}>
          <div className="menu__cabeza">
            <span className="shell__marca">SARA</span>
            {amplio ? (
              <button type="button" className="menu__boton" aria-expanded="true" aria-controls={ID_MENU}
                      aria-label="Contraer el menú" title="Contraer el menú"
                      onClick={() => fijar("contraido")}>
                <IconoMenu />
              </button>
            ) : (
              <button type="button" className="menu__texto" onClick={() => setCajon(false)}>Cerrar</button>
            )}
          </div>
          <nav className="menu__nav" aria-label="Secciones">
            {SECCIONES.map((s) => {
              const activa = s.activa(pathname);
              return (
                <Link key={s.ruta} to={s.ruta} className={activa ? "active" : undefined}
                      aria-current={activa ? "page" : undefined}
                      onClick={() => setCajon(false)}>
                  {s.nombre}
                </Link>
              );
            })}
          </nav>
          <Pie modoDemo={modoDemo} aviso={aviso} restablecer={restablecer}
               recorrer={() => {
                 setAviso("");
                 setCajon(false);
                 setRecorriendo(true);
               }} />
        </div>
      )}
      {abierto && <div className="shell__velo" data-testid="velo" onClick={() => setCajon(false)} />}
      <div className="shell__principal" inert={abierto}>
        {!desplegado && (
          <header className="topbar">
            <button type="button" className="menu__boton" aria-expanded={abierto} aria-controls={ID_MENU}
                    aria-label={amplio ? "Expandir el menú" : "Abrir el menú"}
                    onClick={() => (amplio ? fijar("expandido") : setCajon(true))}>
              <IconoMenu />
            </button>
            <span className="shell__marca">SARA</span>
          </header>
        )}
        {children}
      </div>
      {recorriendo && <Recorrido alCerrar={cerrarRecorrido} />}
    </div>
  );
}

function Pie({ modoDemo, aviso, recorrer, restablecer }: {
  modoDemo: boolean;
  aviso: string;
  recorrer: () => void;
  restablecer: (() => void) | null;
}) {
  const sesion = useSesionActiva();
  const { salir } = useSesion();
  const caidas = Object.entries(sesion.salud.dependencias)
    .filter(([, estado]) => estado !== "disponible")
    .map(([nombre]) => nombre);
  return (
    <div className="menu__pie">
      <p>Wazuh · solo lectura</p>
      <p>Sesión: {sesion.analista}</p>
      <Reloj />
      {caidas.length > 0 && <p>No disponible: {caidas.join(", ")}</p>}
      {modoDemo && (
        <div className="menu__demo" role="group" aria-label="Herramientas de demostración">
          <p className="menu__ficticios">Datos ficticios de demostración</p>
          <button type="button" className="menu__texto" aria-haspopup="dialog" onClick={recorrer}>
            Recorrido de 2 minutos
          </button>
          {restablecer && (
            <button type="button" className="menu__texto" onClick={restablecer}>
              Restablecer datos de demostración
            </button>
          )}
          <span role="status" className="menu__aviso">{aviso}</span>
        </div>
      )}
      <SelectorTema />
      <button type="button" className="menu__texto" onClick={salir}>Salir</button>
    </div>
  );
}

function Reloj() {
  const { ultimaLectura } = useVistas();
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const reloj = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(reloj);
  }, []);
  return (
    <p>{ultimaLectura === null ? "Sin lecturas todavía"
      : `Actualizado hace ${Math.max(0, Math.floor((ahora - ultimaLectura) / 1000))} s`}</p>
  );
}
