import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import type { ItemTexto, PdfLeido } from "../src/pdf.js";
import { aPesos } from "../src/numeros.js";
import { montoTras } from "../src/numeros.js";
import { PLANTILLA_220 } from "../src/plantillas.js";
import { clasificarPdf } from "../src/clasificador.js";
import { extraer220 } from "../src/extractores/f220.js";
import { extraerAvaluo, extraerBancario, extraerCesantias, extraerHipotecario, extraerRetencion } from "../src/extractores/texto.js";
import { extraerExogena } from "../src/extractores/exogena.js";
import { extraerDocumento } from "../src/index.js";

// Todos los datos de estas pruebas son sintéticos.
const pdfTexto = (texto: string): PdfLeido => ({ items: [], texto, paginas: 1 });
const valor = (ex: { hechos: { categoria: string; valor: number }[] }, cat: string) => ex.hechos.filter((h) => h.categoria === cat).map((h) => h.valor);

describe("aPesos / montoTras", () => {
  it.each([
    ["57,767,000", 57767000],
    ["$ 441,283.20", 441283],
    ["1.234.567,89", 1234568],
    ["$.00", 0],
    ["O", 0],
    ["-1.000", -1000],
    ["28.00", 28],
    ["$ 27.240.000", 27240000],
  ])("%s → %d", (t, n) => expect(aPesos(t)).toBe(n));
  it("toma el monto aunque la etiqueta tenga grupos", () => {
    expect(montoTras("Rendimientos causados en el periodo  $31,912.05", /Rendimientos\s+causados(\s+en\s+el\s+periodo)?/i)).toBe(31912);
  });
});

describe("Formulario 220 por plantilla", () => {
  const items: ItemTexto[] = [];
  const montos: Record<number, number> = { 36: 40_000_000, 42: 10_000_000, 46: 5_000_000, 47: 500_000, 49: 4_000_000, 52: 59_500_000, 53: 1_600_000, 54: 2_000_000, 59: 4_000_000, 60: 250_000 };
  for (const c of PLANTILLA_220) {
    const v = montos[c.renglon] ?? 0;
    const str = v.toLocaleString("en-US");
    items.push({ str, x: c.xr - str.length * 5, xr: c.xr, y: c.y, pagina: 1 });
  }
  items.push({ str: "2026", x: 60, xr: 80, y: 724, pagina: 1 });
  items.push({ str: "900123456", x: 40, xr: 90, y: 675, pagina: 1 });
  items.push({ str: "EMPRESA EJEMPLO SAS", x: 40, xr: 200, y: 663, pagina: 1 });
  items.push({ str: "JUANITA PRUEBA", x: 100, xr: 200, y: 100, pagina: 1 });
  items.push({ str: "HIJO (A)", x: 400, xr: 440, y: 100, pagina: 1 });
  const pdf: PdfLeido = { items, texto: "", paginas: 1 };

  it("se clasifica como 220", () => expect(clasificarPdf(pdf, "x.pdf").tipo).toBe("CERTIFICADO_220"));
  it("extrae los hechos", () => {
    const ex = extraer220(pdf, "x.pdf", 1);
    expect(ex.anioGravable).toBe(2026);
    expect(ex.advertencias).toEqual([]);
    expect(valor(ex, "ingreso_laboral")).toEqual([59_500_000]);
    expect(valor(ex, "cesantias")).toEqual([4_500_000]);
    expect(valor(ex, "incr_salud")).toEqual([1_600_000]);
    expect(valor(ex, "retencion")).toEqual([250_000]);
    expect(valor(ex, "dependiente")).toEqual([1]);
    expect(ex.hechos.find((h) => h.categoria === "retencion")?.entidad.nit).toBe("900123456");
  });
  it("advierte si el total no cuadra", () => {
    const malo: PdfLeido = { ...pdf, items: pdf.items.map((i) => (i.y === 417 ? { ...i, str: "1,000" } : i)) };
    expect(extraer220(malo, "x.pdf", 1).advertencias.join()).toMatch(/no coincide/);
  });
});

