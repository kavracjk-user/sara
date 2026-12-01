# Diseño de la interfaz del analista — estilo B «expediente forense»

Referencia visual para construir `frontend/`. Los archivos `.dc.html` son el boceto
aprobado por el autor (25-nov-2026): HTML con una sintaxis de plantilla del editor de diseño
(`{{campo}}`, `<sc-for>`, `<sc-if>`). **No son código de producción**: sirven para leer
estructura, textos, medidas y estilos en línea. Los datos que muestran son **ilustrativos**
(casos C-0002 a C-0007, horas y direcciones de ejemplo); no son resultados de la evaluación.

| Archivo | Pantalla (Tabla 4.18 del perfil) |
|---|---|
| `01-lista-de-casos.dc.html` | Lista de casos: caso, tipo de alerta, activo, prioridad sugerida y estado de revisión |
| `02-expediente.dc.html` | Expediente del caso y registro de decisión |
| `03-exportacion.dc.html` | Exportación para la evaluación (RF-14) |

## Concepto
Cada caso es un expediente archivado. La «procedencia» del perfil se muestra como cadena de
custodia: cada evidencia indica el campo de origen y la hora en que se obtuvo (RNF-05).
SARA sugiere; el analista decide (RNF-06). SARA no ejecuta acciones sobre equipos (RNF-01).

## Tokens
| Uso | Valor |
|---|---|
| Fondo (papel de mesa) | `#F2ECDF` |
| Hoja del documento | `#FBF8F1` |
| Hoja del formulario | `#FFFDF8` |
| Pestaña / carpeta manila | `#E4D9BC` |
| Tinta | `#1C1A17` |
| Texto secundario | `#5E574B` |
| Líneas | `#CFC6B2` (finas), `#B9AE96` (bordes), `#1C1A17` (gruesas) |
| Rojo de sello (único acento) | `#B3261E` |
| Títulos | Fraunces 600/700 |
| Texto | IBM Plex Sans 400/500/600 |
| Datos, ids, campos | IBM Plex Mono 400/500 |

## Reglas de diseño
- Un solo color de acento (rojo de sello). La prioridad no depende solo del color: siempre va con texto.
- Prioridad: **Alta** = sello rojo girado con doble borde; **Media** = borde de tinta; **Baja** = borde fino gris;
  **Información insuficiente** = borde discontinuo. Nunca se muestra «Baja» cuando faltan datos.
- Un dato que falta se escribe «Dato no disponible» en cursiva; nunca vacío ni inventado.
- Los estados de un paso son cuatro y distintos: con resultado, sin resultado, fallido, no aplicable.
- La decisión exige elegir qué se decide y una justificación no vacía (RF-11). Al registrar aparece el sello «REGISTRADO».
- Matriz de criterios (Tabla 3.5): filas = nivel de la alerta (Alto, Medio, Bajo); columnas = importancia del activo
  (Alta, Media, Baja, No catalogado); la celda del caso va rodeada en rojo. Los umbrales de nivel están pendientes del tutor.
- Contraste mínimo 4.5:1 en texto; controles de al menos 44 px; etiquetas reales en cada campo.

## Decisiones de implementación (frontend, 2026-11-29)
Los tokens no cambian. Diferencias con el boceto y precisiones:

- **Un solo rojo:** el sello de prioridad Alta (y el anillo de foco). Van en tinta los
  números de caso, la numeración y títulos de sección, la navegación activa, la celda de
  la matriz, los botones, los radios y los errores. En la lista, cada caso Alta lleva su
  sello: es el mismo sello repetido.
- **Sin sombras** en las hojas; **sin numeración romana** en las secciones.
- **Palabras:** «decisión» en lugar de «dictamen»; el botón es «Revisar y registrar» y
  luego «Confirmar y registrar» (confirmación previa, no estaba en el boceto).
- **Expediente:** se agregan «Alerta original», la prioridad considerada por el analista
  y el historial. Orden: prioridad, alerta, evidencias, pasos; en el lateral,
  relacionadas, decisión e historial. El título es la descripción de la regla de Wazuh
  (la API no entrega una descripción redactada) y la pestaña dice «pendiente de
  decisión» o «con decisión» (no hay estado abierto/cerrado).
