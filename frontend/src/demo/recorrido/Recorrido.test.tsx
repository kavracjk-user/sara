import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../../App";
import { ClienteDemo } from "../clienteDemo";
import { PASOS_RECORRIDO } from "./pasos";

const sinEspera = () => Promise.resolve();

async function entrar(modoDemo = true, cliente = new ClienteDemo(sinEspera)) {
  window.history.pushState({}, "", "/casos");
  render(<App modoDemo={modoDemo} crearCliente={() => cliente} />);
  const u = userEvent.setup();
  await u.type(screen.getByLabelText("Seudónimo de analista"), "analista-01");
  await u.type(screen.getByLabelText("Clave de API"), "x");
  await u.click(screen.getByRole("button", { name: "Entrar" }));
  await screen.findByRole("table");
  return { u, cliente };
}

const foco = () => document.querySelector(".recorrido-foco");

test("fuera de la demo no hay recorrido ni restablecer", async () => {
  await entrar(false);
  expect(screen.queryByRole("button", { name: /Recorrido/ })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Restablecer/ })).not.toBeInTheDocument();
});

test("recorre los 7 pasos con el teclado y resalta cada parte", async () => {
  const { u } = await entrar();
  await u.click(screen.getByRole("button", { name: "Recorrido de 2 minutos" }));
  const dialogo = screen.getByRole("dialog");
  expect(dialogo).toHaveFocus();
  expect(PASOS_RECORRIDO).toHaveLength(7);
  for (const [i, paso] of PASOS_RECORRIDO.entries()) {
    expect(within(dialogo).getByText(`Recorrido · paso ${i + 1} de 7`)).toBeInTheDocument();
    expect(within(dialogo).getByRole("heading", { name: paso.titulo })).toBeInTheDocument();
    await waitFor(() => expect(foco()?.matches(paso.selector)).toBe(true), { timeout: 4000 });
    expect(window.location.pathname).toBe(paso.ruta);
    expect(document.querySelectorAll(".recorrido-foco")).toHaveLength(1);
    if (i < PASOS_RECORRIDO.length - 1) await u.keyboard("{ArrowRight}");
  }
  await u.keyboard("{ArrowLeft}");
  expect(within(dialogo).getByText("Recorrido · paso 6 de 7")).toBeInTheDocument();
}, 30000);

test("Escape lo cierra, quita el resaltado y devuelve el foco al botón", async () => {
  const { u } = await entrar();
  const boton = screen.getByRole("button", { name: "Recorrido de 2 minutos" });
  await u.click(boton);
  await waitFor(() => expect(foco()).not.toBeNull());
  await u.keyboard("{Escape}");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(foco()).toBeNull();
  expect(boton).toHaveFocus();
});

test("botones Anterior, Siguiente y Salir", async () => {
  const { u } = await entrar();
  await u.click(screen.getByRole("button", { name: "Recorrido de 2 minutos" }));
  expect(screen.getByRole("button", { name: "Anterior" })).toBeDisabled();
  await u.click(screen.getByRole("button", { name: "Siguiente" }));
  expect(screen.getByRole("heading", { name: "Lo que falta revisar" })).toBeInTheDocument();
  await u.click(screen.getByRole("button", { name: "Salir (Esc)" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("restablecer devuelve las decisiones y los casos al estado inicial", async () => {
  const { u, cliente } = await entrar();
  await cliente.decidir("demo-0001", { decision: "escalar", prioridad_considerada: "Alta",
    justificacion: "Decisión ficticia de la defensa.", analista: "analista-01" });
  await cliente.investigar("DEMO-NUEVA-1");
  expect((await cliente.listarCasos()).total).toBe(9);
  await u.click(screen.getByRole("button", { name: "Restablecer datos de demostración" }));
  expect(await screen.findByText("Datos de demostración restablecidos.")).toBeInTheDocument();
  expect((await cliente.listarCasos()).total).toBe(8);
  expect((await cliente.obtenerCaso("demo-0001")).decisiones).toEqual([]);
  expect((await cliente.obtenerCaso("demo-0001")).t1).toBeNull();
  expect((await cliente.obtenerCaso("demo-0002")).decisiones).toHaveLength(1);
  await waitFor(() => expect(screen.getByText("8 casos", { selector: "strong" })).toBeInTheDocument());
});

test("restablecer desde un expediente vuelve a la lista", async () => {
  const { u } = await entrar();
  await u.click(screen.getByRole("link", { name: "C-0003" }));
  await screen.findByRole("article");
  await u.click(screen.getByRole("button", { name: "Restablecer datos de demostración" }));
  expect(await screen.findByRole("table")).toBeInTheDocument();
  expect(window.location.pathname).toBe("/casos");
});
