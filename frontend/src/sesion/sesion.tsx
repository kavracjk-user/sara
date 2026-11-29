/**
 * Sesión del analista. Vive SOLO en memoria (estado de React): la clave de API queda
 * dentro del objeto cliente y nunca se guarda en localStorage, sessionStorage ni la URL.
 * Recargar la página la borra; «Salir» también.
 */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { ClienteSara } from "../api/cliente";
import { ErrorApi, MENSAJES } from "../api/errores";
import type { Salud } from "../api/tipos";

export interface Sesion {
  analista: string;
  cliente: ClienteSara;
  salud: Salud;
  modoDemo: boolean;
}

export type CrearCliente = (clave: string) => ClienteSara;

interface ValorSesion {
  sesion: Sesion | null;
  entrar(analista: string, clave: string): Promise<void>;
  salir(): void;
}

const Contexto = createContext<ValorSesion | null>(null);

export const MAX_ANALISTA = 100;

export function ProveedorSesion({ crearCliente, modoDemo, children }: {
  crearCliente: CrearCliente;
  modoDemo: boolean;
  children: ReactNode;
}) {
  const [sesion, setSesion] = useState<Sesion | null>(null);

  const entrar = useCallback(async (analista: string, clave: string) => {
    const nombre = analista.trim();
    if (!nombre) throw new ErrorApi("datos_invalidos", "Escribe tu seudónimo de analista.");
    if (nombre.length > MAX_ANALISTA) {
      throw new ErrorApi("datos_invalidos", "El seudónimo es demasiado largo (máximo 100).");
    }
    if (!clave && !modoDemo) throw new ErrorApi("no_autorizado", MENSAJES.no_autorizado);
    const cliente = crearCliente(clave);
    const salud = await cliente.salud();              // la API responde y acepta la clave
    await cliente.listarCasos({ tamano: 1 });          // y un endpoint protegido también
    setSesion({ analista: nombre, cliente, salud, modoDemo });
  }, [crearCliente, modoDemo]);

  const salir = useCallback(() => setSesion(null), []);

  const valor = useMemo(() => ({ sesion, entrar, salir }), [sesion, entrar, salir]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useSesion(): ValorSesion {
  const v = useContext(Contexto);
  if (!v) throw new Error("useSesion fuera de ProveedorSesion");
  return v;
}

/** Para pantallas que solo existen con sesión iniciada. */
export function useSesionActiva(): Sesion {
  const { sesion } = useSesion();
  if (!sesion) throw new Error("Pantalla protegida sin sesión");
  return sesion;
}
