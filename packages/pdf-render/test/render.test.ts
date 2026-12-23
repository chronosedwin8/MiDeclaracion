import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import ExcelJS from "exceljs";
import { liquidar } from "@mideclaracion/tax-engine";
import { borrador210Pdf, guiaMuiscaMarkdown, papelesTrabajoXlsx } from "../src/index.js";

// Caso sintético
const res = liquidar({
  anioGravable: 2026,
  perfil: { residente: true, declaracionesPrevias: 2 },
  trabajo: { ingresosBrutos: 90_000_000, aportesObligatoriosSalud: 3_600_000, aportesObligatoriosPension: 4_500_000 },
  retenciones: { empleador: 1_000_000 },
});

describe("salidas", () => {
  it("genera el PDF del borrador", async () => {
    const pdf = await borrador210Pdf(res, { nombre: "Persona de Prueba", identificacion: "1234567", generado: "2027-08-01" });
    const doc = await PDFDocument.load(pdf);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(2);
    expect(doc.getTitle()).toContain("2026");
  });
  it("genera los papeles de trabajo", async () => {
    const xlsx = await papelesTrabajoXlsx(res, { generado: "2027-08-01" });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(xlsx.buffer as ArrayBuffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Formulario 210", "Traza de cálculo", "Alertas"]);
    const r32 = wb.getWorksheet("Formulario 210")!.getRows(2, 200)!.find((r) => r.getCell(1).value === 32);
    expect(r32?.getCell(4).value).toBe(90_000_000);
  });
  it("genera la guía MUISCA con las casillas", () => {
    const md = guiaMuiscaMarkdown(res, { identificacion: "1234567" });
    expect(md).toContain("| 32 | Ingresos brutos | $ 90.000.000 |");
    expect(md).toContain("(67)");
  });
});
