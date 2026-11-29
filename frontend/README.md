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
| `npm run build` | Comprobación de tipos y compilación a `dist/` |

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

```
VITE_MODO_DEMO=true npm run dev        # PowerShell: $env:VITE_MODO_DEMO="true"; npm run dev
```

- Banner fijo «DATOS FICTICIOS DE DEMOSTRACIÓN»; cualquier clave entra.
- 8 casos **ficticios** (IPs de documentación o del laboratorio sintético) que cubren:
  alertas de nivel Alto, Medio y Bajo; prioridades Alta, Media, Baja e «Información
  insuficiente»; una alerta que sube a Alta por alertas relacionadas; el agente 099 no
  catalogado; pasos con resultado, sin resultado, fallido y no aplicable; y casos
  pendientes, escalados, descartados y con más información solicitada.
- «Investigar alerta» en demo: `DEMO-NUEVA-1` y `DEMO-NUEVA-2` crean un caso; el id de
  un caso existente (p. ej. `demo-0003`) da 409 y abre ese caso; `DEMO-LENTA` da 504;
  cualquier otro id, 404.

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
VITE_MODO_DEMO=true npm run build      # genera frontend/dist
npm run preview                        # revisar en http://localhost:5173
```

En PowerShell:

```
$env:VITE_MODO_DEMO="true"; npm run build; Remove-Item Env:VITE_MODO_DEMO
```

- **SOLO este build, con datos ficticios y el banner «DATOS FICTICIOS DE
  DEMOSTRACIÓN», puede publicarse.** El build de uso real (`npm run build` sin la
  variable, con backend) **no se publica**: es para el equipo del laboratorio.
- Antes de publicar, abre `npm run preview` y comprueba que aparece el banner:
  `dist/` guarda solo el último build, sea cual sea.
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

- **Probado (Vitest, 60 pruebas, sin backend):** entrada; cliente de la API con `fetch`
  simulado y tipos iguales a `openapi.json`; lista; expediente (4 estados de paso,
  motivos, información insuficiente, catálogo y relacionadas fallidos, matriz igual a la
  de `priority.py`); decisión (validaciones, confirmación, 409, red, historial);
  exportación (blob, nombre, demo, cliente HTTP con la clave en la cabecera);
  navegación, 404, teclado básico y contraste de los pares de color.
- **Revisado a ojo en modo demo** a 390 y 1280 px (sin desplazamiento horizontal a 390
  px en lista, expediente y exportación). El build de demo se abrió con `npm run
  preview`: se registró una decisión y no hubo peticiones al puerto 8000.
- **No probado contra la API real:** entrada, CORS, lista, «Investigar alerta»,
  expediente con casos reales, registro de decisiones y exportación.
- **No probado:** descarga real del archivo en un navegador (en las pruebas el clic está
  simulado), lectores de pantalla, auditoría automática de accesibilidad (axe,
  Lighthouse), otros navegadores y teléfonos físicos.
- **Sin capturas:** Playwright no está instalado en este equipo y no se instaló.

## Límites conocidos

- La lista pide como máximo 100 casos por página. La prioridad y «pendiente/decidido» se
  filtran en la API; el tipo de decisión y la búsqueda, sobre la página cargada.
- El listado de la API no trae el motivo ni la importancia del activo: para «Información
  insuficiente» se pide el expediente de esos casos para mostrar su motivo.
- La vista previa de exportación pide el archivo en JSON y en CSV al abrir la pantalla.
