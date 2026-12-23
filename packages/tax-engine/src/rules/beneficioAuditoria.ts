import { divRound, uvtAPesos, type Pesos } from "@mideclaracion/shared";
import type { ParametrosAnio } from "../params.js";

export interface ResultadoBeneficioAuditoria {
  aplica: boolean;
  firmezaMeses: 6 | 12 | null;
  motivo: string;
  impuestoRequerido12Meses: Pesos | null;
  impuestoRequerido6Meses: Pesos | null;
}

const techoMil = (x: bigint): Pesos => Number(((x + 999n) / 1000n) * 1000n);

/**
 * Art. 689-3 ET (prorrogado hasta el AG 2026 por el art. 69 de la Ley 2294 de 2023).
 * Requiere presentar oportunamente y pagar la totalidad en los plazos; esas condiciones se informan al usuario.
 */
export function beneficioAuditoria(impuestoNetoActual: Pesos, impuestoNetoAnterior: Pesos | undefined, p: ParametrosAnio): ResultadoBeneficioAuditoria {
  const b = p.beneficioAuditoria;
  const nulo = (motivo: string): ResultadoBeneficioAuditoria => ({ aplica: false, firmezaMeses: null, motivo, impuestoRequerido12Meses: null, impuestoRequerido6Meses: null });
  if (!b.vigente) return nulo(`El beneficio de auditoría no está vigente para el AG ${p.anioGravable}.`);
  if (impuestoNetoAnterior == null) return nulo("Se necesita el impuesto neto de renta del año anterior.");
  if (impuestoNetoAnterior < uvtAPesos(b.impuestoMinimoUvt, p.uvt)) return nulo(`El impuesto neto del año anterior es inferior a ${b.impuestoMinimoUvt} UVT.`);
  const ant = BigInt(impuestoNetoAnterior);
  const req12 = techoMil(divRound(ant * BigInt(10_000 + b.incremento12MesesPb) * 10n, 100_000n) );
  const req6 = techoMil(divRound(ant * BigInt(10_000 + b.incremento6MesesPb) * 10n, 100_000n));
  if (impuestoNetoActual >= req6) return { aplica: true, firmezaMeses: 6, motivo: "Incremento del impuesto neto de al menos 35 %: firmeza en 6 meses.", impuestoRequerido12Meses: req12, impuestoRequerido6Meses: req6 };
  if (impuestoNetoActual >= req12) return { aplica: true, firmezaMeses: 12, motivo: "Incremento del impuesto neto de al menos 25 %: firmeza en 12 meses.", impuestoRequerido12Meses: req12, impuestoRequerido6Meses: req6 };
  return { aplica: false, firmezaMeses: null, motivo: "El incremento del impuesto neto es inferior al 25 %.", impuestoRequerido12Meses: req12, impuestoRequerido6Meses: req6 };
}
