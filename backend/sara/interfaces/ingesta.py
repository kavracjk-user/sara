"""Comando de ingesta de alertas nuevas (fase 4b; bucle desde la fase de demostración).

    .venv/Scripts/python -m sara.interfaces.ingesta --una-vez
    .venv/Scripts/python -m sara.interfaces.ingesta --bucle [--cada 5] [--desde-ahora]

Lee el índice de Wazuh (usuario de solo consulta) desde la última marca y abre una
investigación por cada alerta de las reglas elegidas.
  --una-vez      un lote, resumen JSON y termina.
  --bucle        un lote cada N segundos, una línea de resumen por ciclo. Ctrl+C (o
                 SIGTERM) termina el ciclo en curso y sale; un segundo Ctrl+C aborta.
  --desde-ahora  antes de empezar, pone la marca en la última alerta del índice.

Variables: las de la API (WAZUH_INDEXER_*, WAZUH_CA_CERT, POSTGRES_*, SARA_ENTORNO,
SARA_CATALOGO_DEMO) y
  SARA_REGLAS_INGESTA     reglas separadas por comas (por defecto, las catalogadas)
  SARA_INGESTA_LOTE       máximo de alertas leídas por lote (por defecto 100)
  SARA_INGESTA_INTENTOS   intentos antes de saltar una alerta que falla (por defecto 3)
  SARA_DEMO_OMITIR_REGLAS solo en la demostración: p. ej. «5760@001+002» (catalogo_demo.py)
La tabla ingesta_fallo (sql/migraciones/005) debe existir en la base usada.
"""
from __future__ import annotations

import argparse
import dataclasses
import json
import logging
import os
import signal
import sys
import threading
from datetime import datetime, timezone
from typing import Callable, Mapping, Optional

from sara.aplicacion.ingesta import (INTENTOS_POR_DEFECTO, LOTE_POR_DEFECTO,
                                     ResumenIngesta)

LOTE_MAXIMO = 1000
INTENTOS_MAXIMOS = 20
CADA_POR_DEFECTO_S = 5
CADA_MINIMO_S = 2

log = logging.getLogger("sara.ingesta")


def configuracion(env: Mapping[str, str]) -> tuple[list[str], int]:
    from sara.adaptadores.wazuh.catalogo_demo import reglas_catalogadas

    texto = (env.get("SARA_REGLAS_INGESTA") or "").strip()
    reglas = sorted({r.strip() for r in texto.split(",") if r.strip()}) if texto \
        else sorted(reglas_catalogadas(env))
    if not all(r.isdigit() for r in reglas):
        raise ValueError("SARA_REGLAS_INGESTA debe ser una lista de números de regla.")
    return reglas, _entero(env, "SARA_INGESTA_LOTE", LOTE_POR_DEFECTO, LOTE_MAXIMO)


def intentos(env: Mapping[str, str]) -> int:
    return _entero(env, "SARA_INGESTA_INTENTOS", INTENTOS_POR_DEFECTO, INTENTOS_MAXIMOS)


def _entero(env: Mapping[str, str], variable: str, defecto: int, maximo: int) -> int:
    try:
        valor = int(env.get(variable) or defecto)
    except ValueError:
        raise ValueError(f"{variable} debe ser un número entero.") from None
    if not 1 <= valor <= maximo:
        raise ValueError(f"{variable} debe estar entre 1 y {maximo}.")
    return valor


def linea_de_ciclo(numero: int, r: ResumenIngesta, momento: Optional[datetime] = None) -> str:
    hora = (momento or datetime.now(timezone.utc)).strftime("%H:%M:%S")
    texto = (f"{hora}Z ciclo {numero}: leídas={r.leidas} creadas={r.creadas} "
             f"omitidas={r.omitidas_por_regla} ya_existentes={r.ya_existentes} "
             f"con_error={r.con_error} saltadas={len(r.saltadas)}")
    if r.dependencia_no_disponible:
        texto += " [dependencia no disponible: no cuenta como intento]"
    if r.creados:
        texto += " casos=" + ",".join(r.creados)
    return texto


def bucle(un_ciclo: Callable[[], ResumenIngesta], cada_s: float, parar: threading.Event,
          escribir: Callable[[str], None] = lambda t: print(t, flush=True),
          ocultar: Callable[[str], str] = lambda t: t) -> int:
    """Repite `un_ciclo` hasta que `parar` esté puesto. Un ciclo que falla no detiene el
    bucle. Devuelve el número de ciclos ejecutados."""
    numero = 0
    while not parar.is_set():
        numero += 1
        try:
            r = un_ciclo()
        except Exception as e:  # base o índice caídos: se informa y se sigue
            escribir(f"ciclo {numero}: ERROR {type(e).__name__}: {ocultar(str(e))[:300]}")
        else:
            escribir(linea_de_ciclo(numero, r))
            for error in r.errores:
                escribir(json.dumps({"evento": "alerta_con_error", **error}, ensure_ascii=False))
            for saltada in r.saltadas:
                # Registro estructurado y visible; el texto ya viene sin credenciales.
                escribir(json.dumps({"evento": "alerta_saltada", **saltada}, ensure_ascii=False))
        parar.wait(cada_s)
    return numero


