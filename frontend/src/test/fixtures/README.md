# Fixtures de las pruebas del frontend

| Carpeta | Qué es |
|---|---|
| `api-anterior/` | Respuestas **reales** de la API en marcha con el laboratorio (30-nov-2026), tomadas con una imagen `sara-api` del 25-nov a las 13:01, **anterior a la fase 4b**: sin `numero_caso`, `obtenida_en` ni `total_relacionadas`, y con las relacionadas como lista de ids. Copia de `docs/evidencias/`, sin BOM. Se guardaron con PowerShell, que dejó mal codificada una tilde en un motivo («estÃ¡»); no se corrigió. Revisadas: sin claves; las IP son las sintéticas del laboratorio. |
| `contrato-actual/` | **No son capturas de la API en marcha.** Las produce el código actual del backend con repositorio en memoria y alertas reales del laboratorio (`herramientas/generar_contrato.py`). Las relacionadas están elegidas a mano para dar forma. Sirven para la forma de la respuesta, no como resultados. |

**[PENDIENTE — autor]:** capturar la lista, un expediente y la exportación con la API ya
reconstruida, investigando una alerta nueva, para probar con datos reales del contrato actual.
