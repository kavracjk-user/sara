"""Ingesta de alertas nuevas (fase 4b) sin servicios: fuente simulada con alertas reales
del laboratorio (tests/fixtures) y repositorios en memoria."""
import json
import threading
from pathlib import Path

import pytest

from sara.adaptadores.wazuh.normalizer import REGLAS_CATALOGADAS, normalizar
from sara.aplicacion.ingesta import ResumenIngesta, ingerir, iniciar_desde_ahora
from sara.aplicacion.pipeline import PASO_LECTURA, investigar
from sara.dominio.models import (Activo, Caso, Estado, Importancia, Nivel, RegistroPaso,
                                 VistaComun, ahora)
from sara.puertos import AlertaNueva, MarcaIngesta

FIXTURES = Path(__file__).parent / "fixtures"
CATALOGO = {"001": Activo("001", "srv-web", "Servidor web de pruebas", Importancia.ALTA),
            "002": Activo("002", "srv-bd", "Base de datos de pruebas", Importancia.ALTA)}


def cargar(nombre):
    return json.loads((FIXTURES / f"{nombre}.json").read_text(encoding="utf-8"))


class FuenteFalsa:
    def __init__(self, docs):
        self.docs = docs                                 # en orden de marca de tiempo
        self.pedidos = []

    def ultima_marca(self):
        if not self.docs:
            return None
        return MarcaIngesta((len(self.docs) - 1,), self.docs[-1]["timestamp"])

    def alertas_despues_de(self, marca, lote):
        self.pedidos.append((marca, lote))
        inicio = 0 if marca is None else marca.orden[0] + 1
        return [AlertaNueva(d["_id"], d["rule"]["id"], d["timestamp"], (i,))
                for i, d in enumerate(self.docs)][inicio:inicio + lote]


class MarcasMemoria:
    def __init__(self):
        self.marcas = {}

    def leer_marca(self, nombre):
        return self.marcas.get(nombre)

    def guardar_marca(self, nombre, marca):
        self.marcas[nombre] = marca


class RepoMemoria:
    def __init__(self):
        self.casos = {}

    def numero_caso(self, id_alerta):
        return list(self.casos).index(id_alerta) + 1 if id_alerta in self.casos else None


def investigador(docs, repo, falla=()):
    por_id = {d["_id"]: d for d in docs}

    def investigar_(id_alerta):
        if id_alerta in falla:
            raise ConnectionError(f"falla simulada con clave secreta-xyz para {id_alerta}")
        doc = por_id.get(id_alerta)
        if doc is None:
            return Caso(vista=VistaComun(id_alerta=id_alerta), pasos=[RegistroPaso(
                PASO_LECTURA, Estado.SIN_RESULTADO, ahora(), ahora())])
        caso = investigar(doc, CATALOGO, normalizar, id_alerta=id_alerta)
        caso.pasos.insert(0, RegistroPaso(PASO_LECTURA, Estado.CON_RESULTADO, ahora(), ahora()))
        repo.casos[id_alerta] = caso
        return caso

    return investigar_


@pytest.fixture
def docs():
    sin_regla = cargar("auth_5760") | {"_id": "otra-regla", "rule": {"id": "501", "level": 3}}
    agente_099 = cargar("red_86601_suricata") | {"_id": "del-099",
                                                 "agent": {"id": "099", "name": "pc-nuevo"}}
    return [cargar("auth_5760"), sin_regla, cargar("fim_550"), cargar("red_4151_firewall"),
            agente_099]


def test_primera_pasada_crea_y_cuenta_las_omitidas(docs):
    fuente, marcas, repo = FuenteFalsa(docs), MarcasMemoria(), RepoMemoria()
    r = ingerir(fuente, marcas, repo, investigador(docs, repo), REGLAS_CATALOGADAS)
    assert (r.leidas, r.creadas, r.omitidas_por_regla, r.ya_existentes, r.con_error) == \
        (5, 4, 1, 0, 0)
    assert r.omitidas_por_regla_detalle == {"501": 1}
    assert r.creados == [d["_id"] for d in docs if d["_id"] != "otra-regla"]
    assert marcas.marcas["wazuh-alertas"].orden == (4,)       # la marca avanzó al final


