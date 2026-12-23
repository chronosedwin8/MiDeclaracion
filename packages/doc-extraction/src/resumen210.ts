import type { ItemTexto, PdfLeido } from "./pdf.js";
import { aPesos } from "./numeros.js";
import { PLANTILLA_210, aplicarPlantilla } from "./plantillas.js";

/**
 * Resumen de una declaración 210 presentada, común a todas las versiones del formulario:
 * - "2023+": versión Ley 2277 (AG 2023 en adelante), renglones 29-141.
 * - "2020-2022": misma disposición, pero la liquidación privada está una fila (12 pt) más abajo.
 * - "2018-2019": formulario anterior con los números de renglón impresos como texto; el renglón
 *   "Total saldo a favor" es el último y los anteriores van 12 pt más arriba cada uno.
 */
export type FormatoDeclaracion = "2023+" | "2020-2022" | "2018-2019";

export interface ResumenDeclaracion {
  formato: FormatoDeclaracion;
  anioGravable?: number;
  /** De dónde salió el año: impreso en el formulario, "fracción de año", nombre del archivo o fecha de presentación (a confirmar). */
  anioFuente?: "formulario" | "fraccion" | "nombre" | "fechaPresentacion";
  fechaPresentacion?: string;
  numeroFormulario?: string;
  patrimonioBruto: number;
  deudas: number;
  patrimonioLiquido: number;
  impuestoNetoRenta: number;
  impuestoGananciasOcasionales: number;
  totalImpuestoACargo: number;
  anticipoAnterior: number;
  saldoFavorAnterior: number;
  retenciones: number;
  anticipoSiguiente: number;
  saldoPagarImpuesto: number;
  sanciones: number;
  totalSaldoPagar: number;
  totalSaldoFavor: number;
  /** Solo formato 2023+: todos los renglones leídos. */
  renglones?: Record<number, number>;
}

const enFila = (items: ItemTexto[], xr: number, y: number, tolX = 15, tolY = 4) => {
  const it = items.find((i) => Math.abs(i.xr - xr) <= tolX && Math.abs(i.y - y) <= tolY && aPesos(i.str) !== null);
  return it ? aPesos(it.str)! : 0;
};

function anioSugerido(pdf: PdfLeido, nombreArchivo: string): Pick<ResumenDeclaracion, "anioGravable" | "anioFuente" | "fechaPresentacion"> {
  const p1 = pdf.items.filter((i) => i.pagina === 1);
  const fecha = pdf.texto.match(/(20\d{2}-\d{2}-\d{2})\s*\/\s*\d{1,2}:\d{2}/)?.[1];
  const digitos = p1.filter((i) => Math.abs(i.y - 723) <= 3 && i.x < 110 && /^\d$/.test(i.str.trim())).sort((a, b) => a.x - b.x).map((i) => i.str.trim()).join("");
  if (/^20\d{2}$/.test(digitos)) return { anioGravable: Number(digitos), anioFuente: "formulario", fechaPresentacion: fecha };
  const fraccion = pdf.texto.match(/Fracci[oó]n\s+de\s+a[ñn]o\s+(20\d{2})/i);
  if (fraccion) return { anioGravable: Number(fraccion[1]) - 1, anioFuente: "fraccion", fechaPresentacion: fecha };
  const nombre = nombreArchivo.match(/(?:A[ñn]o\s*Gravable|210-|Declaraci[oó]n-)\s*(20\d{2})/i);
  if (nombre) return { anioGravable: Number(nombre[1]), anioFuente: "nombre", fechaPresentacion: fecha };
  // Último recurso: se presenta normalmente el año siguiente (las extemporáneas pueden fallar: el usuario confirma).
  if (fecha) return { anioGravable: Number(fecha.slice(0, 4)) - 1, anioFuente: "fechaPresentacion", fechaPresentacion: fecha };
  return { fechaPresentacion: fecha };
}

function numeroFormulario(pdf: PdfLeido): string | undefined {
  return pdf.items.find((i) => i.pagina === 1 && /^\d{13}$/.test(i.str.trim()) && i.y > 690)?.str.trim();
}

/** ¿Es un 210 de formato antiguo (AG 2018-2019) con los números de renglón impresos? */
export function esFormatoAntiguo210(pdf: PdfLeido): boolean {
  return /N[uú]mero\s+de\s+formulario/i.test(pdf.texto) && /Total\s+saldo\s+a\s+favor/i.test(pdf.texto) && /Total\s+patrimonio\s+l[ií]quido/i.test(pdf.texto) && !!ultimoRenglonAntiguo(pdf.items.filter((i) => i.pagina === 1));
}

