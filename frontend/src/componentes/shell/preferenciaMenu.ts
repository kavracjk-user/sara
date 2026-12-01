/** Preferencia del menú. Solo guarda «expandido» o «contraido»: ningún dato de sesión. */
export type EstadoMenu = "expandido" | "contraido";
export const CLAVE_MENU = "sara.menu";

export function leerPreferencia(): EstadoMenu | null {
  try {
    const v = window.localStorage.getItem(CLAVE_MENU);
    return v === "expandido" || v === "contraido" ? v : null;
  } catch {
    return null; // almacenamiento bloqueado: se usa el valor de la anchura
  }
}

export function guardarPreferencia(estado: EstadoMenu): void {
  try {
    window.localStorage.setItem(CLAVE_MENU, estado);
  } catch {
    /* sin almacenamiento, la elección dura mientras la página esté abierta */
  }
}
