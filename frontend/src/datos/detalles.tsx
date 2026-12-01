/**
 * La lista de la API no trae el resumen, la IP de origen ni la importancia del activo; el
 * expediente sí. Se pide cada expediente UNA vez por sesión (de 4 en 4), con la ruta de
 * siempre (GET /casos/{id}). Todo queda en memoria.
 */
import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode,
} from "react";
import type { ExpedienteSalida, ResumenCaso } from "../api/tipos";
import { useSesionActiva } from "../sesion/sesion";

export const EN_PARALELO = 4;

/** undefined: aún no ha llegado; "error": no se pudo leer. */
export type Detalle = ExpedienteSalida | "error";

interface Valor {
  detalles: ReadonlyMap<string, Detalle>;
  pedir: (ids: readonly string[]) => void;
  guardar: (caso: ExpedienteSalida) => void;
}

const Contexto = createContext<Valor | null>(null);

export function ProveedorDetalles({ children }: { children: ReactNode }) {
  const { cliente } = useSesionActiva();
  const [detalles, setDetalles] = useState<ReadonlyMap<string, Detalle>>(new Map());
  const pedidos = useRef(new Set<string>());
  const cola = useRef<string[]>([]);
  const activos = useRef(0);

  const poner = useCallback((id: string, d: Detalle) => {
    setDetalles((previos) => new Map(previos).set(id, d));
  }, []);

  const pedir = useCallback((ids: readonly string[]) => {
    for (const id of ids) {
      if (!pedidos.current.has(id)) {
        pedidos.current.add(id);
        cola.current.push(id);
      }
    }
    const seguir = () => {
      while (activos.current < EN_PARALELO && cola.current.length > 0) {
        const id = cola.current.shift() as string;
        activos.current += 1;
        cliente.obtenerCaso(id)
          .then((caso) => poner(id, caso))
          .catch(() => poner(id, "error"))
          .finally(() => {
            activos.current -= 1;
            seguir();
          });
      }
    };
    seguir();
  }, [cliente, poner]);

  const guardar = useCallback((caso: ExpedienteSalida) => poner(caso.id, caso), [poner]);
  const valor = useMemo(() => ({ detalles, pedir, guardar }), [detalles, pedir, guardar]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useAlmacenDetalles(): Valor {
  const valor = useContext(Contexto);
  if (!valor) throw new Error("useAlmacenDetalles necesita ProveedorDetalles");
  return valor;
}

/** Los expedientes de estos casos (se van pidiendo). */
export function useDetalles(casos: readonly ResumenCaso[]) {
  const { detalles, pedir } = useAlmacenDetalles();
  const clave = casos.map((c) => c.id).join("|");
  useEffect(() => {
    if (clave) pedir(clave.split("|"));
  }, [clave, pedir]);
  return detalles;
}

export function leido(d: Detalle | undefined): ExpedienteSalida | null {
  return d && d !== "error" ? d : null;
}
