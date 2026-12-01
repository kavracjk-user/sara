"""Los escenarios de la demostración se niegan a actuar fuera del laboratorio y en
«dry-run» no ejecutan nada. «docker» se sustituye por una función falsa: sin Docker."""
import os
import re
import shutil
import subprocess
import time
from pathlib import Path

import pytest

DEMO = Path(__file__).resolve().parents[1] / "demo"
PWSH = shutil.which("pwsh")
pytestmark = pytest.mark.skipif(PWSH is None, reason="PowerShell 7 (pwsh) no disponible")

IP = {"srv-web": "10.10.0.11", "srv-bd": "10.10.0.12", "pc-analista": "10.10.0.13",
      "pc-lab-01": "10.10.0.14", "pc-nuevo": "10.10.0.99"}
RED = "sara-lab-wazuh_default"

FALSO = r"""
function global:docker {
    $a = $args -join ' '
    Add-Content -LiteralPath $env:FALSO_LOG -Value $a
    $global:LASTEXITCODE = 0
    if ($a -like 'network inspect*') { return $env:FALSO_SUBRED }
    if ($a -like 'inspect*') {
        $nombre = $args[-1] -replace '^sara-lab-wazuh-', '' -replace '-1$', ''
        $ip = ($env:FALSO_IPS | ConvertFrom-Json -AsHashtable)[$nombre]
        return $env:FALSO_ESTADO.Replace('{ip}', "$ip")
    }
}
"""


def correr(tmp_path, script, *args, estado=None, subred="10.10.0.0/24", ips=None):
    registro = tmp_path / "llamadas.txt"
    registro.write_text("", encoding="utf-8")
    entorno = os.environ | {
        "FALSO_LOG": str(registro), "FALSO_SUBRED": subred,
        "FALSO_ESTADO": estado or f"sara-lab-wazuh|true|{RED}={{ip}};",
        "FALSO_IPS": __import__("json").dumps(ips or IP),
    }
    orden = FALSO + f"\n& '{DEMO / script}' " + " ".join(args)
    r = subprocess.run([PWSH, "-NoProfile", "-NonInteractive", "-Command", orden],
                       capture_output=True, env=entorno, timeout=120)
    salida = (r.stdout + r.stderr).decode("utf-8", "replace")
    return r.returncode, salida, registro.read_text(encoding="utf-8").splitlines()


ESCENARIOS = ["escenario-ssh.ps1", "escenario-archivos.ps1", "escenario-web.ps1",
              "escenario-variado.ps1"]


@pytest.mark.parametrize("script", ESCENARIOS)
@pytest.mark.parametrize("forma", ["-DryRun", "--dry-run"])
def test_dry_run_describe_y_no_ejecuta_nada(tmp_path, script, forma):
    codigo, salida, llamadas = correr(tmp_path, script, forma)
    assert codigo == 0, salida
    assert "[dry-run]" in salida and "Reglas esperadas" in salida or "Regla esperada" in salida
    assert llamadas and all(c.startswith(("inspect", "network inspect")) for c in llamadas)
    assert not any(".Config.Env" in c or "{{json" in c for c in llamadas)


def rechazado(codigo, salida, llamadas):
    assert codigo != 0, salida
    assert not any(c.startswith(("exec", "cp")) for c in llamadas), llamadas


@pytest.mark.parametrize("script,args", [
    ("escenario-ssh.ps1", ["-Objetivo", "google.com"]),
    ("escenario-ssh.ps1", ["-Objetivo", "wazuh.manager"]),
    ("escenario-ssh.ps1", ["-Origen", "198.51.100.7"]),
    ("escenario-archivos.ps1", ["-Objetivo", "pc-nuevo"]),
    ("escenario-archivos.ps1", ["-Objetivo", "'localhost'"]),
    ("escenario-web.ps1", ["-Origen", "srv-web"]),
    ("escenario-web.ps1", ["-Segundos", "31"]),
    ("escenario-web.ps1", ["-Segundos", "3600"]),
    ("escenario-web.ps1", ["--forzar"]),
    ("escenario-variado.ps1", ["-Objetivo", "google.com"]),
    ("escenario-variado.ps1", ["otro-host"]),
])
def test_objetivos_y_limites_no_permitidos(tmp_path, script, args):
    rechazado(*correr(tmp_path, script, *args))


