import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { esErrorApi } from "../../api/errores";
import type { ExpedienteSalida } from "../../api/tipos";
import { SelloPrioridad } from "../../componentes/SelloPrioridad";
import { useSesionActiva } from "../../sesion/sesion";
import { ETIQUETA_TIPO, fechaUtcSegundos } from "../formato";
import { PanelDecision } from "./Decision";
import { AlertaOriginal, Evidencias, Relacionadas } from "./Evidencias";
import { Pasos } from "./Pasos";
import { enPalabrasSimples } from "./reglas";
import { SugerenciaPrioridad } from "./SugerenciaPrioridad";
import "./expediente.css";

export function RutaExpediente() {
  const { id = "" } = useParams();
  // key: al cambiar de caso se descarta todo el estado de la pantalla anterior.
  return <Expediente key={id} id={id} />;
}

type Carga =
  | { estado: "cargando" }
  | { estado: "no_encontrado" }
  | { estado: "error"; mensaje: string }
  | { estado: "listo"; caso: ExpedienteSalida };

function Expediente({ id }: { id: string }) {
  const { cliente } = useSesionActiva();
  const aviso = (useLocation().state as { aviso?: string } | null)?.aviso;
  const [carga, setCarga] = useState<Carga>({ estado: "cargando" });
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let vigente = true;
    cliente.obtenerCaso(id)
      .then((caso) => vigente && setCarga({ estado: "listo", caso }))
      .catch((err: unknown) => vigente && setCarga(cargaDeError(err)));
    return () => {
      vigente = false;
    };
  }, [cliente, id, intento]);

  const reintentar = useCallback(() => {
    setCarga({ estado: "cargando" });
    setIntento((i) => i + 1);
  }, []);

  return (
    <main className="pagina" id="contenido" tabIndex={-1}>
      <p className="expediente__volver"><Link to="/casos">← Volver a la lista de casos</Link></p>
      {aviso && <p role="status" className="expediente__aviso">{aviso}</p>}
      {carga.estado === "cargando" && <div className="aviso" role="status">Abriendo el expediente…</div>}
      {carga.estado === "no_encontrado" && (
        <div className="aviso aviso--error" role="alert">
          No existe un expediente con ese id.
          <p>Revisa el enlace o <Link to="/casos">vuelve a la lista de casos</Link>.</p>
        </div>
      )}
      {carga.estado === "error" && (
        <div className="aviso aviso--error" role="alert">
          No se pudo abrir el expediente.
          <p>{carga.mensaje}</p>
          <button className="boton boton--secundario" type="button" onClick={reintentar}>Reintentar</button>
        </div>
      )}
      {carga.estado === "listo" && (
        <Hoja caso={carga.caso} alActualizar={(caso) => setCarga({ estado: "listo", caso })} />
      )}
    </main>
  );
}

function Hoja({ caso, alActualizar }: {
  caso: ExpedienteSalida;
  alActualizar: (caso: ExpedienteSalida) => void;
}) {
  const a = caso.alerta;
  const numero = caso.numero_caso ?? caso.id;
  return (
    <article aria-label={`Expediente ${numero}`}>
      <div className="expediente__pestana">
        Caso {numero} · {caso.decisiones.length ? "con decisión" : "pendiente de decisión"}
      </div>
      <div className="expediente__hoja">
        <header className="expediente__encabezado">
          <div className="expediente__titulo">
            <div className="etiqueta">
              Expediente N.º <span className="mono">{numero}</span> ·{" "}
              {ETIQUETA_TIPO[a.tipo_alerta] ?? a.tipo_alerta}
            </div>
            <h1>{a.regla_descripcion ?? "Alerta sin descripción"}</h1>
            {enPalabrasSimples(a.regla_id) && (
              <p className="expediente__simple">
                <strong>En palabras simples:</strong> {enPalabrasSimples(a.regla_id)}
              </p>
            )}
            <dl className="expediente__resumen">
              <div>
                <dt>Regla de Wazuh</dt>
                <dd className="mono">{a.regla_id ?? "—"} · nivel {a.regla_nivel ?? "no disponible"}</dd>
              </div>
              <div>
                <dt>Activo</dt>
                <dd>{a.agente_nombre ?? "Dato no disponible"}</dd>
              </div>
              <div>
                <dt>Criticidad del activo</dt>
                <dd>{caso.prioridad?.importancia ?? "No disponible"}</dd>
              </div>
              <div>
                <dt>Inicio del caso (t0)</dt>
                <dd className="mono">{fechaUtcSegundos(caso.t0)}</dd>
              </div>
            </dl>
          </div>
          <div className="expediente__sello">
            <SelloPrioridad nivel={caso.prioridad?.nivel ?? null} />
            <div className="etiqueta">Prioridad sugerida por SARA</div>
          </div>
        </header>

        <div className="expediente__columnas">
          <div className="expediente__principal">
            <SugerenciaPrioridad caso={caso} />
            <AlertaOriginal caso={caso} />
            <Evidencias caso={caso} />
            <Pasos caso={caso} />
          </div>
          <div className="expediente__lateral">
            <Relacionadas caso={caso} />
            <PanelDecision caso={caso} alActualizar={alActualizar} />
          </div>
        </div>
      </div>
    </article>
  );
}

function cargaDeError(err: unknown): Carga {
  if (esErrorApi(err)) {
    // Un id con formato inválido tampoco corresponde a ningún expediente.
    if (err.tipo === "no_encontrado" || err.tipo === "datos_invalidos") return { estado: "no_encontrado" };
    if (err.tipo === "no_autorizado") {
      return { estado: "error", mensaje: "Tu clave dejó de ser válida. Sal y vuelve a entrar." };
    }
    return { estado: "error", mensaje: err.message };
  }
  return { estado: "error", mensaje: "Error inesperado al leer el expediente." };
}
