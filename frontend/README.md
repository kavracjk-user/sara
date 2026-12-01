# SARA — interfaz del analista (frontend)

React 19 + Vite 8 + TypeScript 6 (estricto). Cliente delgado de la API de SARA
(`docs/api.md`, `docs/api/openapi.json`). Estilo «expediente forense»
(`docs/diseno/README.md`). Cambio a React aprobado por el Product Owner (ver
`docs/adr/0001-arquitectura.md`).

> **Estado (2026-11-29):** las tres pantallas de la Tabla 4.18 (lista de casos,
> expediente con registro de decisión y exportación), entrada del analista y modo
> demostración. **Todo está probado solo con Vitest y en modo demo; nada contra la API
> real.**

| Ruta | Pantalla |
|---|---|
| `/casos` (`/` redirige aquí) | Lista de casos e «Investigar alerta» |
| `/casos/:id` | Expediente, decisión e historial |
| `/exportacion` | Exportación CSV/JSON (RF-14) |
| cualquier otra | 404 |

## Instalar y correr

Requiere Node 20 o posterior (probado con Node 26.13 y npm 11.20).

```
cd frontend
npm install
npm run dev          # http://localhost:5173
```

Abre **http://localhost:5173** (no `127.0.0.1`): el backend admite por CORS exactamente
el origen `http://localhost:5173` (`ORIGEN_CORS_POR_DEFECTO` en
`backend/sara/interfaces/api.py` y `SARA_CORS_ORIGEN` en `.env.example`). Si cambias el
puerto o el host, cambia también `SARA_CORS_ORIGEN` del backend.

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo en `localhost:5173` (puerto fijo) |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest (una pasada) |
| `npm run build` | Comprobación de tipos y compilación a `dist/` (uso real: **no se publica**) |
| `npm run build:demo` | Demostración pública (datos ficticios) en `dist-demo/`, con verificación |
| `npm run preview:demo` | Sirve `dist-demo/` en `localhost:5173` para revisarla |
| `npm run verificar:demo` | Solo la verificación de `dist-demo/` (sin claves ni datos reales) |
| `npm run capturas` | Capturas de las cinco vistas en ambos temas y comprobaciones (ver abajo) |
| `npm run imprimir` | PDF de expedientes de demo y comprobación de que el papel no depende del tema |
| `npm run api-real` | Prueba **manual** de las vistas contra la API de demo del 8001 (pide la clave) |
| `npm run verificar` | Todo lo anterior en un solo comando, con informe en `docs/diseno/capturas/` |

## Variables

Solo de compilación y **sin secretos** (ver `.env.ejemplo`; para cambiarlas crea
`.env.local`, que Git ignora):

| Variable | Por defecto | Uso |
|---|---|---|
| `VITE_API_URL` | `http://localhost:8000` | Dirección de la API de SARA |
| `VITE_MODO_DEMO` | `false` | `true` usa datos ficticios y no llama a la API |

## Clave de API y sesión

- La clave **no** va en el código ni en archivos `.env`: el analista la escribe al
  entrar (campo de contraseña) junto con su **seudónimo** (p. ej. `analista-01`, no el
  nombre real, RNF-03).
- Se valida con `GET /salud` y con un endpoint protegido (`GET /casos?tamano=1`).
- Vive solo en memoria (dentro del cliente, en el estado de React): nunca en
  `localStorage`, `sessionStorage`, cookies ni la URL. Viaja solo en la cabecera
  `X-API-Key`. **Recargar la página o pulsar «Salir» pide entrar de nuevo.**
- La exportación se descarga con `fetch` y la clave en la cabecera (nunca un enlace
  directo con la clave).

## Modo demostración

Para la defensa, desde la **raíz del repositorio**:

```
VITE_MODO_DEMO=true npm --prefix frontend run dev     # http://localhost:5173
```

En PowerShell:

```
$env:VITE_MODO_DEMO="true"; npm --prefix frontend run dev
```

(La variable queda puesta en esa consola; para volver al modo real:
`Remove-Item Env:VITE_MODO_DEMO`. El puerto 5173 es fijo: si ya hay un servidor
abierto, ciérralo antes.)

- Banner fijo «DATOS FICTICIOS DE DEMOSTRACIÓN»; cualquier clave entra.
- 8 casos **ficticios** (IPs de documentación o del laboratorio sintético) que cubren:
  alertas de nivel Alto, Medio y Bajo; prioridades Alta, Media, Baja e «Información
  insuficiente»; una alerta que sube a Alta por alertas relacionadas; el agente 099 no
  catalogado; pasos con resultado, sin resultado, fallido y no aplicable; y casos
  pendientes, escalados, descartados y con más información solicitada.
