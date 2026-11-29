import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { ClienteHttp } from "./api/cliente";
import { Cabecera } from "./componentes/Cabecera";
import { API_URL, MODO_DEMO } from "./configuracion";
import { ClienteDemo } from "./demo/clienteDemo";
import { Entrada } from "./pantallas/Entrada";
import { Exportacion } from "./pantallas/exportacion/Exportacion";
import { ListaCasos } from "./pantallas/ListaCasos";
import { NoEncontrada } from "./pantallas/NoEncontrada";
import { RutaExpediente } from "./pantallas/expediente/Expediente";
import { ProveedorSesion, useSesion, type CrearCliente } from "./sesion/sesion";

const clienteReal: CrearCliente = (clave) => new ClienteHttp(API_URL, clave);
/** En demo la clave no se usa: cualquier clave entra y los datos son ficticios. */
const clienteDemo: CrearCliente = () => new ClienteDemo();

export function App({ modoDemo = MODO_DEMO, crearCliente = modoDemo ? clienteDemo : clienteReal }: {
  crearCliente?: CrearCliente;
  modoDemo?: boolean;
}) {
  return (
    <ProveedorSesion crearCliente={crearCliente} modoDemo={modoDemo}>
      <BrowserRouter>
        <Contenido modoDemo={modoDemo} />
      </BrowserRouter>
    </ProveedorSesion>
  );
}

function Contenido({ modoDemo }: { modoDemo: boolean }) {
  const { sesion } = useSesion();
  return (
    <>
      {modoDemo && (
        <div className="banner-demo" role="status">DATOS FICTICIOS DE DEMOSTRACIÓN</div>
      )}
      {!sesion ? (
        <Entrada modoDemo={modoDemo} />
      ) : (
        <>
          <a className="saltar" href="#contenido">Saltar al contenido</a>
          <Cabecera />
          <Routes>
            <Route path="/" element={<Navigate to="/casos" replace />} />
            <Route path="/casos" element={<ListaCasos />} />
            <Route path="/casos/:id" element={<RutaExpediente />} />
            <Route path="/exportacion" element={<Exportacion />} />
            <Route path="*" element={<NoEncontrada />} />
          </Routes>
        </>
      )}
    </>
  );
}
