import { useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { ClienteHttp } from "./api/cliente";
import { AppShell } from "./componentes/shell/AppShell";
import { API_URL, MODO_DEMO } from "./configuracion";
import { ClienteDemo } from "./demo/clienteDemo";
import { ProveedorDetalles } from "./datos/detalles";
import { ComoFuncionaVista } from "./pantallas/como/ComoFuncionaVista";
import { Evaluacion, ProveedorEvaluacion } from "./pantallas/evaluacion/Evaluacion";
import { VistaEnVivo } from "./pantallas/mapa/VistaEnVivo";
import { ProveedorVistas } from "./datos/vistas";
import { DetalleReciente } from "./pantallas/DetalleReciente";
import { Entrada } from "./pantallas/Entrada";
import { Exportacion } from "./pantallas/exportacion/Exportacion";
import { ProveedorEnVivo } from "./pantallas/envivo/estado";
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
  // Al restablecer la demo se vuelven a montar las pantallas para releer los datos.
  const [version, setVersion] = useState(0);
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
          <ProveedorVistas>
          <AppShell modoDemo={modoDemo} alRestablecer={() => setVersion((v) => v + 1)}>
          {/* Por encima de las pantallas: abrir un expediente no olvida el modo en vivo. */}
          <ProveedorEnVivo key={version}>
          <ProveedorDetalles>
          <ProveedorEvaluacion>
            <Routes>
              <Route path="/" element={<Navigate to="/casos" replace />} />
              <Route path="/casos" element={<ListaCasos />} />
              <Route path="/casos/:id" element={<RutaExpediente />} />
              <Route path="/detalle" element={<DetalleReciente />} />
              <Route path="/en-vivo" element={<VistaEnVivo />} />
              <Route path="/como-funciona" element={<ComoFuncionaVista />} />
              <Route path="/evaluacion" element={<Evaluacion />} />
              <Route path="/exportacion" element={<Exportacion />} />
              <Route path="*" element={<NoEncontrada />} />
            </Routes>
          </ProveedorEvaluacion>
          </ProveedorDetalles>
          </ProveedorEnVivo>
          </AppShell>
          </ProveedorVistas>
        </>
      )}
    </>
  );
}
