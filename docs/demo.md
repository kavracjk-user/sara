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

## Orden recomendado

**Primero el escenario variado, con el laboratorio tranquilo.** SARA cuenta como
relacionada cualquier alerta del mismo activo o de la misma IP de origen en ±1 h, y eso
sube un nivel. Si en la hora anterior hubo actividad (un ensayo cuenta), las prioridades
saldrán más altas.

| # | Haz | Di / muestra |
|---|---|---|
| 0 | **Al menos 1 h antes, deja de ensayar.** Luego `ejecutar-demo.ps1`, `reiniciar-demo.ps1`, interfaz abierta y sesión iniciada. En otra terminal: `docker compose --profile demo logs -f ingesta-demo` | La ingesta está lista unos 16 s después de arrancar |
| 1 | Muestra la lista vacía | Todo es sintético y ocurre dentro del laboratorio |
| 2 | `pwsh lab/demo/escenario-variado.ps1` (≈ 25 s) | Cuatro alertas en cuatro activos |
| 3 | Con «En vivo» activado desde antes del paso 2, deja que lleguen. Ordena por «Pendientes y prioridad» | Alta/Media, Baja e Información insuficiente a la vez |
| 4 | Abre el de «Información insuficiente» (`pc-nuevo`) | Falta de datos no es riesgo bajo |
| 5 | Abre el caso web y registra una decisión con justificación | Motivos, evidencia con procedencia; decide el analista |
| 6 | Si hay tiempo: `escenario-ssh.ps1` (2 casos) o `escenario-archivos.ps1` (3 casos) | SSH son líneas de registro sintéticas, no conexiones |

## Resultado por escenario

### Variado (medido en el laboratorio el 2026-12-01, 04:09 UTC)

| Alerta | Activo (importancia) | Regla, nivel | Relacionadas | Prioridad sugerida (medida) | Caso a los |
|---|---|---|---|---|---|
| a) un fallo de SSH (línea sintética) | `pc-lab-01` (Baja) | 5760, 5 → Bajo | 0 | **Baja** | 16,9 s |
| b) `touch` de un archivo vigilado | `pc-analista` (Media) | 550, 7 → Medio | 0 | **Media** | 16,9 s |
| c) alerta de red (línea sintética) | `pc-nuevo` (fuera del catálogo) | 86601, 3 → Bajo | 0 | **Información insuficiente** | 20,0 s |
| d) inundación web | `srv-web` (Alta) | 100101, 10 → Medio | 39 | **Alta** | 29,9 s |

- **a, b y c** salieron sin relacionadas: esos tres activos no tenían alertas en la hora
  anterior. Umbrales usados: 7 (Medio) y 12 (Alto), todavía propuesta.
- **d salió Alta y no Media** por las relacionadas: la matriz da Media (nivel Medio ×
  activo Alta) y 39 alertas la suben un nivel. Había alertas previas en `srv-web`, y
  además la inundación salió de `pc-lab-01`, la misma IP que usa el ataque SSH, así que
  contaban las de `srv-bd`. **Después de esa medición** el variado se cambió para que la
  inundación salga de `pc-analista`. Que sin relacionadas salga **Media** está
  comprobado con una alerta real en una prueba (`test_catalogo_demo.py`), **no en vivo
  en el laboratorio**: `srv-web` no estuvo una hora sin actividad durante esta fase.
- Ninguna de las cuatro alertas es relacionada de otra: cada una va en un activo y con
  una IP de origen distinta (a: 192.0.2.101; c: 192.0.2.103; d: `pc-analista`).
- **Si repites antes de una hora, subirán:** cada activo tendrá ya la alerta anterior
  (una Baja pasaría a Media y una Media a Alta). «Información insuficiente» no cambia.

### Variado repetido y en pantalla (extremo a extremo, 04:18 UTC)

Segunda corrida, 8 minutos después, con la ingesta en bucle, una instancia temporal de la
API de demo (misma imagen y base, clave de prueba) y la interfaz en un navegador con «En
vivo» cada 3 s. **Los cuatro casos aparecieron sin tocar la página.** Segundos desde que
se lanzó el escenario:

| Alerta | Prioridad (repetido) | Relacionadas | Caso en la base | Pintado en pantalla |
|---|---|---|---|---|
| a) 5760 | **Media** (antes Baja) | 1 | 9,1 | 11,3 |
| b) 550 | **Alta** (antes Media) | 1 | 9,9 | 11,3 |
| c) 86601 | **Información insuficiente** | 1 | 15,2 | 18,9 |
| d) 100101 (origen `pc-analista`) | **Alta** | 8 (actividad previa de `srv-web`) | 30,2 | 34,4 |

