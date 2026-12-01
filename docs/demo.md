# Demostración en vivo (defensa)

Un ataque **simulado dentro del laboratorio** → Wazuh lo detecta → SARA lo ingesta, lo
investiga y lo deja priorizado. Es solo una demostración: **no forma parte de la
evaluación** (no cambia los 12 pares, la pauta, los casos, la Tabla 3.5 ni `t0`).
SARA no bloquea ni aísla nada (RNF-01); la decisión es del analista (RNF-06).

## Qué está separado de la evaluación

| | Evaluación | Demostración |
|---|---|---|
| Base de datos | `POSTGRES_DB` | `sara_demo` (`SARA_ENTORNO=demo` la impone) |
| Catálogo de reglas | `REGLAS_CATALOGADAS` | además `REGLAS_DEMO`, solo con `SARA_CATALOGO_DEMO=1` |
| API | puerto 8000 (`api`, imagen `sara-api`) | puerto **8001** (`api-demo`, imagen `sara-demo`) |
| Ingesta | manual (`--una-vez` o `--bucle`) | `ingesta-demo`, en bucle y desde ahora |

- `SARA_CATALOGO_DEMO=1` **sin** `SARA_ENTORNO=demo` es un error: la API y la ingesta
  no arrancan. Con el interruptor apagado, una alerta 100101 queda «Información
  insuficiente».
- **Lo que no está separado:** el índice de Wazuh. Las alertas de la demo quedan ahí y
  SARA busca relacionadas por IP o activo en ±1 h. **No hagas la demo en la hora anterior
  ni durante una investigación de la evaluación** sobre `srv-web` o `srv-bd`.
- La regla local vive en el manager y la usa todo el laboratorio; no genera nada sin
  tráfico web hacia `srv-web`.

## La regla de «muchas peticiones desde la misma IP»

- **Servidor web:** `srv-web` no tenía ninguno. Se añadió `web-demo`
  (`lab/demo/web/servidor.py`, imagen `python:3.13.17-slim`, la misma de la API), que
  comparte la red de `srv-web` y escribe un registro «combined» que lee el agente.
- **Reglas por defecto revisadas** (Wazuh 4.14.10, `0245-web_rules.xml`, `0250`,
  `0260`, `0270`, `0280`): las de frecuencia web (31151–31154 y 31161–31163) solo cuentan
  errores 4xx/5xx o patrones de ataque. Una petición correcta cae en 31108 (nivel 0).
  Ninguna regla usa `if_matched_sid` 31100 o 31108. Por eso hay regla local.
- **`lab/wazuh/reglas/local_rules.xml`:**
  - `100100` (nivel 1, hija de 31108): contador. Queda bajo `log_alert_level` 3: no se
    indexa.
  - `100101` (**nivel 10**): `frequency=60`, `timeframe=20`, misma IP, `ignore=60`.
- **Umbral:** 60 peticiones en 20 s (3 por segundo sostenidas). El laboratorio no tiene
  tráfico web normal y el escenario va a unas 8 por segundo. Es un umbral elegido para
  la demostración, no calibrado con tráfico real.
- **Nivel 10:** el de las reglas de frecuencia de Wazuh 31151 (web) y 5763 (SSH). Con
  los umbrales actuales es «Medio».
- **Comprobado** con `wazuh-logtest`: salta en la petición 60; no con 50 ni con 130 de IP
  distintas; la inyección SQL y el 404 siguen dando 31106 y 31101. Los 24 casos del
  guion dan lo mismo que antes. Comprobado además con alertas reales.

## Antes de la defensa (una vez)

Desde la raíz del repositorio, con Docker Desktop abierto y el laboratorio levantado
(`lab/wazuh/README.md`). Requiere PowerShell 7.

```powershell
docker compose up -d postgres
```

```powershell
pwsh lab/demo/ejecutar-demo.ps1
```

