/**
 * Lo que el modo «En vivo» recuerda durante la sesión (en memoria): si está activo, el
 * intervalo y qué casos han llegado desde que se abrió la lista. Vive por encima de las
 * pantallas para no perderse al abrir un expediente; al salir se descarta.
 */
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import type { ResumenCaso } from "../../api/tipos";
import { INTERVALO_POR_DEFECTO_S } from "./sondeo";

export const DURACION_NUEVO_MS = 8000;

export interface MemoriaLlegadas {
  /** Hora del caso más reciente que había en la primera carga. */
  base: number | null;
  conocidos: Set<string>;
}

const momento = (c: ResumenCaso) => Date.parse(c.t0) || 0;

/** Casos que no estaban: desconocidos y posteriores a lo que había al abrir. Así, cambiar
 * de filtro o de página no marca como nuevos casos antiguos. */
export function idsNuevos(memoria: MemoriaLlegadas, casos: readonly ResumenCaso[]): string[] {
  if (memoria.base === null) return [];
  const base = memoria.base;
  return casos.filter((c) => !memoria.conocidos.has(c.id) && momento(c) > base).map((c) => c.id);
}

/** Anota los casos mostrados y devuelve los que son nuevos. */
export function anotar(memoria: MemoriaLlegadas, casos: readonly ResumenCaso[]): string[] {
  const nuevos = idsNuevos(memoria, casos);
  memoria.base ??= casos.reduce((m, c) => Math.max(m, momento(c)), 0);
  for (const c of casos) memoria.conocidos.add(c.id);
  return nuevos;
}

interface ValorEnVivo {
  activo: boolean;
  setActivo: (v: boolean) => void;
  intervaloS: number;
  setIntervaloS: (v: number) => void;
  /** id -> momento en que se mostró por primera vez como nuevo. */
  llegadas: ReadonlyMap<string, number>;
  totalNuevos: number;
  mostrar: (casos: readonly ResumenCaso[]) => string[];
  pendientes: (casos: readonly ResumenCaso[]) => string[];
}

const Contexto = createContext<ValorEnVivo | null>(null);

export function ProveedorEnVivo({ children }: { children: ReactNode }) {
  const [activo, setActivo] = useState(false);
  const [intervaloS, setIntervaloS] = useState<number>(INTERVALO_POR_DEFECTO_S);
  const [llegadas, setLlegadas] = useState<ReadonlyMap<string, number>>(new Map());
  const memoria = useRef<MemoriaLlegadas>({ base: null, conocidos: new Set() });

  const mostrar = useCallback((casos: readonly ResumenCaso[]) => {
    const nuevos = anotar(memoria.current, casos);
    if (nuevos.length) {
      const ahora = Date.now();
      setLlegadas((previas) => new Map([...previas, ...nuevos.map((id) => [id, ahora] as const)]));
    }
    return nuevos;
  }, []);
  const pendientes = useCallback(
    (casos: readonly ResumenCaso[]) => idsNuevos(memoria.current, casos), []);

  const valor = useMemo(() => ({
    activo, setActivo, intervaloS, setIntervaloS, llegadas, totalNuevos: llegadas.size,
    mostrar, pendientes,
  }), [activo, intervaloS, llegadas, mostrar, pendientes]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useEnVivo(): ValorEnVivo {
  const valor = useContext(Contexto);
  if (!valor) throw new Error("useEnVivo necesita ProveedorEnVivo");
  return valor;
}