- **Pasos:** fichas con forma propia por estado: con resultado (marca rellena),
  sin resultado (borde medio, marca redonda), fallido (borde grueso y etiqueta
  invertida), no aplicable (borde discontinuo). Nombres e ids son los reales del backend.
- **Exportación:** se agregan las cuentas y el aviso del insumo de la evaluación.
- **Controles:** los bordes de campos usan el tono secundario para llegar a 3:1; las
  líneas finas quedan para separadores.
- **Teléfono (hasta 720 px):** las tablas pasan a fichas apiladas con la etiqueta encima
  de cada valor.

## Fechas de la exportación (2026-11-29)
- **Demo (corregido):** `t0` salía como `…+00:00` y `t1` como `….000Z`. Ahora ambos usan
  `AAAA-MM-DDTHH:MM:SS.ffffff+00:00`, en CSV y JSON.
- **API real (revisado leyendo el código, sin ejecutarlo):** `t0` y `t1` pasan por la
  misma función, `_iso` en `backend/sara/aplicacion/casos.py` (`datetime.isoformat()`), y
  se leen de columnas `TIMESTAMPTZ` en la misma consulta: no se ve un origen de formatos
  distintos entre ambas.
- **[PENDIENTE — backend]:** `isoformat()` omite la fracción de segundo cuando los
  microsegundos son exactamente 0, así que una fila podría salir sin `.ffffff` (caso muy
  raro); y el desfase escrito depende de la zona horaria de la sesión de PostgreSQL. Si
  la evaluación necesita un formato fijo, conviene normalizar a UTC con microsegundos en
  el backend. No se cambió, y no se comprobó con un archivo exportado por la API real.

## Claridad para la defensa (2026-11-29)
Mismo estilo y mismos tokens. Todo lo nuevo va en tinta.

- **Un sello rojo en el expediente:** está junto al título. El resumen del panel muestra
  la sugerencia en tinta, no un segundo sello. En la lista, cada caso Alta conserva su
  sello (con los datos de demo son dos). **Decidido por el autor (2026-11-29):** se
  mantienen; «un sello por pantalla» no limita la lista.
- **Expediente a dos columnas desde 1024 px:** documento a la izquierda; a la derecha,
  panel fijo con resumen, decisión e historial. «Volver» e «Imprimir» comparten fila
  con la pestaña manila para que el formulario quede a la vista. Por debajo, se apila y
  hay un enlace «Ir al resumen y la decisión». Las alertas relacionadas pasan a la
  columna del documento.
- **Franja «Cómo funciona», contadores y ruta del caso:** bloques de papel con borde;
  números en Plex Mono.
- **Ruta del caso:** los estados de las diligencias usan las mismas marcas que las fichas
  (rellena, círculo, borde grueso, discontinua) y texto.
- **Recorrido:** resaltado con contorno de tinta y ficha fija abajo a la izquierda, sin
  oscurecer la pantalla. En teléfono tapa parte de las secciones altas.
- **Movimiento:** solo el sello y la entrada de las diligencias, y solo sin «reducir
  movimiento».
- **Papel:** una columna, fondo blanco, sin controles; los estados conservan su forma.

## Respuestas de la API real (2026-11-30)
**Causa del primer fallo con la API real:** la API en marcha usaba una imagen `sara-api`
del 25-nov a las 13:01, anterior a la fase 4b (commits de las 13:46 a las 13:56). Los tipos
del frontend ya coincidían con `docs/api/openapi.json`. Se reconstruyó solo ese contenedor
y se comprobó que sus rutas y esquemas publicados son iguales a los del repositorio. Al
actualizar el backend hay que usar `--build`:
`docker compose --profile api up -d --build api`.

| Campo | API anterior (ejemplos reales) | Contrato actual | Antes en pantalla | Ahora |
|---|---|---|---|---|
| `numero_caso` (lista, expediente, exportación) | no viene | `C-0007` o `null` | el id del índice como número | «Sin número»; el id, rotulado como id de la alerta |
| `evidencia[].obtenida_en` | no viene | texto o `null` | «Dato no disponible» | «La API no envió este campo» |
| `alertas_relacionadas[]` | lista de ids | objetos con id, regla, descripción, nivel, hora y agente | «Regla — · nivel —» | los ids, avisando que llegó solo el id |
| `total_relacionadas` | no viene | número | diligencia sin cifra | se cuenta lo recibido |

