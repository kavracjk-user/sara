# Escenarios de la demostración

Solo para la **demostración en vivo**. No son los 12 pares del guion ni parte de la
evaluación. Guion completo de la demostración: [docs/demo.md](../../docs/demo.md).

Todos actúan **solo dentro del laboratorio**: comprueban que el contenedor pertenece al
proyecto `sara-lab-wazuh`, que está únicamente en su red, con la IP fija esperada, y que
esa red es `10.10.0.0/24`. Si algo no coincide, no ejecutan nada. Todos admiten
`-DryRun` (o `--dry-run`). Requieren PowerShell 7 (`pwsh`) y Docker.

| Escenario | Orden | Reglas que deben saltar | Duración del script | Límites fijos |
|---|---|---|---|---|
| A. SSH (2 casos en SARA: la demo omite sus 5760) | `pwsh lab/demo/escenario-ssh.ps1` | 5760 (nivel 5), 5763 (10), 40112 (12) en `srv-bd` | 1–2 s | 10 fallos + 1 acceso |
| B. Archivos | `pwsh lab/demo/escenario-archivos.ps1` | 554 (5), 550 (7), 553 (7) en `srv-bd` | ≈ 18 s | un archivo propio de la demo |
| C. Web | `pwsh lab/demo/escenario-web.ps1` | 100101 (10) en `srv-web` | 15 s (5–30) | ≤ 10 peticiones/s, ≤ 10 × segundos, `timeout` |
| Completa (recomendada) | `pwsh lab/demo/demo-completa.ps1` | a, b, c del variado, la web (100101) y el SSH sobre `srv-bd` | ≈ 10,5 min | 150 s entre pasos (130–600), más que la ventana de 2 min; los límites de cada escenario |
| Variado | `pwsh lab/demo/escenario-variado.ps1` | 5760 (`pc-lab-01`), 550 (`pc-analista`), 86601 (`pc-nuevo`), 100101 (`srv-web`) | ≈ 25 s | una alerta por activo, pausas de 3 s; la web, con sus límites (`-SinWeb` la omite) |

Opciones: `-Objetivo srv-bd|srv-web` (A y B), `-Origen pc-lab-01|pc-analista|pc-nuevo`
(A y C), `-Segundos 5..30` (C).

## Qué es real y qué no

- **A no abre conexiones SSH.** Los contenedores no tienen `sshd`: como en la corrida
  real del guion, se escriben líneas con formato de `sshd` en `auth.log` del objetivo,
  con la IP de otro contenedor del laboratorio como origen.
- **B** son cambios reales de un archivo (`/etc/nginx/sara-demo.conf`), que se borra al
  terminar, también si se interrumpe.
- **C** son peticiones HTTP reales entre dos contenedores, contra el servidor mínimo de
  `web/servidor.py`.

## Relacionadas y esperas

La demo cuenta relacionadas en **±2 min** (`SARA_VENTANA_RELACIONADAS=2m`); repetir un
paso antes sube su prioridad. No lances otros escenarios mientras corre la demo completa.

## Repetir

Las reglas de frecuencia tienen memoria: para repetir A o C espera al menos **60 s**
(`ignore` de 5763 y de 100101). A además cuenta los fallos anteriores de la misma IP
durante varios minutos, así que repetirlo muy seguido cambia el número de alertas.

## Efecto en otras investigaciones

Las alertas de la demo quedan en el índice. SARA busca relacionadas por IP de origen o
por activo en ±1 h: **no ejecutes escenarios en la hora anterior ni durante una
investigación de la evaluación**, porque podrían corroborar y subir prioridades de casos
reales sobre `srv-web` o `srv-bd`.

## Preparación (una vez)

Desde la raíz del repositorio, con el laboratorio levantado:

```powershell
docker compose --env-file .env -f lab/wazuh/docker-compose.yml --profile demo up -d --no-deps srv-web web-demo
```

```powershell
pwsh lab/demo/instalar-regla.ps1
```

## Medir tiempos

```powershell
python lab/demo/medir_tiempos.py web --sara
```

Resultados medidos: [docs/demo.md](../../docs/demo.md#tiempos-medidos).