describe("Certificados por texto", () => {
  it("hipotecario", () => {
    const t = "PARA EL AÑO GRAVABLE 2026\nBANCO DAVIVIENDA\nSALDO A 31 DE DICIEMBRE DEL AÑO GRAVABLE 2026 : 150,000,000.50\nSALDO A 31 DE DICIEMBRE DEL AÑO GRAVABLE 2025 : 155,000,000.00\nVALOR INTERESES Y UVR ´S PAGADOS: 12,345,678.90\nMONTO MÁXIMO A DEDUCIR POR INTERESES DE VIVIENDA: 12,345,678.90";
    expect(clasificarPdf(pdfTexto(t), "a.pdf").tipo).toBe("CERTIFICADO_HIPOTECARIO");
    const ex = extraerHipotecario(pdfTexto(t), "a.pdf", 1);
    expect(ex.anioGravable).toBe(2026);
    expect(valor(ex, "intereses_vivienda")).toEqual([12_345_679]);
    expect(valor(ex, "deuda")).toEqual([150_000_001]);
    expect(ex.hechos[0]!.entidad.nit).toBe("860034313");
  });
  it("cesantías", () => {
    const t = "FONDO DE CESANTÍAS PORVENIR\nAño gravable 2026\nSALDO INICIAL  $100,000.00\nConsignaciones efectuadas en el periodo como dependientes  $3,000,000.00\nRetiros de recursos consignados a partir del 1ro de enero de 2017  $2,000,000.00\nRendimientos causados en el periodo  $50,000.00\nSALDO FINAL AL 31 DE DICIEMBRE DE 2026  $1,150,000.00";
    const ex = extraerCesantias(pdfTexto(t), "c.pdf", 1);
    expect(valor(ex, "activo_cesantias")).toEqual([1_150_000]);
    expect(valor(ex, "ingreso_capital")).toEqual([50_000]);
    expect(ex.advertencias).toEqual([]);
  });
  it("bancario Bancolombia", () => {
    const t = "Bancolombia S.A.\nFecha de Expedición  Año Gravable\n20  02  2027  2026\nSaldo Cuenta Ahorros / Depósito de Bajo Monto*  $ 1,000,000.40\nSaldo Cartera Moneda Nacional  $ 10,000,000.00  $ 200,000.00  $ 50,000.00\nIngreso No Constitutivo de Renta ni Ganancia Ocasional  $ 1,500.10";
    const ex = extraerBancario(pdfTexto(t), "b.pdf", 1);
    expect(ex.anioGravable).toBe(2026);
    expect(valor(ex, "activo_cuenta")).toEqual([1_000_000]);
    expect(valor(ex, "deuda")).toEqual([10_250_000]);
    expect(valor(ex, "componente_inflacionario")).toEqual([1_500]);
  });
  it("Nequi (depósito de bajo monto)", () => {
    const t = "Retención en la fuente para el año gravable 2026\nDepósito de bajo monto:  *****1234\nBancolombia S.A  890.903.938  8\nGravamen a los movimientos financieros\n(Cuenta de Ahorros / Depósito de Bajo Monto)  $500,000.00  $2,000.00\nIntereses pagados  $120.50\nIngreso no constitutivo de Renta ni Ganancia Ocasional  $61.30\nSaldo Depósito de bajo monto  $45,830.27\nSaldo de préstamo moneda  $0.00  $0.00  $0.00";
    const ex = extraerBancario(pdfTexto(t), "nequi.pdf", 1);
    expect(ex.anioGravable).toBe(2026);
    expect(valor(ex, "activo_cuenta")).toEqual([45_830]);
    expect(valor(ex, "gmf")).toEqual([2_000]);
    expect(valor(ex, "ingreso_capital")).toEqual([121]);
    expect(valor(ex, "deuda")).toEqual([]);
    expect(ex.hechos[0]!.extra).toEqual({ producto: "nequi" });
    expect(clasificarPdf(pdfTexto(t), "x.pdf").tipo).toBe("CERTIFICADO_BANCARIO");
  });
  it("retención en pares base / retenido", () => {
    const t = "Año gravable 2026\nBBVA\nDIVIDENDOS Y PARTICIPACIONES (ART. 390 E.T) RENDIMIENTOS FINANCIEROS AHORROS (ART. 395 E.T)\nBase sometida 0.00 Base sometida 120,000.00\nValor retenido 0.00 Valor retenido 8,400.00\nHONORARIOS (ART. 392 E.T Y LEY 1450 DE 2011) COMISIONES (ART. 392 E.T Y LEY 1450 DE 2011)\nBase sometida 2,000,000.00 Base sometida 0.00\nValor retenido 220,000.00 Valor retenido 0.00";
    const ex = extraerRetencion(pdfTexto(t), "r.pdf", 1);
    expect(valor(ex, "ingreso_capital")).toEqual([120_000]);
    expect(valor(ex, "ingreso_trabajo_no_laboral")).toEqual([2_000_000]);
    expect(valor(ex, "retencion")).toEqual([8_400, 220_000]);
  });
  it("avalúo de vehículo toma la base gravable, no el año", () => {
    const t = "Asunto:  Base Gravable\ninformarle que la Base Gravable para la Vigencia Fiscal 2026 correspondiente a su vehículo es:\nMarca:  MARCA\nModelo:  2020\nBase Gravable:  $ 45.300.000";
    expect(clasificarPdf(pdfTexto(t), "v.pdf").tipo).toBe("AVALUO_VEHICULO");
    expect(valor(extraerAvaluo(pdfTexto(t), "v.pdf", 1), "avaluo_vehiculo")).toEqual([45_300_000]);
  });
});

