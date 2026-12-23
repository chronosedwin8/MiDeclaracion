import * as XLSX from "xlsx";

/**
 * Lector del reporte "Consulta de información reportada por terceros" (exógena) que descarga el
 * contribuyente desde MUISCA, en .xlsx o .xls. La hoja suele declarar un rango (!ref) más corto que su
 * contenido real, así que el rango se recalcula a partir de las celdas existentes.
 */
export interface FilaExogena {
  nitInformante: string;
  nombreInformante: string;
  detalle: string;
  /** Código de concepto o formato, p. ej. "2276", "1315", si viene en el detalle. */
  concepto?: string;
  valor: number;
  usoSugerido: string;
  /** Renglones del 210 mencionados en el uso sugerido (R32, R132…). */
  renglones: number[];
  informacionAdicional: string;
}

export interface ReporteExogena {
  anioGravable?: number;
  identificacion?: string;
  nombre?: string;
  topes: { ingresos?: number; patrimonio?: number; consumosTC?: number; movimientos?: number; compras?: number };
  filas: FilaExogena[];
}

const texto = (v: unknown): string => (v == null ? "" : String(v).trim());
const numero = (v: unknown): number => {
  if (typeof v === "number") return Math.round(v);
  const s = texto(v).replace(/[$\s]/g, "");
  if (!s) return 0;
  const n = Number(s.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? Math.round(n) : 0;
};

export function leerFilas(datos: ArrayBuffer | Uint8Array): unknown[][] {
  const wb = XLSX.read(datos, { type: "array" });
  const nombre = wb.SheetNames[0];
  if (!nombre) return [];
  const ws = wb.Sheets[nombre]!;
  let maxR = 0;
  let maxC = 0;
  for (const k of Object.keys(ws)) {
    if (k.startsWith("!")) continue;
    const a = XLSX.utils.decode_cell(k);
    if (a.r > maxR) maxR = a.r;
    if (a.c > maxC) maxC = a.c;
  }
  ws["!ref"] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: maxR, c: maxC } });
  return XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, blankrows: false, defval: null });
}

export function esExogena(filas: unknown[][]): boolean {
  return filas.slice(0, 5).some((f) => f.some((c) => /informaci[oó]n reportada por terceros/i.test(texto(c))));
}

export function parsearExogena(datos: ArrayBuffer | Uint8Array): ReporteExogena {
  const filas = leerFilas(datos);
  const rep: ReporteExogena = { topes: {}, filas: [] };
  let encabezado = -1;
  filas.forEach((f, i) => {
    const celdas = f.map(texto);
    const etiqueta = celdas.find((c) => c.length > 0) ?? "";
    if (/a[ñn]o al que se refiere/i.test(etiqueta)) rep.anioGravable = Number(celdas.filter(Boolean)[1]);
    if (/^identificaci[oó]n:?$/i.test(etiqueta)) rep.identificacion = celdas.filter(Boolean)[1];
    if (/nombres \/ raz[oó]n social:?/i.test(etiqueta)) rep.nombre = celdas.filter(Boolean)[1];
    if (encabezado < 0 && celdas[0] === "NIT" && celdas.some((c) => /^Detalle$/i.test(c))) encabezado = i;
  });
  if (encabezado < 0) return rep;
  const cab = filas[encabezado]!.map(texto);
  const iDet = cab.findIndex((c) => /^Detalle$/i.test(c));
  const iVal = cab.findIndex((c) => /^Valor$/i.test(c));
  const iUso = cab.findIndex((c) => /uso declaraci/i.test(c));
  const iAdi = cab.findIndex((c) => /informaci[oó]n\s+adicional/i.test(c));
  for (const f of filas.slice(encabezado + 1)) {
    const detalle = texto(f[iDet]);
    if (!detalle) continue;
    const valor = numero(f[iVal]);
    const tope = detalle.match(/^Tope (\d) - (.+)$/i);
    if (tope) {
      const clave = ({ "1": "ingresos", "2": "patrimonio", "3": "consumosTC", "4": "movimientos", "5": "compras" } as const)[tope[1] as "1" | "2" | "3" | "4" | "5"];
      if (clave) rep.topes[clave] = valor;
      continue;
    }
    const usoSugerido = iUso >= 0 ? texto(f[iUso]) : "";
    rep.filas.push({
      nitInformante: texto(f[0]),
      nombreInformante: texto(f[1]),
      detalle,
      concepto: detalle.match(/Concepto:\s*(\d+)/i)?.[1],
      valor,
      usoSugerido,
      renglones: [...usoSugerido.matchAll(/R(\d{2,3})\b/g)].map((m) => Number(m[1])),
      informacionAdicional: iAdi >= 0 ? texto(f[iAdi]) : "",
    });
  }
  return rep;
}