- **Tres casos distintos:** *dato ausente* (el campo viene con `null`, vacío o «dato no
  disponible») → «Dato no disponible»; *campo no enviado* (la clave no viene) → en fechas y
  valores, «La API no envió este campo»; en cualquier caso, un aviso arriba lista las claves
  que faltan; *valor que la interfaz no sabe interpretar* → se muestra tal cual llegó.
  Límite: algunos textos cortos (regla y nivel en la lista, criticidad) usan «—» o «No
  disponible» también si falta la clave; ahí el aviso es lo que lo distingue.
- **Casos creados con la API anterior:** no guardaban el detalle de las relacionadas, así
  que la API actual entrega la lista vacía y total 0. Como la diligencia dice «con
  resultado», la interfaz avisa que **sí** hubo relacionadas y que falta el detalle. No se
  re-investiga la misma alerta (la API responde 409). **[PENDIENTE — backend]:** en esos
  casos la API informa total 0, y el motivo de prioridad sigue citando la cifra real.
- **Dos horas en el expediente:** «Alerta generada» (`alerta.marca_tiempo`) e «Investigada
  por SARA» (`t0`). Solo cambió la etiqueta; la definición de `t0` y las columnas de la
  exportación no cambiaron. **[PENDIENTE — autor y tutor]:** `docs/api.md` y el esquema
  describen `t0` como «alerta disponible para el analista»; conviene fijar qué es.
- **409 de decisión repetida:** llega como estado 409 con `error.codigo = "conflicto"`. El
  aviso va junto al botón, se desplaza a la vista y no borra lo escrito (aspecto: ver
  «Usabilidad de la decisión y papel»).
- **Demo:** mismas claves que el contrato actual y horas de SARA con el formato de la API.
  La exportación JSON ya no lleva la clave extra `aviso`; el rótulo ficticio sigue en la
  columna `procedimiento`, en el nombre del archivo y en el banner.
- **Alcance de las pruebas:** los ejemplos reales son de la API anterior. El contrato actual
  se prueba con respuestas generadas por el código del backend con repositorio en memoria
  (`frontend/herramientas/generar_contrato.py`), no capturadas de la API en marcha.
  **[PENDIENTE — autor]:** capturar y probar respuestas reales de la API reconstruida.
- Con el aviso de contrato visible (solo con una API desactualizada), a 1280×800 el botón
  «Revisar y registrar» queda 20 px por debajo del borde.

## Usabilidad de la decisión y papel (2026-11-30)
Pedido por el autor.

- **Segundo color, solo para un aviso:** «decisión repetida» usa fondo `#FBEFD0` y borde
  izquierdo `#C58A1B` (tokens `--aviso-fondo` y `--aviso-borde`), texto en tinta e icono
  «!» en círculo. El rojo sigue reservado al sello Alta. Los demás errores van en tinta.
  Se quita solo al modificar la decisión, la prioridad o la justificación (o al volver a
  enviar).
- **Justificación:** de 6 a 12 líneas según el texto, luego scroll interno; redimensionable
  en vertical (si se redimensiona a mano, deja de crecer sola hasta vaciar el campo).
- **Campos faltantes:** contorno y un texto corto debajo.
- **Papel:** la tabla de criterios ya no está obligada a ir entera en una página (solo no
  se parten sus filas) y en papel el sello va al lado del título.

## Modo «En vivo» (2026-12-01)
Pedido por el autor. Usa `GET /casos` como siempre: no hay rutas ni campos nuevos.

- **Interruptor** apagado por defecto, con intervalo de 2, 3, 5 o 10 s (3 por defecto;
  mínimo 2). Consulta en cadena: la siguiente se programa al terminar la anterior, así que
  la cadencia real es el intervalo más lo que tarde la respuesta.
- **Solo con la lista abierta y la pestaña visible.** Se pausa en el expediente (y se
  reanuda al volver), al ocultar la pestaña y al salir. Al volver a la pestaña no hace
  ráfagas: respeta el intervalo.
