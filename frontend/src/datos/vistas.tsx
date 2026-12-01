/** Memoria de la sesión compartida entre vistas: cuándo se leyó la API por última vez y
 * qué caso se abrió (para la entrada «Detalle del caso»). Solo en memoria. */
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";

interface Valor {
  ultimaLectura: number | null;
  marcarLectura: () => void;
  /** Referencia, no estado: recordar un caso no vuelve a pintar nada. */
  recordarCaso: (id: string) => void;
  casoReciente: () => string | null;
}

const Contexto = createContext<Valor | null>(null);

export function ProveedorVistas({ children }: { children: ReactNode }) {
  const [ultimaLectura, setUltima] = useState<number | null>(null);
  const reciente = useRef<string | null>(null);
  const marcarLectura = useCallback(() => setUltima(Date.now()), []);
  const recordarCaso = useCallback((id: string) => {
    reciente.current = id;
  }, []);
  const casoReciente = useCallback(() => reciente.current, []);
  const valor = useMemo(() => ({ ultimaLectura, marcarLectura, recordarCaso, casoReciente }),
    [ultimaLectura, marcarLectura, recordarCaso, casoReciente]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useVistas(): Valor {
  const valor = useContext(Contexto);
  if (!valor) throw new Error("useVistas necesita ProveedorVistas");
  return valor;
}
