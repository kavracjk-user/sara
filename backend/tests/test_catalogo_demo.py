"""Catálogo de demostración: con el interruptor apagado todo es como antes; encendido,
solo en el entorno de demo. Usa una alerta 100101 REAL del laboratorio."""
import json
from pathlib import Path

import pytest

from sara.adaptadores.postgres.conexion import nombre_de_base
from sara.adaptadores.wazuh.catalogo_demo import (REGLAS_DEMO, filtro_de_omision,
                                                  normalizador, omisiones,
                                                  reglas_catalogadas)
from sara.adaptadores.wazuh.normalizer import REGLAS_CATALOGADAS, normalizar
from sara.aplicacion.pipeline import investigar
from sara.dominio.models import Activo, Importancia, Nivel, TipoAlerta
from sara.puertos import AlertaNueva

FIXTURES = Path(__file__).parent / "fixtures"
CATALOGO = {"001": Activo("001", "srv-web", "Servidor web de pruebas", Importancia.ALTA)}
DEMO = {"SARA_ENTORNO": "demo", "SARA_CATALOGO_DEMO": "1"}
APAGADO = [{}, {"SARA_CATALOGO_DEMO": "0"}, {"SARA_ENTORNO": "demo"},
           {"SARA_CATALOGO_DEMO": "true"}, {"SARA_CATALOGO_DEMO": ""}]


def cargar(nombre):
    if nombre.startswith("web_"):  # alertas de la demo, aparte de las de la corrida
        nombre = "demo/" + nombre
    return json.loads((FIXTURES / f"{nombre}.json").read_text(encoding="utf-8"))


def test_la_alerta_web_real_trae_los_campos_que_se_usan():
    doc = cargar("web_100101")
    assert doc["rule"]["id"] == "100101" and doc["rule"]["level"] == 10
    assert doc["agent"]["name"] == "srv-web" and doc["decoder"]["name"] == "web-accesslog"
    assert doc["data"]["srcip"].startswith("10.10.0.")


@pytest.mark.parametrize("env", APAGADO)
def test_apagado_el_catalogo_y_el_normalizador_son_los_de_siempre(env):
    assert reglas_catalogadas(env) == REGLAS_CATALOGADAS
    assert normalizador(env) is normalizar
    vista = normalizador(env)(cargar("web_100101"), None)
    assert vista.tipo_alerta is TipoAlerta.DESCONOCIDO


def test_apagado_la_alerta_web_es_informacion_insuficiente():
    caso = investigar(cargar("web_100101"), CATALOGO, normalizar,
                      id_alerta=cargar("web_100101")["_id"])
    assert caso.prioridad.nivel is Nivel.INSUFICIENTE


def test_encendido_clasifica_y_usa_la_matriz_de_siempre():
    doc = cargar("web_100101")
    caso = investigar(doc, CATALOGO, normalizador(DEMO), id_alerta=doc["_id"])
    assert caso.vista.tipo_alerta is TipoAlerta.ACTIVIDAD_WEB
    assert caso.vista.campos_ausentes == []
    assert caso.vista.evidencia_minima["url"] == "/"
    assert caso.vista.evidencia_minima["metodo_http"] == "GET"
    assert caso.vista.evidencia_minima["procedencia"]["codigo_http"] == "data.id"
    # Nivel 10 => Medio; activo Alta => Media (Tabla 3.5, sin cambios).
    assert (caso.prioridad.nivel, caso.prioridad.nivel_alerta.value) == (Nivel.MEDIA, "Medio")
    assert [(i.tipo.value, i.valor) for i in caso.indicadores] == [("ip", doc["data"]["srcip"])]


def test_encendido_no_cambia_las_reglas_de_la_evaluacion():
    normal = normalizador(DEMO)
    for archivo in sorted(FIXTURES.glob("*.json")):
        if archivo.stem != "web_100101":
            doc = cargar(archivo.stem)
            assert normal(doc, doc["_id"]) == normalizar(doc, doc["_id"]), archivo.stem
    assert set(REGLAS_DEMO).isdisjoint(REGLAS_CATALOGADAS)
    assert "100101" not in REGLAS_CATALOGADAS


