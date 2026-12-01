# SARA — prototipo de laboratorio

Sistema de Automatización de Respuesta a Amenazas para apoyar la investigación inicial
de alertas en un laboratorio SOC. **No ejecuta bloqueos, aislamiento ni contención**
(RNF-01); la decisión es siempre del analista (RNF-06).

## Estado

| Parte | Archivo | Estado |
|---|---|---|
| Modelos y estados (Tabla 3.4) | `sara/dominio/models.py` | Probado |
| Normalización (P2, Tabla 4.14) | `sara/adaptadores/wazuh/normalizer.py` | Probado con 8 alertas reales del laboratorio (`tests/fixtures/`) |
| Indicadores (P3) | `sara/dominio/indicators.py` | Probado |
| Prioridad sugerida (P5, Tabla 3.5) | `sara/dominio/priority.py` | Probado; **umbrales 7/12 son una propuesta** |
| Pasos con reintentos y tiempo máximo | `sara/aplicacion/steps.py` | Probado |
| Investigación P2–P5 y decisión P6 | `sara/aplicacion/pipeline.py` | Probado |
| Lectura de Wazuh (P1) | `sara/adaptadores/wazuh/indexador.py` | Probado contra el indexador del laboratorio con el usuario de solo consulta (PR-10 y relacionadas) |
| Persistencia (catálogo y casos) | `sara/adaptadores/postgres/` | Probado contra PostgreSQL 16 del Compose raíz: recorrido alerta real → investigar → guardar → releer → `v_exportacion` |
| Ingesta de alertas nuevas | `sara/aplicacion/ingesta.py`, `sara/interfaces/ingesta.py`, flujo `ingesta_alertas` | Un lote y en bucle, con reintentos acotados. Probada sin servicios, con las alertas reales del índice y en bucle contra el laboratorio (base de demo) |
| Demostración | `adaptadores/wazuh/catalogo_demo.py`, `interfaces/reiniciar_demo.py` | Probada sin servicios y contra el laboratorio (`docs/demo.md`) |
| Flujo Prefect (fase 3) | `sara/interfaces/flows.py` | Probado con Prefect 3.9.5 en proceso (servidor temporal local) contra Wazuh y PostgreSQL reales: P1 leer → P2–P5 → guardar → releer |
| API del analista (fases 4 y 4b) | `sara/interfaces/api.py`, `sara/aplicacion/casos.py`, `sara/interfaces/composicion.py` | Probada sin servicios y contra Wazuh y PostgreSQL reales. Fase 4b: hora de obtención de la evidencia, relacionadas con detalle, número de caso, tiempo máximo (504). Contrato: `docs/api.md` y `docs/api/openapi.json` |
| Esquema PostgreSQL | `sql/schema.sql` + `sql/seed_catalogo_anexo_c.sql` (Compose los carga al crear el volumen); `sql/migraciones/001`–`004` para bases existentes (aplicadas a la del laboratorio) | Probado: se aplica al crear el volumen del contenedor. Fase 2 agregó a `caso` el resto de la vista común (IP, usuario, dominio, archivo, id del agente según la alerta) |

## Pruebas

```
python -m venv .venv                                  # desde backend/
.venv/Scripts/python -m pip install -r requirements.txt
.venv/Scripts/python -m pytest -q                     # sin servicios
.venv/Scripts/python -m pytest -m integracion -q -rs  # con lab/wazuh y `docker compose up -d postgres`
```

Con el Python global (sin Prefect) las pruebas del flujo se omiten con el motivo.

Las de integración se omiten (con el motivo) si falta Wazuh o PostgreSQL: una prueba
omitida no es una prueba aprobada.

**Base de las pruebas de integración:** trabajan en `sara_pruebas` (se crea sola con el
esquema, las migraciones y el catálogo) e ignoran `POSTGRES_DB`. `SARA_PRUEBAS_BASE`
permite otro nombre, que debe terminar en `_pruebas`. Antes de la fase de demostración
escribían en la base de `POSTGRES_DB`; por eso la numeración de casos de la base del
laboratorio ya está avanzada.

