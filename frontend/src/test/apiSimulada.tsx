/** Para las pruebas de contrato: el ClienteHttp real sobre un fetch que sirve fixtures. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../App";
import { ClienteHttp } from "../api/cliente";

const CARPETA = join(__dirname, "fixtures");

export function leerTexto(ruta: string): string {
  return readFileSync(join(CARPETA, ruta), "utf-8");
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function leerJson<T = any>(ruta: string): T {
  return JSON.parse(leerTexto(ruta)) as T;
}

export interface Respuesta {
  estado?: number;
  cuerpo: unknown;
  texto?: string;
}

/** Rutas como «GET /casos» (sin la consulta); la exportación distingue el formato. */
export function clienteSimulado(rutas: Record<string, Respuesta>) {
  const pedidas: string[] = [];
  const fetcher = (async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(entrada));
    const consulta = url.pathname === "/exportacion" ? url.search : "";
    const clave = `${init?.method ?? "GET"} ${url.pathname}${consulta}`;
    pedidas.push(clave);
    const r = clave === "GET /salud"
      ? { cuerpo: { estado: "ok", dependencias: {} } }
      : rutas[clave];
    if (!r) throw new Error("ruta sin fixture: " + clave);
    return new Response(r.texto ?? JSON.stringify(r.cuerpo), {
      status: r.estado ?? 200, headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;
  return { cliente: new ClienteHttp("http://api.test", "clave-de-prueba", fetcher), pedidas };
}

export async function entrar(cliente: ClienteHttp, ruta = "/casos") {
  window.history.pushState({}, "", ruta);
  render(<App modoDemo={false} crearCliente={() => cliente} />);
  const u = userEvent.setup();
  await u.type(screen.getByLabelText("Seudónimo de analista"), "analista-01");
  await u.type(screen.getByLabelText("Clave de API"), "clave-de-prueba");
  await u.click(screen.getByRole("button", { name: "Entrar" }));
  return u;
}
