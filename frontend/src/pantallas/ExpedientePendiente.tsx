import { Link, useParams } from "react-router-dom";

/** La pantalla del expediente se construye en la próxima corrida. */
export function ExpedientePendiente() {
  const { id } = useParams();
  return (
    <main className="pagina">
      <div className="aviso">
        Expediente <span className="mono">{id}</span>
        <p>
          La pantalla del expediente y el registro de decisión se construyen en la siguiente
          etapa. <Link to="/">Volver a la lista de casos</Link>.
        </p>
      </div>
    </main>
  );
}
