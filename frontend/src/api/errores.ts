/** Errores de la API con un tipo explícito por caso. El mensaje nunca incluye la clave. */
export type TipoError =
  | "no_autorizado" // 401
  | "no_encontrado" // 404
  | "caso_existente" // 409 en POST /investigaciones
  | "decision_repetida" // 409 en POST /casos/{id}/decision
  | "datos_invalidos" // 422
  | "tiempo_agotado" // 504 (investigación)
  | "servicio_no_disponible" // 503
  | "error_interno" // 500
  | "red" // sin respuesta del servidor
  | "desconocido";

export interface DetalleError {
  campo: string;
  problema: string;
}

export class ErrorApi extends Error {
  readonly tipo: TipoError;
  readonly estado: number | null;
  readonly detalles: DetalleError[];

  constructor(tipo: TipoError, mensaje: string, estado: number | null = null,
              detalles: DetalleError[] = []) {
    super(mensaje);
    this.name = "ErrorApi";
    this.tipo = tipo;
    this.estado = estado;
    this.detalles = detalles;
  }
}

export const MENSAJES: Record<TipoError, string> = {
  no_autorizado: "La clave de API falta o no es válida.",
  no_encontrado: "No se encontró lo que se pidió.",
  caso_existente: "Ya existe un caso para esa alerta.",
  decision_repetida: "Esa decisión es idéntica a la última registrada; no se duplicó.",
  datos_invalidos: "Los datos enviados no son válidos.",
  tiempo_agotado: "La investigación superó el tiempo máximo. No se creó el caso.",
  servicio_no_disponible: "Una dependencia de SARA no está disponible.",
  error_interno: "Error interno de la API. El detalle quedó en el registro del servidor.",
  red: "No hay respuesta del servidor de SARA. Comprueba que la API esté en marcha.",
  desconocido: "Respuesta inesperada de la API.",
};

export function esErrorApi(e: unknown): e is ErrorApi {
  return e instanceof ErrorApi;
}
