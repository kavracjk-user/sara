"""Conexión a PostgreSQL con credenciales de entorno (RNF-04): nunca en el código."""
from __future__ import annotations

import os
from typing import Mapping, Optional

import psycopg

VARIABLES = ("POSTGRES_USER", "POSTGRES_PASSWORD", "POSTGRES_DB")
BASE_DEMO = "sara_demo"


def nombre_de_base(env: Mapping[str, str]) -> str:
    """SARA_ENTORNO=demo usa SIEMPRE sara_demo, diga lo que diga POSTGRES_DB; sin
    SARA_ENTORNO (o «evaluacion»), POSTGRES_DB. Otro valor es un error: no se adivina."""
    entorno = (env.get("SARA_ENTORNO") or "").strip()
    if entorno == "demo":
        return BASE_DEMO
    if entorno not in ("", "evaluacion"):
        raise RuntimeError("SARA_ENTORNO debe estar vacío, «evaluacion» o «demo».")
    return env["POSTGRES_DB"]


def parametros(env: Optional[Mapping[str, str]] = None) -> dict[str, str]:
    env = os.environ if env is None else env
    faltan = [v for v in VARIABLES if not env.get(v)]
    if faltan:
        raise RuntimeError("Faltan variables de entorno de PostgreSQL: " + ", ".join(faltan))
    return {
        "host": env.get("POSTGRES_HOST", "127.0.0.1"),
        "port": env.get("POSTGRES_PORT", "5432"),
        "dbname": nombre_de_base(env),
        "user": env["POSTGRES_USER"],
        "password": env["POSTGRES_PASSWORD"],
    }


def conectar(env: Optional[Mapping[str, str]] = None, **kw) -> psycopg.Connection:
    return psycopg.connect(**parametros(env), connect_timeout=10, **kw)
