"""Catálogo de reglas de la DEMOSTRACIÓN, separado del catálogo de la evaluación.

Solo cuenta con SARA_CATALOGO_DEMO=1, y solo se permite junto con SARA_ENTORNO=demo: así
la demostración no puede cambiar la clasificación de nada en la base de evaluación. Con
el interruptor apagado el comportamiento es el de REGLAS_CATALOGADAS, sin cambios: una
alerta de estas reglas queda «desconocido» y su prioridad, «Información insuficiente».

No cambia la matriz de prioridad (Tabla 3.5) ni los umbrales: el nivel de la regla (10)
cae en «Medio» con los mismos umbrales de siempre.
"""
from __future__ import annotations

from functools import partial
from typing import Any, Callable, Mapping, Optional

from sara.adaptadores.wazuh.normalizer import REGLAS_CATALOGADAS, normalizar
from sara.dominio.models import TipoAlerta, VistaComun

INTERRUPTOR = "SARA_CATALOGO_DEMO"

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


def normalizador(env: Mapping[str, str]) -> Callable[[dict[str, Any], Optional[str]], VistaComun]:
    """El normalizador de siempre o, en la demostración, el que conoce sus reglas."""
    if not activo(env):
        return normalizar
    return partial(normalizar, reglas=reglas_catalogadas(env))
