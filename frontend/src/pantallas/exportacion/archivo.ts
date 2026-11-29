import type { FormatoExportacion } from "../../api/tipos";

export const ROTULO_DEMO = "DEMO-FICTICIO";

/** p. ej. sara_exportacion_20261129T1530Z.csv (hora UTC). En demo lleva el rótulo. */
export function nombreArchivo(formato: FormatoExportacion, modoDemo: boolean,
                              momento: Date = new Date()): string {
  const marca = momento.toISOString().slice(0, 16).replace(/[-:]/g, "") + "Z";
  const rotulo = modoDemo ? ROTULO_DEMO + "_" : "";
  return `sara_${rotulo}exportacion_${marca}.${formato}`;
}

/**
 * Guarda un blob ya descargado (con la clave en la cabecera). El enlace temporal apunta
 * al blob en memoria, nunca a la API.
 */
export function guardarBlob(blob: Blob, nombre: string): void {
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  // Se libera después de que el navegador haya iniciado la descarga.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
