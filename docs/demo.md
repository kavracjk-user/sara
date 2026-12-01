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
  la evaluación busca relacionadas por IP o activo en ±1 h (la demo, en ±2 min).
  **No hagas la demo en la hora anterior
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

## Demo pública para teléfonos (sitio estático)

Para que el tribunal o los compañeros abran la interfaz en su teléfono **sin laboratorio,
sin API y sin clave**: el build de demostración (`VITE_MODO_DEMO=true`) es un sitio
estático con **datos ficticios** y el banner «DATOS FICTICIOS DE DEMOSTRACIÓN». Cualquier
seudónimo y cualquier clave entran (la clave no se envía a ningún sitio). No hay nada
publicado: estos pasos los hace el autor.

**Solo se publica este build.** El de uso real (`npm run build`, que habla con la API)
**no se publica nunca**. Por eso la demo sale en otra carpeta, `frontend/dist-demo/`
(`dist/` es el del uso real) y `npm run build:demo` la marca con `DEMO.txt`.

### 1. Compilar y verificar

```powershell
cd frontend
npm ci
npm run build:demo
```

`build:demo` comprueba los tipos, compila con `VITE_MODO_DEMO=true` y `VITE_API_URL`
vacía (las variables del proceso mandan sobre `.env.local`: ninguna dirección de la API
real entra en el paquete) y ejecuta `herramientas/verificar-dist.mjs`. Falla si encuentra:

- que la carpeta no sea la demo (falta `DEMO.txt`) o falte el rótulo de datos ficticios;
- archivos que no se publican (`.env*`, `.map`, `.py`, `.md`, `.pem`, `.key`, `.sql`);
- direcciones de la API real (`localhost` o `127.0.0.1` con puerto 8001 a 8099),
  conexiones a PostgreSQL o rutas del repositorio (`docs/evidencias`, `lab/wazuh`);
- patrones de credenciales: claves privadas, AWS, JWT, tokens de GitHub, `sk-…`,
  asignaciones `password/secret/apiKey/token = "…"` con valor largo y cadenas
  hexadecimales de 40 caracteres o más.

Avisa, sin fallar, de las IP que no están en `src/demo/` y de los correos que halle, para
que se revisen a mano. **Las IP de la demo son las ficticias de `src/demo/`**
(`192.0.2.x`, `198.51.100.x` y `203.0.113.x`, reservadas para documentación, y
`10.10.0.x`, del laboratorio sintético). La comprobación es de patrones: no prueba que no
haya otro dato; los datos de la demo salen solo de `src/demo/` y de ahí no entra nada de
`docs/evidencias`, `lab/` ni de la base de evaluación.

