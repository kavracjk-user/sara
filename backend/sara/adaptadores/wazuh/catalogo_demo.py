"""Catálogo de reglas de la DEMOSTRACIÓN, separado del catálogo de la evaluación.

Solo cuenta con SARA_CATALOGO_DEMO=1, y solo se permite junto con SARA_ENTORNO=demo: así
la demostración no puede cambiar la clasificación de nada en la base de evaluación. Con
el interruptor apagado el comportamiento es el de REGLAS_CATALOGADAS, sin cambios: una
alerta de estas reglas queda «desconocido» y su prioridad, «Información insuficiente».

No cambia la matriz de prioridad (Tabla 3.5) ni los umbrales: el nivel de la regla (10)
cae en «Medio» con los mismos umbrales de siempre.
"""
from __future__ import annotations

import re
from functools import partial
from typing import Any, Callable, Mapping, Optional

from sara.adaptadores.wazuh.normalizer import REGLAS_CATALOGADAS, normalizar
from sara.dominio.models import TipoAlerta, VistaComun

INTERRUPTOR = "SARA_CATALOGO_DEMO"
OMITIR = "SARA_DEMO_OMITIR_REGLAS"

# regla local de lab/wazuh/reglas/local_rules.xml
REGLAS_DEMO: dict[str, TipoAlerta] = {
    "100101": TipoAlerta.ACTIVIDAD_WEB,  # muchas peticiones web desde la misma IP
}


def activo(env: Mapping[str, str]) -> bool:
    if (env.get(INTERRUPTOR) or "").strip() != "1":
        return False
    if (env.get("SARA_ENTORNO") or "").strip() != "demo":
        raise ValueError(f"{INTERRUPTOR}=1 exige SARA_ENTORNO=demo: el catálogo de "
                         "demostración no se usa sobre la base de evaluación.")
    return True


def reglas_catalogadas(env: Mapping[str, str]) -> dict[str, TipoAlerta]:
    return REGLAS_CATALOGADAS | REGLAS_DEMO if activo(env) else dict(REGLAS_CATALOGADAS)


def omisiones(env: Mapping[str, str]) -> dict[str, Optional[frozenset[str]]]:
    """Alertas que la ingesta de la DEMO no convierte en casos (SARA_DEMO_OMITIR_REGLAS):
    «5760» omite la regla en todos los agentes; «5760@001+002», solo en esos. Varias,
    separadas por comas. Sin el catálogo de demo activo la variable NO tiene efecto.
    Las alertas omitidas siguen en el índice y cuentan como relacionadas."""
    if (env.get(INTERRUPTOR) or "").strip() != "1" or not activo(env):
        return {}
    salida: dict[str, Optional[frozenset[str]]] = {}
    for parte in (env.get(OMITIR) or "").split(","):
        parte = parte.strip()
        if not parte:
            continue
        m = re.fullmatch(r"(\d+)(?:@(\d{3}(?:\+\d{3})*))?", parte)
        if not m:
            raise ValueError(f"{OMITIR}: «{parte}» no es «regla» ni «regla@agente+agente».")
        regla, agentes = m.group(1), m.group(2)
        nuevos = None if agentes is None else frozenset(agentes.split("+"))
        if regla in salida:
            previos = salida[regla]
            nuevos = None if previos is None or nuevos is None else previos | nuevos
        salida[regla] = nuevos
    return salida


def filtro_de_omision(env: Mapping[str, str]) -> Callable[[Any], bool]:
    """Recibe una alerta nueva (regla_id, agente_id) y dice si la demo la omite."""
    tabla = omisiones(env)

    def omitir(alerta: Any) -> bool:
        if alerta.regla_id not in tabla:
            return False
        agentes = tabla[alerta.regla_id]
        return agentes is None or alerta.agente_id in agentes

    return omitir


def normalizador(env: Mapping[str, str]) -> Callable[[dict[str, Any], Optional[str]], VistaComun]:
    """El normalizador de siempre o, en la demostración, el que conoce sus reglas."""
    if not activo(env):
        return normalizar
    return partial(normalizar, reglas=reglas_catalogadas(env))
