import "./aviso-contrato.css";

/** Se muestra solo si la respuesta de la API no trae campos del contrato. */
export function AvisoContrato({ faltan }: { faltan: string[] }) {
  if (faltan.length === 0) return null;
  return (
    <div className="aviso-contrato" role="alert">
      <strong>La API respondió con un formato distinto del que espera esta interfaz.</strong>
      <p>
        No llegaron estos campos: <span className="mono">{faltan.join(", ")}</span>. No significa
        que los datos no existan: es probable que la API en marcha sea de una versión anterior.
      </p>
      <p>
        Para actualizarla: <span className="mono">docker compose --profile api up -d --build api</span>
      </p>
    </div>
  );
}
