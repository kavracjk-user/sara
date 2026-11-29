import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { ClienteSara } from "../api/cliente";
import { Recorrido } from "./recorrido/Recorrido";

type Restablecible = ClienteSara & { restablecer: () => void };

function esRestablecible(c: ClienteSara): c is Restablecible {
  return typeof (c as Partial<Restablecible>).restablecer === "function";
}

/** Barra de ayuda para la defensa. Solo existe en modo demostración. */
export function HerramientasDemo({ cliente, alRestablecer }: {
  cliente: ClienteSara;
  alRestablecer: () => void;
}) {
  const [recorriendo, setRecorriendo] = useState(false);
  const [aviso, setAviso] = useState("");
  const navegar = useNavigate();
  const cerrar = useCallback(() => setRecorriendo(false), []);

  return (
    <div className="herramientas-demo" aria-label="Herramientas de demostración" role="group">
      <button type="button" className="boton boton--secundario" aria-haspopup="dialog"
              onClick={() => {
                setAviso("");
                setRecorriendo(true);
              }}>
        Recorrido de 2 minutos
      </button>
      {esRestablecible(cliente) && (
        <button type="button" className="boton boton--secundario" onClick={() => {
          cliente.restablecer();
          setRecorriendo(false);
          navegar("/casos");
          alRestablecer();
          setAviso("Datos de demostración restablecidos.");
        }}>
          Restablecer datos de demostración
        </button>
      )}
      <span role="status" className="herramientas-demo__aviso">{aviso}</span>
      {recorriendo && <Recorrido alCerrar={cerrar} />}
    </div>
  );
}
