"""Servidor web MÍNIMO de la demostración (solo laboratorio, solo biblioteca estándar).

Comparte la red del agente srv-web (10.10.0.11:80) y escribe un registro de acceso en
formato «combined», que el agente lee y Wazuh decodifica como web-accesslog. No publica
puertos en el equipo ni sirve datos reales.
"""
from __future__ import annotations

import os
import threading
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

REGISTRO = os.environ.get("REGISTRO_ACCESO", "/logs/access.log")
MESES = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")
_candado = threading.Lock()


def linea_acceso(ip: str, momento: datetime, peticion: str, estado: int, tamano: int,
                 agente: str) -> str:
    fecha = (f"{momento.day:02d}/{MESES[momento.month - 1]}/{momento.year}:"
             f"{momento:%H:%M:%S} +0000")
    limpio = lambda t: t.replace('"', "'").replace("\n", " ").replace("\r", " ")  # noqa: E731
    return (f'{ip} - - [{fecha}] "{limpio(peticion)}" {estado} {tamano} "-" '
            f'"{limpio(agente)[:200]}"')


class Manejador(BaseHTTPRequestHandler):
    server_version = "sara-web-demo"
    sys_version = ""

    def do_GET(self) -> None:
        estado, cuerpo = ((200, b"SARA: servidor web de demostracion\n")
                          if self.path.split("?")[0] == "/" else (404, b"no existe\n"))
        self.send_response(estado)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(cuerpo)))
        self.end_headers()
        self.wfile.write(cuerpo)
        texto = linea_acceso(self.client_address[0], datetime.now(timezone.utc),
                             self.requestline, estado, len(cuerpo),
                             self.headers.get("User-Agent", "-"))
        with _candado, open(REGISTRO, "a", encoding="utf-8") as f:
            f.write(texto + "\n")

    def log_message(self, *_args) -> None:  # el registro lo escribe do_GET
        pass


if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", 80), Manejador).serve_forever()