- «Investigar alerta» en demo: `DEMO-NUEVA-1` y `DEMO-NUEVA-2` crean un caso; el id de
  un caso existente (p. ej. `demo-0003`) da 409 y abre ese caso; `DEMO-LENTA` da 504;
  cualquier otro id, 404.

## Para entender SARA de un vistazo

- **Franja «Cómo funciona»** en la lista: 4 pasos; plegable, abierta en modo demo.
- **Contadores** (pendientes, Alta pendientes, con decisión), calculados con los casos
  **cargados** (hasta 100 por página, con los filtros puestos); la nota dice cuántos.
- **Orden por defecto:** pendientes primero; Alta, Media, Baja, Información
  insuficiente; luego los más recientes. Se puede cambiar; ordena los casos cargados.
- **«En palabras simples»** bajo el título, para las 8 reglas catalogadas
  más la regla local 100101 del catálogo de demo (`src/pantallas/expediente/reglas.ts`;
  una prueba compara los ids con `REGLAS_CATALOGADAS` y `REGLAS_DEMO`). Si el backend
  cataloga otra regla, la prueba falla hasta que se escriba y verifique su texto.
- **Ruta del caso:** alerta → 5 diligencias con su estado → prioridad sugerida →
  decisión. Las 5 son las que registra el backend (P1, P2, P3 y dos P4); P5 es la
  sugerencia. Si hubo un paso extra de validación y falló, se avisa en la misma franja.
- **«Investigar alerta»:** en demo repasa las diligencias una cada 600 ms, rotulado
  «Simulación de demostración» (el caso ficticio ya está creado cuando empieza). En modo
  real muestra las 5 como pendientes, un reloj y el aviso de hasta 90 s: **no hay avance
  simulado**, porque la API no informa el progreso.
- **Recorrido de 2 minutos** (solo demo): 7 paradas; flechas para avanzar y volver,
  `Esc` para salir. Propio, sin librerías. El nombre indica la duración prevista para
  explicarlo; no está cronometrado.
- **Restablecer datos de demostración** (solo demo): vuelve las decisiones **y los casos
  creados con «Investigar»** al estado inicial. Recargar la página hace lo mismo, pero
  además pide entrar de nuevo.
- **Animación:** el sello se estampa y las diligencias aparecen en secuencia; con
  «reducir movimiento» del sistema no hay ninguna.
- **Imprimir expediente:** sin cabecera, navegación, banner ni formulario; conserva el
  historial; pie con número de caso y fecha. En demo, el papel lleva el rótulo de datos
  ficticios (arriba y en el pie).

## Modo «En vivo»

Interruptor en la lista de casos (detalle en `docs/diseno/README.md`). Código en
`src/pantallas/envivo/`: `sondeo.ts` (cadena de consultas, pausa y espera creciente),
`estado.tsx` (memoria de la sesión), `useListaEnVivo.ts` (no mover la lista en uso),
`BarraEnVivo.tsx` y `PanelActividad.tsx`. En demo, `ClienteDemo.simularLlegada()`.

Para la API de demostración solo cambia `VITE_API_URL` (`docs/demo.md`).

## Expediente y decisión

- Pasos como fichas con los cuatro estados distinguidos por forma, marca y texto.
  **La API no devuelve el resultado de cada paso**, solo su estado: la ficha muestra la
  parte del expediente que ese paso produce (evidencias, indicadores, importancia del
  activo, relacionadas).
- Decisión: nada preseleccionado (tampoco la prioridad de SARA); justificación de 20 a
  2000 caracteres (el mínimo de 20 es de la interfaz: la API solo exige que no esté
  vacía); analista de la sesión; confirmación previa; 409 con mensaje claro; ante un
  error de red avisa que no se sabe si quedó registrada.
- **Limitación del backend:** si la consulta al catálogo falla, el motivo que escribe la
  API dice «El activo no figura en el catálogo local». La interfaz lo detecta por el
  estado del paso: en el expediente aclara que debe leerse como «no se pudo consultar»
  y en la lista muestra «No se pudo consultar el catálogo de activos». El texto de la API
  no se cambió.

## Exportación

- Vista previa con `GET /exportacion`: filas, texto del archivo y cuentas de casos, de
  decisiones incluidas (la **primera** de cada caso, no todo el historial) y de casos
  sin decisión.
- Descarga con `fetch` y `X-API-Key`; nombre fechado en UTC
  (`sara_exportacion_AAAAMMDDTHHMMZ.csv`; en demo `sara_DEMO-FICTICIO_exportacion_…`).
  En demo, además, la columna `procedimiento` vale `DEMO-FICTICIO`.