- **Errores:** aviso discreto bajo el interruptor, sin borrar la lista; la espera se
  duplica hasta 60 s. Con 401 se apaga.
- **Casos nuevos:** los que no estaban y son posteriores a la primera carga (cambiar de
  filtro no marca antiguos). Fila en manila, marca «NUEVO» en tinta durante 8 s, contador
  «N casos nuevos desde que abriste» y «actualizado hace X s». El sello se estampa y la
  fila aparece **solo sin «reducir movimiento»**; la marca se ve siempre. Todo en tinta:
  el rojo sigue siendo del sello Alta.
- **No mover la lista en uso:** con actividad del puntero o del teclado sobre la lista en
  los últimos 4 s, los cambios esperan y aparece «Mostrar N casos nuevos». «En uso» se
  mide por actividad reciente: un puntero quieto encima no congela la lista.
- **Límites:** el contador y las marcas cuentan lo que llega con los filtros puestos (una
  consulta, no dos). Si la API no cambia nada, la lista no se vuelve a pintar.
- **Actividad:** panel plegado por defecto con las 5 llegadas más recientes **entre los
  casos cargados** (hora en que SARA investigó, regla, activo, prioridad).
- **Demo ficticia:** simula hasta cinco llegadas con prioridades distintas, con
  «(llegada simulada, ficticia)» en la descripción y una nota junto al interruptor.
- `actividad_web` (demostración) se muestra como «Actividad web».

## Tema «Grafito» y cinco vistas (2026-12-01, fase 7A)
Pedido por el autor. **Sustituye en pantalla al estilo B «expediente forense»**, que queda
**solo para el papel** (`@media print` restaura colores, fuentes y sellos). Las secciones
anteriores de este documento describen ese estilo y las pantallas previas.

| Token | Pantalla | Papel |
|---|---|---|
| fondo / panel / líneas | `#131518` / `#17191D` / `#25282E` | los de la tabla de tokens de arriba |
| texto / secundario / tenue | `#D9DCE1` / `#8A909B` / `#5D636E` | |
| Alta / Media / Baja / Insuficiente | `#C26B6B` / `#B59A62` / `#6F90B3` / `#7C828D` | sello rojo y tinta |
| aviso (409 y datos ficticios) | `#26221A` con borde `#9C8449` | |

- Variables en `:root`: un tema claro solo tiene que redefinirlas.
- **Tenue solo como adorno** (no llega a 4,5:1). Bordes de campos en `#6B717C` (3:1).
- Prioridad: punto y texto, sin etiquetas de color. El rojo es solo de Alta (el foco usa
  el color del texto). Insuficiente lleva punto hueco: no depende solo del color.
- Fuentes: Inter (`@fontsource/inter`, nueva dependencia) e IBM Plex Mono; cifras tabulares.
- **Menú, panel y vistas:** ver «Fidelidad a las referencias» (abajo), que sustituye lo
  decidido aquí.
- **Datos:** la lista de la API no trae resumen, IP de origen ni importancia: cada
  expediente se pide una vez por sesión (de 4 en 4) con `GET /casos/{id}`.
  - «Casos por hora» usa `t0` (hora en que SARA investigó), no la hora de la alerta.
  - «Tiempo a decisión» es la media de `t1 − t0` de los casos cargados con decisión.
  - «Sin catalogar» cuenta activos fuera del catálogo (no los fallos de consulta).
  - Tabla en columnas estrechas: regla e IP pasan a una segunda línea del resumen; en el
    teléfono solo se ven en el expediente.
- **Evaluación:** JSON local (lista de 12 o `{"pares": [...]}`), validado en el navegador y
  solo en memoria. Sin archivo no hay cifras. La reducción es la de las medias; si SARA
  tarda más se muestra «Aumento». En demo, «Valores de ejemplo» (no son mediciones).
  Esta vista reemplaza la regla anterior de no mostrar cifras de SARA frente a manual.
  **[PENDIENTE — autor]:** registrar en el perfil estas vistas y el cambio de estilo.
- Atajos: `J`/`K` recorren los casos (pantalla grande). No se hicieron `E`/`D`: la
  decisión exige elegirla y justificarla a mano.

## Fidelidad a las referencias y anchuras (2026-12-01, fase 7A-bis)
Referencias: los cinco mockups de `referencias/` (1920×1080).

