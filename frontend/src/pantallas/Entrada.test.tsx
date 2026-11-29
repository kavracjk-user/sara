import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../App";
import type { ClienteSara } from "../api/cliente";
import { ErrorApi, MENSAJES } from "../api/errores";
import type { ListaCasos, Salud } from "../api/tipos";

const CLAVE = "clave-secreta-de-prueba-123";
const SALUD: Salud = { estado: "ok", dependencias: { indexador: "disponible", base_de_datos: "disponible" } };
const VACIA: ListaCasos = { pagina: 1, tamano: 1, total: 0, casos: [] };

function clienteFalso(opciones: { falla?: ErrorApi } = {}) {
  const llamadas: string[] = [];
  const cliente = {
    salud: async () => {
      llamadas.push("salud");
      if (opciones.falla) throw opciones.falla;
      return SALUD;
    },
    listarCasos: async () => {
      llamadas.push("listarCasos");
      return VACIA;
    },
  } as unknown as ClienteSara;
  return { cliente, llamadas };
}

async function entrar(analista: string, clave: string) {
  const u = userEvent.setup();
  await u.type(screen.getByLabelText("Seudónimo de analista"), analista);
  await u.type(screen.getByLabelText("Clave de API"), clave);
  await u.click(screen.getByRole("button", { name: "Entrar" }));
  return u;
}

function nadaGuardado() {
  const todo = [
    ...Object.keys(localStorage).map((k) => k + "=" + (localStorage.getItem(k) ?? "")),
    ...Object.keys(sessionStorage).map((k) => k + "=" + (sessionStorage.getItem(k) ?? "")),
    window.location.href,
    document.cookie,
  ].join("|");
  return !todo.includes(CLAVE);
}

test("entrada correcta: valida con /salud y un endpoint protegido; la clave no se guarda", async () => {
  const { cliente, llamadas } = clienteFalso();
  const claves: string[] = [];
  render(<App modoDemo={false} crearCliente={(c) => { claves.push(c); return cliente; }} />);
  await entrar("analista-01", CLAVE);
  expect(await screen.findByText(/Analista: analista-01/)).toBeInTheDocument();
  expect(llamadas.slice(0, 2)).toEqual(["salud", "listarCasos"]); // validación; luego carga la lista
  expect(claves).toEqual([CLAVE]);
  expect(nadaGuardado()).toBe(true);
  expect(document.body.innerHTML).not.toContain(CLAVE);
});

test("clave incorrecta: 401 muestra el error y no entra", async () => {
  const { cliente } = clienteFalso({ falla: new ErrorApi("no_autorizado", MENSAJES.no_autorizado, 401) });
  render(<App modoDemo={false} crearCliente={() => cliente} />);
  await entrar("analista-01", CLAVE);
  expect(await screen.findByRole("alert")).toHaveTextContent("La clave de API no es válida.");
  expect(screen.getByLabelText("Clave de API")).toHaveValue("");
  expect(screen.queryByText(/Analista:/)).not.toBeInTheDocument();
  expect(nadaGuardado()).toBe(true);
});

test("sin red: mensaje claro", async () => {
  const { cliente } = clienteFalso({ falla: new ErrorApi("red", MENSAJES.red) });
  render(<App modoDemo={false} crearCliente={() => cliente} />);
  await entrar("analista-01", CLAVE);
  expect(await screen.findByRole("alert")).toHaveTextContent("No hay respuesta del servidor");
});

test("seudónimo vacío no llama a la API", async () => {
  const { cliente, llamadas } = clienteFalso();
  render(<App modoDemo={false} crearCliente={() => cliente} />);
  await entrar("   ", CLAVE);
  expect(await screen.findByRole("alert")).toHaveTextContent("Escribe tu seudónimo");
  expect(llamadas).toEqual([]);
});

test("Salir borra la sesión y vuelve a pedir la clave", async () => {
  const { cliente } = clienteFalso();
  render(<App modoDemo={false} crearCliente={() => cliente} />);
  const u = await entrar("analista-01", CLAVE);
  await u.click(await screen.findByRole("button", { name: "Salir" }));
  await waitFor(() => expect(screen.getByLabelText("Clave de API")).toHaveValue(""));
  expect(screen.getByText(/si recargas la página/i)).toBeInTheDocument();
  expect(nadaGuardado()).toBe(true);
});
