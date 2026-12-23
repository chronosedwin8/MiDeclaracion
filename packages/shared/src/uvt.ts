import { divRound, type Pesos } from "./money.js";

/**
 * Art. 868 ET: conversión de valores en UVT a pesos.
 * - resultado > $10.000 → múltiplo de 1.000 más cercano
 * - entre $100 y $10.000 → múltiplo de 100 más cercano
 * - menor a $100 → múltiplo de 10 más cercano
 * Admite UVT fraccionarias expresadas como num/den (por ejemplo 0,5 UVT = 1/2).
 */
export function uvtAPesos(uvts: number, valorUvt: Pesos, den = 1): Pesos {
  const exacto = divRound(BigInt(Math.round(uvts * den)) * BigInt(valorUvt), BigInt(den));
  const abs = exacto < 0n ? -exacto : exacto;
  const paso = abs > 10_000n ? 1000n : abs >= 100n ? 100n : 10n;
  return Number(divRound(exacto, paso) * paso);
}

/**
 * Conversión SIN redondeo del art. 868, para usar dentro de fórmulas
 * (por ejemplo la tabla del art. 241, donde se opera en UVT y el resultado final se redondea por art. 577).
 */
export function uvtAPesosExacto(uvts: number, valorUvt: Pesos): Pesos {
  if (!Number.isInteger(uvts)) throw new Error("uvtAPesosExacto requiere UVT enteras");
  return uvts * valorUvt;
}
