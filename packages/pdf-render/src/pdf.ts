import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { renglones210, type ResultadoDeclaracion } from "@mideclaracion/tax-engine";
import type { ResultadoConciliacion } from "@mideclaracion/reconciliation";
import { AVISO_LEGAL, pesos, type MetaDeclaracion } from "./comun.js";
import { guiaMuisca } from "./guia.js";

/** Las fuentes estándar de PDF solo codifican WinAnsi: se reemplazan los caracteres que no caben. */
const limpiar = (s: string) => s.replace(/[≥]/g, ">=").replace(/[≤]/g, "<=").replace(/[→]/g, "->").replace(/[^\x20-\x7E\u00A0-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u20AC]/g, "");

class Escritor {
  pagina!: PDFPage;
  y = 0;
  constructor(
    private readonly doc: PDFDocument,
    private readonly fuente: PDFFont,
    private readonly negrita: PDFFont,
    private readonly pie: string,
  ) {
    this.nuevaPagina();
  }
  nuevaPagina() {
    this.pagina = this.doc.addPage([612, 792]);
    this.y = 750;
    this.pagina.drawText(limpiar(this.pie), { x: 40, y: 25, size: 7, font: this.fuente, color: rgb(0.4, 0.4, 0.4) });
  }
  espacio(alto: number) {
    if (this.y - alto < 50) this.nuevaPagina();
  }
  texto(t: string, { size = 10, bold = false, x = 40, ancho = 532, color = rgb(0, 0, 0) } = {}) {
    const f = bold ? this.negrita : this.fuente;
    const palabras = limpiar(t).split(/\s+/);
    let linea = "";
    const lineas: string[] = [];
    for (const p of palabras) {
      const prueba = linea ? `${linea} ${p}` : p;
      if (f.widthOfTextAtSize(prueba, size) > ancho && linea) {
        lineas.push(linea);
        linea = p;
      } else linea = prueba;
    }
    if (linea) lineas.push(linea);
    for (const l of lineas) {
      this.espacio(size + 4);
      this.pagina.drawText(l, { x, y: this.y, size, font: f, color });
      this.y -= size + 4;
    }
  }
  fila(celdas: { t: string; x: number; derecha?: boolean; bold?: boolean }[], size = 9, fondo?: boolean) {
    this.espacio(size + 6);
    if (fondo) this.pagina.drawRectangle({ x: 38, y: this.y - 3, width: 536, height: size + 5, color: rgb(0.93, 0.95, 0.98) });
    for (const c of celdas) {
      const f = c.bold ? this.negrita : this.fuente;
      const t = limpiar(c.t);
      const x = c.derecha ? c.x - f.widthOfTextAtSize(t, size) : c.x;
      this.pagina.drawText(t, { x, y: this.y, size, font: f });
    }
    this.y -= size + 6;
  }
}

/** PDF con el borrador del Formulario 210, el resumen, las alertas y la guía de MUISCA. */
export async function borrador210Pdf(res: ResultadoDeclaracion, meta: MetaDeclaracion = {}, conciliacion?: ResultadoConciliacion): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Borrador declaración de renta AG ${res.anioGravable}`);
  doc.setCreator("MiDeclaración");
  const fuente = await doc.embedFont(StandardFonts.Helvetica);
  const negrita = await doc.embedFont(StandardFonts.HelveticaBold);
  const e = new Escritor(doc, fuente, negrita, `MiDeclaración · Borrador AG ${res.anioGravable} · ${AVISO_LEGAL}`.slice(0, 190));
  const l = res.liquidacion;

  e.texto(`Borrador de declaración de renta — Año gravable ${res.anioGravable}`, { size: 16, bold: true });
  e.texto(`Formulario 210 · Personas naturales residentes${meta.nombre ? ` · ${meta.nombre}` : ""}${meta.identificacion ? ` · ${meta.identificacion}` : ""}`, { size: 10 });
  e.texto(`Generado: ${meta.generado ?? new Date().toISOString().slice(0, 10)}`, { size: 8, color: rgb(0.4, 0.4, 0.4) });
  e.y -= 6;
  if (res.bloqueos.length) {
    e.texto("Este caso está fuera del alcance del servicio:", { bold: true, color: rgb(0.7, 0, 0) });
    for (const b of res.bloqueos) e.texto(`• ${b.mensaje}`, { color: rgb(0.7, 0, 0) });
    e.y -= 6;
  }
  const resultado = l.totalSaldoAPagar > 0 ? `Saldo a pagar: ${pesos(l.totalSaldoAPagar)}` : l.totalSaldoAFavor > 0 ? `Saldo a favor: ${pesos(l.totalSaldoAFavor)}` : "Sin saldo a pagar ni a favor";
  e.texto(resultado, { size: 14, bold: true, color: rgb(0.05, 0.3, 0.6) });
  e.texto(`Impuesto neto de renta ${pesos(l.impuestoNetoRenta)} · Ganancias ocasionales ${pesos(l.impuestoGananciasOcasionales)} · Retenciones ${pesos(l.retenciones)} · Anticipo año siguiente ${pesos(l.anticipo.anticipo)}`, { size: 9 });
  e.y -= 8;

  e.texto("Renglones del formulario", { size: 12, bold: true });
  let seccion = "";
  for (const r of renglones210(res)) {
    if (r.valor === 0) continue;
    if (r.seccion !== seccion) {
      seccion = r.seccion;
      e.fila([{ t: seccion, x: 40, bold: true }], 9, true);
    }
    e.fila([
      { t: String(r.numero), x: 70, derecha: true },
      { t: r.concepto.slice(0, 88), x: 80 },
      { t: r.numero === 138 ? String(r.valor) : pesos(r.valor), x: 570, derecha: true },
    ]);
  }
  e.texto("Los renglones que no aparecen van en cero.", { size: 8, color: rgb(0.4, 0.4, 0.4) });
  e.y -= 8;

  const alertas = [...res.alertas.map((a) => a.mensaje), ...(conciliacion?.alertas.filter((a) => a.severidad !== "info").map((a) => a.mensaje) ?? [])];
  if (alertas.length) {
    e.texto("Alertas y puntos a revisar", { size: 12, bold: true });
    for (const a of alertas) e.texto(`• ${a}`, { size: 9 });
    e.y -= 8;
  }
  if (conciliacion?.preguntas.length) {
    e.texto("Información pendiente", { size: 12, bold: true });
    for (const p of conciliacion.preguntas) e.texto(`• ${p.texto}`, { size: 9 });
    e.y -= 8;
  }
  e.texto("Beneficio de auditoría (art. 689-3 ET)", { size: 12, bold: true });
  e.texto(res.beneficioAuditoria.motivo, { size: 9 });

  e.nuevaPagina();
  e.texto("Guía para presentar en MUISCA", { size: 16, bold: true });
  for (const s of guiaMuisca(res, meta)) {
    e.y -= 4;
    e.texto(s.titulo.trim(), { size: s.casillas ? 10 : 12, bold: true });
    for (const p of s.pasos) e.texto(`• ${p}`, { size: 9, x: 50, ancho: 520 });
    for (const c of s.casillas ?? []) e.fila([{ t: `Casilla ${c.renglon}`, x: 50 }, { t: c.concepto.slice(0, 80), x: 110 }, { t: c.renglon === 138 ? String(c.valor) : pesos(c.valor), x: 570, derecha: true }]);
  }
  e.y -= 10;
  e.texto(AVISO_LEGAL, { size: 8, color: rgb(0.4, 0.4, 0.4) });
  return doc.save();
}