def test_segunda_pasada_no_crea_nada(docs):
    fuente, marcas, repo = FuenteFalsa(docs), MarcasMemoria(), RepoMemoria()
    ingerir(fuente, marcas, repo, investigador(docs, repo), REGLAS_CATALOGADAS)
    r = ingerir(fuente, marcas, repo, investigador(docs, repo), REGLAS_CATALOGADAS)
    assert (r.leidas, r.creadas) == (0, 0)                     # nada nuevo tras la marca
    marcas.marcas.clear()                                      # desde el principio otra vez
    r = ingerir(fuente, marcas, repo, investigador(docs, repo), REGLAS_CATALOGADAS)
    assert (r.creadas, r.ya_existentes, r.omitidas_por_regla) == (0, 4, 1)


def test_un_fallo_no_detiene_el_lote_y_la_marca_para_antes_del_fallo(docs):
    fuente, marcas, repo = FuenteFalsa(docs), MarcasMemoria(), RepoMemoria()
    falla = {docs[2]["_id"]}                                   # fim_550, tercera alerta
    r = ingerir(fuente, marcas, repo, investigador(docs, repo, falla), REGLAS_CATALOGADAS,
                ocultar=lambda t: t.replace("secreta-xyz", "[oculto]"))
    assert (r.creadas, r.con_error) == (3, 1)                  # siguió con las demás
    assert r.errores == [{"id": docs[2]["_id"], "error":
                          f"ConnectionError: falla simulada con clave [oculto] para {docs[2]['_id']}"}]
    assert marcas.marcas["wazuh-alertas"].orden == (1,)        # antes del fallo
    # La siguiente ejecución reintenta la fallida y omite las ya creadas.
    r2 = ingerir(fuente, marcas, repo, investigador(docs, repo), REGLAS_CATALOGADAS)
    assert (r2.creadas, r2.ya_existentes, r2.con_error) == (1, 2, 0)
    assert marcas.marcas["wazuh-alertas"].orden == (4,)


def test_lote_maximo(docs):
    fuente, marcas, repo = FuenteFalsa(docs), MarcasMemoria(), RepoMemoria()
    r = ingerir(fuente, marcas, repo, investigador(docs, repo), REGLAS_CATALOGADAS, lote=2)
    assert r.leidas == 2 and fuente.pedidos == [(None, 2)]
    with pytest.raises(ValueError):
        ingerir(fuente, marcas, repo, investigador(docs, repo), REGLAS_CATALOGADAS, lote=0)


def test_alerta_que_ya_no_esta_cuenta_como_error(docs):
    fuente, marcas, repo = FuenteFalsa(docs[:1]), MarcasMemoria(), RepoMemoria()
    r = ingerir(fuente, marcas, repo, investigador([], repo), REGLAS_CATALOGADAS)
    assert r.con_error == 1 and "ya no está" in r.errores[0]["error"]


def test_alerta_del_099_queda_informacion_insuficiente(docs):
    fuente, marcas, repo = FuenteFalsa(docs), MarcasMemoria(), RepoMemoria()
    ingerir(fuente, marcas, repo, investigador(docs, repo), REGLAS_CATALOGADAS)
    assert repo.casos["del-099"].prioridad.nivel is Nivel.INSUFICIENTE


def test_solo_las_reglas_pedidas(docs):
    fuente, marcas, repo = FuenteFalsa(docs), MarcasMemoria(), RepoMemoria()
    r = ingerir(fuente, marcas, repo, investigador(docs, repo), ["5760"])
    assert (r.creadas, r.omitidas_por_regla) == (1, 4)
    assert r.omitidas_por_regla_detalle == {"501": 1, "550": 1, "4151": 1, "86601": 1}


# ---------- configuración y comando ----------
def test_configuracion_por_defecto_y_por_entorno():
    ingesta = pytest.importorskip("sara.interfaces.ingesta")
    assert ingesta.configuracion({}) == (sorted(REGLAS_CATALOGADAS), 100)
    assert ingesta.configuracion({"SARA_REGLAS_INGESTA": " 5760, 550 ,5760",
                                  "SARA_INGESTA_LOTE": "7"}) == (["550", "5760"], 7)
    for malo in ({"SARA_REGLAS_INGESTA": "5760;x"}, {"SARA_INGESTA_LOTE": "0"},
                 {"SARA_INGESTA_LOTE": "mucho"}, {"SARA_INGESTA_LOTE": "1001"}):
        with pytest.raises(ValueError):
            ingesta.configuracion(malo)


