import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

export interface ItemTexto {
  str: string;
  x: number;
  /** Borde derecho (x + ancho). */
  xr: number;
  y: number;
  pagina: number;
}

export interface PdfLeido {
  items: ItemTexto[];
  /** Texto por líneas (agrupado por coordenada y), útil para expresiones regulares. */
  texto: string;
  paginas: number;
}

export class PdfProtegidoError extends Error {
  constructor() {
    super("El PDF está protegido con contraseña");
  }
}

type PdfJs = typeof import("pdfjs-dist");
let pdfjs: PdfJs | undefined;
async function cargarPdfJs(): Promise<PdfJs> {
  if (!pdfjs) {
    const require = createRequire(import.meta.url);
    pdfjs = (await import(pathToFileURL(require.resolve("pdfjs-dist/legacy/build/pdf.mjs")).href)) as PdfJs;
  }
  return pdfjs;
}

export async function leerPdf(datos: Uint8Array, password?: string): Promise<PdfLeido> {
  const lib = await cargarPdfJs();
  const abrir = (pw?: string) => lib.getDocument({ data: new Uint8Array(datos), password: pw, useSystemFonts: true, verbosity: 0 }).promise;
  const esPassword = (e: unknown) => (e as { name?: string }).name === "PasswordException";
  let doc;
  // Primero sin contraseña: una contraseña incorrecta hace fallar incluso PDFs que no la requieren.
  try {
    doc = await abrir();
  } catch (e) {
    if (!esPassword(e)) throw e;
    if (!password) throw new PdfProtegidoError();
    try {
      doc = await abrir(password);
    } catch (e2) {
      if (esPassword(e2)) throw new PdfProtegidoError();
      throw e2;
    }
  }
  const items: ItemTexto[] = [];
  const lineas: string[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const propios: ItemTexto[] = [];
    for (const it of tc.items) {
      if (!("str" in it) || !it.str.trim()) continue;
      const x = it.transform[4] as number;
      const y = it.transform[5] as number;
      propios.push({ str: it.str.trim(), x, xr: x + it.width, y, pagina: p });
    }
    items.push(...propios);
    // Agrupa en líneas con tolerancia de 2.5 puntos
    const ordenados = [...propios].sort((a, b) => b.y - a.y || a.x - b.x);
    let actual: ItemTexto[] = [];
    let yAct = Number.NaN;
    const volcar = () => {
      if (actual.length) lineas.push(actual.sort((a, b) => a.x - b.x).map((i) => i.str).join("  "));
      actual = [];
    };
    for (const it of ordenados) {
      if (Number.isNaN(yAct) || Math.abs(it.y - yAct) > 2.5) {
        volcar();
        yAct = it.y;
      }
      actual.push(it);
    }
    volcar();
  }
  await doc.destroy();
  return { items, texto: lineas.join("\n"), paginas: items.length ? Math.max(...items.map((i) => i.pagina)) : 0 };
}
