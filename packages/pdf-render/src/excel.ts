import ExcelJS from "exceljs";
import { renglones210, type ResultadoDeclaracion } from "@mideclaracion/tax-engine";
import type { ResultadoConciliacion } from "@mideclaracion/reconciliation";
import { AVISO_LEGAL, type MetaDeclaracion } from "./comun.js";

const FORMATO_PESOS = '"$" #,##0';

/** Papeles de trabajo: formulario, traza de cálculo con base legal, fuentes y alertas. */
export async function papelesTrabajoXlsx(res: ResultadoDeclaracion, meta: MetaDeclaracion = {}, conciliacion?: ResultadoConciliacion): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "MiDeclaración";
  wb.created = new Date(meta.generado ?? Date.now());

  const f = wb.addWorksheet("Formulario 210");
  f.columns = [
    { header: "Renglón", key: "numero", width: 9 },
    { header: "Sección", key: "seccion", width: 26 },
    { header: "Concepto", key: "concepto", width: 70 },
    { header: "Valor", key: "valor", width: 18, style: { numFmt: FORMATO_PESOS } },
  ];
  for (const r of renglones210(res)) f.addRow(r);
  f.getRow(1).font = { bold: true };
  f.views = [{ state: "frozen", ySplit: 1 }];

  const t = wb.addWorksheet("Traza de cálculo");
  t.columns = [
    { header: "Clave", key: "clave", width: 34 },
    { header: "Concepto", key: "concepto", width: 60 },
    { header: "Valor", key: "valor", width: 18, style: { numFmt: FORMATO_PESOS } },
    { header: "Base legal", key: "baseLegal", width: 30 },
    { header: "Fórmula", key: "formula", width: 60 },
  ];
  for (const e of res.traza) t.addRow(e);
  t.getRow(1).font = { bold: true };

  if (conciliacion) {
    const s = wb.addWorksheet("Fuentes");
    s.columns = [
      { header: "Categoría", key: "categoria", width: 26 },
      { header: "Valor", key: "valor", width: 16, style: { numFmt: FORMATO_PESOS } },
      { header: "Entidad", key: "entidad", width: 40 },
      { header: "NIT", key: "nit", width: 14 },
      { header: "Origen", key: "origen", width: 12 },
      { header: "Documento", key: "documento", width: 40 },
      { header: "Estado", key: "estado", width: 50 },
    ];
    for (const u of conciliacion.usadas) s.addRow({ ...u, entidad: u.entidad.nombre, nit: u.entidad.nit, estado: "Usada" });
    for (const d of conciliacion.descartadas) s.addRow({ ...d, entidad: d.entidad.nombre, nit: d.entidad.nit, estado: `Descartada: ${d.motivo}` });
    s.getRow(1).font = { bold: true };
    s.autoFilter = "A1:G1";
  }

  const a = wb.addWorksheet("Alertas");
  a.columns = [
    { header: "Tipo", key: "tipo", width: 16 },
    { header: "Código", key: "codigo", width: 26 },
    { header: "Mensaje", key: "mensaje", width: 120 },
  ];
  for (const b of res.bloqueos) a.addRow({ tipo: "Bloqueo", ...b });
  for (const x of res.alertas) a.addRow({ tipo: `Motor (${x.severidad})`, ...x });
  for (const x of conciliacion?.alertas ?? []) a.addRow({ tipo: `Conciliación (${x.severidad})`, ...x });
  for (const p of conciliacion?.preguntas ?? []) a.addRow({ tipo: "Pendiente", codigo: p.id, mensaje: p.texto });
  a.addRow({});
  a.addRow({ mensaje: AVISO_LEGAL });
  a.getRow(1).font = { bold: true };

  return new Uint8Array(await wb.xlsx.writeBuffer());
}
