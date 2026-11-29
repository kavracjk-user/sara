import { Link, useLocation } from "react-router-dom";

export function NoEncontrada() {
  const { pathname } = useLocation();
  return (
    <main className="pagina" id="contenido" tabIndex={-1}>
      <div className="no-encontrada">
        <div className="etiqueta">Error 404 · folio sin archivar</div>
        <h1>Esta página no está en el archivo</h1>
        <p>
          La dirección <span className="mono">{pathname}</span> no corresponde a ninguna pantalla de
          SARA.
        </p>
        <p><Link to="/casos">Ir a la lista de casos</Link></p>
      </div>
    </main>
  );
}
