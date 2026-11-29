# SARA — interfaz del analista (frontend)

React 19 + Vite 8 + TypeScript 6 (estricto). Cliente delgado de la API de SARA
(`docs/api.md`, `docs/api/openapi.json`). Estilo «expediente forense»
(`docs/diseno/README.md`). Cambio a React aprobado por el Product Owner (ver
`docs/adr/0001-arquitectura.md`).

> **Estado (2026-11-29):** entrada del analista, cliente de la API, modo demostración y
> la pantalla «Lista de casos». El expediente, el registro de decisión y la exportación
> son las siguientes pantallas (la ruta `/casos/:id` muestra hoy un aviso).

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

- **Probado (Vitest, sin backend):** entrada (éxito, 401, sin red, seudónimo vacío,
  Salir, la clave no queda en storage, cookies, URL ni documento); cliente de la API
  con `fetch` simulado (401, 404, 409 de investigar y de decidir, 504, red, error no
  JSON, id inválido, exportación como blob, tipos iguales a `openapi.json`); lista
  (registro, filtros, búsqueda, carga, vacío, error con reintento, investigar con 409,
  504, 404 y éxito, sin palabras de veredicto); demo (banner y cobertura de datos).
- **Revisado a ojo** en el navegador solo en **modo demo**.
- **No probado contra la API real** en esta etapa: la entrada, la lista y «Investigar
  alerta» con el backend levantado (CORS real, tiempos de una investigación real).

## Límites conocidos

- La lista pide como máximo 100 casos por página. La prioridad y «pendiente/decidido» se
  filtran en la API; el tipo de decisión y la búsqueda, sobre la página cargada.
- El listado de la API no trae el motivo ni la importancia del activo: para «Información
  insuficiente» se pide el expediente de esos casos para mostrar su motivo.
