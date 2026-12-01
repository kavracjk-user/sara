import { readFileSync } from "node:fs";
import { join } from "node:path";
import { enPalabrasSimples, PALABRAS_SIMPLES } from "./reglas";

const RAIZ = join(__dirname, "..", "..", "..", "..");

function idsDe(archivo: string[], desde: string, hasta: string | null, patron: RegExp): string[] {
  const py = readFileSync(join(RAIZ, ...archivo), "utf-8");
  const ini = py.indexOf(desde);
  const fin = hasta === null ? py.length : py.indexOf(hasta);
  expect(ini, `no se encontró «${desde}»`).toBeGreaterThan(-1);
  return [...py.slice(ini, fin).matchAll(patron)].map((m) => m[1]!);
}

test("el mapa cubre exactamente las reglas catalogadas del backend (evaluación y demo)", () => {
  const catalogadas = idsDe(["backend", "sara", "adaptadores", "wazuh", "normalizer.py"],
    "REGLAS_CATALOGADAS: dict", "GRUPOS_CAMBIO_ARCHIVOS =", /^\s*"(\d+)": TipoAlerta/gm);
  const demo = idsDe(["backend", "sara", "adaptadores", "wazuh", "catalogo_demo.py"],
    "REGLAS_DEMO: dict", "def activo", /^\s*"(\d+)": TipoAlerta/gm);
  expect(catalogadas).toHaveLength(8);
  expect(demo).toEqual(["100101"]);
  expect(Object.keys(PALABRAS_SIMPLES).sort()).toEqual([...catalogadas, ...demo].sort());
});

test("las nueve reglas del catálogo tienen un resumen en español, sobrio y no vacío", () => {
  for (const id of ["5760", "5763", "40112", "550", "554", "553", "86601", "4151", "100101"]) {
    const texto = enPalabrasSimples(id);
    expect(texto, id).toBeTruthy();
    expect(texto!.trim().length, id).toBeGreaterThan(20);
    expect(texto, id).not.toMatch(/no tiene un resumen/i);
    expect(texto, id).not.toMatch(/[!¡]/);
  }
});

test("100101 describe la inundación de peticiones web desde una misma IP", () => {
  const texto = enPalabrasSimples("100101")!;
  expect(texto).toMatch(/peticiones web/);
  expect(texto).toMatch(/misma dirección/);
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
