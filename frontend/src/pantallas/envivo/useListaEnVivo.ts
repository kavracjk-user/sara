/**
 * Une el sondeo con la lista: aplica los datos nuevos o, si el analista está usando la
 * lista, los retiene hasta que la suelte (o pida verlos). También lleva «actualizado
 * hace X s», el aviso de error y qué filas siguen marcadas como nuevas.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { esErrorApi } from "../../api/errores";
import type { ListaCasos } from "../../api/tipos";
import { useVistas } from "../../datos/vistas";
import { DURACION_NUEVO_MS, useEnVivo } from "./estado";
import { useSondeo } from "./sondeo";

/** Sin tocar la lista este tiempo, se considera que el analista ya no la está usando. */
export const REPOSO_MS = 4000;

export interface Fallo {
  texto: string;
  esperaS: number;
}

export function useListaEnVivo({ listaVisible, listo, pedir, aplicar }: {
  /** La lista que se está viendo (null mientras carga). */
  listaVisible: ListaCasos | null;
  listo: boolean;
  pedir: () => Promise<ListaCasos>;
  aplicar: (lista: ListaCasos) => void;
}) {
  const enVivo = useEnVivo();
  const { marcarLectura } = useVistas();
  const [retenida, setRetenida] = useState<ListaCasos | null>(null);
  const [actualizado, setActualizado] = useState<number | null>(null);
  const [fallo, setFallo] = useState<Fallo | null>(null);
  const [ahora, setAhora] = useState(() => Date.now());
  const ultimaInteraccion = useRef(-Infinity);
  const visible = useRef(listaVisible);
  const { mostrar, activo, setActivo, llegadas } = enVivo;

  useEffect(() => {
    visible.current = listaVisible;
    if (listaVisible) {
      mostrar(listaVisible.casos);
    }
  }, [listaVisible, mostrar]);

  const interactuando = useCallback(() => Date.now() - ultimaInteraccion.current < REPOSO_MS, []);
  const tocar = useCallback(() => {
    ultimaInteraccion.current = Date.now();
  }, []);
  const soltar = useCallback(() => {
    ultimaInteraccion.current = -Infinity;
  }, []);

  const aplicarRetenida = useCallback(() => {
    if (retenida) aplicar(retenida);
    setRetenida(null);
    soltar();
  }, [retenida, aplicar, soltar]);

  useSondeo({
    activo: activo && listo,
    intervaloS: enVivo.intervaloS,
    consultar: async () => {
      const lista = await pedir();
      const igual = JSON.stringify(lista) === JSON.stringify(visible.current);
      if (igual) setRetenida(null);
      else if (interactuando()) setRetenida(lista);
      else {
        setRetenida(null);
        aplicar(lista);
      }
    },
    alExito: () => {
      marcarLectura();
      setActualizado(Date.now());
      setAhora(Date.now());
      setFallo(null);
    },
    alFallar: (error, esperaMs) => {
      if (esErrorApi(error) && error.tipo === "no_autorizado") {
        setActivo(false);
        setFallo({ texto: "Tu clave dejó de ser válida. Sal y vuelve a entrar.", esperaS: 0 });
        return;
      }
      setFallo({ texto: "No se pudo actualizar la lista.", esperaS: Math.round(esperaMs / 1000) });
    },
  });

  // Un reloj de un segundo: «hace X s», fin de la marca «NUEVO» y datos retenidos.
  const marcando = [...llegadas.values()].some((t) => ahora - t < DURACION_NUEVO_MS);
  useEffect(() => {
    if (!activo && !marcando && !retenida) return;
    const reloj = setInterval(() => {
      setAhora(Date.now());
      if (retenida && !interactuando()) aplicarRetenida();
    }, 1000);
    return () => clearInterval(reloj);
  }, [activo, marcando, retenida, interactuando, aplicarRetenida]);

  const esNuevo = useCallback((id: string) => {
    const llegada = llegadas.get(id);
    return llegada !== undefined && ahora - llegada < DURACION_NUEVO_MS;
  }, [llegadas, ahora]);

  return {
    ...enVivo,
    esNuevo,
    enEspera: retenida ? enVivo.pendientes(retenida.casos).length : 0,
    hayRetenida: retenida !== null,
    aplicarRetenida,
    haceSegundos: actualizado === null ? null : Math.max(0, Math.floor((ahora - actualizado) / 1000)),
    fallo,
    descartarRetenida: useCallback(() => setRetenida(null), []),
    tocar,
    soltar,
  };
}
