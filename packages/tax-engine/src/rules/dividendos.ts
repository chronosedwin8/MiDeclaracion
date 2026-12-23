import { max0, pct, redondearDian as r, uvtAPesos, type Pesos } from "@mideclaracion/shared";
import type { ParametrosAnio } from "../params.js";
import type { DeclaracionInput } from "../types.js";
import type { Traza } from "../trace.js";

export interface ResultadoDividendos {
  ingresosNoGravadosTransicion: Pesos;
  nacionalesNoGravados: Pesos;
  nacionalesGravados: Pesos;
  impuestoArt240: Pesos;
  exterior: Pesos;
  /** Monto que se integra a la base de la tabla del art. 241. */
  baseArt241: Pesos;
  /** Base sobre la que se calcula el descuento del art. 254-1. */
  baseDescuento254_1: Pesos;
  descuento254_1Maximo: Pesos;
}

/**
 * Cédula de dividendos y participaciones (arts. 242, 49 y 254-1 ET, Ley 2277 de 2022).
 * - No gravados nacionales: se integran a la tabla del art. 241; descuento del 19 % sobre el exceso de 1.090 UVT.
 * - Gravados (art. 49 par. 2): primero tarifa del art. 240 (35 %); el remanente se integra a la tabla.
 * - Del exterior: se integran a la tabla (descuento por impuestos pagados en el exterior, art. 254).
 * - Utilidades hasta 2016 (no gravadas): régimen de transición, INCR.
 */
export function cedulaDividendos(inp: DeclaracionInput, p: ParametrosAnio, traza?: Traza): ResultadoDividendos {
  const d = inp.dividendos ?? {};
  const nacionalesNoGravados = r(d.nacionalesNoGravados ?? 0);
  const nacionalesGravados = r(d.nacionalesGravados ?? 0);
  const exterior = r(d.exterior ?? 0);
  const impuestoArt240 = r(pct(nacionalesGravados, p.dividendos.tarifaArt240Pb));
  const remanente = nacionalesGravados - impuestoArt240;
  const baseArt241 = nacionalesNoGravados + remanente + exterior;
  const baseDescuento254_1 = nacionalesNoGravados + remanente;
  const descuento254_1Maximo = r(pct(max0(baseDescuento254_1 - uvtAPesos(p.dividendos.descuento254_1DesdeUvt, p.uvt)), p.dividendos.descuento254_1Pb));
  if (traza && baseArt241 + impuestoArt240 > 0) {
    traza.registrar("div.noGravados", "Dividendos nacionales no gravados", nacionalesNoGravados, "Art. 49 num. 3 y art. 242 ET");
    traza.registrar("div.gravados", "Dividendos nacionales gravados", nacionalesGravados, "Art. 49 par. 2 ET");
    traza.registrar("div.impuesto240", "Impuesto dividendos gravados (35 %)", impuestoArt240, "Arts. 240 y 242 ET");
    traza.registrar("div.exterior", "Dividendos del exterior", exterior, "Art. 242 ET");
    traza.registrar("div.base241", "Dividendos integrados a la base del art. 241", baseArt241, "Art. 242 ET");
  }
  return {
    ingresosNoGravadosTransicion: r(d.utilidadesHasta2016NoGravados ?? 0),
    nacionalesNoGravados,
    nacionalesGravados,
    impuestoArt240,
    exterior,
    baseArt241,
    baseDescuento254_1,
    descuento254_1Maximo,
  };
}
