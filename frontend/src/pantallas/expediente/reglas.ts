/**
 * «En palabras simples» para las reglas catalogadas (REGLAS_CATALOGADAS en
 * backend/sara/adaptadores/wazuh/normalizer.py; una prueba compara los ids).
 *
 * Cada texto se confirmó con la descripción real de la regla en las alertas guardadas
 * (backend/tests/fixtures/ y la corrida de lab/eventos, Wazuh 4.14.10). Las condiciones
 * de 5763, 40112 y 4151 (misma procedencia, ventana de tiempo) se leyeron en el conjunto
 * de reglas del servidor del laboratorio. Los textos no dan cifras: los umbrales son de
 * Wazuh y pueden cambiar.
 *
 * 100101 es la regla local de la demostración (lab/wazuh/reglas/local_rules.xml y
 * REGLAS_DEMO en backend/sara/adaptadores/wazuh/catalogo_demo.py); solo se cataloga con
 * el catálogo de demo. Su texto sale de la definición de la regla (docs/demo.md).
 *
 * Las reglas que no están aquí no muestran nada: no se inventa su significado.
 */
export const PALABRAS_SIMPLES: Readonly<Record<string, string>> = {
  // «sshd: authentication failed.»
  "5760": "Un intento de entrar por SSH (acceso remoto) falló.",
  // «sshd: brute force trying to get access to the system. Authentication failed.»
  // (varios 5760 desde la misma dirección en poco tiempo)
  "5763": "Muchos intentos fallidos de entrar por SSH desde la misma dirección en poco tiempo, como cuando se prueban contraseñas.",
  // «Multiple authentication failures followed by a success.» (misma dirección)
  "40112": "Desde la misma dirección hubo varios accesos fallidos y después uno correcto. Conviene comprobar quién entró.",
  // «Integrity checksum changed.» En el laboratorio también se emitió al cambiar solo la
  // fecha de modificación (lab/eventos/README.md), por eso no se afirma que cambió el contenido.
  "550": "Un archivo vigilado cambió: su contenido o sus datos, como la fecha de modificación.",
  // «File added to the system.»
  "554": "Apareció un archivo nuevo en un lugar vigilado.",
  // «File deleted.»
  "553": "Se borró un archivo vigilado.",
  // «Multiple Firewall drop events from same source.»
  "4151": "El cortafuegos descartó muchas conexiones que venían del mismo origen en poco tiempo.",
  // «Suricata: Alert - …» La regla solo traslada la alerta del sensor: el qué está en la firma.
  // En el laboratorio estas alertas son sintéticas.
  "86601": "Un sensor de red emitió una alerta. La regla no dice por sí sola qué ocurrió: el detalle está en la firma de la alerta.",
  // Regla local de la demostración (nivel 10): cuenta peticiones web de una misma IP en
  // una ventana corta. Cuenta cualquier petición, no solo las erróneas.
  "100101": "Llegaron muchas peticiones web desde la misma dirección en poco tiempo (inundación de peticiones HTTP). Es una regla local del laboratorio: cuenta peticiones sin mirar si fueron legítimas.",
};

export function enPalabrasSimples(reglaId: string | null): string | null {
  if (!reglaId || !Object.prototype.hasOwnProperty.call(PALABRAS_SIMPLES, reglaId)) return null;
  return PALABRAS_SIMPLES[reglaId] ?? null;
}
