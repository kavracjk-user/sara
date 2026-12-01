/**
 * Tema de la interfaz: «Oscuro», «Claro» o «Sistema» (el del sistema operativo).
 * Solo se guarda la elección (ningún dato de sesión), con try/catch por si el navegador
 * bloquea el almacenamiento. Por defecto, «Sistema». El resultado se pone en
 * `<html data-tema="oscuro|claro">`; los colores salen de src/estilos/tokens.css. Al
 * imprimir se usa siempre el papel del expediente, sea cual sea el tema.
 */
export type PreferenciaTema = "oscuro" | "claro" | "sistema";
export type Tema = "oscuro" | "claro";

export const CLAVE_TEMA = "sara.tema";
export const PREFERENCIAS: readonly { valor: PreferenciaTema; nombre: string }[] = [
  { valor: "oscuro", nombre: "Oscuro" },
  { valor: "claro", nombre: "Claro" },
  { valor: "sistema", nombre: "Sistema" },
];

const CONSULTA_CLARO = "(prefers-color-scheme: light)";

export function leerTema(): PreferenciaTema {
  try {
    const v = window.localStorage.getItem(CLAVE_TEMA);
    return v === "oscuro" || v === "claro" || v === "sistema" ? v : "sistema";
  } catch {
    return "sistema"; // almacenamiento bloqueado
  }
}

export function guardarTema(preferencia: PreferenciaTema): void {
  try {
    window.localStorage.setItem(CLAVE_TEMA, preferencia);
  } catch {
    /* sin almacenamiento, la elección dura mientras la página esté abierta */
  }
}

function sistemaPrefiereClaro(): boolean {
  try {
    return typeof window.matchMedia === "function" && window.matchMedia(CONSULTA_CLARO).matches;
  } catch {
    return false;
  }
}

/** El tema que se ve para una preferencia. Sin dato del sistema, oscuro. */
export function resolverTema(preferencia: PreferenciaTema, sistemaClaro: boolean): Tema {
  if (preferencia === "sistema") return sistemaClaro ? "claro" : "oscuro";
  return preferencia;
}

let actual: PreferenciaTema = "sistema";
let vigilando = false;

function aplicar(): void {
  document.documentElement.dataset.tema = resolverTema(actual, sistemaPrefiereClaro());
}

/** Aplica el tema guardado y sigue los cambios del sistema mientras la elección sea «Sistema». */
export function iniciarTema(): void {
  actual = leerTema();
  aplicar();
  if (vigilando || typeof window.matchMedia !== "function") return;
  try {
    window.matchMedia(CONSULTA_CLARO).addEventListener("change", () => {
      if (actual === "sistema") aplicar();
    });
    vigilando = true;
  } catch {
    /* sin matchMedia no hay seguimiento del sistema */
  }
}

/** Cambia el tema, lo recuerda y lo aplica de inmediato. */
export function fijarTema(preferencia: PreferenciaTema): void {
  actual = preferencia;
  guardarTema(preferencia);
  aplicar();
}