Las pruebas del laboratorio (incluidas las de los scripts de la demo, con un «docker»
falso; necesitan `pwsh`): `cd lab && python -m pytest -q`.

## Persistencia (fase 2)

- Credenciales de PostgreSQL solo por entorno (`POSTGRES_*`, ver `.env.example`).
- Catálogo de activos: sintético, del Anexo C (propuesta pendiente del tutor). El agente
  099 no está a propósito: sus casos quedan en «Información insuficiente».
- `RepositorioPostgres.guardar` es idempotente; una decisión solo se agrega si cambia y
  `t1` (primera decisión) no se sobrescribe. `v_exportacion` usa la primera decisión.
- Todo caso se guarda con `procedimiento = 'sara'`. **[PENDIENTE — autor]:** cómo se
  registran los casos manuales de la línea base para la evaluación comparativa.
- **[PENDIENTE — autor]:** las columnas nuevas de `caso` cambian el modelo preliminar
  (Tabla 2.4 del perfil); hay que reflejarlo en el perfil.

## Flujo de Prefect (fase 3)

- `investigacion_inicial(id_alerta)` recibe solo el `_id` del índice. Lee con el usuario
  de solo consulta, investiga, guarda en PostgreSQL y devuelve el caso releído.
- Reintentos y tiempo máximo: los de `steps.py` (2 reintentos, 10 s) en cada paso; las
  tareas de Prefect no reintentan por su cuenta.
- Alerta inexistente → P1 «sin resultado»; índice caído → P1 «fallido». En ambos casos
  **no se guarda caso** y la prioridad es «Información insuficiente».
- Fallo de relacionadas o del catálogo → ese paso queda «fallido» y el flujo sigue.
- Fallo al guardar → el flujo falla a la vista (el caso no quedó registrado).
- Sin `PREFECT_API_URL`, Prefect abre un servidor **temporal** en 127.0.0.1 mientras
  dura el proceso (≈ 20 s la primera vez). `flows.py` fija, si el entorno no dice otra
  cosa: `PREFECT_HOME=backend/.prefect` (fuera de Git), sin analítica anónima, sin
  interfaz web y sin métricas de recursos.
- Para correr el flujo fuera de las pruebas, las variables `WAZUH_INDEXER_*`,
  `WAZUH_CA_CERT` y `POSTGRES_*` deben estar en el entorno del proceso (el flujo no lee
  `.env` por sí mismo).

## API (fase 4)

Contrato: `docs/api.md`. OpenAPI: `docs/api/openapi.json` (regenerar con
`.venv/Scripts/python scripts/exportar_openapi.py`; una prueba falla si queda viejo).

```
# Local (desde backend/, con las variables de entorno cargadas en el proceso):
.venv/Scripts/python -m sara.interfaces.composicion          # 127.0.0.1:8000
# Contenedor (desde la raíz; necesita API_KEY_SARA propia en .env):
docker compose --profile api up -d --build api
```

- Lo único que escribe: casos (por el flujo) y decisiones. Wazuh: solo lectura; sin
  rutas de contención. Solo dos rutas POST: `/investigaciones` y `/casos/{id}/decision`.
- Clave `X-API-Key` en todas las rutas (incluida `/salud`); sin `API_KEY_SARA`, 503.
  CORS de un solo origen (`SARA_CORS_ORIGEN`, por defecto `http://localhost:5173`).
- Errores en español con un único esquema; sin trazas ni credenciales (los textos de
  error de los pasos pasan por un filtro de secretos conocidos).
- `api.py` no importa adaptadores; todo se arma en `composicion.py` (único punto).
- El id del caso es el `_id` del índice (`^[A-Za-z0-9_-]{1,64}$`).
- Decisión con analista (columna nueva `analista`, migración
  `sql/migraciones/001_analista_en_decision.sql`, ya aplicada a la base del
  laboratorio). En el piloto, seudónimos (`analista-01`), no nombres reales (RNF-03).
- Contenedor: usuario uid 1000 sin privilegios; Wazuh por `host.docker.internal`
  validando el certificado contra `wazuh.indexer`; publicado solo en 127.0.0.1.