- **Escala:** `html { font-size: clamp(14px, 0.4vw + 8.3px, 18px) }` y medidas en `rem`;
  en pantalla, `px` solo en bordes y líneas de 1–2 px. En papel, 16 px.
- **Menú:** solo texto (Casos, Detalle del caso, En vivo, Cómo funciona, Evaluación); el
  único símbolo es el botón que lo oculta o abre. Desde 1280 px va desplegado (≈14 rem) y
  al contraer se oculta del todo; por debajo es un cajón. La elección se guarda en
  `localStorage` (`sara.menu`, nada más). En demo, «Recorrido de 2 minutos» y
  «Restablecer datos de demostración» son enlaces de texto al pie.
- **Exportación** ya no está en el menú: se llega desde «Exportar» en Casos y desde
  Evaluación. «Detalle del caso» abre el último caso visto.
- **Panel derecho:** fijo (26 rem) desde 1360 px; por debajo, superpuesto; en el
  teléfono, a pantalla completa.
- **En vivo:** el mapa se calcula con el tamaño real del contenedor (la letra no se encoge
  con el dibujo). IP externas (fuera de RFC 1918) en columnas laterales, como mucho 4 y
  «+N orígenes»; cada arco se prueba con varias curvas y solo se dibuja si no pisa otro
  equipo ni un rótulo (si no hay curva limpia, el equipo se nombra bajo la IP). Sin
  columnas (teléfono), las IP van en una lista bajo el mapa. Sin IP no se dibuja nada.
  El arco es rojo solo si esa IP tiene algún caso Alta.
- **Capturas:** `npm run capturas` (en `frontend/`) usa el Edge instalado y deja en
  `docs/diseno/capturas/` las 6 vistas a 8 tamaños; falla si hay desborde horizontal o
  errores de consola. Van fuera de Git (unos 6 MB).

### Diferencias que quedan respecto a los mockups, y por qué
- **Cifras y textos:** se muestran los de la aplicación. El mockup de Evaluación trae
  valores favorables (26 → 6 min, 10 de 12) que no son mediciones: se mantienen los
  valores de ejemplo mezclados y rotulados.
- **En vivo:** el subtítulo dice cuántos casos hay cargados (no se filtra a 24 h);
  «alertas investigadas» en lugar de «alertas de Wazuh»; «Hoy» cuenta los cargados
  con `t0` de hoy **en hora local del navegador** (las horas UTC que ya se muestran como
  UTC, como el gráfico por hora y las del expediente, siguen en UTC).
- **Cómo funciona:** se conservan textos y ejemplos de la aplicación (cinco límites en
  lugar de cuatro, códigos P1–P4 junto a 01–05).
- **Evaluación:** «Manual» dice **[PENDIENTE autor]** (el procedimiento no está
  documentado) y la pauta se enuncia como condición («debe quedar fijada»), sin afirmar
  que ya está congelada. Se añaden el selector de archivo y la tabla de pares. Por debajo
  de 1360 px los resultados quedan en el panel («Resultados y método»).
- **Casos y Detalle:** no se cambió su composición (pedido por el autor), así que difieren
  de `Grafito_1` y `Grafito_2`: franja «Cómo funciona», interruptor «En vivo», filtros y
  pestañas, expediente por secciones y ruta del caso.
- **Franja «DATOS FICTICIOS DE DEMOSTRACIÓN»:** se mantiene arriba en demo.

## Expediente impreso (2026-12-01, fase 7A-quater)
Mismo estilo papel. Es una versión aparte (`expediente/Impresion.tsx`) que se monta al
imprimir y reemplaza a la pantalla en la hoja; la pantalla no cambió. Orden: cabecera
(resumen en español y, citada, la «Descripción original de Wazuh»), prioridad con la
matriz, alerta original, evidencias, diligencias, relacionadas e historial.

- Diligencias sin códigos internos. Las que no dieron resultado conservan su explicación:
  fallo, sin resultado y no aplicable son cosas distintas (RNF-07).
- Evidencias: la hora de obtención va una vez si todas la traen y coincide al segundo; si
  no, por fila (RNF-05).
