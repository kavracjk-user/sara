/**
 * Geometría del mapa «En vivo», en píxeles del contenedor real (por eso la letra no se
 * encoge con el dibujo). Todas las medidas son múltiplos del tamaño raíz (`rem`).
 *
 * Las IP externas van en una columna a cada lado, fuera del anillo de equipos. Cada arco
 * se prueba con varias curvaturas y solo se dibuja si no pisa otro equipo ni ningún
 * rótulo; si el ancho no deja sitio para las columnas, las IP se listan bajo el mapa.
 */
import type { Equipo, Externa } from "./modeloMapa";

export const MAX_EXTERNAS = 4;

export interface Punto { x: number; y: number }
export interface Caja { x0: number; y0: number; x1: number; y1: number }
export interface Circulo extends Punto { r: number }
export interface NodoEquipo extends Circulo { equipo: Equipo; rotulo: Caja }
export interface Arco { destino: string; d: string; inicio: Punto; control: Punto; fin: Punto }
export interface Marcador extends Punto {
  externa: Externa;
  lado: "izquierda" | "derecha";
  rotulo: Caja;
  arcos: Arco[];
  /** Equipos a los que no se pudo llegar sin cruzar nada: se nombran en el rótulo. */
  sinArco: string[];
}

export interface Distribucion {
  centro: Circulo;
  anillos: number[];
  nodos: NodoEquipo[];
  marcadores: Marcador[];
  /** Con poco ancho no hay columnas: las IP van en una lista bajo el dibujo. */
  enLista: Externa[];
  restantes: number;
}

const COLUMNA_REM = 11.5;
const RADIO_MIN_REM = 9;

export function distribuir(equipos: readonly Equipo[], externas: readonly Externa[],
                           ancho: number, alto: number, rem: number): Distribucion {
  const escala = Math.max(0.7, Math.min(1, ancho / (44 * rem)));
  const mayor = Math.max(1, ...equipos.map((e) => e.casos));
  const radio = (casos: number) => (1.7 + 1.25 * Math.sqrt(casos / mayor)) * rem * escala;
  const radioMax = 2.95 * rem * escala;

  const visibles = externas.slice(0, MAX_EXTERNAS);
  const cx = ancho / 2;
  const hueco = cx - radioMax - COLUMNA_REM * rem;
  const conColumnas = visibles.length > 0 && hueco >= RADIO_MIN_REM * rem;

  // Arriba cabe el círculo; abajo, el círculo y sus dos líneas de rótulo.
  const arriba = radioMax + 0.5 * rem;
  const abajo = radioMax + 2.75 * rem;
  const ry = Math.max(6 * rem, (alto - arriba - abajo) / 2);
  const cy = arriba + ry;
  const rxLibre = Math.max(5 * rem, Math.min(cx - radioMax - 2.25 * rem, ry * 1.3));
  const rx = conColumnas ? Math.min(rxLibre, hueco) : rxLibre;

  const nodos: NodoEquipo[] = equipos.map((equipo, i) => {
    const angulo = (i / Math.max(1, equipos.length)) * 2 * Math.PI - Math.PI / 2;
    const x = cx + Math.cos(angulo) * rx;
    const y = cy + Math.sin(angulo) * ry;
    const r = radio(equipo.casos);
    return {
      equipo, x, y, r,
      rotulo: { x0: x - 4.5 * rem, y0: y + r + 0.25 * rem, x1: x + 4.5 * rem, y1: y + r + 2.4 * rem },
    };
  });

  const base: Distribucion = {
    centro: { x: cx, y: cy, r: 2.2 * rem * escala },
    anillos: [ry * 0.56, ry * 1.1],
    nodos,
    marcadores: [],
    enLista: conColumnas ? [] : visibles,
    restantes: externas.length - visibles.length,
  };
  if (!conColumnas) return base;

  const marcadores = colocarMarcadores(visibles, nodos, ancho, alto, cx, rem);
  for (const m of marcadores) {
    for (const nombre of m.externa.equipos) {
      const destino = nodos.find((n) => n.equipo.nombre === nombre);
      if (!destino) continue;
      const arco = trazar(m, destino, nodos, marcadores, ancho, alto, rem);
      if (arco) m.arcos.push(arco);
      else m.sinArco.push(nombre);
    }
  }
  return { ...base, marcadores };
}