@pytest.mark.parametrize("script", ESCENARIOS)
@pytest.mark.parametrize("caso", [
    {"estado": f"otro-proyecto|true|{RED}={{ip}};"},
    {"estado": f"sara-lab-wazuh|false|{RED}={{ip}};"},
    {"estado": "sara-lab-wazuh|true|bridge={ip};"},
    {"estado": f"sara-lab-wazuh|true|{RED}={{ip}};bridge=172.17.0.2;"},
    {"subred": "192.168.1.0/24"},
    {"ips": {nombre: "192.168.1.10" for nombre in IP}},
])
def test_se_niega_si_el_contenedor_no_es_el_del_laboratorio(tmp_path, script, caso):
    rechazado(*correr(tmp_path, script, **caso))


def test_la_inundacion_tiene_limites_fijos(tmp_path):
    codigo, salida, _ = correr(tmp_path, "escenario-web.ps1", "-Segundos", "30", "-DryRun")
    assert codigo == 0
    assert "tope 300" in salida and "timeout 35" in salida and "sleep 0.1" in salida
    assert "http://10.10.0.11/" in salida and "--max-redirs 0" in salida


def test_el_reinicio_en_dry_run_no_ejecuta_nada(tmp_path):
    codigo, salida, llamadas = correr(tmp_path, "reiniciar-demo.ps1", "-DryRun",
                                      estado="sara|true|sara_default=172.18.0.2;")
    assert codigo == 0, salida
    assert all(c.startswith("inspect") for c in llamadas)


@pytest.mark.parametrize("valor", ["sara", "si", "SARA_DEMO", "sara_demo2", "''"])
def test_el_reinicio_sin_la_confirmacion_exacta_no_toca_nada(tmp_path, valor):
    codigo, salida, llamadas = correr(tmp_path, "reiniciar-demo.ps1", "-Confirmar", valor,
                                      estado="sara|true|sara_default=172.18.0.2;")
    assert codigo != 0, salida
    assert all(c.startswith("inspect") for c in llamadas)


def test_el_reinicio_se_niega_si_el_postgres_es_de_otro_proyecto(tmp_path):
    codigo, _, llamadas = correr(tmp_path, "reiniciar-demo.ps1", "-Confirmar", "sara_demo",
                                 estado="otro|true|otro_default=172.18.0.2;")
    assert codigo != 0 and all(c.startswith("inspect") for c in llamadas)


def test_los_scripts_de_la_base_solo_admiten_postgres_o_sara_demo(tmp_path):
    orden = (f". '{DEMO / '_comun.ps1'}'; . '{DEMO / '_base_demo.ps1'}'; "
             "function global:docker { throw 'no debe llamarse' }; "
             "Invoke-PsqlDemo -Base sara -Sql 'SELECT 1'")
    r = subprocess.run([PWSH, "-NoProfile", "-NonInteractive", "-Command", orden],
                       capture_output=True, timeout=60)
    salida = (r.stdout + r.stderr).decode("utf-8", "replace")
    assert r.returncode != 0 and "ValidateSet" in salida and "no debe llamarse" not in salida


def test_ningun_script_de_la_demo_lee_env():
    for script in DEMO.glob("*.ps1"):
        texto = script.read_text(encoding="utf-8")
        assert not any(p in texto for p in ("Get-Content .env", "ReadAllText('.env",
                                            "Get-Content $env", "POSTGRES_PASSWORD",
                                            "API_KEY_SARA=")), script.name