## Ingesta de alertas nuevas (fase 4b; bucle desde la demostración)

```
.venv/Scripts/python -m sara.interfaces.ingesta --una-vez                    # desde backend/
.venv/Scripts/python -m sara.interfaces.ingesta --bucle --cada 5 --desde-ahora
```

- Lee el índice con el usuario de solo consulta, en orden ascendente de marca de tiempo
  (desempate por el `id` de Wazuh, con `search_after`), desde la marca guardada en
  `ingesta_marca`. Máximo `SARA_INGESTA_LOTE` alertas (100 por defecto) por lote.
- Solo las reglas de `SARA_REGLAS_INGESTA` (por defecto, las catalogadas: las 8 que
  dispararon en la corrida real; con el catálogo de demo, además 100101). Las demás se
  omiten y se cuentan.
- Idempotente: una alerta con caso se omite.
- `--bucle`: un lote cada `--cada` segundos (5 por defecto, mínimo 2) y una línea de
  resumen por ciclo; un ciclo con error no detiene el bucle. Ctrl+C o SIGTERM termina el
  ciclo en curso y sale; un segundo Ctrl+C aborta. Prepara Prefect antes de escuchar.
- `--desde-ahora`: pone la marca en la última alerta que hay en el índice (no usa el
  reloj local), así que solo entran las posteriores.
- **Reintentos acotados:** un fallo se anota (sin credenciales) en `ingesta_fallo` y la
  marca se queda antes de la alerta. Al llegar a `SARA_INGESTA_INTENTOS` (3) queda como
  `saltada`, se escribe un registro `{"evento": "alerta_saltada", …}` y la marca avanza;
  no se crea caso. Si el indexador o la base no responden, **no cuenta como intento** y
  el lote se detiene.
- **La ingesta necesita la migración `005_ingesta_fallo.sql`.** En esta fase no se
  aplicó a la base de evaluación (no se tocó): aplícala antes de usar la ingesta en ella.
  La API no la necesita.
- `--una-vez` imprime un resumen JSON; código de salida 1 si hubo errores.
- **t0 hoy:** es el momento en que SARA **investiga** la alerta (lo fija el pipeline al
  crear el caso), no la marca de tiempo de la alerta. Con la ingesta, t0 = momento de la
  ingesta; con `POST /investigaciones`, momento de la petición. **[PENDIENTE — autor y
  tutor]:** decidir si t0 debe ser la hora en que la alerta queda disponible para el
  analista (y cuál es esa hora). No se cambió el comportamiento.

## Ventana de alertas relacionadas

SARA cuenta como relacionada cualquier otra alerta que comparta **la IP de origen o el
activo** con la investigada, en ± una ventana alrededor de su marca de tiempo
(`adaptadores/wazuh/indexador.py`). Al menos una relacionada sube un nivel la sugerencia.

- `SARA_VENTANA_RELACIONADAS`: entero con `s`, `m` (minutos) u `h`, hasta `24h`. Sin
  definirla, **`1h`**. Un valor no válido impide arrancar la API y la ingesta, con un
  mensaje que lo explica.
- La evaluación usa el valor por defecto (el servicio `api` del Compose no la define). La
  API y la ingesta de demostración usan `2m`.
- **El valor de 1 h lo eligió el código. El perfil deja la «[ventana definida]» pendiente
  de que la decida el autor.** Tampoco está decidido qué hace «relacionada» a una alerta
  (hoy basta compartir IP de origen o activo, sin mirar el tipo de regla).
- **Efecto observado con ±1 h:** casi todo caso sube a «Alta». En la base de la demo,
  con los escenarios lanzados seguidos sobre los mismos equipos, **22 de 29** casos
  salieron en Alta (conteo del autor; coincide con los primeros 29 casos de esa base, que
  tenía 22 en Alta de 30). Es una observación de la demostración, no un resultado de la
  evaluación.
- **[PENDIENTE — autor]:** definición de alerta relacionada y ventana para la
  evaluación; fijarlas antes del piloto y no ajustarlas después de ver resultados.

