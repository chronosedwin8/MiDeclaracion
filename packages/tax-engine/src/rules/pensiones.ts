import { max0, min, redondearDian as r, uvtAPesos, type Pesos } from "@mideclaracion/shared";
import type { ParametrosAnio } from "../params.js";
import type { DeclaracionInput } from "../types.js";
import type { Traza } from "../trace.js";

export interface ResultadoPensiones {
  ingresosBrutos: Pesos;
  incr: Pesos;
  rentaLiquida: Pesos;
  rentasExentas: Pesos;
  rentaLiquidaGravable: Pesos;
}

/**
 * Cédula de pensiones (arts. 337 y 206 num. 5 ET). Exentas hasta 1.000 UVT mensuales; desde la Ley 2277
 * de 2022 la exención cubre también las pensiones de fuente extranjera.
 */
export function cedulaPensiones(inp: DeclaracionInput, p: ParametrosAnio, traza?: Traza): ResultadoPensiones {
  const pen = inp.pensiones ?? {};
  const ingresosBrutos = r((pen.ingresosNacionales ?? 0) + (pen.ingresosExterior ?? 0));
  const incr = min(r(pen.aportesSalud ?? 0), ingresosBrutos);
  const rentaLiquida = ingresosBrutos - incr;
  const meses = ingresosBrutos > 0 ? Math.min(Math.max(pen.mesesConPago ?? 12, 1), 12) : 0;
  const rentasExentas = min(rentaLiquida, uvtAPesos(p.pensiones.exentaMensualUvt * meses, p.uvt));
  const rentaLiquidaGravable = max0(rentaLiquida - rentasExentas);
  if (traza && ingresosBrutos > 0) {
    traza.registrar("pen.brutos", "Ingresos brutos por pensiones", ingresosBrutos, "Art. 337 ET");
    traza.registrar("pen.incr", "INCR (aportes a salud)", incr, "Art. 56 ET");
    traza.registrar("pen.exentas", "Rentas exentas de pensiones", rentasExentas, "Art. 206 num. 5 ET", "min(renta líquida, 1.000 UVT × meses)");
    traza.registrar("pen.gravable", "Renta líquida gravable de pensiones", rentaLiquidaGravable, "Art. 337 ET");
  }
  return { ingresosBrutos, incr, rentaLiquida, rentasExentas, rentaLiquidaGravable };
}
