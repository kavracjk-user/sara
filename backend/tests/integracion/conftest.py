"""Pruebas de integración: necesitan el laboratorio de lab/wazuh levantado.

Se ejecutan aparte:  cd backend && python -m pytest -m integracion -q
NUNCA usan la base de evaluación: trabajan en «sara_pruebas» (se crea sola), o en la que
diga SARA_PRUEBAS_BASE, que debe terminar en «_pruebas». POSTGRES_DB se ignora.
Si falta la configuración o el indexador no responde, se OMITEN con el motivo a la
vista: una prueba omitida no es una prueba aprobada.
"""
from __future__ import annotations

import base64
import json
import os
import re
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any, Optional

import pytest

from sara.adaptadores.wazuh.tls import abridor, contexto_tls

RAIZ_REPO = Path(__file__).resolve().parents[3]
VARIABLES = ("WAZUH_INDEXER_URL", "WAZUH_INDEXER_USER", "WAZUH_INDEXER_PASS", "WAZUH_CA_CERT")
OPCIONALES = ("WAZUH_INDEXER_TLS_NOMBRE",)


def _cargar_env() -> dict[str, str]:
    valores: dict[str, str] = {}
    ruta = RAIZ_REPO / ".env"
    if ruta.exists():
        for linea in ruta.read_text(encoding="utf-8").splitlines():
            linea = linea.strip()
            if linea and not linea.startswith("#") and "=" in linea:
                clave, _, valor = linea.partition("=")
                valores[clave.strip()] = valor.strip().strip('"').strip("'")
    for v in VARIABLES + OPCIONALES:
        if os.environ.get(v):
            valores[v] = os.environ[v]
    return valores


class ClienteLector:
    """Cliente HTTP mínimo con las credenciales del usuario de solo consulta."""

    def __init__(self, url: str, usuario: str, clave: str, ca: Path,
                 nombre_tls: Optional[str] = None) -> None:
        self.url = url.rstrip("/")
        self.usuario = usuario
        self._auth = "Basic " + base64.b64encode(f"{usuario}:{clave}".encode()).decode()
        self._abrir = abridor(contexto_tls(str(ca)), nombre_tls)

    def pedir(self, metodo: str, ruta: str, cuerpo: Optional[Any] = None,
              ndjson: Optional[str] = None) -> tuple[int, str]:
        """Devuelve (código HTTP, cuerpo). No lanza por 4xx/5xx."""
        datos = None
        tipo = "application/json"
        if ndjson is not None:
            datos, tipo = ndjson.encode(), "application/x-ndjson"
        elif cuerpo is not None:
            datos = json.dumps(cuerpo).encode()
        req = urllib.request.Request(
            f"{self.url}/{ruta.lstrip('/')}", data=datos, method=metodo,
            headers={"Content-Type": tipo, "Authorization": self._auth})
        try:
            with self._abrir(req, timeout=10) as r:
                return r.status, r.read().decode(errors="replace")
        except urllib.error.HTTPError as e:
            return e.code, e.read().decode(errors="replace")


@pytest.fixture(scope="session")
def lector() -> ClienteLector:
    env = _cargar_env()
    faltan = [v for v in VARIABLES if not env.get(v) or env[v].startswith("cambia-")]
    if faltan:
        pytest.skip("Sin configuración del laboratorio en .env: " + ", ".join(faltan))
    ca = (RAIZ_REPO / env["WAZUH_CA_CERT"]).resolve()
    if not ca.exists():
        pytest.skip(f"No existe el certificado de la CA: {ca}")
    cliente = ClienteLector(env["WAZUH_INDEXER_URL"], env["WAZUH_INDEXER_USER"],
                            env["WAZUH_INDEXER_PASS"], ca, env.get("WAZUH_INDEXER_TLS_NOMBRE"))
    try:
        cliente.pedir("GET", "/")
    except (urllib.error.URLError, OSError) as e:
        pytest.skip(f"El indexador no responde en {cliente.url}: {e}")
    return cliente