- Relacionadas: grupos por regla, nivel, activo y descripción, con conteo y rango; máximo
  5. **Sin IP:** la API no entrega la IP de cada relacionada.
- Esto sustituye la nota anterior sobre el papel: la matriz ahora no se parte.
- `npm run imprimir` genera los PDF de la demo y falla si alguno pasa de 3 páginas;
  `herramientas/pdf_a_png.ps1` los convierte en imágenes.

### Prioridad en papel (fase 7A-quinquies)
Sustituye al sello en la impresión: la palabra sola, recta, sin borde ni fondo, en la
serif de títulos y mayúsculas, con la leyenda debajo en una línea. Colores: Alta `--sello`
(`#B3261E` en papel). **Media, Baja e Insuficiente se oscurecen solo en papel**, con el
mismo tono (HSL) que en pantalla, hasta 4,5:1 o más sobre blanco (fase 7C): Media
`#7E683B` (5,3:1), Baja `#4D6E92` (5,3:1) e Insuficiente `#666B75` (5,4:1); Alta no
cambia (6,5:1). También superan 4,5:1 sobre la hoja `#FBF8F1` y el fondo `#F2ECDF` del
papel. La pantalla no cambia. En blanco y negro la palabra sigue diciendo el nivel.

En los motivos impresos, los códigos P1_lectura_alerta, P2_normalizacion, P2_validacion,
P3_indicadores, P4_catalogo_activos y P4_alertas_relacionadas se escriben con su nombre en
español (P2_validacion: «Validar los campos obligatorios»); los demás quedan como llegan.
Pantalla, exportación y backend no cambian.

## Tema claro, hora local y demo pública (2026-12-01, fase 7C)

**Tema.** Selector de texto en el pie del menú: «Tema: Oscuro · Claro · Sistema» (sin
iconos; la elección va en negrita y con `aria-pressed`). Se guarda en `localStorage`
(`sara.tema`) con try/catch; por defecto, «Sistema» (sigue `prefers-color-scheme` y sus
cambios). El tema se pone en `<html data-tema="oscuro|claro">` antes de dibujar la
página (`src/tema/tema.ts`, llamado desde `main.tsx`). El selector está en el menú: la
pantalla de entrada usa el tema guardado, pero no lo ofrece.

**Tokens del tema claro** (mismos nombres que el oscuro; `:root[data-tema="claro"]` en
`src/estilos/tokens.css`). Contrastes calculados con la fórmula de WCAG 2.x sobre fondo,
hoja y realce (el mínimo de cada fila):

| Token | Valor | Contraste mínimo |
|---|---|---|
| `--fondo` / `--hoja` / `--manila` | `#F0F1F3` / `#FFFFFF` / `#E6E8EC` | — |
| `--tinta` | `#1B1E23` | 13,6:1 |
| `--secundario` | `#575D68` | 5,4:1 |
| `--sello` (Alta, rojo) | `#B3261E` | 5,3:1 |
| `--prio-media` (ocre) | `#735F36` | 5,0:1 |
| `--prio-baja` (azul grisáceo) | `#466484` | 5,0:1 |
| `--prio-insuf` (gris) | `#5C616A` | 5,1:1 |
| `--aviso-borde` sobre `--aviso-fondo` `#F5ECD2` | `#705F35` | 5,3:1 |
| `--control-borde` (bordes de campos) | `#7A818D` | 3,2:1 (mínimo de 3:1) |

`--tenue` (`#9AA0AA`) sigue siendo solo para adornos. El rojo es solo de Alta, como en el
oscuro. Sin degradados ni sombras. Lo comprueban `tokens.test.ts` (los valores) y
`npm run capturas` (el texto ya dibujado, en las cinco vistas).

**Papel.** El bloque `@media print` fija los mismos tokens con `:root, :root[data-tema]`:
la hoja impresa no cambia con el tema. `npm run imprimir` lo comprueba.

**Hora.** «Hoy» de En vivo cuenta los casos del día en hora local del navegador. Las
horas que ya se muestran en UTC (gráfico por hora, expediente, exportación) siguen en UTC.

**Demo pública.** `npm run build:demo` → `dist-demo/` (datos ficticios, sin API ni
inicio de sesión real), verificada con `npm run verificar:demo`. Pasos de publicación en
`docs/demo.md`.
