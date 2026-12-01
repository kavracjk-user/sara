import { INTERVALOS_S } from "./sondeo";
import type { useListaEnVivo } from "./useListaEnVivo";
import "./en-vivo.css";

type Vivo = ReturnType<typeof useListaEnVivo>;

export function BarraEnVivo({ vivo, modoDemo }: { vivo: Vivo; modoDemo: boolean }) {
  const { activo, totalNuevos } = vivo;
  return (
    <section className="envivo" aria-label="Modo en vivo">
      <button type="button" role="switch" aria-checked={activo} className="envivo__interruptor"
              onClick={() => vivo.setActivo(!activo)}>
        <span className="envivo__palanca" aria-hidden="true" />
        En vivo
      </button>
      <label className="envivo__intervalo">
        <span>Cada</span>
        <select value={vivo.intervaloS} aria-label="Intervalo de actualización"
                onChange={(e) => vivo.setIntervaloS(Number(e.target.value))}>
          {INTERVALOS_S.map((s) => <option key={s} value={s}>{s} s</option>)}
        </select>
      </label>
      <span className="envivo__estado">
        {!activo ? "Pausado: la lista no se actualiza sola."
          : vivo.haceSegundos === null ? "Esperando la primera actualización…"
          : `Actualizado hace ${vivo.haceSegundos} s`}
      </span>
      <span className="envivo__nuevos" role="status">
        {totalNuevos > 0 && `${totalNuevos} ${totalNuevos === 1 ? "caso nuevo" : "casos nuevos"} desde que abriste`}
      </span>
      {vivo.hayRetenida && (
        <button type="button" className="boton boton--secundario envivo__ver"
                onClick={vivo.aplicarRetenida}>
          {vivo.enEspera > 0
            ? `Mostrar ${vivo.enEspera} ${vivo.enEspera === 1 ? "caso nuevo" : "casos nuevos"}`
            : "Mostrar cambios"}
        </button>
      )}
      {vivo.fallo && (
        <p className="envivo__fallo" role="status">
          {vivo.fallo.texto}
          {vivo.fallo.esperaS > 0 && ` Nuevo intento en ${vivo.fallo.esperaS} s.`}
        </p>
      )}
      {modoDemo && activo && (
        <p className="envivo__nota">Las llegadas son simuladas: casos ficticios de demostración.</p>
      )}
    </section>
  );
}