def test_reglas_catalogadas_son_las_confirmadas_en_la_corrida():
    assert sorted(REGLAS_CATALOGADAS, key=int) == ["550", "553", "554", "4151", "5760", "5763",
                                                   "40112", "86601"]


def test_comando_exige_un_modo():
    ingesta = pytest.importorskip("sara.interfaces.ingesta")
    with pytest.raises(SystemExit):
        ingesta.main([])
    with pytest.raises(SystemExit):
        ingesta.main(["--una-vez", "--bucle"])
    assert ingesta.main(["--una-vez"], env={"SARA_INGESTA_LOTE": "0"}) == 2


# ---------- reintentos acotados ----------
class FallosMemoria:
    def __init__(self):
        self.filas = {}

    def registrar(self, nombre, id_alerta, regla_id, error):
        fila = self.filas.setdefault((nombre, id_alerta),
                                     {"intentos": 0, "saltada": False, "regla": regla_id})
        fila["intentos"] += 1
        fila["error"] = error
        return fila["intentos"]

    def marcar_saltada(self, nombre, id_alerta):
        self.filas[(nombre, id_alerta)]["saltada"] = True

    def limpiar(self, nombre, id_alerta):
        self.filas.pop((nombre, id_alerta), None)


def _con_limite(docs, falla, **kw):
    fuente, marcas, repo = FuenteFalsa(docs), MarcasMemoria(), RepoMemoria()
    fallos = FallosMemoria()

    def correr(sigue_fallando=True):
        return ingerir(fuente, marcas, repo,
                       investigador(docs, repo, falla if sigue_fallando else ()),
                       REGLAS_CATALOGADAS, fallos=fallos,
                       ocultar=lambda t: t.replace("secreta-xyz", "[oculto]"), **kw)

    return correr, marcas, repo, fallos


def test_tras_k_intentos_la_alerta_se_salta_y_la_marca_avanza(docs):
    mala = docs[2]["_id"]
    correr, marcas, repo, fallos = _con_limite(docs, {mala}, max_intentos=3)
    for intento in (1, 2):
        r = correr()
        assert r.saltadas == [] and marcas.marcas["wazuh-alertas"].orden == (1,), intento
    r = correr()
    assert [s["id"] for s in r.saltadas] == [mala]
    assert marcas.marcas["wazuh-alertas"].orden == (4,)          # ya no la frena
    fila = fallos.filas[("wazuh-alertas", mala)]
    assert fila["intentos"] == 3 and fila["saltada"] and fila["regla"] == "550"
    assert "secreta-xyz" not in fila["error"] + r.saltadas[0]["error"]
    assert mala not in repo.casos and correr().leidas == 0


def test_si_se_recupera_antes_de_k_se_crea_y_se_olvida_el_fallo(docs):
    mala = docs[2]["_id"]
    correr, marcas, repo, fallos = _con_limite(docs, {mala}, max_intentos=3)
    correr()
    r = correr(sigue_fallando=False)
    assert r.creadas == 1 and mala in repo.casos and fallos.filas == {}


def test_con_un_intento_se_salta_a_la_primera(docs):
    correr, marcas, _, _ = _con_limite(docs, {docs[0]["_id"]}, max_intentos=1)
    assert len(correr().saltadas) == 1 and marcas.marcas["wazuh-alertas"].orden == (4,)


@pytest.mark.parametrize("comprobar", [lambda: False, lambda: 1 / 0])
def test_dependencia_caida_no_cuenta_como_intento(docs, comprobar):
    mala = docs[2]["_id"]
    correr, marcas, repo, fallos = _con_limite(docs, {mala}, max_intentos=1,
                                               dependencias_ok=comprobar)
    for _ in range(5):
        r = correr()
    assert r.dependencia_no_disponible and r.saltadas == [] and fallos.filas == {}
    assert marcas.marcas["wazuh-alertas"].orden == (1,)
    assert docs[3]["_id"] not in repo.casos                       # el lote se detuvo