def test_una_regla_sin_catalogar_sigue_siendo_informacion_insuficiente_en_demo():
    doc = cargar("web_100101") | {"rule": {"id": "100999", "level": 12, "groups": ["web"]}}
    caso = investigar(doc, CATALOGO, normalizador(DEMO), id_alerta="x1")
    assert caso.prioridad.nivel is Nivel.INSUFICIENTE


@pytest.mark.parametrize("env", [{"SARA_CATALOGO_DEMO": "1"},
                                 {"SARA_CATALOGO_DEMO": "1", "SARA_ENTORNO": "evaluacion"}])
def test_el_catalogo_de_demo_se_niega_fuera_del_entorno_demo(env):
    with pytest.raises(ValueError, match="SARA_ENTORNO=demo"):
        reglas_catalogadas(env)


def test_entorno_demo_usa_siempre_sara_demo():
    assert nombre_de_base({"SARA_ENTORNO": "demo", "POSTGRES_DB": "sara"}) == "sara_demo"
    for env in ({"POSTGRES_DB": "sara"}, {"POSTGRES_DB": "sara", "SARA_ENTORNO": "evaluacion"}):
        assert nombre_de_base(env) == "sara"
    with pytest.raises(RuntimeError):
        nombre_de_base({"POSTGRES_DB": "sara", "SARA_ENTORNO": "Demo "})


def test_la_ingesta_incluye_las_reglas_de_demo_solo_en_demo():
    ingesta = pytest.importorskip("sara.interfaces.ingesta")
    assert "100101" not in ingesta.configuracion({})[0]
    assert "100101" in ingesta.configuracion(DEMO)[0]


# ---------- reglas omitidas en la demo ----------
OMITE = DEMO | {"SARA_DEMO_OMITIR_REGLAS": "5760@001+002"}


def alerta(regla, agente):
    return AlertaNueva("a", regla, None, (1,), agente)


def test_omite_la_regla_solo_en_los_agentes_indicados():
    omitir = filtro_de_omision(OMITE)
    assert [omitir(alerta("5760", a)) for a in ("001", "002", "004", "099", None)] == \
        [True, True, False, False, False]
    assert not omitir(alerta("5763", "002")) and not omitir(alerta("40112", "002"))


def test_sin_agentes_omite_en_todos_y_admite_varias():
    omitir = filtro_de_omision(DEMO | {"SARA_DEMO_OMITIR_REGLAS": " 5760 , 554@003,554@004 "})
    assert omitir(alerta("5760", "004")) and omitir(alerta("554", "003"))
    assert omitir(alerta("554", "004")) and not omitir(alerta("554", "001"))


@pytest.mark.parametrize("env", [
    {}, {"SARA_ENTORNO": "evaluacion"}, {"SARA_ENTORNO": "demo"},
    {"SARA_ENTORNO": "demo", "SARA_CATALOGO_DEMO": "0"},
])
def test_fuera_de_la_demo_la_variable_no_tiene_efecto(env):
    env = env | {"SARA_DEMO_OMITIR_REGLAS": "5760"}
    assert omisiones(env) == {} and not filtro_de_omision(env)(alerta("5760", "001"))
    ingesta = pytest.importorskip("sara.interfaces.ingesta")
    assert "5760" in ingesta.configuracion(env)[0]


@pytest.mark.parametrize("valor", ["5760@1", "x", "5760@001;002", "5760@001+"])
def test_formato_invalido_es_un_error_en_la_demo(valor):
    with pytest.raises(ValueError):
        omisiones(DEMO | {"SARA_DEMO_OMITIR_REGLAS": valor})


def test_vacia_o_una_coma_no_omiten_nada():
    for valor in ("", ",", "  "):
        assert omisiones(DEMO | {"SARA_DEMO_OMITIR_REGLAS": valor}) == {}

