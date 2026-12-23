/**
 * Convierte montos escritos en documentos colombianos a pesos enteros.
 * Acepta "57,767,000", "$ 441,283.20", "1.234.567,89", "$.00", y la letra "O" usada como cero en algunos PDF.
 */
export function aPesos(texto: string): number | null {
  let s = texto.trim().replace(/^\$\s*/, "").replace(/\s/g, "");
  if (/^[Oo]$/.test(s)) return 0;
  if (!/^-?[\d.,]+$/.test(s) || !/\d/.test(s)) return null;
  const neg = s.startsWith("-");
  if (neg) s = s.slice(1);
  const ultimaComa = s.lastIndexOf(",");
  const ultimoPunto = s.lastIndexOf(".");
  let entero: string;
  let decimales = "";
  if (ultimaComa >= 0 && ultimoPunto >= 0) {
    const sepDec = ultimaComa > ultimoPunto ? "," : ".";
    const idx = Math.max(ultimaComa, ultimoPunto);
    entero = s.slice(0, idx).replace(/[.,]/g, "");
    decimales = s.slice(idx + 1);
    if (sepDec === "," && decimales.length === 3 && ultimoPunto < 0) {
      entero += decimales;
      decimales = "";
    }
  } else if (ultimaComa >= 0 || ultimoPunto >= 0) {
    const sep = ultimaComa >= 0 ? "," : ".";
    const partes = s.split(sep);
    const ultimo = partes[partes.length - 1]!;
    // Separador de miles si todos los grupos tras el primero tienen 3 dígitos; si no, decimal.
    if (partes.length > 1 && partes.slice(1).every((p) => p.length === 3)) entero = partes.join("");
    else {
      entero = partes.slice(0, -1).join("") || "0";
      decimales = ultimo;
    }
  } else entero = s;
  const n = Number(entero || "0") + (decimales ? Number(`0.${decimales}`) : 0);
  if (!Number.isFinite(n)) return null;
  return (neg ? -1 : 1) * Math.round(n);
}

/** Busca el primer monto tras una etiqueta (regex) en un texto. */
export function montoTras(texto: string, etiqueta: RegExp): number | null {
  const m = texto.match(new RegExp(etiqueta.source + String.raw`[^\d$\n-]*\$?\s*(-?[\d.,]+\d)`, etiqueta.flags.includes("i") ? "i" : ""));
  return m ? aPesos(m[m.length - 1]!) : null;
}
