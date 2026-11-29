import { BrowserRouter, Route, Routes } from "react-router-dom";
import { ClienteHttp } from "./api/cliente";
import { Cabecera } from "./componentes/Cabecera";
import { API_URL, MODO_DEMO } from "./configuracion";
import { Entrada } from "./pantallas/Entrada";
import { ListaCasos } from "./pantallas/ListaCasos";
import { ExpedientePendiente } from "./pantallas/ExpedientePendiente";
import { ProveedorSesion, useSesion, type CrearCliente } from "./sesion/sesion";

const clienteReal: CrearCliente = (clave) => new ClienteHttp(API_URL, clave);

export function App({ crearCliente = clienteReal, modoDemo = MODO_DEMO }: {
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
          <Cabecera />
          <Routes>
            <Route path="/" element={<ListaCasos />} />
            <Route path="/casos/:id" element={<ExpedientePendiente />} />
            <Route path="*" element={<ListaCasos />} />
          </Routes>
        </>
      )}
    </>
  );
}
