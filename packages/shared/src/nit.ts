/** Dígito de verificación del NIT (algoritmo DIAN, módulo 11). */
const PESOS_DV = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71];

export function digitoVerificacion(nit: string): number {
  const limpio = nit.replace(/\D/g, "");
  if (limpio.length === 0 || limpio.length > 15) throw new Error(`NIT inválido: ${nit}`);
  let suma = 0;
  const digitos = limpio.split("").reverse();
  digitos.forEach((d, i) => {
    suma += Number(d) * PESOS_DV[i]!;
  });
  const residuo = suma % 11;
  return residuo > 1 ? 11 - residuo : residuo;
}

export function validarNit(nit: string, dv: number): boolean {
  return digitoVerificacion(nit) === dv;
}

/** Dos últimos dígitos del NIT sin DV: determinan la fecha de vencimiento de personas naturales. */
export function ultimosDosDigitos(nit: string): string {
  const limpio = nit.replace(/\D/g, "");
  return limpio.slice(-2).padStart(2, "0");
}
