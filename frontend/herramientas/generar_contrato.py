"""Genera fixtures con la FORMA del contrato actual de la API, para las pruebas del
frontend. Ejecuta el código del backend (sin cambiarlo) con el repositorio en memoria de
sus pruebas y alertas reales del laboratorio (backend/tests/fixtures).

NO son respuestas capturadas de una API en marcha: las alertas «relacionadas» se eligen
a mano para dar forma a la lista, y las horas de los pasos son las de la generación.
No usa .env, claves reales, base de datos ni Wazuh.

Uso, desde la raíz:  backend/.venv/Scripts/python frontend/herramientas/generar_contrato.py
"""
import json
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(RAIZ / "backend"), str(RAIZ / "backend" / "tests")]

from test_api import CABECERA, DECISION, Mundo, cargar, cliente  # noqa: E402

from sara.adaptadores.wazuh.normalizer import normalizar  # noqa: E402
from sara.puertos import AlertasRelacionadas, ResumenAlerta  # noqa: E402

SALIDA = RAIZ / "frontend" / "src" / "test" / "fixtures" / "contrato-actual"


def guardar(nombre, datos):
    (SALIDA / nombre).write_text(json.dumps(datos, ensure_ascii=False, indent=2) + "\n",
                                 encoding="utf-8", newline="\n")


def resumen(doc):
    v = normalizar(doc, doc["_id"])
    return ResumenAlerta(doc["_id"], v.regla_id, v.regla_descripcion, v.regla_nivel,
                         v.marca_tiempo, v.agente_nombre)


principal = cargar("auth_40112")
sin_contexto = cargar("red_86601_suricata")
otras = tuple(resumen(cargar(n)) for n in ("auth_5760", "fim_550"))
mundo = Mundo([principal, sin_contexto])
api = cliente(mundo)


def investigar(doc):
    r = api.post("/investigaciones", json={"id_alerta": doc["_id"]}, headers=CABECERA)
    assert r.status_code == 201, r.status_code
    return r.json()


mundo.relacionadas_fijas = AlertasRelacionadas(len(otras), otras)
investigar(principal)
mundo.relacionadas_fijas = AlertasRelacionadas(0)
investigar(sin_contexto)

guardar("lista.json", api.get("/casos", headers=CABECERA).json())
guardar("expediente.json", api.get(f"/casos/{principal['_id']}", headers=CABECERA).json())
guardar("expediente-sin-relacionadas.json",
        api.get(f"/casos/{sin_contexto['_id']}", headers=CABECERA).json())

ruta = f"/casos/{principal['_id']}/decision"
primera = api.post(ruta, json=DECISION, headers=CABECERA)
assert primera.status_code == 201, primera.status_code
repetida = api.post(ruta, json=DECISION, headers=CABECERA)
assert repetida.status_code == 409, repetida.status_code
guardar("decision-409.json", {"estado": repetida.status_code, "cuerpo": repetida.json()})
guardar("expediente-decidido.json", primera.json())
guardar("exportacion.json", api.get("/exportacion?formato=json", headers=CABECERA).json())
(SALIDA / "exportacion.csv").write_text(
    api.get("/exportacion?formato=csv", headers=CABECERA).text, encoding="utf-8", newline="\n")
print("Fixtures escritas en", SALIDA)
