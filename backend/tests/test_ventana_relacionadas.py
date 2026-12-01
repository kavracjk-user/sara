"""Ventana de alertas relacionadas configurable: 1 h por defecto, 2 min en la demo."""
from pathlib import Path

import pytest

from sara.adaptadores.wazuh.indexador import (VENTANA_POR_DEFECTO, IndexadorWazuh,
                                              ventana_valida)
from sara.dominio.models import VistaComun

COMPOSE = (Path(__file__).resolve().parents[2] / "docker-compose.yml").read_text(
    encoding="utf-8")
VISTA = VistaComun(id_alerta="a1", marca_tiempo="2026-12-01T04:00:00Z", agente_id="001",
                   ip_origen="10.10.0.13")


def rango_pedido(monkeypatch, entorno=None, **kw):
    if entorno is None:
        monkeypatch.delenv("SARA_VENTANA_RELACIONADAS", raising=False)
    else:
        monkeypatch.setenv("SARA_VENTANA_RELACIONADAS", entorno)
    ix = IndexadorWazuh("https://indexador.test:9200", "lector", "clave-inventada", **kw)
    pedidos = []
    monkeypatch.setattr(ix, "_buscar", lambda c: pedidos.append(c) or {"hits": {"hits": []}})
    ix.relacionadas(VISTA)
    return pedidos[0]["query"]["bool"]["filter"][0]["range"]["@timestamp"]


def limites(v):
    return {"gte": f"2026-12-01T04:00:00Z||-{v}", "lte": f"2026-12-01T04:00:00Z||+{v}"}


@pytest.mark.parametrize("entorno", [None, "", "   "])
def test_sin_la_variable_la_consulta_es_la_de_siempre(monkeypatch, entorno):
    assert rango_pedido(monkeypatch, entorno) == limites("1h")
    assert VENTANA_POR_DEFECTO == "1h"


def test_la_variable_cambia_la_ventana(monkeypatch):
    assert rango_pedido(monkeypatch, "2m") == limites("2m")


def test_lo_que_entrega_la_composicion_manda_sobre_el_proceso(monkeypatch):
    assert rango_pedido(monkeypatch, "2m", ventana="") == limites("1h")
    assert rango_pedido(monkeypatch, "5h", ventana="90s") == limites("90s")


@pytest.mark.parametrize("valor", ["1s", "90s", "2m", "1h", "24h", "1440m"])
def test_valores_validos(valor):
    assert ventana_valida(valor) == valor


@pytest.mark.parametrize("valor", ["0m", "2", "m", "2 m", "-2m", "2M", "1d", "1w", "25h",
                                   "86401s", "1.5h", "2m||+1d", "dos minutos"])
def test_un_valor_invalido_se_rechaza_con_un_mensaje_claro(monkeypatch, valor):
    with pytest.raises(ValueError, match="SARA_VENTANA_RELACIONADAS.*s, m .minutos. u h"):
        ventana_valida(valor)
    monkeypatch.setenv("SARA_VENTANA_RELACIONADAS", valor)
    with pytest.raises(ValueError, match="no es válida"):
        IndexadorWazuh("https://indexador.test:9200", "lector", "clave-inventada")


def test_la_composicion_aplica_la_de_la_demo_y_rechaza_la_invalida():
    composicion = pytest.importorskip("sara.interfaces.composicion")
    env = {"WAZUH_INDEXER_URL": "https://indexador.test:9200", "WAZUH_INDEXER_USER": "u",
           "WAZUH_INDEXER_PASS": "clave-inventada", "POSTGRES_USER": "u",
           "POSTGRES_PASSWORD": "clave-inventada", "POSTGRES_DB": "sara"}
    assert composicion.dependencias_desde_entorno(env)[0].fuente.ventana == "1h"
    demo = env | {"SARA_VENTANA_RELACIONADAS": "2m"}
    assert composicion.dependencias_desde_entorno(demo)[0].fuente.ventana == "2m"
    with pytest.raises(ValueError, match="SARA_VENTANA_RELACIONADAS"):
        composicion.dependencias_desde_entorno(env | {"SARA_VENTANA_RELACIONADAS": "ya"})


def servicio(nombre, siguiente):
    return COMPOSE[COMPOSE.index(f"\n  {nombre}:\n"):COMPOSE.index(f"\n  {siguiente}:\n")]


def test_solo_la_demo_fija_dos_minutos_en_compose():
    assert 'SARA_VENTANA_RELACIONADAS: "2m"' in servicio("api-demo", "ingesta-demo")
    assert "SARA_VENTANA_RELACIONADAS" not in servicio("api", "api-demo")
    assert "environment: *entorno-demo" in COMPOSE[COMPOSE.index("\n  ingesta-demo:\n"):]