Para verla antes de subirla: `npm run preview:demo` (http://localhost:5173) y comprobar
que aparece el banner. Para repetir solo la verificación: `npm run verificar:demo`.

### 2. Publicar

Los dos servicios sirven archivos estáticos y necesitan devolver `index.html` para
cualquier ruta (si no, abrir `/en-vivo` directamente da 404). Ambos ya están configurados
en el repositorio, dentro de `frontend/`: `vercel.json`, `netlify.toml` y
`public/_redirects` + `public/_headers` (cabeceras `nosniff`, `no-referrer`,
`X-Frame-Options: DENY` y `noindex`).

**Vercel** (cuenta gratuita):

1. *Add New → Project* e importar el repositorio. Rama `sara`.
2. **Root Directory: `frontend`**. El resto lo toma de `vercel.json`
   (Install `npm ci`, Build `npm run build:demo`, Output `dist-demo`; sin framework).
3. *Deploy*. La dirección queda como `https://<proyecto>.vercel.app`.

Con la CLI, desde `frontend/`: `npx vercel` (vista previa) y `npx vercel --prod`.

**Netlify**:

1. *Add new site → Import an existing project*, el repositorio y la rama `sara`.
2. **Base directory: `frontend`**; Build command `npm run build:demo`; Publish directory
   `dist-demo` (coincide con `netlify.toml`).
3. *Deploy*.

Con la CLI, desde `frontend/`: `npm run build:demo` y `npx netlify deploy --dir=dist-demo`
(y `--prod` para la dirección definitiva).

Si el servicio construye con otro comando que no sea `build:demo`, **no publicar**: la
página mostraría la pantalla de entrada real. Tras publicar, abrir la dirección en el
teléfono y comprobar el banner antes de repartirla. Para retirarla, borrar el proyecto en
el panel del servicio.

### 3. Código QR

Con la dirección pública ya conocida (nada en este repositorio la genera por ti). La
herramienta `qrcode` de npm trae una línea de comandos que guarda el QR como PNG:

```powershell
npx qrcode -o sara-demo-qr.png "https://<tu-dirección>"
```

(Se instala al vuelo con `npx`; también existe `npm install -g qrcode`. El formato sale de
la extensión: `.png`, `.svg` o `.txt`.) Alternativa sin instalar nada: el generador
de códigos QR de Chrome (icono de compartir de la barra de direcciones; no lo verifiqué
en esta versión). Imprime o proyecta el QR junto a
la dirección escrita, y comprueba que lo lee un teléfono real antes de la defensa.

La demo pública es distinta de la demostración en vivo con el laboratorio: no ingesta
alertas, «Investigar alerta» y «En vivo» simulan llegadas rotuladas como ficticias y los
cambios se pierden al recargar.

## Ventana de relacionadas en la demo: 2 minutos

La API y la ingesta de demo usan `SARA_VENTANA_RELACIONADAS=2m` (la evaluación sigue en
**1 h**; ver `backend/README.md`). Dos alertas del mismo activo o de la misma IP de origen
separadas más de 2 minutos ya no se cuentan como relacionadas. Con ±1 h, **22 de 29**
casos de la demo salían en Alta (conteo del autor sobre la base anterior). Es un ajuste
para que la demostración muestre prioridades distintas, **no una definición validada**.

## Orden recomendado: demostración completa

`pwsh lab/demo/demo-completa.ps1` lanza cinco pasos con **150 s** entre ellos y una cuenta
regresiva. Dura unos **10,5 minutos** (medido). Comprueba todos los objetivos antes de
empezar y admite `-DryRun` y `-Espera 130..600`.

| # | Haz | Di / muestra |
|---|---|---|
| 0 | Antes: `ejecutar-demo.ps1`, `reiniciar-demo.ps1`, interfaz con sesión iniciada y **«En vivo»** activado. Al menos **3 minutos sin lanzar nada** | La ingesta está lista unos 16 s después de arrancar |
| 1 | `pwsh lab/demo/demo-completa.ps1` | Cada paso va en un activo y con una IP de origen distintos |
| 2 | a) un fallo de SSH en `pc-lab-01` | Baja: alerta de nivel bajo en un activo de importancia baja |
| 3 | b) cambio de archivo en `pc-analista` | Media |
| 4 | c) alerta de red en `pc-nuevo` | Información insuficiente: falta de datos no es riesgo bajo |
| 5 | d) inundación web sobre `srv-web`. Abre el caso y registra una decisión | Media: motivos y evidencia; decide el analista |
| 6 | e) ataque SSH sobre `srv-bd` | Dos casos en Alta; en el 5763, las alertas del mismo ataque lo suben |

Durante las esperas hay tiempo para explicar cada expediente.

**No lances ningún otro escenario mientras corre.** Pasó en la primera medición: otra
ejecución a mitad de camino (a las 04:42 UTC; no se sabe quién la lanzó) hizo que el paso
d **no generara alerta**, porque la regla 100101 acababa de saltar y se silencia 60 s
(`ignore=60`). Esa corrida se descartó y se repitió.

Para algo más corto: `escenario-variado.ps1` (≈ 25 s, pasos seguidos; son activos e IP
distintos, así que tampoco se relacionan entre sí si no hubo nada en los 2 min previos).

## Prioridades y tiempos medidos (ventana de 2 min)

Medido el 2026-12-01 de 04:46 a 04:57 UTC en el laboratorio, con `demo-completa.ps1`,
ingesta cada 5 s y `sara_demo`. Se comprobó en el índice que en ese intervalo solo hubo
las alertas de la demo. **Una sola corrida limpia.** «Caso» = segundos desde que empezó el
paso hasta que el caso quedó guardado.

| Paso | Regla, nivel → nivel de alerta | Activo (importancia) | Relacionadas | Prioridad sugerida | Caso |
|---|---|---|---|---|---|
| a | 5760, 5 → Bajo | `pc-lab-01` (Baja) | 0 | **Baja** | 10,6 s |
| b | 550, 7 → Medio | `pc-analista` (Media) | 0 | **Media** | 16,4 s |
| c | 86601, 3 → Bajo | `pc-nuevo` (no catalogado) | 0 | **Información insuficiente** | 11,7 s |
| d | 100101, 10 → Medio | `srv-web` (Alta) | 0 | **Media** | 27,7 s |
| e | 5763, 10 → Medio | `srv-bd` (Alta) | 10 | **Alta** | 13,4 s |
| e | 40112, 12 → Alto | `srv-bd` (Alta) | 10 | **Alta** | 13,6 s |