function exogenaSintetica(): Uint8Array {
  const filas: unknown[][] = [
    ["Consulta de información reportada por terceros"],
    ["Año al que se refiere la información:", 2026],
    ["Identificación:", "1234567"],
    ["Nombres / Razón social:", "PERSONA DE PRUEBA"],
    [],
    ["NIT", "Nombre / Razón social", "Detalle", "Valor", "Uso declaración Sugerida", "Información adicional"],
    ["", "", "Tope 1 - Ingresos", 60000000, "", ""],
    ["", "", "Tope 2 - Patrimonio", 90000000, "", ""],
    ["900123456", "EMPRESA EJEMPLO SAS", "Pagos por salarios (Concepto: 2276)", 50000000, "R32", ""],
    ["900123456", "EMPRESA EJEMPLO SAS", "Activos aportes parafiscales, salud, pensión y cesantías (Concepto: 2214)", 9000000, "", ""],
    ["900123456", "EMPRESA EJEMPLO SAS", "Retención por pagos rentas de trabajo o pensiones (Concepto: 2276)", 300000, "R132", ""],
    ["890903938", "BANCOLOMBIA S.A.", "Saldo cuentas bancarias (Titular Principal)", -5000, "R29", ""],
    ["890903938", "BANCOLOMBIA S.A.", "Cuentas por pagar de clientes (Concepto: 1315)", 8000000, "R30", ""],
    ["800197268", "DIAN", "Monto total de facturación electrónica susceptible de beneficio", 20000000, "R28", ""],
    ["999999999", "OTRA", "Concepto desconocido raro", 10, "R74", ""],
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(filas), "Hoja1");
  return new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer);
}

describe("Exógena", () => {
  it("mapea filas a hechos", () => {
    const ex = extraerExogena(exogenaSintetica(), "exo.xlsx");
    expect(ex.anioGravable).toBe(2026);
    expect(valor(ex, "tope_ingresos")).toEqual([60_000_000]);
    expect(valor(ex, "ingreso_laboral")).toEqual([50_000_000]);
    expect(valor(ex, "cesantias")).toEqual([]); // fila 2214 es informativa
    expect(valor(ex, "retencion")).toEqual([300_000]);
    expect(valor(ex, "deuda")).toEqual([5_000, 8_000_000]); // saldo negativo = deuda
    expect(valor(ex, "compras_factura_electronica")).toEqual([20_000_000]);
    expect(valor(ex, "ingreso_no_laboral")).toEqual([10]); // por renglón sugerido
  });
  it("extraerDocumento detecta xlsx y zip", async () => {
    const JSZip = (await import("jszip")).default;
    const zip = new JSZip();
    zip.file("exo.xlsx", exogenaSintetica());
    zip.file("nota.txt", "hola");
    const res = await extraerDocumento(await zip.generateAsync({ type: "uint8array" }), "docs.zip");
    expect(res.map((r) => r.tipo)).toEqual(["EXOGENA", "OTRO"]);
    expect(res[0]!.nombreArchivo).toBe("docs.zip/exo.xlsx");
  });
});