function colocarMarcadores(externas: readonly Externa[], nodos: readonly NodoEquipo[],
                           ancho: number, alto: number, cx: number, rem: number): Marcador[] {
  const destinoDe = (x: Externa) => nodos.find((n) => n.equipo.nombre === x.equipos[0]);
  const lados: Record<Marcador["lado"], { externa: Externa; y: number }[]> = { izquierda: [], derecha: [] };
  for (const externa of externas) {
    const destino = destinoDe(externa);
    const dx = destino ? destino.x - cx : 0;
    const lado = dx < -1 ? "izquierda" : dx > 1 ? "derecha"
      : lados.izquierda.length <= lados.derecha.length ? "izquierda" : "derecha";
    // Un poco por encima de su destino, para que el arco llegue desde fuera.
    lados[lado].push({ externa, y: (destino?.y ?? alto / 2) - 2.5 * rem });
  }
  const salida: Marcador[] = [];
  const paso = 4.5 * rem;
  const minimo = 1.25 * rem;
  const maximo = alto - 4.5 * rem;
  for (const lado of ["izquierda", "derecha"] as const) {
    const fila = lados[lado].sort((a, b) => a.y - b.y);
    let previo = minimo - paso;
    for (const f of fila) {
      f.y = Math.max(f.y, previo + paso);
      previo = f.y;
    }
    let siguiente = maximo + paso;
    for (let i = fila.length - 1; i >= 0; i--) {
      const f = fila[i] as (typeof fila)[number];
      f.y = Math.max(minimo, Math.min(f.y, siguiente - paso));
      siguiente = f.y;
    }
    for (const f of fila) {
      const x = lado === "izquierda" ? 0.75 * rem : ancho - 0.75 * rem;
      const rotulo = lado === "izquierda"
        ? { x0: x - 0.5 * rem, y0: f.y + 0.55 * rem, x1: x + 9.5 * rem, y1: f.y + 3 * rem }
        : { x0: x - 9.5 * rem, y0: f.y + 0.55 * rem, x1: x + 0.5 * rem, y1: f.y + 3 * rem };
      salida.push({ externa: f.externa, lado, x, y: f.y, rotulo, arcos: [], sinArco: [] });
    }
  }
  return salida;
}

export function puntoBezier(a: Punto, c: Punto, b: Punto, t: number): Punto {
  const u = 1 - t;
  return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y };
}

export const dentroDeCaja = (p: Punto, c: Caja) => p.x >= c.x0 && p.x <= c.x1 && p.y >= c.y0 && p.y <= c.y1;
export const dentroDeCirculo = (p: Punto, c: Circulo, margen = 0) =>
  Math.hypot(p.x - c.x, p.y - c.y) < c.r + margen;

function trazar(m: Marcador, destino: NodoEquipo, nodos: readonly NodoEquipo[],
                marcadores: readonly Marcador[], ancho: number, alto: number, rem: number): Arco | null {
  const inicio = { x: m.x + (m.lado === "izquierda" ? 0.35 : -0.35) * rem, y: m.y };
  const largo = Math.hypot(destino.x - inicio.x, destino.y - inicio.y) || 1;
  // Normal que apunta hacia arriba: se prueba primero la curva por arriba.
  let n = { x: -(destino.y - inicio.y) / largo, y: (destino.x - inicio.x) / largo };
  if (n.y > 0) n = { x: -n.x, y: -n.y };
  const medio = { x: (inicio.x + destino.x) / 2, y: (inicio.y + destino.y) / 2 };
  for (const f of [0.18, 0.08, 0, -0.1, 0.3, -0.22, 0.45, -0.35, 0.65, -0.5, 0.85, -0.7]) {
    const control = { x: medio.x + n.x * f * largo, y: medio.y + n.y * f * largo };
    // El arco termina en el borde del círculo, mirando al punto de control.
    const dc = Math.hypot(control.x - destino.x, control.y - destino.y) || 1;
    const fin = {
      x: destino.x + ((control.x - destino.x) / dc) * destino.r,
      y: destino.y + ((control.y - destino.y) / dc) * destino.r,
    };
    if (limpio(inicio, control, fin, m, destino, nodos, marcadores, ancho, alto, rem)) {
      const r = (v: number) => Math.round(v * 10) / 10;
      return {
        destino: destino.equipo.nombre, inicio, control, fin,
        d: `M ${r(inicio.x)} ${r(inicio.y)} Q ${r(control.x)} ${r(control.y)} ${r(fin.x)} ${r(fin.y)}`,
      };
    }
  }
  return null;
}

function limpio(a: Punto, c: Punto, b: Punto, propio: Marcador, destino: NodoEquipo,
                nodos: readonly NodoEquipo[], marcadores: readonly Marcador[],
                ancho: number, alto: number, rem: number): boolean {
  for (let i = 1; i < 120; i++) {
    const p = puntoBezier(a, c, b, i / 120);
    if (p.x < 0 || p.x > ancho || p.y < 0 || p.y > alto) return false;
    for (const nodo of nodos) {
      if (dentroDeCirculo(p, nodo, nodo === destino ? -1 : 0.4 * rem)) return false;
      if (dentroDeCaja(p, nodo.rotulo)) return false;
    }
    for (const otro of marcadores) {
      if (dentroDeCaja(p, otro.rotulo)) return false;
      if (otro !== propio && dentroDeCirculo(p, { x: otro.x, y: otro.y, r: 0.6 * rem })) return false;
    }
  }
  return true;
}
