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

