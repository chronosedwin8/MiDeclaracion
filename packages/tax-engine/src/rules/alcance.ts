import type { DeclaracionInput } from "../types.js";
import type { Bloqueo } from "../trace.js";

/** Perfiles fuera del alcance del MVP: se detectan y se explican (plan §1.3). */
export function detectarBloqueos(inp: DeclaracionInput): Bloqueo[] {
  const b: Bloqueo[] = [];
  const pf = inp.perfil;
  if (!pf.residente)
    b.push({ codigo: "NO_RESIDENTE", mensaje: "Los no residentes declaran en el Formulario 110 y solo por sus rentas de fuente nacional. Este caso aún no está soportado." });
  if (pf.obligadoContabilidad)
    b.push({ codigo: "OBLIGADO_CONTABILIDAD", mensaje: "Las personas obligadas a llevar contabilidad deben presentar el Formato 2517 de conciliación fiscal. Este caso aún no está soportado." });
  if (pf.regimenSimple)
    b.push({ codigo: "REGIMEN_SIMPLE", mensaje: "Los contribuyentes del Régimen SIMPLE no declaran renta en el Formulario 210 sino en el 260." });
  if (pf.tieneEntidadesControladasExterior)
    b.push({ codigo: "ECE", mensaje: "El régimen de Entidades Controladas del Exterior (art. 882 ET) requiere asesoría especializada y no está soportado." });
  if (pf.esSucesionIliquida)
    b.push({ codigo: "SUCESION_ILIQUIDA", mensaje: "Las sucesiones ilíquidas estarán soportadas en una fase posterior." });
  return b;
}
