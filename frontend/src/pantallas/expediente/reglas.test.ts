import { readFileSync } from "node:fs";
import { join } from "node:path";
import { enPalabrasSimples, PALABRAS_SIMPLES } from "./reglas";

const RAIZ = join(__dirname, "..", "..", "..", "..");

test("el mapa cubre exactamente REGLAS_CATALOGADAS del backend", () => {
  const py = readFileSync(
    join(RAIZ, "backend", "sara", "adaptadores", "wazuh", "normalizer.py"), "utf-8");
  const bloque = py.slice(py.indexOf("REGLAS_CATALOGADAS: dict"), py.indexOf("GRUPOS_CAMBIO_ARCHIVOS ="));
  const ids = [...bloque.matchAll(/^\s*"(\d+)": TipoAlerta/gm)].map((m) => m[1]!);
  expect(ids).toHaveLength(8);
  expect(Object.keys(PALABRAS_SIMPLES).sort()).toEqual(ids.sort());
});

test("cada regla con alerta real guardada tiene su explicación", () => {
  for (const nombre of ["auth_5760", "auth_40112", "fim_550", "fim_553", "fim_554",
    "red_4151_firewall", "red_86601_dns"]) {
    const alerta = JSON.parse(readFileSync(
      join(RAIZ, "backend", "tests", "fixtures", nombre + ".json"), "utf-8"));
    expect(enPalabrasSimples(alerta.rule.id), nombre).toBeTruthy();
  }
});

test("una regla no catalogada no muestra nada", () => {
  for (const id of ["99999", "5715", "501", null, "", "toString", "constructor"]) {
    expect(enPalabrasSimples(id)).toBeNull();
  }
});