- Es el insumo de la evaluación comparativa (12 pares), pero incluye **todos** los casos
  guardados: hay que comprobar que correspondan al piloto.

## Build de demostración (el único publicable)

```
npm --prefix frontend run build:demo      # genera frontend/dist-demo y la verifica
npm --prefix frontend run preview:demo    # revisar en http://localhost:5173
```

Sirve igual en PowerShell. No hace falta fijar variables: el script pone
`VITE_MODO_DEMO=true` y `VITE_API_URL` vacía (mandan sobre `.env.local`), deja la marca
`DEMO.txt` y ejecuta `herramientas/verificar-dist.mjs` (sin claves, sin archivos de
entorno ni mapas de código, sin direcciones de la API real ni IP fuera de las de la demo).
Los pasos para Vercel o Netlify y el QR están en `docs/demo.md` («Demo pública para
teléfonos»); `vercel.json`, `netlify.toml` y `public/` ya traen la configuración.

- **SOLO este build, con datos ficticios y el banner «DATOS FICTICIOS DE
  DEMOSTRACIÓN», puede publicarse.** El build de uso real (`npm run build` sin la
  variable, con backend) **no se publica**: es para el equipo del laboratorio.
- Antes de publicar, abre `npm run preview:demo` y comprueba que aparece el banner. La
  demo vive en `dist-demo/`, aparte de `dist/` (el build real), para no mezclarlas.
- Si el alojamiento es estático, necesita devolver `index.html` para cualquier ruta (si
  no, abrir directamente `/exportacion` da 404 del servidor). No se configuró ningún
  servicio de alojamiento ni se hizo ningún despliegue.

## Reglas de contenido y diseño que se cumplen

- La prioridad es una **sugerencia** de SARA con sus motivos; la decisión es del analista.
  No se usan «veredicto», «dictamen» ni «resultado final» (hay una prueba).
- «Información insuficiente» se muestra como tal, con su motivo; nunca como «Baja».
- Tokens exactos de `docs/diseno/README.md`; sin gradientes, glassmorphism ni sombras
  (hay una prueba). Fraunces para títulos, IBM Plex Sans para texto, IBM Plex Mono para
  ids, números y fechas; fuentes empaquetadas con `@fontsource` (sin CDN).
- El rojo de sello solo se usa en el sello de prioridad Alta (y en el anillo de foco por
  accesibilidad); los números de caso, el contador y la navegación van en tinta, a
  diferencia del boceto.

## Qué está probado y qué no

- **Probado (Vitest, 208 pruebas, sin backend; las de contrato, en `src/test/fixtures/README.md`):** entrada; cliente de la API; lista
  (filtros, contadores, orden); expediente (estados de paso, motivos, información
  insuficiente, ruta del caso, panel, reglas en palabras simples); decisión;
  «Investigar» (simulación paso a paso, y modo real sin avance falso, 409 y 504);
  recorrido (7 paradas, teclado, foco) y restablecer; impresión (el formulario se oculta
  y el historial no) y animaciones condicionadas a «sin movimiento reducido» (estas dos,
  comprobadas sobre las hojas de estilo); exportación (formato de fechas); navegación.
- **Revisado en el navegador, solo en modo demo:** a 390 y 1280 px, lista, expedientes,
  exportación y recorrido sin desplazamiento horizontal (incluido el primer fotograma de
  la animación en los 8 expedientes a 390 px) y sin otro rojo que el sello Alta. A
  1280×800, en los 5 expedientes medidos «Revisar y registrar» se ve sin desplazarse.
- **Impresión:** dos expedientes de demo (C-0001 y C-0006) impresos a PDF con Microsoft
  Edge sin ventana, a partir del HTML generado en pruebas y el CSS compilado: sin hoja
  en blanco y sin fichas cortadas. **No** se probó con el botón en un navegador abierto
  ni con una impresora, ni en otros navegadores.
- **Modo «En vivo» (2026-12-01):** probado con temporizadores simulados (consultas,
  pausa por expediente y pestaña oculta, sin solapes, resaltado, retención, errores,
  401, movimiento reducido sobre la hoja de estilos, demo). En el navegador, contra el
  laboratorio con una instancia temporal de la API de demo: los cuatro casos del
  escenario variado aparecieron sin tocar la página, y con un expediente abierto no
  hubo consultas. En demo ficticia, a 390 y 1280 px sin desplazamiento horizontal.
  No probado: ocultar la pestaña en un navegador real, sesiones largas ni lectores de
  pantalla.
