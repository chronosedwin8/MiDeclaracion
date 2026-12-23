import { min, pct, redondearDian as r, uvtAPesos, type Pesos } from "@mideclaracion/shared";
import type { ParametrosAnio } from "../params.js";

/** Meses o fracción de mes calendario de retardo entre el vencimiento y la presentación. */
export function mesesDeRetardo(fechaVencimiento: string, fechaPresentacion: string): number {
  const v = new Date(`${fechaVencimiento}T00:00:00Z`);
  const pr = new Date(`${fechaPresentacion}T00:00:00Z`);
  if (pr <= v) return 0;
  let meses = (pr.getUTCFullYear() - v.getUTCFullYear()) * 12 + (pr.getUTCMonth() - v.getUTCMonth());
  if (pr.getUTCDate() > v.getUTCDate()) meses += 1;
  return Math.max(meses, 1);
}

export interface DatosExtemporaneidad {
  impuestoACargo: Pesos;
  ingresosBrutos: Pesos;
  patrimonioLiquidoAnterior: Pesos;
  saldoAFavor: Pesos;
  meses: number;
  reduccion640?: "ninguna" | "al50" | "al75";
}

/** Art. 641 ET (antes de emplazamiento), con reducción del art. 640 y sanción mínima del art. 639. */
export function sancionExtemporaneidad(d: DatosExtemporaneidad, p: ParametrosAnio): Pesos {
  if (d.meses <= 0) return 0;
  const s = p.sanciones;
  const uvtSancion = p.uvtAnioPresentacion.valor;
  const tope2500 = uvtAPesos(s.extemporaneidadSinImpuestoTopeUvt, uvtSancion);
  let sancion: Pesos;
  if (d.impuestoACargo > 0) {
    sancion = min(pct(d.impuestoACargo, s.extemporaneidadMensualPb * d.meses), d.impuestoACargo);
  } else if (d.ingresosBrutos > 0) {
    const tope = min(pct(d.ingresosBrutos, 500), d.saldoAFavor > 0 ? d.saldoAFavor * 2 : tope2500);
    sancion = min(pct(d.ingresosBrutos, s.extemporaneidadSinImpuestoMensualPb * d.meses), tope);
  } else {
    const tope = min(pct(d.patrimonioLiquidoAnterior, 1000), d.saldoAFavor > 0 ? d.saldoAFavor * 2 : tope2500);
    sancion = min(pct(d.patrimonioLiquidoAnterior, 100 * d.meses), tope);
  }
  if (d.reduccion640 === "al50") sancion = pct(sancion, 5_000);
  if (d.reduccion640 === "al75") sancion = pct(sancion, 7_500);
  return r(Math.max(sancion, uvtAPesos(s.minimaUvt, uvtSancion)));
}
