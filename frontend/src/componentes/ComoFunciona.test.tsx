import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ComoFunciona } from "./ComoFunciona";

test("abierta: cuatro pasos numerados y en lenguaje simple", () => {
  render(<ComoFunciona abiertaAlInicio />);
  const pasos = screen.getAllByRole("listitem").map((li) => li.textContent);
  expect(pasos).toEqual(["1Wazuh genera la alerta.",
    "2SARA investiga con 5 diligencias de solo lectura.",
    "3SARA sugiere una prioridad y muestra sus motivos.",
    "4El analista decide y queda registrado."]);
});

test("se pliega y se despliega, y lo anuncia con aria-expanded", async () => {
  render(<ComoFunciona abiertaAlInicio={false} />);
  const boton = screen.getByRole("button", { name: /Cómo funciona/ });
  expect(boton).toHaveAttribute("aria-expanded", "false");
  expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
  const u = userEvent.setup();
  await u.click(boton);
  expect(boton).toHaveAttribute("aria-expanded", "true");
  expect(screen.getAllByRole("listitem")).toHaveLength(4);
});
