import { describe, expect, it } from "vitest";
import type { ItemTexto, PdfLeido } from "../src/pdf.js";
import { PLANTILLA_210 } from "../src/plantillas.js";
import { resumirDeclaracion210 } from "../src/resumen210.js";
import { clasificarPdf } from "../src/clasificador.js";
import { extraccionDesdeHistorico } from "../src/extractores/f210.js";

// Formularios sintéticos: solo posiciones y valores ficticios.
const item = (str: string, xr: number, y: number): ItemTexto => ({ str, x: xr - str.length * 4, xr, y, pagina: 1 });
const fmt = (n: number) => n.toLocaleString("en-US");

function form2023(valores: Record<number, number>, anio: string): PdfLeido {
  const items = PLANTILLA_210.map((c) => item(fmt(valores[c.renglon] ?? 0), c.xr, c.y));
  [...anio].forEach((d, i) => items.push({ str: d, x: 68 + i * 11, xr: 72 + i * 11, y: 723, pagina: 1 }));
  items.push(item("2118000000001", 400, 700));
  return { items, texto: "Formulario 210\n2027-08-20 / 10:00:00", paginas: 1 };
}

function formAntiguo(): PdfLeido {
  // Versión de 106 renglones (AG 2019): "Total saldo a favor" (106) en y=137 y cada renglón anterior 12 pt arriba.
  const items: ItemTexto[] = [
    { str: "Total patrimonio bruto", x: 40, xr: 150, y: 600, pagina: 1 },
    item("28", 195, 600), item("50,000,000", 330, 600),
    item("29", 195, 588), item("1,000,000", 330, 588),
    item("30", 195, 576), item("49,000,000", 330, 576),
    item("4. Número de formulario", 200, 740), item("2116000000001", 400, 740),
  ];
  const fila = (n: number, v: number) => items.push(item(String(n), 478, 137 + 12 * (106 - n)), item(fmt(v), 590, 137 + 12 * (106 - n)));
  fila(101, 300_000); fila(102, 0); fila(103, 0); fila(104, 0); fila(105, 0); fila(106, 300_000);
  return { items, texto: "1. Año 111. Fracción de año 2020\n4. Número de formulario\nTotal patrimonio líquido\nTotal saldo a favor\n2020-08-10 / 09:00:00", paginas: 1 };
}

describe("Resumen de declaraciones 210", () => {
  it("versión AG 2023+", () => {
    const r = resumirDeclaracion210(form2023({ 29: 80_000_000, 30: 20_000_000, 31: 60_000_000, 126: 1_500_000, 132: 900_000, 133: 400_000, 136: 1_000_000 }, "2025"), "x.pdf")!;
    expect(r.formato).toBe("2023+");
    expect(r.anioGravable).toBe(2025);
    expect(r.anioFuente).toBe("formulario");
    expect(r).toMatchObject({ patrimonioLiquido: 60_000_000, impuestoNetoRenta: 1_500_000, retenciones: 900_000, anticipoSiguiente: 400_000, totalSaldoPagar: 1_000_000 });
    expect(r.renglones?.[29]).toBe(80_000_000);
  });

  it("versión AG 2018-2019 por números de renglón", () => {
    const pdf = formAntiguo();
    expect(clasificarPdf(pdf, "declaracion.pdf").tipo).toBe("DECLARACION_210");
    const r = resumirDeclaracion210(pdf, "declaracion.pdf")!;
    expect(r.formato).toBe("2018-2019");
    expect(r.anioGravable).toBe(2019);
    expect(r.anioFuente).toBe("fraccion");
    expect(r.numeroFormulario).toBe("2116000000001");
    expect(r).toMatchObject({ patrimonioBruto: 50_000_000, deudas: 1_000_000, patrimonioLiquido: 49_000_000, retenciones: 300_000, totalSaldoFavor: 300_000 });
  });

  it("un documento cualquiera no es un 210", () => {
    expect(resumirDeclaracion210({ items: [item("1", 10, 10)], texto: "¡Tu declaración de renta está lista!", paginas: 1 }, "resumen.pdf")).toBeNull();
  });

  it("el histórico produce los hechos del año anterior", () => {
    const ex = extraccionDesdeHistorico(2025, { patrimonioBruto: 10, deudas: 0, patrimonioLiquido: 10, impuestoNetoRenta: 5000, totalSaldoFavor: 7000, anticipoSiguiente: 2000 }, "Histórico");
    expect(ex.tipo).toBe("DECLARACION_210");
    expect(ex.anioGravable).toBe(2025);
    expect(Object.fromEntries(ex.hechos.map((h) => [h.categoria, h.valor]))).toMatchObject({ saldo_favor_anterior: 7000, anticipo_anterior: 2000, impuesto_neto_anterior: 5000 });
  });
});
