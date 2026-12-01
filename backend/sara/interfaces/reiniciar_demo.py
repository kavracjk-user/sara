"""Vacía la base de la DEMOSTRACIÓN (casos, decisiones, marca de ingesta y fallos) y
reinicia la numeración. DESTRUCTIVO: solo actúa sobre la base «sara_demo».

    SARA_ENTORNO=demo python -m sara.interfaces.reiniciar_demo [--confirmar sara_demo]

Sin --confirmar pide escribir el nombre de la base. Se niega si SARA_ENTORNO no es
«demo» o si la base conectada no se llama exactamente sara_demo: lo comprueba en Python y
otra vez en SQL, dentro de la misma transacción que borra. El catálogo de activos no se
borra. La detención y el reinicio de la ingesta los hace lab/demo/reiniciar-demo.ps1.
"""
from __future__ import annotations

import argparse
import os
import sys
from typing import Callable, Mapping, Optional

from sara.adaptadores.postgres.conexion import BASE_DEMO, conectar, nombre_de_base

TABLAS = ("decision_humana", "prioridad_sugerida", "ejecucion_paso", "indicador",
          "alerta_relacionada", "caso", "ingesta_fallo", "ingesta_marca")

# Segunda barrera, en el propio servidor. BASE_DEMO es una constante del código.
GUARDIA_SQL = f"""
DO $guardia$
BEGIN
    IF current_database() <> '{BASE_DEMO}' THEN
        RAISE EXCEPTION 'reinicio rechazado: la base no es {BASE_DEMO}';
    END IF;
END
$guardia$"""


class BaseNoPermitida(RuntimeError):
    pass


def reiniciar(con) -> int:
    """Vacía la base conectada si es sara_demo y devuelve cuántos casos había. `con` es
    una conexión de psycopg sin transacción abierta por quien llama."""
    nombre = con.execute("SELECT current_database()").fetchone()[0]
    if nombre != BASE_DEMO:
        raise BaseNoPermitida(f"La base conectada es «{nombre}» y no «{BASE_DEMO}». "
                              "No se borró nada.")
    with con.transaction():
        con.execute(GUARDIA_SQL)
        casos = con.execute("SELECT count(*) FROM caso").fetchone()[0]
        con.execute(f"TRUNCATE TABLE {', '.join(TABLAS)} RESTART IDENTITY")
        con.execute("SELECT setval('caso_numero_seq', 1, false)")
    return casos


def main(argv: Optional[list[str]] = None, env: Optional[Mapping[str, str]] = None,
         abrir: Callable[[Mapping[str, str]], object] = conectar,
         preguntar: Callable[[str], str] = input) -> int:
    ap = argparse.ArgumentParser(description="Reinicia la base de la demostración")
    ap.add_argument("--confirmar", metavar="NOMBRE", help=f"debe ser {BASE_DEMO}")
    args = ap.parse_args(argv)
    env = os.environ if env is None else env

    if (env.get("SARA_ENTORNO") or "").strip() != "demo" or nombre_de_base(env) != BASE_DEMO:
        print("Rechazado: solo se puede reiniciar con SARA_ENTORNO=demo. No se borró nada.",
              file=sys.stderr)
        return 2
    respuesta = args.confirmar
    if respuesta is None:
        try:
            respuesta = preguntar(f"Esto BORRA todos los casos de {BASE_DEMO}. "
                                  f"Escribe {BASE_DEMO} para confirmar: ")
        except EOFError:
            respuesta = ""
    if respuesta.strip() != BASE_DEMO:
        print("Sin confirmación: no se borró nada.", file=sys.stderr)
        return 2

    try:
        with abrir(env, autocommit=True) as con:  # type: ignore[call-arg,union-attr]
            casos = reiniciar(con)
    except BaseNoPermitida as e:
        print(f"Rechazado: {e}", file=sys.stderr)
        return 2
    print(f"{BASE_DEMO} vaciada: {casos} casos borrados; numeración y marca reiniciadas.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
