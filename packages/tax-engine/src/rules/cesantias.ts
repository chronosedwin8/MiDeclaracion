import { pct, uvtAPesos, type Pesos } from "@mideclaracion/shared";
import type { ParametrosAnio } from "../params.js";

/** Art. 206 num. 4 ET: parte exenta de cesantías e intereses según salario mensual promedio de 6 meses. */
export function cesantiasExentas(valor: Pesos, salarioPromedio: Pesos, p: ParametrosAnio): Pesos {
  if (valor <= 0) return 0;
  const fila = p.cedulaGeneral.cesantiasTabla.find((f) => f.hastaUvt === Infinity || salarioPromedio <= uvtAPesos(f.hastaUvt, p.uvt))!;
  return pct(valor, fila.exentoPb);
}