def test_desde_ahora_solo_entran_las_posteriores(docs):
    fuente, marcas, repo = FuenteFalsa(docs[:3]), MarcasMemoria(), RepoMemoria()
    iniciar_desde_ahora(fuente, marcas)
    assert ingerir(fuente, marcas, repo, investigador(docs, repo), REGLAS_CATALOGADAS).leidas == 0
    fuente.docs = docs                                            # llegan dos nuevas
    r = ingerir(fuente, marcas, repo, investigador(docs, repo), REGLAS_CATALOGADAS)
    assert r.creados == [docs[3]["_id"], docs[4]["_id"]]


def test_desde_ahora_con_indice_vacio_no_toca_la_marca(docs):
    marcas = MarcasMemoria()
    assert iniciar_desde_ahora(FuenteFalsa([]), marcas) is None and marcas.marcas == {}


# ---------- bucle ----------
def test_bucle_resume_cada_ciclo_sigue_tras_un_error_y_para():
    ingesta = pytest.importorskip("sara.interfaces.ingesta")
    parar, lineas, ciclos = threading.Event(), [], []

    def un_ciclo():
        ciclos.append(1)
        if len(ciclos) == 1:
            raise ConnectionError("caída con secreta-xyz")
        parar.set()
        return ResumenIngesta(leidas=2, creadas=1, creados=["a1"],
                              saltadas=[{"id": "mala", "error": "x"}])

    assert ingesta.bucle(un_ciclo, 0, parar, lineas.append,
                         lambda t: t.replace("secreta-xyz", "[oculto]")) == 2
    assert "ERROR ConnectionError" in lineas[0] and "secreta-xyz" not in lineas[0]
    assert "ciclo 2: leídas=2 creadas=1" in lineas[1] and "casos=a1" in lineas[1]
    assert json.loads(lineas[2]) == {"evento": "alerta_saltada", "id": "mala", "error": "x"}


def test_bucle_con_parada_ya_pedida_no_ejecuta_nada():
    ingesta = pytest.importorskip("sara.interfaces.ingesta")
    parar = threading.Event()
    parar.set()
    assert ingesta.bucle(lambda: 1 / 0, 5, parar, lambda _t: None) == 0


def test_primera_senal_pide_parar_y_la_segunda_aborta(monkeypatch):
    ingesta = pytest.importorskip("sara.interfaces.ingesta")
    manejadores = {}
    monkeypatch.setattr(ingesta.signal, "signal", lambda s, f: manejadores.__setitem__(s, f))
    parar = threading.Event()
    ingesta.instalar_parada(parar)
    manejadores[ingesta.signal.SIGINT](None, None)
    assert parar.is_set() and ingesta.signal.SIGTERM in manejadores
    with pytest.raises(KeyboardInterrupt):
        manejadores[ingesta.signal.SIGINT](None, None)


def test_argumentos_del_bucle_y_limite_de_intentos():
    ingesta = pytest.importorskip("sara.interfaces.ingesta")
    a = ingesta.argumentos(["--bucle"])
    assert (a.cada, a.desde_ahora) == (5, False)
    assert ingesta.argumentos(["--bucle", "--cada", "2", "--desde-ahora"]).cada == 2
    with pytest.raises(SystemExit):
        ingesta.argumentos(["--bucle", "--cada", "1"])
    assert ingesta.intentos({}) == 3 and ingesta.intentos({"SARA_INGESTA_INTENTOS": "5"}) == 5
    for malo in ("0", "21", "x"):
        with pytest.raises(ValueError):
            ingesta.intentos({"SARA_INGESTA_INTENTOS": malo})


def test_omitir_cuenta_la_alerta_y_la_marca_avanza(docs):
    fuente, marcas, repo = FuenteFalsa(docs), MarcasMemoria(), RepoMemoria()
    r = ingerir(fuente, marcas, repo, investigador(docs, repo), REGLAS_CATALOGADAS,
                omitir=lambda a: a.regla_id == "5760")
    assert (r.creadas, r.omitidas_por_regla) == (3, 2)
    assert r.omitidas_por_regla_detalle == {"501": 1, "5760": 1}
    assert marcas.marcas["wazuh-alertas"].orden == (4,) and docs[0]["_id"] not in repo.casos