/** Último renglón impreso (104 o 106) en la columna derecha de la liquidación. */
function ultimoRenglonAntiguo(items: ItemTexto[]) {
  return items
    .filter((i) => /^\d{3}$/.test(i.str.trim()) && i.x > 440 && i.x < 500)
    .map((i) => ({ n: Number(i.str), y: i.y }))
    .filter((d) => d.n >= 100 && d.n <= 110)
    .sort((a, b) => b.n - a.n)[0];
}

export function resumirDeclaracion210(pdf: PdfLeido, nombreArchivo: string): ResumenDeclaracion | null {
  const items = pdf.items.filter((i) => i.pagina === 1);
  const base = { ...anioSugerido(pdf, nombreArchivo), numeroFormulario: numeroFormulario(pdf) };
  const plantilla = aplicarPlantilla(pdf.items, PLANTILLA_210);

  if (plantilla.encontrados >= 90) {
    const anio = base.anioGravable;
    const r = plantilla.valores;
    const v = (n: number) => r[n] ?? 0;
    // La versión 2020-2022 tiene una fila más en la liquidación (valor en y≈149 de la columna derecha).
    const filaExtra = items.some((i) => Math.abs(i.xr - 590) <= 15 && Math.abs(i.y - 149) <= 4 && aPesos(i.str) !== null);
    const antiguo = anio !== undefined ? anio <= 2022 : filaExtra;
    if (!antiguo)
      return {
        formato: "2023+", ...base, renglones: r,
        patrimonioBruto: v(29), deudas: v(30), patrimonioLiquido: v(31),
        impuestoNetoRenta: v(126), impuestoGananciasOcasionales: v(127), totalImpuestoACargo: v(129), anticipoAnterior: v(130), saldoFavorAnterior: v(131),
        retenciones: v(132), anticipoSiguiente: v(133), saldoPagarImpuesto: v(134), sanciones: v(135), totalSaldoPagar: v(136), totalSaldoFavor: v(137),
      };
    const f = (y: number) => enFila(items, 590, y);
    return {
      formato: "2020-2022", ...base,
      patrimonioBruto: v(29), deudas: v(30), patrimonioLiquido: v(31),
      impuestoNetoRenta: f(233), impuestoGananciasOcasionales: f(221), totalImpuestoACargo: f(197), anticipoAnterior: f(185), saldoFavorAnterior: f(173),
      retenciones: f(161), anticipoSiguiente: f(149),
      saldoPagarImpuesto: enFila(items, 167, 137), sanciones: enFila(items, 309, 137), totalSaldoPagar: enFila(items, 451, 137), totalSaldoFavor: v(137),
    };
  }

  if (esFormatoAntiguo210(pdf)) {
    const numero = (n: number) => items.find((i) => i.str.trim() === String(n));
    const ultimo = ultimoRenglonAntiguo(items)!;
    const fila = (n: number) => enFila(items, 590, ultimo.y + 12 * (ultimo.n - n));
    const N = ultimo.n;
    // La versión de 104 renglones es la de AG 2017-2018 (la de AG 2019, Ley 2010, llega a 106): una presentación tardía no la hace de 2019.
    if (N <= 104 && base.anioFuente === "fechaPresentacion" && (base.anioGravable ?? 0) > 2018) base.anioGravable = 2018;
    const patrimonioBruto = items.find((i) => /^(Total\s+)?patrimonio\s+bruto$/i.test(i.str.trim()));
    const nPat = patrimonioBruto ? Number(items.find((i) => /^\d{2}$/.test(i.str.trim()) && Math.abs(i.y - patrimonioBruto.y) <= 3 && i.x > patrimonioBruto.x)?.str) : NaN;
    const izq = (n: number) => {
      const num = numero(n);
      if (!num) return 0;
      const valor = items.filter((i) => Math.abs(i.y - num.y) <= 3 && i.x > num.xr && i.x < num.xr + 150 && aPesos(i.str) !== null).sort((a, b) => a.x - b.x)[0];
      return valor ? aPesos(valor.str)! : 0;
    };
    return {
      formato: "2018-2019", ...base,
      patrimonioBruto: Number.isFinite(nPat) ? izq(nPat) : 0, deudas: Number.isFinite(nPat) ? izq(nPat + 1) : 0, patrimonioLiquido: Number.isFinite(nPat) ? izq(nPat + 2) : 0,
      impuestoNetoRenta: fila(N - 11), impuestoGananciasOcasionales: fila(N - 10), totalImpuestoACargo: fila(N - 8), anticipoAnterior: fila(N - 7), saldoFavorAnterior: fila(N - 6),
      retenciones: fila(N - 5), anticipoSiguiente: fila(N - 4), saldoPagarImpuesto: fila(N - 3), sanciones: fila(N - 2), totalSaldoPagar: fila(N - 1), totalSaldoFavor: fila(N),
    };
  }
  return null;
}
