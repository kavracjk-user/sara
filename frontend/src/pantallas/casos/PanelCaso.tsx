/** Caso elegido en la lista: lo esencial y el formulario de decisión de siempre. */
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { numeroDeCaso } from "../../api/lectura";
import type { ExpedienteSalida } from "../../api/tipos";
import { SelloPrioridad } from "../../componentes/SelloPrioridad";
import { useAlmacenDetalles } from "../../datos/detalles";
import { useSesionActiva } from "../../sesion/sesion";
import { PanelDecision } from "../expediente/Decision";
import { textoValor } from "../expediente/modelo";
import "../expediente/expediente.css";

export function PanelCaso({ id, alDecidir }: { id: string; alDecidir: () => void }) {
  const { cliente } = useSesionActiva();
  const { guardar } = useAlmacenDetalles();
  const [caso, setCaso] = useState<ExpedienteSalida | "error" | null>(null);

  useEffect(() => {
    let vigente = true;
    // Siempre se vuelve a leer: las decisiones pueden haber cambiado.
    cliente.obtenerCaso(id)
      .then((c) => vigente && setCaso(c))
      .catch(() => vigente && setCaso("error"));
    return () => {
      vigente = false;
    };
  }, [cliente, id]);

  if (caso === null) return <p className="secundario" role="status">Abriendo el caso…</p>;
  if (caso === "error") return <p className="aviso-linea" role="alert">No se pudo leer el caso.</p>;
  const a = caso.alerta;
  return (
    <div className="panelcaso">
      <p className="mono panelcaso__numero">{numeroDeCaso(caso) ?? "Sin número de caso"}</p>
      <SelloPrioridad nivel={caso.prioridad?.nivel ?? null} />
      <h2 className="panelcaso__titulo">{a.regla_descripcion ?? textoValor(a.regla_descripcion)}</h2>
      <dl className="panelcaso__datos">
        <div><dt>Activo</dt><dd>{textoValor(a.agente_nombre)}</dd></div>
        <div><dt>Regla</dt><dd className="mono">{a.regla_id ?? "—"} · nivel {a.regla_nivel ?? "—"}</dd></div>
        <div><dt>IP origen</dt><dd className="mono">{textoValor(a.ip_origen)}</dd></div>
        <div><dt>Importancia</dt><dd>{caso.prioridad?.importancia ?? "No disponible"}</dd></div>
      </dl>
      <h3 className="etiqueta">Motivos de la sugerencia</h3>
      <ul className="panelcaso__motivos">
        {(caso.prioridad?.motivos ?? []).map((m, i) => <li key={`${i}-${m}`}>{m}</li>)}
      </ul>
      <p><Link className="panelcaso__abrir" to={"/casos/" + encodeURIComponent(caso.id)}>
        Abrir el expediente completo
      </Link></p>
      <PanelDecision caso={caso} alActualizar={(nuevo) => {
        setCaso(nuevo);
        guardar(nuevo);
        alDecidir();
      }} />
    </div>
  );
}