El script comprueba el laboratorio, arranca el servidor web e instala la regla si faltan,
crea `sara_demo` (esquema, migraciones y catálogo), construye y arranca `api-demo` e
`ingesta-demo`, y muestra los comandos. Se puede repetir. La clave de la API de demo es
`API_KEY_SARA`, salvo que definas `API_KEY_SARA_DEMO` en `.env`.

**Si cambia el código del backend**, repite `ejecutar-demo.ps1` (usa `--build`). Ese
script no reconstruye la API de evaluación; para ella:
`docker compose --profile api up -d --build api`.

### Interfaz contra la API de demo

No hay cambios en el frontend: solo `VITE_API_URL`. El origen debe seguir siendo
`http://localhost:5173` (CORS), así que cierra cualquier otro servidor en ese puerto.

```powershell
$env:VITE_API_URL="http://127.0.0.1:8001"; npm --prefix frontend run dev
```

Para volver a la API de evaluación: `Remove-Item Env:VITE_API_URL` y reinicia el servidor.

## Guion de la demostración

| # | Haz | Di / muestra |
|---|---|---|
| 0 | Al menos 5 min antes: `ejecutar-demo.ps1`, `reiniciar-demo.ps1`, interfaz abierta y sesión iniciada. En otra terminal: `docker compose --profile demo logs -f ingesta-demo` | La ingesta está lista unos 16 s después de arrancar |
| 1 | Muestra la lista vacía | Todo es sintético y ocurre dentro del laboratorio |
| 2 | `pwsh lab/demo/escenario-web.ps1` | Peticiones reales y acotadas entre dos contenedores |
| 3 | Espera unos 20 s y refresca la lista (ver abajo) | Aparece el caso `actividad_web` con su prioridad |
| 4 | Abre el caso | Motivos, evidencia con procedencia y hora, relacionadas, 5 diligencias |
| 5 | Registra una decisión con justificación | SARA sugiere; decide el analista |
| 6 | Si hay tiempo: `pwsh lab/demo/escenario-archivos.ps1` (≈ 25 s) o `escenario-ssh.ps1` (≈ 30 s) | SSH: son líneas de registro sintéticas, no conexiones |

**Cómo refrescar la lista:** la interfaz **no se actualiza sola**. Pulsa una pestaña de
prioridad (p. ej. «Alta») y vuelve a «Todas». **No recargues la página:** la clave vive
solo en memoria y tendrías que volver a entrar.

**Qué esperar en pantalla:**

- **Casi todo saldrá en «Alta».** `srv-web` y `srv-bd` son de importancia Alta y, tras
  cualquier actividad en la hora anterior, hay alertas relacionadas que suben un nivel.
  Así lo dicen los motivos del caso. Es la Tabla 3.5 sin cambios. Reiniciar la demo vacía
  la base, no el índice, así que las relacionadas siguen contando.
- El escenario SSH crea **11 casos** (nueve 5760, un 5763 y un 40112).
- El tipo del caso web se ve como `actividad_web`: la interfaz no tiene un nombre
  legible para él (no se modificó el frontend en esta fase) ni «En palabras simples».

### Reiniciar, detener

```powershell
pwsh lab/demo/reiniciar-demo.ps1
```

Pide escribir `sara_demo`. Detiene la ingesta, borra casos, decisiones, marca y fallos
**solo de `sara_demo`** (comprueba el nombre en Python y en SQL dentro de la misma
transacción), reinicia la numeración y vuelve a arrancar la ingesta desde ahora.

```powershell
docker compose --profile demo stop api-demo ingesta-demo
```

### Si algo falla

| Síntoma | Qué mirar |
|---|---|
| No aparece ningún caso | `docker compose --profile demo logs --tail 20 ingesta-demo` |
| `dependencia no disponible` en el registro | Indexador o PostgreSQL caídos; no gasta reintentos |
| `alerta_saltada` | Falló 3 veces; queda en la tabla `ingesta_fallo` de `sara_demo` |
| El escenario web falla antes de empezar | Falta `web-demo` (si se recreó `srv-web`, recrea ambos) |
| La interfaz dice que no hay respuesta | ¿`VITE_API_URL` apunta a 8001 y el puerto de la interfaz es 5173? |

