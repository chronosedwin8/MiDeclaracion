import { min, mulDiv, pct, redondearDian as r, type Pesos } from "@mideclaracion/shared";
import type { ParametrosAnio } from "../params.js";
import type { DeclaracionInput } from "../types.js";
import type { Alerta } from "../trace.js";

export interface ResultadoDescuentos {
  impuestosExterior: Pesos;
  donaciones: Pesos;
  dividendos: Pesos;
  total: Pesos;
}

/**
 * Descuentos tributarios sobre el impuesto de renta:
 * - art. 254 impuestos pagados en el exterior (limitado al impuesto colombiano atribuible a esa renta)
 * - art. 257 donaciones (25 %), con el límite del art. 258 (25 % del impuesto)
 * - art. 254-1 dividendos
 * El total nunca supera el impuesto.
 */
export function descuentosTributarios(
  inp: DeclaracionInput,
  p: ParametrosAnio,
  impuestoRenta: Pesos,
  baseTotal: Pesos,
  descuentoDividendosMax: Pesos,
  alertas: Alerta[],
): ResultadoDescuentos {
  const d = inp.descuentos ?? {};
  let impuestosExterior = 0;
  if ((d.impuestosPagadosExterior ?? 0) > 0) {
    if (d.rentaGravableExterior == null) {
      alertas.push({ codigo: "EXTERIOR_SIN_RENTA", severidad: "advertencia", mensaje: "Indica la renta de fuente extranjera para calcular el límite del descuento por impuestos pagados en el exterior (art. 254 ET)." });
      impuestosExterior = min(d.impuestosPagadosExterior ?? 0, impuestoRenta);
    } else {
      const atribuible = baseTotal > 0 ? mulDiv(impuestoRenta, Math.min(d.rentaGravableExterior, baseTotal), baseTotal) : 0;
      impuestosExterior = min(d.impuestosPagadosExterior ?? 0, atribuible);
    }
  }
  const donaciones = min(pct(d.donaciones ?? 0, p.descuentos.donacionesPb), pct(impuestoRenta, p.descuentos.limiteDonacionesSobreImpuestoPb));
  let restante = impuestoRenta;
  const tomar = (x: Pesos) => {
    const y = r(min(x, restante));
    restante -= y;
    return y;
  };
  const div = tomar(descuentoDividendosMax);
  const ext = tomar(impuestosExterior);
  const don = tomar(donaciones);
  return { impuestosExterior: ext, donaciones: don, dividendos: div, total: div + ext + don };
}
