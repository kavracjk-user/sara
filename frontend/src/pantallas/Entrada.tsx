import { useState, type FormEvent } from "react";
import { esErrorApi } from "../api/errores";
import { MAX_ANALISTA, useSesion } from "../sesion/sesion";
import "./entrada.css";

export function Entrada({ modoDemo }: { modoDemo: boolean }) {
  const { entrar } = useSesion();
  const [analista, setAnalista] = useState("");
  const [clave, setClave] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      await entrar(analista, clave);
      setClave("");
    } catch (err) {
      setClave("");
      setError(mensaje(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="entrada">
      <form className="entrada__hoja" onSubmit={enviar} noValidate aria-describedby="nota-sesion">
        <div className="etiqueta">Expedientes de investigación inicial</div>
        <h1 className="entrada__titulo">SARA</h1>
        <p className="entrada__lema">
          SARA sugiere una prioridad y muestra sus motivos. La decisión es siempre del analista.
        </p>

        <div className="campo">
          <label htmlFor="analista">Seudónimo de analista</label>
          <input id="analista" name="analista" autoComplete="username" maxLength={MAX_ANALISTA}
                 value={analista} onChange={(e) => setAnalista(e.target.value)}
                 aria-describedby="ayuda-analista" />
          <span id="ayuda-analista" className="entrada__ayuda">
            Usa un seudónimo (p. ej. analista-01), no tu nombre real.
          </span>
        </div>

        <div className="campo">
          <label htmlFor="clave">Clave de API</label>
          <input id="clave" name="clave" type="password" autoComplete="off" spellCheck={false}
                 value={clave} onChange={(e) => setClave(e.target.value)} />
          {modoDemo && (
            <span className="entrada__ayuda">Modo demostración: se acepta cualquier clave.</span>
          )}
        </div>

        {error && <p role="alert" className="entrada__error">{error}</p>}

        <button className="boton" type="submit" disabled={enviando}>
          {enviando ? "Comprobando…" : "Entrar"}
        </button>

        <p id="nota-sesion" className="entrada__nota">
          La clave no se guarda: vive solo en esta pestaña mientras la sesión está abierta. Si
          recargas la página o pulsas «Salir», tendrás que volver a entrar.
        </p>
      </form>
    </main>
  );
}

function mensaje(err: unknown): string {
  if (esErrorApi(err)) {
    if (err.tipo === "no_autorizado") return "La clave de API no es válida.";
    return err.message;
  }
  return "No se pudo iniciar la sesión.";
}