## Tiempos medidos

Medidos el 2026-11-30 (noche, hora de Bolivia) en este equipo, con
`lab/demo/medir_tiempos.py` (consulta cada 0,5 s), ingesta cada 5 s. «Visible» = la
alerta aparece en el índice; «caso» = la fila ya está en `sara_demo`, que es lo que la
lista lee al refrescarse. **Son pocas mediciones (una o dos por escenario con SARA): no
son un promedio ni una garantía.** Segundos desde que se lanza el escenario:

| Escenario | Alerta visible en el índice | Caso en SARA con prioridad |
|---|---|---|
| A. SSH (11 alertas) | 15,3–15,5 | primero 18,8; último (40112) **29,8** |
| B. Archivos: 554 / 550 / 553 | 10,0 / 15,2 / 20,5 | 14,7 / 20,0 / 25,3 |
| C. Web, 1.ª | 19,8 | 20,0 |
| C. Web, 2.ª (base recién reiniciada) | 14,6 | 19,4 |

En B, cada cambio ocurre a propósito unos 8 s después del anterior: desde la marca de
Wazuh de cada cambio, el caso llegó en 14,0 / 11,2 / 8,3 s.

Una corrida anterior sin ingesta dio, solo hasta el índice: SSH 8,9–9,1 s (entonces con
9 fallos), archivos 9,9 / 14,6 / 29,8 s y web 14,7 s.

**De dónde viene la demora:**

| Tramo | Observado |
|---|---|
| Acción → marca de la alerta en Wazuh | ≈ 1–3 s; en la web 8–9 s, porque hacen falta 60 peticiones |
| Marca de Wazuh → visible en el índice (Wazuh y envío al indexador) | de 3,6 a 12,9 s |
| Visible → primer caso (espera del ciclo e investigación) | de 0,2 a 4,8 s |
| Cada alerta adicional en cola (se investigan de una en una) | SSH: las 11 listas 14,4 s después de verse |

La parte mayor es de Wazuh y varía mucho. **Con estas mediciones no se superan los ≈ 30 s,
así que no se cambió ningún intervalo.** El último caso SSH quedó en el límite, y una
corrida sin ingesta vio un 553 en el índice a los 29,8 s. **Propuestas, no aplicadas:**

1. `ejecutar-demo.ps1 -Cada 2`: recorta como mucho unos 3 s de espera del ciclo (no
   medido).
2. Para el escenario SSH, quitar 5760 de las reglas de la ingesta de demo
   (`SARA_REGLAS_INGESTA`): quedarían 2 casos en vez de 11 y el 40112 no esperaría cola.
   Cambia lo que se ve, así que es decisión del autor.

Para la defensa, el escenario web es el más claro: un solo caso, a unos 20 s.

## No probado

- La interfaz contra la API de demo en un navegador, con una clave real. Se comprobó la
  API de demo con una instancia de un solo uso y una clave temporal (401 sin la clave
  correcta, salud, lista y expediente). No se midió hasta «pintado en pantalla».
- Ctrl+C en una consola interactiva. Probado: `docker compose stop` (SIGTERM; termina el
  ciclo y sale con código 0) y, en pruebas unitarias, el manejo de las señales.
- La demostración tras apagar y encender el equipo, y desde cero en otro equipo (aquí la
  imagen de Python y las capas ya estaban descargadas).
- Los escenarios con `-Objetivo srv-web` (SSH y archivos) y con otros orígenes, contra el
  laboratorio real.
- Varias horas seguidas de ingesta en bucle.
- Una alerta indexada con retraso y con una marca anterior a la última leída se
  perdería; no se observó, pero no se descarta.