def test_el_variado_usa_un_activo_y_un_origen_distinto_por_alerta(tmp_path):
    codigo, salida, llamadas = correr(tmp_path, "escenario-variado.ps1", "-DryRun")
    assert codigo == 0, salida
    for parte in ("pc-lab-01 (10.10.0.14), origen 192.0.2.101", "pc-analista (10.10.0.13)",
                  "pc-nuevo (10.10.0.99), origen 192.0.2.103", "touch /etc/nginx/nginx.conf",
                  "de pc-analista (10.10.0.13) a http://10.10.0.11/"):
        assert parte in salida, parte
    assert all(c.startswith(("inspect", "network inspect")) for c in llamadas)


def test_el_variado_sin_web_no_toca_srv_web(tmp_path):
    codigo, salida, llamadas = correr(tmp_path, "escenario-variado.ps1", "-SinWeb", "-DryRun")
    assert codigo == 0 and "100101" not in salida
    assert not any("srv-web" in c for c in llamadas)


@pytest.mark.parametrize("paso,regla,otros", [
    ("a", "5760", ("touch", "eve.json")), ("b", "550", ("auth.log", "eve.json")),
    ("c", "86601", ("auth.log", "touch")),
])
def test_el_variado_puede_lanzar_un_solo_paso(tmp_path, paso, regla, otros):
    codigo, salida, llamadas = correr(tmp_path, "escenario-variado.ps1", "-Paso", paso, "-DryRun")
    assert codigo == 0, salida
    assert f"Reglas esperadas: {regla}." in salida and "100101" not in salida
    assert salida.count("[dry-run]") == 1 and not any(o in salida for o in otros)
    assert all(c.startswith(("inspect", "network inspect")) for c in llamadas)


def test_la_demo_completa_en_dry_run_ordena_los_pasos_y_no_ejecuta_ni_espera(tmp_path):
    inicio = time.monotonic()
    codigo, salida, llamadas = correr(tmp_path, "demo-completa.ps1", "--dry-run")
    assert codigo == 0, salida
    assert time.monotonic() - inicio < 90                       # sin las esperas
    marcas = ["PASO 1/5: a)", "PASO 2/5: b)", "PASO 3/5: c)", "PASO 4/5: d)", "PASO 5/5: e)"]
    posiciones = [salida.index(m) for m in marcas]
    assert posiciones == sorted(posiciones)
    assert salida.count("Espera de 150 s (cuenta regresiva)") == 4
    assert all(c.startswith(("inspect", "network inspect")) for c in llamadas)
    # Orígenes distintos para web y SSH, y ninguno reutiliza las IP de documentación.
    assert "de pc-analista (10.10.0.13) a http://10.10.0.11/" in salida
    assert "from 10.10.0.14 port" in salida


@pytest.mark.parametrize("args", [["-Espera", "120"], ["-Espera", "0"], ["-Espera", "601"],
                                  ["otro-host"]])
def test_la_demo_completa_no_admite_esperas_dentro_de_la_ventana(tmp_path, args):
    rechazado(*correr(tmp_path, "demo-completa.ps1", *args))


@pytest.mark.parametrize("caso", [
    {"estado": f"otro-proyecto|true|{RED}={{ip}};"}, {"subred": "192.168.1.0/24"},
    {"ips": IP | {"srv-bd": "192.168.1.9"}},
])
def test_la_demo_completa_comprueba_todo_antes_de_lanzar_nada(tmp_path, caso):
    codigo, salida, llamadas = correr(tmp_path, "demo-completa.ps1", **caso)
    rechazado(codigo, salida, llamadas)
    assert "PASO 1" not in salida


def test_la_espera_minima_supera_la_ventana_de_la_demo():
    script = (DEMO / "demo-completa.ps1").read_text(encoding="utf-8")
    compose = (DEMO.parents[1] / "docker-compose.yml").read_text(encoding="utf-8")
    minutos = int(re.search(r'SARA_VENTANA_RELACIONADAS: "(\d+)m"', compose).group(1))
    ventana = int(re.search(r"\$VENTANA_DEMO_S = (\d+)", script).group(1))
    minimo = int(re.search(r"ValidateRange\((\d+), 600\)", script).group(1))
    assert ventana == minutos * 60 and minimo > ventana