describe("Formatos adicionales (sintéticos)", () => {
  it("220 con números de renglón impresos", () => {
    const it_ = (str: string, x: number, xr: number, y: number): ItemTexto => ({ str, x, xr, y, pagina: 1 });
    const items: ItemTexto[] = [
      it_("5. Número de Identificación Tributaria (NIT):", 89, 262, 1004), it_("900123456", 257, 308, 982),
      it_("11. Razón Social", 84, 151, 970), it_("Retenedor", 77, 121, 963), it_("EMPRESA PRUEBA", 84, 160, 956),
      it_("25. Número de documento de identificación", 154, 325, 941), it_("1.234.567", 324, 374, 926),
    ];
    const valores: Record<number, string> = { 36: "20.000.000", 42: "3.000.000", 47: "1.500.000", 52: "24.500.000", 53: "800.000", 54: "800.000", 59: "12.000.000" };
    for (let n = 36; n <= 60; n++) items.push(it_(String(n), 568, 579, 900 - n * 10), it_(valores[n] ?? "-", 740, 795, 900 - n * 10));
    const ex = extraer220({ items, texto: "Certificado de Ingresos y Retenciones por Rentas de Trabajo y de Pensiones\nAño gravable 2025", paginas: 1 }, "c.pdf", 1);
    expect(ex.anioGravable).toBe(2025);
    expect(ex.hechos[0]!.entidad).toEqual({ nit: "900123456", nombre: "EMPRESA PRUEBA" });
    expect(ex.titular.identificacion).toBe("1234567");
    expect(valor(ex, "ingreso_laboral")).toEqual([24_500_000]);
    expect(valor(ex, "cesantias")).toEqual([1_500_000]);
    expect(valor(ex, "salario_promedio_6m")).toEqual([12_000_000]);
    expect(ex.advertencias).toEqual([]);
  });

  it("certificado de retención a título de GMF", () => {
    const t = "CERTIFICADO DE RETENCIÓN EN LA FUENTE A\nTITULO DE GMF\nBANCO BILBAO VIZCAYA ARGENTARIA COLOMBIA S.A  860.003.020-1\nDOMICILIO PRINCIPAL AGENTE RETENEDOR  AÑO GRAVABLE\nCARRERA 1 No. 2-3 - BOGOTA D.C.  2025\nRETIROS O TRASLADOS DE CUENTAS CORRIENTES\n1,000,000.00  4,000.00\nTOTALES  1,000,000.00  4,000.00";
    const ex = extraerRetencion(pdfTexto(t), "gmf.pdf", 1);
    expect(ex.anioGravable).toBe(2025);
    expect(valor(ex, "gmf")).toEqual([4_000]);
    expect(valor(ex, "ingreso_no_laboral")).toEqual([]);
  });

  it("certificado consolidado de crédito de vivienda y otras obligaciones", () => {
    const t = "BANCO DE BOGOTA S.A.\nA  ñ  o Gravable 2025\nSaldo del Cr  é  dito de Vivienda a 31-DIC-2025  $  0.00\nSaldo del Cr  é  dito de Vivienda a 31-DIC-2024  $  50,000,000.00\nDurante el a  ñ  o 2025, su pago por intereses fue  $  1,234,567.00\nTotal valor deducible para el a  ñ  o gravable 2025  $  1,234,567.00\nCertificado de Intereses pagados a  ñ  o 2025\ndeb  í  a al Banco de Bogot  á  a corte de 31 DE DICIEMBRE DE 2025 las obligaciones\nSALDO DE CAPITAL:  $900,000.00\nSALDO TOTAL  $950,000.00";
    const ex = extraerHipotecario(pdfTexto(t), "h.pdf", 1);
    expect(ex.anioGravable).toBe(2025);
    expect(valor(ex, "intereses_vivienda")).toEqual([1_234_567]);
    expect(valor(ex, "deuda")).toEqual([950_000]);
  });

  it("GMF y rendimientos de Bancolombia en tabla", () => {
    const t = "Bancolombia S.A.\nAño Gravable\n20  02  2026  2025\nSaldo Cuenta Ahorros / Depósito de Bajo Monto*  $ 1,000.00\nComponente Inflacionario de los Rendimientos  Valor\nFinancieros Personas Naturales\nBase Componente Inflacionario  $ 500.00\nIngreso No Constitutivo de Renta ni Ganancia Ocasional  $ 250.00\nGravamen a los Movimientos Financieros (4X1000)  Base Gravable  Valor GMF\nEn Cuentas de Ahorros / Depósito de Bajo Monto *  $ 10,000,000.00  $ 40,000.00\nNOTA: Este certificado no incluye";
    const ex = extraerBancario(pdfTexto(t), "b.pdf", 1);
    expect(valor(ex, "gmf")).toEqual([40_000]);
    expect(valor(ex, "ingreso_capital")).toEqual([500]);
  });
});
