import { max0, pct, redondearDian as r, type Pesos } from "@mideclaracion/shared";
import type { ParametrosAnio } from "../params.js";

export interface ResultadoAnticipo {
  porcentajePb: number;
  procedimiento1: Pesos | null;
  procedimiento2: Pesos;
  anticipo: Pesos;
}

/**
 * Art. 807 ET: anticipo del impuesto de renta del año siguiente.
 * 25 % el primer año, 50 % el segundo, 75 % los siguientes. Se elige el menor de los dos procedimientos.
 * Proc. 1: promedio del impuesto neto de los dos últimos años × % − retenciones.
 * Proc. 2: impuesto neto del año × % − retenciones.
 */
export function calcularAnticipo(
  impuestoNetoRenta: Pesos,
  impuestoNetoAnterior: Pesos | undefined,
  retenciones: Pesos,
  declaracionesPrevias: number,
  p: ParametrosAnio,
): ResultadoAnticipo {
  const a = p.anticipo;
  const porcentajePb = declaracionesPrevias <= 0 ? a.primerAnioPb : declaracionesPrevias === 1 ? a.segundoAnioPb : a.siguientesPb;
  const procedimiento2 = r(max0(pct(impuestoNetoRenta, porcentajePb) - retenciones));
  const procedimiento1 =
    declaracionesPrevias > 0 && impuestoNetoAnterior != null
      ? r(max0(pct(Math.round((impuestoNetoRenta + impuestoNetoAnterior) / 2), porcentajePb) - retenciones))
      : null;
  const anticipo = procedimiento1 == null ? procedimiento2 : Math.min(procedimiento1, procedimiento2);
  return { porcentajePb, procedimiento1, procedimiento2, anticipo };
}
