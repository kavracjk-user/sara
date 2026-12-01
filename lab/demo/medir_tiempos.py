"""Mide el tiempo de un escenario de la demo: ataque -> alerta en el índice -> caso en SARA.

    python lab/demo/medir_tiempos.py ssh|archivos|web [--sara] [--espera 90]

Lanza el escenario (PowerShell) y consulta cada 0,5 s:
  - el índice de Wazuh con el usuario de solo consulta, hasta ver cada regla esperada;
  - con --sara, la base sara_demo (docker exec, solo SELECT) hasta ver sus casos. La
    lista de la interfaz lee esa base: es cuando el caso YA se puede ver al recargarla.
Las horas «visto» son del reloj de este equipo; «alerta» es la marca que pone Wazuh.
Lee .env para el usuario de solo consulta y no imprime ningún valor. Guarda el resultado
en lab/corridas/ (fuera de Git).
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(RAIZ / "backend"), str(RAIZ / "lab" / "wazuh")]
from _comun import leer_env  # noqa: E402

from sara.adaptadores.wazuh.indexador import IndexadorWazuh  # noqa: E402

ESCENARIOS = {
    "ssh": ("escenario-ssh.ps1", {"5760", "5763", "40112"}, "002"),
    "archivos": ("escenario-archivos.ps1", {"554", "550", "553"}, "002"),
    "web": ("escenario-web.ps1", {"100101"}, "001"),
    "variado": ("escenario-variado.ps1", {"5760", "550", "86601", "100101"},
                {"5760": "004", "550": "003", "86601": "099", "100101": "001"}),
}
CONTENEDOR_PG = "sara-postgres-1"


def ahora() -> datetime:
    return datetime.now(timezone.utc)


def fecha(texto: str) -> datetime:
    return datetime.fromisoformat(re.sub(r"\+(\d\d)(\d\d)$", r"+\1:\2",
                                         texto.replace("Z", "+00:00")))


def casos_en_sara(ids: list[str]) -> dict[str, tuple[str, str]]:
    ids = [i for i in ids if re.fullmatch(r"[A-Za-z0-9_-]{1,64}", i)]
    if not ids:
        return {}
    lista = ",".join(f"'{i}'" for i in ids)
    sql = ("SELECT c.id_alerta, c.numero_caso, p.nivel FROM caso c "
           f"LEFT JOIN prioridad_sugerida p USING (id_caso) WHERE c.id_alerta IN ({lista})")
    r = subprocess.run(
        ["docker", "exec", "-i", CONTENEDOR_PG, "sh", "-c",
         'PGOPTIONS="-c default_transaction_read_only=on" psql -At -F"|" '
         '-U "$POSTGRES_USER" -d sara_demo'],
        input=sql.encode(), capture_output=True, check=True)
    filas = [l.split("|") for l in r.stdout.decode().splitlines() if l]
    return {f[0]: (f"C-{int(f[1]):04d}", f[2]) for f in filas}


def motivos_en_sara(ids: list[str]) -> list[tuple[str, str]]:
    """Por qué sugirió SARA cada prioridad: activo, total de relacionadas y motivos."""
    ids = [i for i in ids if re.fullmatch(r"[A-Za-z0-9_-]{1,64}", i)]
    if not ids:
        return []
    lista = ",".join(f"'{i}'" for i in ids)
    sql = ("SELECT c.numero_caso, c.regla_id || ' nivel ' || c.regla_nivel || ', ' || "
           "coalesce(c.agente_nombre, '?') || ' (' || coalesce(p.importancia, '?') || "
           "'), relacionadas ' || coalesce(c.total_relacionadas, 0) || ' -> ' || p.nivel || "
           "' | ' || array_to_string(p.motivos, ' / ') FROM caso c "
           f"JOIN prioridad_sugerida p USING (id_caso) WHERE c.id_alerta IN ({lista}) "
           "ORDER BY c.numero_caso")
    r = subprocess.run(
        ["docker", "exec", "-i", CONTENEDOR_PG, "sh", "-c",
         'PGOPTIONS="-c default_transaction_read_only=on" psql -At -F"|" '
         '-U "$POSTGRES_USER" -d sara_demo'],
        input=sql.encode(), capture_output=True, check=True)
    filas = [l.split("|", 1) for l in r.stdout.decode("utf-8").splitlines() if l]
    return [(f"C-{int(n):04d}", t) for n, t in filas]


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("escenario", choices=ESCENARIOS)
    ap.add_argument("--sara", action="store_true", help="mide también el caso en sara_demo")
    ap.add_argument("--espera", type=int, default=90, help="segundos máximos de espera")
    args = ap.parse_args()
    script, esperadas, agente = ESCENARIOS[args.escenario]

    env = leer_env()
    ix = IndexadorWazuh(env["WAZUH_INDEXER_URL"], env["WAZUH_INDEXER_USER"],
                        env["WAZUH_INDEXER_PASS"], str((RAIZ / env["WAZUH_CA_CERT"]).resolve()),
                        nombre_tls=env.get("WAZUH_INDEXER_TLS_NOMBRE"))
    marca = ix.ultima_marca()  # solo cuentan las alertas posteriores a esta

    inicio = ahora()
    proceso = subprocess.Popen(["pwsh", "-NoProfile", "-File",
                                str(Path(__file__).parent / script)])
    vistas: dict[str, dict] = {}     # regla -> primera alerta vista
    todas: dict[str, dict] = {}      # _id -> alerta
    casos: dict[str, dict] = {}
    limite = time.monotonic() + args.espera
    while time.monotonic() < limite:
        for a in ix.alertas_despues_de(marca, 500):
            if a.id not in todas and a.regla_id in esperadas:
                detalle = ix.alerta_por_id(a.id)
                esperado = agente.get(a.regla_id) if isinstance(agente, dict) else agente
                if detalle is None or detalle.get("agent", {}).get("id") != esperado:
                    continue
                todas[a.id] = {"regla": a.regla_id, "alerta": a.marca_tiempo,
                               "visto": ahora().isoformat()}
                vistas.setdefault(a.regla_id, {"id": a.id, **todas[a.id]})
        if args.sara and todas:
            for ident, (numero, prioridad) in casos_en_sara(list(todas)).items():
                casos.setdefault(ident, {
                    "caso": numero, "prioridad": prioridad,
                    "regla": todas[ident]["regla"], "alerta": todas[ident]["alerta"],
                    "visto_indice": todas[ident]["visto"], "visto_caso": ahora().isoformat()})
        completo = set(vistas) >= esperadas and (not args.sara or set(casos) >= set(todas))
        if completo and proceso.poll() is not None:
            break
        time.sleep(0.5)
    proceso.wait(timeout=120)

    def desde(instante: str, origen: datetime = inicio) -> str:
        return f"{(fecha(instante) - origen).total_seconds():6.1f} s"

    print(f"\n== {args.escenario}: inicio {inicio.isoformat()}")
    print("regla   | alertas | marca de Wazuh | vista en índice  (primera de cada regla)")
    for regla in sorted(esperadas, key=int):
        if regla not in vistas:
            print(f"{regla:<7} | NO APARECIÓ en {args.espera} s")
            continue
        n = sum(1 for a in todas.values() if a["regla"] == regla)
        print(f"{regla:<7} | {n:>7} | {desde(vistas[regla]['alerta'])}       | "
              f"{desde(vistas[regla]['visto'])}")
    if args.sara:
        print("caso    | regla  | prioridad | inicio -> caso | marca de Wazuh -> caso | "
              "índice -> caso")
        for c in sorted(casos.values(), key=lambda c: c["visto_caso"]):
            print(f"{c['caso']:<7} | {c['regla']:<6} | {c['prioridad']:<9} | "
                  f"{desde(c['visto_caso'])}       | "
                  f"{desde(c['visto_caso'], fecha(c['alerta']))}               | "
                  f"{desde(c['visto_caso'], fecha(c['visto_indice']))}")
        for numero, texto in motivos_en_sara(list(casos)):
            print(f"  {numero}: {texto}")
        if set(todas) - set(casos):
            print(f"SIN CASO tras {args.espera} s: {len(set(todas) - set(casos))} alertas")
    salida = RAIZ / "lab" / "corridas" / f"{inicio:%Y%m%dT%H%M%S}-demo-{args.escenario}.json"
    salida.parent.mkdir(parents=True, exist_ok=True)
    salida.write_text(json.dumps({"inicio": inicio.isoformat(), "reglas": vistas,
                                  "alertas": todas, "casos": casos}, indent=2),
                      encoding="utf-8")
    print(f"detalle: {salida.relative_to(RAIZ)}")
    return 0 if set(vistas) >= esperadas else 1


if __name__ == "__main__":
    sys.exit(main())