def instalar_parada(parar: threading.Event) -> None:
    def _pedir_parada(_sig, _marco):
        if parar.is_set():
            raise KeyboardInterrupt
        print("Parada pedida: termino el ciclo en curso (Ctrl+C otra vez para abortar).",
              flush=True)
        parar.set()

    for nombre in ("SIGINT", "SIGTERM", "SIGBREAK"):
        if hasattr(signal, nombre):
            signal.signal(getattr(signal, nombre), _pedir_parada)


def argumentos(argv: Optional[list[str]]) -> argparse.Namespace:
    ap = argparse.ArgumentParser(description="Ingesta de alertas nuevas de Wazuh")
    modo = ap.add_mutually_exclusive_group(required=True)
    modo.add_argument("--una-vez", action="store_true", help="lee un lote y termina")
    modo.add_argument("--bucle", action="store_true", help="repite hasta Ctrl+C")
    ap.add_argument("--cada", type=int, default=CADA_POR_DEFECTO_S, metavar="N",
                    help=f"segundos entre ciclos (por defecto {CADA_POR_DEFECTO_S}, "
                         f"mínimo {CADA_MINIMO_S})")
    ap.add_argument("--desde-ahora", action="store_true",
                    help="ignora las alertas que ya están en el índice")
    args = ap.parse_args(argv)
    if args.cada < CADA_MINIMO_S:
        ap.error(f"--cada no puede ser menor que {CADA_MINIMO_S} segundos")
    return args


def main(argv: Optional[list[str]] = None, env: Optional[Mapping[str, str]] = None) -> int:
    args = argumentos(argv)
    env = os.environ if env is None else env
    try:
        reglas, lote = configuracion(env)
        maximo = intentos(env)
        from sara.adaptadores.wazuh.catalogo_demo import filtro_de_omision, omisiones
        omitidas = omisiones(env)
        omitir = filtro_de_omision(env)
    except ValueError as e:
        print(f"Configuración inválida: {e}", file=sys.stderr)
        return 2

    from sara.aplicacion.ingesta import ingerir, iniciar_desde_ahora
    from sara.interfaces import flows
    from sara.interfaces.composicion import dependencias_desde_entorno

    try:
        deps, base_disponible = dependencias_desde_entorno(env)
    except ValueError as e:
        print(f"Configuración inválida: {e}", file=sys.stderr)
        return 2

    if args.desde_ahora:
        marca = iniciar_desde_ahora(deps.fuente, deps.marcas)  # type: ignore[arg-type]
        print("Marca inicial: " + (f"última alerta del índice ({marca.marca_tiempo})"
                                   if marca else "el índice no tiene alertas"), flush=True)

    def dependencias_ok() -> bool:
        return bool(deps.fuente.disponible()) and base_disponible()  # type: ignore[attr-defined]

    if args.una_vez:
        resumen = flows.ingesta_alertas(reglas, lote, maximo,
                                        env.get("SARA_DEMO_OMITIR_REGLAS") if omitidas else None)
        print(json.dumps(dataclasses.asdict(resumen), ensure_ascii=False, indent=2))
        return 1 if resumen.con_error else 0

    def un_ciclo() -> ResumenIngesta:
        # Sin flujo de Prefect envolvente: solo se crea una corrida por alerta
        # investigada, no una cada pocos segundos.
        return ingerir(deps.fuente, deps.marcas, deps.repositorio,  # type: ignore[arg-type]
                       flows.investigacion_inicial, reglas, lote, ocultar=deps.ocultar,
                       fallos=deps.fallos, max_intentos=maximo,
                       dependencias_ok=dependencias_ok, omitir=omitir)

    try:
        flows.calentamiento()
    except Exception as e:
        print(f"No se pudo preparar Prefect ({type(e).__name__}); se intentará al investigar.",
              flush=True)

    parar = threading.Event()
    instalar_parada(parar)
    print(f"Ingesta en bucle cada {args.cada} s; reglas {','.join(reglas)}; "
          f"{maximo} intentos antes de saltar una alerta. Ctrl+C para detener.", flush=True)
    print(f"Ventana de relacionadas: ±{deps.fuente.ventana}.",  # type: ignore[attr-defined]
          flush=True)
    if omitidas:
        print("Demostración: no se crean casos para " + ", ".join(
            f"{r} en {'todos los agentes' if a is None else 'los agentes ' + '+'.join(sorted(a))}"
            for r, a in sorted(omitidas.items())) + " (siguen en el índice).", flush=True)
    ciclos = bucle(un_ciclo, args.cada, parar, ocultar=deps.ocultar)
    print(f"Ingesta detenida tras {ciclos} ciclos.", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
