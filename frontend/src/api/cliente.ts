/**
 * Cliente de la API de SARA. Contrato: docs/api.md y docs/api/openapi.json.
 * La clave viaja solo en la cabecera X-API-Key; nunca en la URL ni en mensajes.
 */
import { ErrorApi, MENSAJES, type DetalleError, type TipoError } from "./errores";
import type {
  ArchivoExportado,
  ExpedienteSalida,
  FiltrosCasos,
  FormatoExportacion,
  ListaCasos,
  Salud,
  SolicitudDecision,
} from "./tipos";

export interface ClienteSara {
  salud(): Promise<Salud>;
  listarCasos(filtros?: FiltrosCasos): Promise<ListaCasos>;
  obtenerCaso(id: string): Promise<ExpedienteSalida>;
  investigar(idAlerta: string): Promise<ExpedienteSalida>;
  decidir(id: string, solicitud: SolicitudDecision): Promise<ExpedienteSalida>;
  exportar(formato: FormatoExportacion): Promise<ArchivoExportado>;
}

/** Mismo patrón que la API (docs/api.md): _id del índice. */
export const PATRON_ID = /^[A-Za-z0-9_-]{1,64}$/;

const ESPERA_NORMAL_MS = 30_000;
/** Mayor que los 90 s del servidor más el arranque del servidor temporal de Prefect. */
const ESPERA_INVESTIGACION_MS = 150_000;

type Fetch = typeof fetch;
type Contexto = "investigar" | "decidir" | "otro";

export class ClienteHttp implements ClienteSara {
  private readonly base: string;
  private readonly clave: string;
  private readonly fetcher: Fetch;

  constructor(base: string, clave: string, fetcher: Fetch = (...a) => fetch(...a)) {
    this.base = base.replace(/\/+$/, "");
    this.clave = clave;
    this.fetcher = fetcher;
  }

  salud(): Promise<Salud> {
    return this.json<Salud>("GET", "/salud");
  }

  listarCasos(f: FiltrosCasos = {}): Promise<ListaCasos> {
    const q = new URLSearchParams();
    if (f.pagina !== undefined) q.set("pagina", String(f.pagina));
    if (f.tamano !== undefined) q.set("tamano", String(f.tamano));
    if (f.prioridad !== undefined) q.set("prioridad", f.prioridad);
    if (f.con_decision !== undefined) q.set("con_decision", String(f.con_decision));
    const texto = q.toString();
    return this.json<ListaCasos>("GET", texto ? "/casos?" + texto : "/casos");
  }

  async obtenerCaso(id: string): Promise<ExpedienteSalida> {
    return this.json<ExpedienteSalida>("GET", "/casos/" + validarId(id));
  }

  async investigar(idAlerta: string): Promise<ExpedienteSalida> {
    return this.json<ExpedienteSalida>("POST", "/investigaciones",
      { id_alerta: validarId(idAlerta) }, "investigar", ESPERA_INVESTIGACION_MS);
  }

  async decidir(id: string, solicitud: SolicitudDecision): Promise<ExpedienteSalida> {
    return this.json<ExpedienteSalida>("POST", "/casos/" + validarId(id) + "/decision",
      solicitud, "decidir");
  }

  async exportar(formato: FormatoExportacion): Promise<ArchivoExportado> {
    const r = await this.pedir("GET", "/exportacion?formato=" + formato, undefined, "otro",
      ESPERA_NORMAL_MS);
    const disposicion = r.headers.get("Content-Disposition") ?? "";
    const nombre = /filename="?([^";]+)"?/.exec(disposicion)?.[1] ?? "sara_exportacion." + formato;
    return { blob: await r.blob(), nombre };
  }

  private async json<T>(metodo: string, ruta: string, cuerpo?: unknown,
                        contexto: Contexto = "otro", esperaMs = ESPERA_NORMAL_MS): Promise<T> {
    const r = await this.pedir(metodo, ruta, cuerpo, contexto, esperaMs);
    return (await r.json()) as T;
  }

  private async pedir(metodo: string, ruta: string, cuerpo: unknown, contexto: Contexto,
                      esperaMs: number): Promise<Response> {
    const cabeceras: Record<string, string> = {
      "X-API-Key": this.clave,
      Accept: "application/json",
    };
    if (cuerpo !== undefined) cabeceras["Content-Type"] = "application/json";
    const abortar = new AbortController();
    const temporizador = setTimeout(() => abortar.abort(), esperaMs);
    let r: Response;
    try {
      r = await this.fetcher(this.base + ruta, {
        method: metodo,
        headers: cabeceras,
        signal: abortar.signal,
        ...(cuerpo !== undefined ? { body: JSON.stringify(cuerpo) } : {}),
      });
    } catch {
      throw new ErrorApi("red", MENSAJES.red);
    } finally {
      clearTimeout(temporizador);
    }
    if (r.ok) return r;
    throw await errorDesde(r, contexto);
  }
}

function validarId(id: string): string {
  if (!PATRON_ID.test(id)) {
    throw new ErrorApi("datos_invalidos",
      "El id debe tener de 1 a 64 caracteres: letras, números, guion o guion bajo.", null,
      [{ campo: "id", problema: "formato no válido" }]);
  }
  return encodeURIComponent(id);
}

async function errorDesde(r: Response, contexto: Contexto): Promise<ErrorApi> {
  let mensajeApi: string | undefined;
  let detalles: DetalleError[] = [];
  try {
    const cuerpo = (await r.json()) as { error?: { mensaje?: string; detalles?: DetalleError[] } };
    mensajeApi = cuerpo.error?.mensaje;
    detalles = cuerpo.error?.detalles ?? [];
  } catch {
    /* cuerpo no JSON: se usa el mensaje por defecto */
  }
  const tipo = tipoPorEstado(r.status, contexto);
  // El 401 usa siempre el texto propio: nunca se repite nada sobre la clave.
  const mensaje = tipo === "no_autorizado" ? MENSAJES.no_autorizado : (mensajeApi ?? MENSAJES[tipo]);
  return new ErrorApi(tipo, mensaje, r.status, detalles);
}

function tipoPorEstado(estado: number, contexto: Contexto): TipoError {
  if (estado === 401) return "no_autorizado";
  if (estado === 404) return "no_encontrado";
  if (estado === 409) return contexto === "decidir" ? "decision_repetida" : "caso_existente";
  if (estado === 422) return "datos_invalidos";
  if (estado === 503) return "servicio_no_disponible";
  if (estado === 504) return "tiempo_agotado";
  if (estado >= 500) return "error_interno";
  return "desconocido";
}
