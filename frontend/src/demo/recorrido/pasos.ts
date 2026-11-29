export interface PasoRecorrido {
  ruta: string;
  /** Elemento que se resalta. */
  selector: string;
  titulo: string;
  texto: string;
}

/** Caso ficticio de nivel Alta que se usa en los pasos del expediente. */
const CASO = "/casos/demo-0001";

export const PASOS_RECORRIDO: readonly PasoRecorrido[] = [
  {
    ruta: "/casos", selector: ".lista__hoja", titulo: "La lista de casos",
    texto: "Cada alerta investigada queda como un caso numerado. Primero salen los que esperan decisión.",
  },
  {
    ruta: "/casos", selector: '[data-recorrido="contadores"]', titulo: "Lo que falta revisar",
    texto: "Cuántos casos esperan al analista, cuántos de prioridad sugerida Alta y cuántos ya tienen decisión.",
  },
  {
    ruta: "/casos", selector: 'tr[data-prioridad="Alta"]', titulo: "Un caso de prioridad Alta",
    texto: "El sello es una sugerencia de SARA para ordenar la atención. No es una decisión.",
  },
  {
    ruta: CASO, selector: '[data-recorrido="porque"]', titulo: "El porqué",
    texto: "SARA muestra sus motivos y la tabla de criterios con la celda de este caso.",
  },
  {
    ruta: CASO, selector: '[data-recorrido="evidencias"]', titulo: "Las evidencias",
    texto: "Cada dato dice de qué campo de la alerta salió y a qué hora se obtuvo.",
  },
  {
    ruta: CASO, selector: '[data-recorrido="panel-decision"]', titulo: "Decide el analista",
    texto: "Nada viene marcado. La decisión pide una justificación y queda en el historial. SARA no bloquea ni aísla equipos.",
  },
  {
    ruta: "/exportacion", selector: '[data-recorrido="exportacion"]', titulo: "La exportación",
    texto: "Los casos se descargan en CSV o JSON como insumo de la evaluación comparativa.",
  },
];
