/**
 * Las 5 diligencias que registra el backend al investigar (aplicacion/pipeline.py y
 * interfaces/flows.py), en su orden. La prioridad sugerida (P5) no es una diligencia.
 */
export const DILIGENCIAS = [
  { paso: "P1_lectura_alerta", codigo: "P1", corto: "Leer la alerta" },
  { paso: "P2_normalizacion", codigo: "P2", corto: "Ordenar sus datos" },
  { paso: "P3_indicadores", codigo: "P3", corto: "Extraer indicadores" },
  { paso: "P4_catalogo_activos", codigo: "P4", corto: "Consultar el activo" },
  { paso: "P4_alertas_relacionadas", codigo: "P4", corto: "Buscar relacionadas" },
] as const;
