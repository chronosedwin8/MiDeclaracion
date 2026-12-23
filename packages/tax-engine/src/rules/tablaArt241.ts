import { divRound, redondearDian, type Pesos } from "@mideclaracion/shared";
import type { ParametrosAnio } from "../params.js";

/**
 * Art. 241 ET: impuesto sobre la renta líquida gravable (cédula general + pensiones + dividendos).
 * Se opera en UVT exactas (base_pesos − desde×UVT) × tarifa + impuestoBase×UVT y el resultado
 * se aproxima al múltiplo de mil (art. 577).
 */
export function impuestoArt241(base: Pesos, p: ParametrosAnio): Pesos {
  if (base <= 0) return 0;
  const uvt = p.uvt;
  const tramo = p.tablaArt241.find((t) => base > t.desdeUvt * uvt && base <= t.hastaUvt * uvt) ?? p.tablaArt241[0]!;
  const exceso = BigInt(base - tramo.desdeUvt * uvt);
  const marginal = divRound(exceso * BigInt(tramo.tarifaPb), 10_000n);
  const fijo = BigInt(tramo.impuestoBaseUvt * uvt);
  return redondearDian(Number(marginal + fijo));
}
