/**
 * Dinero en PESOS ENTEROS. Nunca se usa punto flotante para montos.
 * Los porcentajes se expresan en puntos básicos (1 % = 100 pb) o como fracción entera num/den.
 */
export type Pesos = number;

function assertInt(n: number, name: string): void {
  if (!Number.isSafeInteger(n)) throw new Error(`${name} debe ser un entero seguro, recibido ${n}`);
}

/** Redondeo "half up" (alejado de cero en .5) de una fracción entera a/b, con BigInt. */
export function divRound(a: bigint, b: bigint): bigint {
  if (b === 0n) throw new Error("División por cero");
  const neg = (a < 0n) !== (b < 0n);
  const aa = a < 0n ? -a : a;
  const bb = b < 0n ? -b : b;
  const q = (aa * 2n + bb) / (bb * 2n);
  return neg ? -q : q;
}

/** a × num / den, redondeado al entero más cercano, sin pérdida de precisión. */
export function mulDiv(a: Pesos, num: number, den: number): Pesos {
  assertInt(a, "a");
  assertInt(num, "num");
  assertInt(den, "den");
  return Number(divRound(BigInt(a) * BigInt(num), BigInt(den)));
}

/** Aplica un porcentaje expresado en puntos básicos (1 % = 100). */
export function pct(a: Pesos, basisPoints: number): Pesos {
  return mulDiv(a, basisPoints, 10_000);
}

/** Art. 577 ET: los valores de las declaraciones se aproximan al múltiplo de mil más cercano. */
export function redondearDian(a: Pesos): Pesos {
  assertInt(a, "a");
  return Number(divRound(BigInt(a), 1000n)) * 1000;
}

export const max0 = (a: Pesos): Pesos => (a > 0 ? a : 0);
export const min = (...xs: Pesos[]): Pesos => Math.min(...xs);
export const sum = (xs: readonly Pesos[]): Pesos => xs.reduce((acc, x) => acc + x, 0);
