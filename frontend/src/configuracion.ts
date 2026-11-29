/** Configuración de compilación (Vite). Nunca contiene secretos. */
export const API_URL: string = (import.meta.env.VITE_API_URL ?? "http://localhost:8000").replace(
  /\/+$/,
  "",
);
export const MODO_DEMO: boolean = import.meta.env.VITE_MODO_DEMO === "true";
