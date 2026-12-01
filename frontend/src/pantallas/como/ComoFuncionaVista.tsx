/** «Cómo funciona»: contenido fijo. Los ejemplos son ilustrativos, no datos del lab. */
import { CLASE_PRIORIDAD } from "../mapa/modeloMapa";
import "../mapa/mapa.css"; // puntos de prioridad
import "./como.css";

export const DILIGENCIAS_EXPLICADAS = [
  { codigo: "P1", nombre: "Leer la alerta", que: "Pide a Wazuh la alerta completa, con un usuario de solo consulta.", ejemplo: "regla 40112 en un servidor de base de datos" },
  { codigo: "P2", nombre: "Ordenar sus datos", que: "Pone los campos en una vista común y marca los que faltan.", ejemplo: "usuario, IP de origen, archivo o dominio" },
  { codigo: "P3", nombre: "Extraer indicadores", que: "Separa IP, dominios y huellas de archivo.", ejemplo: "una IP de origen" },
  { codigo: "P4", nombre: "Consultar el activo", que: "Busca el equipo en el catálogo local y su importancia.", ejemplo: "importancia Alta, Media, Baja o no catalogado" },
  { codigo: "P4", nombre: "Buscar relacionadas", que: "Busca otras alertas del mismo equipo o la misma IP dentro de la ventana configurada.", ejemplo: "fallos de acceso previos desde la misma IP" },
] as const;

const PRIORIDADES_EXPLICADAS = [
  { nivel: "Alta", texto: "La tabla de criterios la sitúa arriba, o las relacionadas la suben." },
  { nivel: "Media", texto: "Atención intermedia según el nivel de la alerta y la importancia del activo." },
  { nivel: "Baja", texto: "Puede esperar. No significa que sea inofensiva." },
  { nivel: "Información insuficiente", texto: "Falta el nivel, el activo no está catalogado o la regla no se pudo clasificar. Nunca equivale a riesgo bajo." },
];

const PAPELES = [
  { quien: "Wazuh", que: "Detecta y genera la alerta. SARA no cambia nada en él." },
  { quien: "SARA", que: "Investiga, sugiere una prioridad con sus motivos y guarda el expediente." },
  { quien: "Analista", que: "Revisa, decide (escalar, descartar o pedir más información) y justifica." },
];

const ARQUITECTURA = [
  { nombre: "Wazuh", papel: "detecta y guarda las alertas" },
  { nombre: "Prefect", papel: "orquesta las diligencias" },
  { nombre: "PostgreSQL", papel: "guarda el expediente" },
  { nombre: "FastAPI", papel: "entrega los casos con clave" },
  { nombre: "React", papel: "muestra y recoge la decisión" },
];

const NO_HACE = [
  "No bloquea, no aísla equipos ni responde de forma automática.",
  "No escribe en Wazuh: lo lee con un usuario de solo consulta.",
  "No decide por el analista.",
  "No evalúa el riesgo: ordena la atención.",
  "No rellena datos que faltan ni trata su ausencia como algo bueno.",
];

export function ComoFuncionaVista() {
  return (
    <main className="pagina como-vista" id="contenido" tabIndex={-1}>
      <header>
        <h1>De la alerta a la decisión</h1>
        <p className="como-vista__subtitulo">
          SARA apoya la investigación inicial de una alerta: reúne contexto, sugiere una
          prioridad y explica por qué. La decisión es siempre del analista.
        </p>
      </header>

      <section className="como-vista__diligencias-seccion" aria-labelledby="c-diligencias">
        <h2 id="c-diligencias">Las 5 diligencias, todas de solo lectura</h2>
        <ol className="como-vista__diligencias">
          {DILIGENCIAS_EXPLICADAS.map((d, i) => (
            <li key={d.nombre}>
              <span className="como-vista__numero mono">
                {String(i + 1).padStart(2, "0")} · {d.codigo}
              </span>
              <h3>{d.nombre}</h3>
              <p>{d.que}</p>
              <p className="como-vista__ejemplo">Ejemplo: {d.ejemplo}.</p>
            </li>
          ))}
        </ol>
        <p className="como-vista__nota">Los ejemplos son ilustrativos.</p>
      </section>

      <section aria-labelledby="c-papeles">
        <h2 id="c-papeles">Cómo se reparten los papeles</h2>
        <dl className="como-vista__papeles">
          {PAPELES.map((p) => <div key={p.quien}><dt>{p.quien}</dt><dd>{p.que}</dd></div>)}
        </dl>
      </section>

      <section aria-labelledby="c-arquitectura">
        <h2 id="c-arquitectura">Arquitectura</h2>
        <ol className="como-vista__flujo" aria-label="Wazuh, Prefect, PostgreSQL, FastAPI y React">
          {ARQUITECTURA.map((a) => (
            <li key={a.nombre}><strong>{a.nombre}</strong><span>{a.papel}</span></li>
          ))}
        </ol>
        <p className="como-vista__nota">
          Arquitectura hexagonal: Wazuh, la base de datos y la interfaz son piezas
          reemplazables; la lógica de prioridad no depende de ninguna.
        </p>
      </section>

      <section aria-labelledby="c-no">
        <h2 id="c-no">Lo que SARA no hace</h2>
        <ul className="como-vista__no">
          {NO_HACE.map((t) => <li key={t}>{t}</li>)}
        </ul>
      </section>

      <section aria-labelledby="c-prioridades">
        <h2 id="c-prioridades">Las cuatro prioridades</h2>
        <dl className="como-vista__prioridades">
          {PRIORIDADES_EXPLICADAS.map((p) => (
            <div key={p.nivel}>
              <dt className={`como-vista__prioridad--${CLASE_PRIORIDAD[p.nivel]}`}>
                <span className={`punto punto--${CLASE_PRIORIDAD[p.nivel]}`} aria-hidden="true" />
                {p.nivel}
              </dt>
              <dd>{p.texto}</dd>
            </div>
          ))}
        </dl>
      </section>
    </main>
  );
}