- **No probado:** lectores de pantalla, auditoría automática de accesibilidad,
  teléfonos físicos, ni un ensayo cronometrado de la defensa.
- **Capturas y anchuras (2026-12-01):** `npm run capturas` en Edge sin ventana, demo y
  tema oscuro: 6 vistas a 2560, 1920, 1536, 1366, 1280, 1024, 768 y 390 px (y 360 solo
  para el ancho), sin desplazamiento horizontal ni errores de consola. Requiere Edge
  instalado y no descarga navegadores. No sustituye la revisión visual.

- **Papel (2026-12-01):** `npm run imprimir` en Edge sin ventana: C-0002, C-0006, C-0004 y
  C-0005 de la demo (una por prioridad) salen en 2 páginas A4. No probado con el diálogo de impresión ni en papel.
  Ver `docs/demo.md` («Imprimir el expediente»).

## Tema claro y oscuro

Selector en el pie del menú, solo texto: «Tema: Oscuro · Claro · Sistema». Se recuerda en
`localStorage` (`sara.tema`, con try/catch) y por defecto es «Sistema». Código en
`src/tema/` (`tema.ts`, `SelectorTema.tsx`); los colores, en `src/estilos/tokens.css`
(`:root[data-tema="claro"]`). El papel del expediente no depende del tema. Detalle y
contrastes en `docs/diseno/README.md` («Tema claro, hora local y demo pública»).

## Capturas y revisión de pantallas pequeñas

`npm run capturas` compila la demo en una carpeta temporal (no toca `dist/`), recorre las
cinco vistas en **ambos temas** y deja en `docs/diseno/capturas/` (fuera de Git) las
imágenes `vista-tema-ANCHOxALTO.png` y el informe `_informe-capturas.txt`. Comprueba, y
sale con código 1 si falla: sin desplazamiento horizontal (dice qué elemento sobra), sin
errores de consola, contraste del texto ≥ 4,5:1 (3:1 si es grande), y por debajo de
1280 px que el menú plegable abre, cabe en la pantalla, muestra el selector de tema y
cierra con Esc. Opciones: nombres de vista, `--tema=claro|oscuro`, `--rapido` (solo 390,
768 y 1280 px). Requiere Edge instalado. **No sustituye la revisión visual.**

## Prueba contra la API real (manual)

`npm run api-real` levanta la interfaz en `http://localhost:5173` contra la API de demo
(`http://127.0.0.1:8001`, o `-- --api=...`), pide la clave en el terminal sin mostrarla y
recorre casos, un expediente, «En vivo», «Cómo funciona» y «Evaluación» en ambos temas y
tres anchuras. Informa de errores de consola, de página, solicitudes fallidas y
respuestas ≥ 400, y deja el informe en `docs/diseno/capturas/real/`. La clave no se
guarda ni se escribe en el informe. Las capturas llevan datos de la base de demo: no las
compartas. Requiere la API de `docs/demo.md` en marcha y Edge instalado.

## Límites conocidos

- La lista pide como máximo 100 casos por página. La prioridad y «pendiente/decidido» se
  filtran en la API; el tipo de decisión y la búsqueda, sobre la página cargada.
- El listado de la API no trae el motivo ni la importancia del activo: para «Información
  insuficiente» se pide el expediente de esos casos para mostrar su motivo.
- La vista previa de exportación pide el archivo en JSON y en CSV al abrir la pantalla.

## Tema y vistas (fase 7A)

Detalle en `docs/diseno/README.md` («Tema Grafito» y «Fidelidad a las referencias»). Código nuevo en `src/componentes/shell/`
(menú, panel, anchuras, foco), `src/datos/detalles.tsx`, `src/pantallas/casos/`,
`mapa/` («En vivo»), `como/` y `evaluacion/`. Archivo de la evaluación:

```json
{"pares": [{"caso": "P01", "tiempo_manual_min": 1, "tiempo_sara_min": 1,
            "prioridad_sara": "Media", "prioridad_experto": "Media"}]}
```

(12 pares; los números de arriba solo muestran el formato.)

### Verificación manual

| Anchura | Comprobar |
|---|---|
| 1920 | Menú desplegado y panel fijo; elegir un caso, registrar una decisión; contraer (se oculta del todo) y recargar |
| 1280 | Menú desplegado y panel superpuesto; «Últimos casos» en En vivo; imprimir |
| 1024 | Menú en cajón; Esc y tocar fuera lo cierran |
| 390 | Cajón a toda la altura; tarjetas; panel a pantalla completa; IP listadas bajo el mapa |
