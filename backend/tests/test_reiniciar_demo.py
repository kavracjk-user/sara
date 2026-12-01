"""El reinicio de la demo se niega a actuar sobre cualquier base que no sea sara_demo."""
from contextlib import contextmanager

import pytest

from sara.interfaces.reiniciar_demo import (GUARDIA_SQL, BaseNoPermitida, main,
                                            reiniciar)


class ConexionFalsa:
    def __init__(self, base, casos=3):
        self.base, self.casos, self.ejecutado = base, casos, []

    def execute(self, sql, *_):
        self.ejecutado.append(sql)
        valor = self.base if "current_database() " not in sql and \
            sql == "SELECT current_database()" else self.casos
        return type("R", (), {"fetchone": lambda _s: (valor,)})()

    @contextmanager
    def transaction(self):
        yield

    def __enter__(self):
        return self

    def __exit__(self, *_):
        return False


def destructivas(con):
    return [s for s in con.ejecutado if "TRUNCATE" in s or "setval" in s or "DELETE" in s]


@pytest.mark.parametrize("base", ["sara", "sara_pruebas", "postgres", "SARA_DEMO",
                                  "sara_demo2", "sara_demo ", "mi_sara_demo", ""])
def test_cualquier_otra_base_se_rechaza_antes_de_tocar_nada(base):
    con = ConexionFalsa(base)
    with pytest.raises(BaseNoPermitida):
        reiniciar(con)
    assert con.ejecutado == ["SELECT current_database()"]


def test_en_sara_demo_pone_la_guardia_sql_antes_de_borrar():
    con = ConexionFalsa("sara_demo", casos=7)
    assert reiniciar(con) == 7
    assert con.ejecutado.index(GUARDIA_SQL) < con.ejecutado.index(destructivas(con)[0])
    assert "current_database() <> 'sara_demo'" in GUARDIA_SQL
    assert "activo" not in destructivas(con)[0]                    # el catálogo se queda


def _correr(argv, env, respuesta="sara_demo", base="sara_demo"):
    abiertas = []

    def abrir(e, **_kw):
        abiertas.append(ConexionFalsa(base))
        return abiertas[-1]

    return main(argv, env, abrir, lambda _p: respuesta), abiertas


DEMO = {"SARA_ENTORNO": "demo", "POSTGRES_DB": "sara"}


@pytest.mark.parametrize("env", [{}, {"POSTGRES_DB": "sara_demo"},
                                 {"SARA_ENTORNO": "evaluacion", "POSTGRES_DB": "sara_demo"}])
def test_sin_entorno_demo_ni_siquiera_se_conecta(env):
    codigo, abiertas = _correr(["--confirmar", "sara_demo"], env)
    assert codigo == 2 and abiertas == []


@pytest.mark.parametrize("argv,respuesta", [([], ""), ([], "si"), ([], "sara"),
                                            (["--confirmar", "sara"], "sara_demo")])
def test_sin_la_confirmacion_exacta_no_se_conecta(argv, respuesta):
    codigo, abiertas = _correr(argv, DEMO, respuesta)
    assert codigo == 2 and abiertas == []


def test_aunque_confirmen_si_la_base_conectada_es_otra_no_borra():
    codigo, abiertas = _correr([], DEMO, base="sara")
    assert codigo == 2 and destructivas(abiertas[0]) == []


def test_con_confirmacion_en_sara_demo_borra():
    codigo, abiertas = _correr([], DEMO)
    assert codigo == 0 and destructivas(abiertas[0])