Es lo previsto al repetir antes de una hora. Es **una sola medición**.

### Los demás escenarios

| Escenario | Casos | Observado |
|---|---|---|
| SSH | **2** (5763 y 40112): las nueve 5760 de `srv-bd` se omiten | Alta los dos (57 relacionadas). Medido: 11,1 s hasta los dos casos |
| Archivos | 3 (554, 550, 553) | En la corrida de la fase anterior, los tres Alta |
| Web suelto | 1 | Alta en las corridas anteriores, con relacionadas |

### Reglas omitidas en la demo

`SARA_DEMO_OMITIR_REGLAS` (solo con `SARA_ENTORNO=demo` y el catálogo de demo; fuera de
ahí no tiene ningún efecto): `5760` omite la regla en todos los agentes;
`5760@001+002`, solo en esos. La orquestación usa por defecto **`5760@001+002`** (los
objetivos del ataque SSH). No se omite en todos los agentes porque el escenario variado
necesita el fallo único de `pc-lab-01`. `ejecutar-demo.ps1 -Omitir ''` no omite nada;
`reiniciar-demo.ps1` vuelve al valor por defecto. Las alertas omitidas no crean caso,
pero siguen en el índice y cuentan como relacionadas.

## Limitación: un ataque produce varios casos

SARA abre **un caso por alerta**: no agrupa las alertas de un mismo ataque. El SSH
genera 11 alertas (11 casos sin la omisión) y el cambio de archivos, 3. Omitir reglas es
un recurso de la demostración, no una solución. **Trabajo futuro, no implementado:**
agrupar en un caso las alertas relacionadas de una misma actividad.

**Modo «En vivo»:** antes de lanzar el escenario, en la lista activa **«En vivo»** (cada
3 s por defecto). Los casos aparecen solos, con la marca «NUEVO» unos 8 s y un contador.
Se pausa al abrir un expediente o al ocultar la pestaña y sigue al volver. Si estás
moviendo el puntero o el teclado sobre la lista, no la mueve: ofrece «Mostrar N casos
nuevos» y los aplica tras 4 s sin tocarla. **No recargues la página:** la clave vive solo
en memoria. Para ensayar sin Docker, la demo ficticia (`VITE_MODO_DEMO=true`) simula
llegadas rotuladas como ficticias (la primera, a unos 9 s de activar «En vivo»).

**Qué esperar en pantalla:**

- **Con actividad reciente, casi todo sube.** Los motivos del caso lo dicen. Reiniciar la
  demo vacía la base, **no el índice**: las alertas anteriores siguen contando durante
  una hora.
- Con muchas relacionadas, el motivo dice como mucho 50 (la lista guardada se corta en
  50) aunque el total sea mayor.
- El caso web se ve como «Actividad web»; no tiene «En palabras simples» (su regla no
  está entre las ocho catalogadas).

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
| A. SSH (11 alertas, sin omitir) | 15,3–15,5 | primero 18,8; último (40112) **29,8** |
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

Estas tablas son de la fase anterior, sin reglas omitidas. Con la omisión, el SSH dio
sus dos casos a los 11,1 s (una medición).

## No probado

- La interfaz contra la API de demo del puerto 8001 con tu clave. Lo medido «en
  pantalla» usó una instancia temporal de esa API en el 8002 con una clave de prueba.
- El variado nuevo (inundación desde `pc-analista`) con el laboratorio tranquilo: falta
  ver en vivo que d) salga Media.
- Ocultar de verdad la pestaña en un navegador (la pausa está probada en Vitest).
- Ctrl+C en una consola interactiva. Probado: `docker compose stop` (SIGTERM; termina el
  ciclo y sale con código 0) y, en pruebas unitarias, el manejo de las señales.
- La demostración tras apagar y encender el equipo, y desde cero en otro equipo (aquí la
  imagen de Python y las capas ya estaban descargadas).
- Los escenarios con `-Objetivo srv-web` (SSH y archivos) y con otros orígenes, contra el
  laboratorio real.
- Varias horas seguidas de ingesta en bucle.
- Una alerta indexada con retraso y con una marca anterior a la última leída se
  perdería; no se observó, pero no se descarta.