Las seis coinciden con lo previsto a partir de la Tabla 3.5 y los umbrales 7 y 12 (propuesta):

- **a a d** salen directamente de la matriz: ninguna tuvo relacionadas.
- **5763 sube de Media a Alta** por 10 relacionadas **del propio ataque**: las nueve 5760
  (la demo no las convierte en casos, pero siguen en el índice) y la 40112, todas en el
  mismo segundo. Ninguna ventana razonable las separa; es la correlación de un ataque.
- **40112 es Alta por la matriz** (Alto × Alta); las relacionadas no la cambian.
- En d, las 60 peticiones hacen falta para que salte la regla: la alerta salió 8,8 s
  después de empezar el paso.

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

- **Si repites un paso antes de 2 minutos, sube un nivel.** Reiniciar la demo vacía la
  base, **no el índice**. Al arrancar o reconectar, los agentes generan alertas propias
  (503, 506) que también cuentan.
- Con muchas relacionadas, el motivo dice como mucho 50 (la lista guardada se corta en
  50) aunque el total sea mayor.
- El caso web se ve como «Actividad web» y trae «En palabras simples» (regla 100101, del
  catálogo de demo; `frontend/src/pantallas/expediente/reglas.ts`).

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

## Mediciones anteriores (con la ventana de 1 h)

De fases anteriores; sirven como referencia de tiempos, no de prioridades. Con ±1 h, el
variado dio Baja, Media, Información insuficiente y **Alta** (39 relacionadas) en la
primera corrida, y Media, Alta, Información insuficiente y Alta al repetirlo 8 min
después. En esa segunda corrida, con «En vivo» y una API temporal, los cuatro casos
aparecieron en pantalla sin tocar la página (11,3 a 34,4 s desde el lanzamiento).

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

## Imprimir el expediente

En el expediente, «Imprimir expediente» (o Ctrl+P). En el diálogo de Edge o Chrome:

1. Papel **A4**, escala predeterminada.
2. **Más ajustes → desactivar «Encabezados y pies de página».** La hoja ya trae su pie
   («Expediente C-xxxx · SARA sugiere; decide el analista») y «Página N de M»; los del
   navegador añadirían la dirección y la fecha encima.
3. Si la prioridad o las marcas salen sin color, activar «Gráficos de fondo».

El pie y la numeración usan los márgenes de página de CSS (`@page`), que existen en Chrome
y Edge **131 o posteriores**. Comprobado solo en Edge 158 sin ventana (PDF generado con
`npm run imprimir`); en otros navegadores puede salir sin pie ni número.

La hora de «Impreso» sale en hora de Bolivia (UTC-4, según el reloj del equipo) y en UTC.
Las demás horas son UTC. Las alertas relacionadas se resumen por regla, nivel y activo
(como mucho 5 grupos); el detalle completo está en la pantalla y en «Exportar JSON».

## No probado

- La demo pública en un teléfono físico y publicada en Vercel o Netlify (no se publicó nada;
  los archivos de configuración y los pasos están sin ejecutar en el servicio).
- La interfaz contra la API de demo del puerto 8001 con tu clave. Lo medido «en
  pantalla» usó una instancia temporal de esa API en el 8002 con una clave de prueba.
- `demo-completa.ps1` mirándola en el navegador: sus prioridades se leyeron de
  `sara_demo`. La interfaz con «En vivo» se probó en la fase anterior, no en esta.
- La ventana de 2 min más de una vez en una corrida limpia.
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

## Decisiones abiertas

Sin implementar. Las toma el autor (con el tutor) **antes** del piloto, y no se ajustan
después de ver resultados.

1. **Qué es una alerta relacionada.** Hoy: cualquier otra alerta con la misma IP de origen
   **o** el mismo activo, sin mirar la regla, el nivel ni si es parte del mismo ataque. Una
   sola basta para subir un nivel. Alternativas a valorar: exigir IP y activo, el mismo
   tipo de actividad, un nivel mínimo, excluir las alertas del propio agente (503, 506) o
   exigir más de una.
2. **La ventana de la evaluación.** Hoy ±1 h, elegida por el código; el perfil deja la
   «[ventana definida]» pendiente. La demo usa 2 min solo para mostrar prioridades
   distintas. Falta decidir también si debe mirar solo hacia atrás.
3. **Registro.** Anotar la definición elegida y su motivo en el perfil.

