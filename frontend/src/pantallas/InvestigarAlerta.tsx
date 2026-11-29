import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { PATRON_ID } from "../api/cliente";
import { esErrorApi } from "../api/errores";
import type { ExpedienteSalida } from "../api/tipos";
import { useSesionActiva } from "../sesion/sesion";
import { EsperaReal, SimulacionDemo } from "./ProgresoInvestigacion";

/** Abre una investigación para una alerta del índice (POST /investigaciones). */
export function InvestigarAlerta({ alCerrar }: { alCerrar: () => void }) {
  const { cliente, modoDemo } = useSesionActiva();
  const navegar = useNavigate();
  const [id, setId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enCurso, setEnCurso] = useState(false);
  const [simulado, setSimulado] = useState<ExpedienteSalida | null>(null);
  // Si el analista sale de la lista mientras se investiga, no se le cambia de pantalla.
  const montado = useRef(true);
  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
    };
  }, []);

  const abrirSimulado = useCallback(() => {
    if (simulado) navegar("/casos/" + encodeURIComponent(simulado.id));
  }, [simulado, navegar]);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const idAlerta = id.trim();
    if (!PATRON_ID.test(idAlerta)) {
      setError("El id de la alerta debe tener de 1 a 64 caracteres: letras, números, guion o guion bajo.");
      return;
    }
    setError(null);
    setEnCurso(true);
    try {
      const caso = await cliente.investigar(idAlerta);
      if (!montado.current) return;
      if (modoDemo) {
        setSimulado(caso);
        return;
      }
      navegar("/casos/" + encodeURIComponent(caso.id));
    } catch (err) {
      if (!montado.current) return;
      if (esErrorApi(err) && err.tipo === "caso_existente") {
        // El caso ya existe: su id es el de la alerta. Se lleva al analista a él.
        navegar("/casos/" + encodeURIComponent(idAlerta), {
          state: { aviso: "Esa alerta ya tenía un caso: se abrió el existente." },
        });
        return;
      }
      setError(mensaje(err));
    } finally {
      setEnCurso(false);
    }
  }

  return (
    <form className="investigar" onSubmit={enviar} aria-labelledby="titulo-investigar">
      <h2 id="titulo-investigar" className="investigar__titulo">Investigar una alerta</h2>
      <div className="campo">
        <label htmlFor="id-alerta">Id de la alerta en el índice de Wazuh (_id)</label>
        <input id="id-alerta" className="mono" value={id} autoComplete="off" spellCheck={false}
               onChange={(e) => setId(e.target.value)} disabled={enCurso || simulado !== null} />
      </div>
      {enCurso && !modoDemo && <EsperaReal />}
      {simulado && <SimulacionDemo caso={simulado} alTerminar={abrirSimulado} />}
      {error && <p role="alert" className="investigar__error">{error}</p>}
      <div className="investigar__acciones">
        <button className="boton" type="submit" disabled={enCurso || simulado !== null}>Investigar</button>
        <button className="boton boton--secundario" type="button" onClick={alCerrar}
                disabled={enCurso && !simulado}>Cancelar</button>
      </div>
    </form>
  );
}

function mensaje(err: unknown): string {
  if (!esErrorApi(err)) return "No se pudo abrir la investigación.";
  switch (err.tipo) {
    case "tiempo_agotado":
      return "La investigación superó el tiempo máximo y no se creó el caso. Puedes volver a intentarlo en unos minutos.";
    case "no_encontrado":
      return "Esa alerta no existe en el índice de Wazuh. Revisa el id.";
    case "no_autorizado":
      return "Tu clave dejó de ser válida. Sal y vuelve a entrar.";
    default:
      return err.message;
  }
}