@pytest.fixture(scope="session")
def indexador(lector):
    """El adaptador real de SARA con el usuario de solo consulta (no el administrador)."""
    from sara.adaptadores.wazuh.indexador import IndexadorWazuh

    env = _cargar_env()
    return IndexadorWazuh(env["WAZUH_INDEXER_URL"], env["WAZUH_INDEXER_USER"],
                          env["WAZUH_INDEXER_PASS"],
                          str((RAIZ_REPO / env["WAZUH_CA_CERT"]).resolve()),
                          nombre_tls=env.get("WAZUH_INDEXER_TLS_NOMBRE"))


BASE_DE_PRUEBAS = "sara_pruebas"


def base_de_pruebas() -> str:
    nombre = os.environ.get("SARA_PRUEBAS_BASE", BASE_DE_PRUEBAS)
    if not re.fullmatch(r"[a-z][a-z0-9_]*_pruebas", nombre):
        pytest.fail("SARA_PRUEBAS_BASE debe terminar en «_pruebas»: las pruebas de "
                    "integración borran datos y no pueden usar otra base.")
    return nombre


def _apuntar_a_pruebas(env) -> None:
    for v in ("POSTGRES_USER", "POSTGRES_PASSWORD", "POSTGRES_HOST", "POSTGRES_PORT"):
        if os.environ.get(v):
            env[v] = os.environ[v]
    env["POSTGRES_DB"] = base_de_pruebas()
    env.pop("SARA_ENTORNO", None)


def _asegurar_base(env) -> None:
    """Crea la base de pruebas con el esquema y el catálogo si no existe, y aplica las
    migraciones (idempotentes). Solo se conecta a «postgres» y a la base de pruebas."""
    from sara.adaptadores.postgres import conexion

    nombre = env["POSTGRES_DB"]
    with conexion.conectar({**env, "POSTGRES_DB": "postgres"}, autocommit=True) as con:
        existe = con.execute("SELECT 1 FROM pg_database WHERE datname = %s",
                             (nombre,)).fetchone()
        if not existe:
            con.execute(f'CREATE DATABASE "{nombre}"')
    sql = RAIZ_REPO / "backend" / "sql"
    archivos = [sql / "schema.sql", *sorted((sql / "migraciones").glob("*.sql")),
                sql / "seed_catalogo_anexo_c.sql"]
    with conexion.conectar(env, autocommit=True) as con:
        for archivo in archivos:
            con.execute(archivo.read_text(encoding="utf-8"))


@pytest.fixture(scope="session")
def conectar_pg():
    """Conexión a la base de PRUEBAS en el PostgreSQL del Compose raíz. Se omite si no
    responde."""
    env = EntornoOculto(_cargar_env())
    _apuntar_a_pruebas(env)
    try:
        _asegurar_base(env)
    except Exception as e:  # sin contenedor, sin credenciales...
        pytest.skip(f"PostgreSQL de SARA no responde: {type(e).__name__}")
    return _ConectarPG(env)


class _ConectarPG:
    """Llama a conexion.conectar con el entorno, sin mostrar las claves en los
    informes de pytest (un partial con el dict las imprimía al fallar)."""

    def __init__(self, env: dict[str, str]) -> None:
        self.__env = env

    def __call__(self, **kw):
        from sara.adaptadores.postgres import conexion
        return conexion.conectar(self.__env, **kw)

    def a_base(self, nombre: str) -> "_ConectarPG":
        """Misma conexión a otra base del mismo servidor (pruebas de migraciones)."""
        return _ConectarPG({**self.__env, "POSTGRES_DB": nombre})

    def __repr__(self) -> str:
        return "<conexión PostgreSQL de SARA (credenciales ocultas)>"


class EntornoOculto(dict):
    """Entorno del laboratorio para crear la API real. Su repr no muestra valores, así
    que una prueba que falle no puede imprimir credenciales."""

    def __repr__(self) -> str:
        return f"<entorno del laboratorio: {len(self)} variables (valores ocultos)>"

    __str__ = __repr__


@pytest.fixture
def entorno_lab(lector, conectar_pg):
    """Variables de .env más una clave de API SOLO para estas pruebas (no se escribe en
    .env). Requiere Wazuh y PostgreSQL disponibles (si no, se omite)."""
    import secrets

    env = EntornoOculto(_cargar_env())
    _apuntar_a_pruebas(env)
    env["API_KEY_SARA"] = "prueba-" + secrets.token_urlsafe(24)
    return env