## Entorno de demostración (`docs/demo.md`)

- `SARA_ENTORNO=demo` impone la base `sara_demo`, diga lo que diga `POSTGRES_DB`. Vacío o
  `evaluacion`: `POSTGRES_DB`. Cualquier otro valor es un error.
- `SARA_CATALOGO_DEMO=1` activa `adaptadores/wazuh/catalogo_demo.py` (regla 100101 →
  tipo `actividad_web`) y **solo** se admite con `SARA_ENTORNO=demo`. Apagado, todo es
  como antes y una 100101 queda «Información insuficiente». La Tabla 3.5, los umbrales,
  `t0` y `REGLAS_CATALOGADAS` no cambiaron. `TipoAlerta` ganó el valor `ACTIVIDAD_WEB`.
- API de demo: servicio `api-demo` del Compose raíz (perfil `demo`, imagen `sara-demo`,
  `127.0.0.1:8001`), con la misma clave `X-API-Key` (o `API_KEY_SARA_DEMO`), el mismo
  CORS y la misma validación del certificado. El contrato de la API no cambió.
- `SARA_DEMO_OMITIR_REGLAS` (solo con el catálogo de demo activo): alertas que la ingesta
  cuenta como omitidas y no convierte en casos (`5760` o `5760@001+002`). Fuera de la
  demo no tiene efecto.
- `python -m sara.interfaces.reiniciar_demo` vacía `sara_demo` (destructivo): exige
  `SARA_ENTORNO=demo`, confirmación, y comprueba el nombre de la base en Python y en SQL.

## Lo que NO está probado

- Prefect con servidor propio, despliegues, programación periódica ni la interfaz web
  de Prefect (se dejan para cuando se decida cómo se ejecuta SARA en el piloto).
- El flujo con varias alertas a la vez o en paralelo.
- La API con varios usuarios o peticiones simultáneas; dos decisiones a la vez sobre el
  mismo caso (t1 está protegido por un bloqueo de fila, pero el 409 por decisión
  repetida se comprueba fuera de la transacción).
- Listado y exportación con muchos casos: se cargan todos y se filtran en memoria.
- `POST /investigaciones` tiene tiempo máximo (`SARA_TIMEOUT_INVESTIGACION`, 504), pero
  no hay cola: cada petición corre su flujo. Probado con un flujo simulado lento, no con
  un Wazuh realmente lento.
- Ingesta: el bucle se probó unos minutos contra el laboratorio (base de demo), no
  durante horas; Ctrl+C en una consola interactiva no se probó (sí SIGTERM); rendimiento
  con miles de alertas por lote. Una alerta que apareciera en el índice con una marca
  anterior a la ya leída se perdería (no observado).
- La interfaz contra la API de demo en un navegador con una clave real.
- **Trabajo futuro, no implementado: agrupación.** SARA abre un caso por alerta, así
  que un solo ataque produce varios casos (el SSH de la demo, 11 sin omitir reglas).
- Migraciones: probadas sobre bases temporales (nueva frente a migrada desde la fase 4),
  sin datos reales de un piloto. No hay herramienta de migraciones: se aplican a mano en
  orden.
- La secuencia de `numero_caso` de la base del laboratorio ya avanzó por las pruebas
  (los números no se reutilizan): el primer caso real no será `C-0001`.
- HTTPS en la propia API (escucha HTTP en 127.0.0.1); rotación de `API_KEY_SARA`.
- `uid 1000` en la imagen depende de con qué usuario generó los certificados
  `wazuh-certs-tool` en esta máquina.
- Aviso de Starlette: «Using httpx with starlette.testclient is deprecated; install
  httpx2». No afecta a las pruebas; no se cambió.
- Al cerrar el proceso de pruebas, Prefect imprime «Logging error … I/O operation on
  closed file»: su registro escribe después de que pytest cerró la salida. No afecta a
  los resultados; no se corrigió.
- Esquema nuevo sobre una base con datos (no hay migraciones).
- La regla 5715 (no disparó en la corrida; ver `lab/eventos/README.md`).
