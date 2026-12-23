import JSZip from "jszip";
import type { ExtraccionDocumento } from "@mideclaracion/doc-schemas";
import { esExogena, leerFilas } from "@mideclaracion/exogena-parser";
import { leerPdf, PdfProtegidoError } from "./pdf.js";
import { clasificarPdf } from "./clasificador.js";
import { extraer220 } from "./extractores/f220.js";
import { extraer210 } from "./extractores/f210.js";
import { EXTRACTORES_TEXTO } from "./extractores/texto.js";
import { extraerExogena } from "./extractores/exogena.js";
import { base } from "./extractores/comun.js";

export { leerPdf, PdfProtegidoError } from "./pdf.js";
export { clasificarPdf } from "./clasificador.js";
export { aPesos } from "./numeros.js";
export { extraccionDesdeHistorico, type ValoresDeclaracion } from "./extractores/f210.js";
export { resumirDeclaracion210, type ResumenDeclaracion, type FormatoDeclaracion } from "./resumen210.js";
export { PLANTILLA_210, PLANTILLA_220, aplicarPlantilla } from "./plantillas.js";

export interface OpcionesExtraccion {
  /** Contraseña del PDF (certificados bancarios suelen venir protegidos con la cédula). */
  password?: string;
  /** Extractor de respaldo con IA para documentos no reconocidos (ver ia.ts). */
  extractorIa?: (datos: Uint8Array, nombreArchivo: string, texto: string) => Promise<ExtraccionDocumento | null>;
}

const extension = (n: string) => n.toLowerCase().split(".").pop() ?? "";

/** Extrae los hechos de un archivo. Un ZIP puede producir varias extracciones. */
export async function extraerDocumento(datos: Uint8Array, nombreArchivo: string, opc: OpcionesExtraccion = {}): Promise<ExtraccionDocumento[]> {
  const ext = extension(nombreArchivo);
  if (ext === "zip") {
    const zip = await JSZip.loadAsync(datos);
    const salida: ExtraccionDocumento[] = [];
    for (const entrada of Object.values(zip.files)) {
      if (entrada.dir || /(^|\/)(__MACOSX|\.)/.test(entrada.name)) continue;
      const contenido = await entrada.async("uint8array");
      salida.push(...(await extraerDocumento(contenido, `${nombreArchivo}/${entrada.name}`, opc)));
    }
    return salida;
  }
  if (ext === "xlsx" || ext === "xls") {
    const filas = leerFilas(datos);
    if (esExogena(filas)) return [extraerExogena(datos, nombreArchivo)];
    const ex = base(nombreArchivo, "OTRO", 0.2);
    ex.advertencias.push("Hoja de cálculo no reconocida. Solo se procesa el reporte de exógena descargado de MUISCA.");
    return [ex];
  }
  if (ext !== "pdf") {
    const ex = base(nombreArchivo, "OTRO", 0.1);
    ex.advertencias.push("Formato no soportado sin extracción con IA (imágenes o escaneos). Sube el PDF original o habilita la extracción con IA.");
    if (opc.extractorIa) {
      const ia = await opc.extractorIa(datos, nombreArchivo, "");
      if (ia) return [ia];
    }
    return [ex];
  }
  let pdf;
  try {
    pdf = await leerPdf(datos, opc.password);
  } catch (e) {
    const ex = base(nombreArchivo, "OTRO", 0);
    ex.advertencias.push(e instanceof PdfProtegidoError ? "PDF_PROTEGIDO: el archivo tiene contraseña. Ingrésala para continuar." : `No se pudo leer el PDF: ${(e as Error).message}`);
    return [ex];
  }
  const { tipo, confianza } = clasificarPdf(pdf, nombreArchivo);
  let ex: ExtraccionDocumento;
  if (tipo === "CERTIFICADO_220") ex = extraer220(pdf, nombreArchivo, confianza);
  else if (tipo === "DECLARACION_210") ex = extraer210(pdf, nombreArchivo, confianza);
  else if (EXTRACTORES_TEXTO[tipo]) ex = EXTRACTORES_TEXTO[tipo]!(pdf, nombreArchivo, confianza);
  else {
    ex = base(nombreArchivo, tipo, confianza);
    if (tipo === "RESUMEN_TERCERO") ex.advertencias.push("Documento informativo de otra herramienta; no se usa como soporte.");
    else if (pdf.texto.trim().length < 20) ex.advertencias.push("El PDF no tiene texto (parece escaneado). Sube el original o habilita la extracción con IA.");
    else ex.advertencias.push("Documento no reconocido.");
  }
  if (ex.hechos.length === 0 && tipo !== "RESUMEN_TERCERO" && tipo !== "RUT" && opc.extractorIa) {
    const ia = await opc.extractorIa(datos, nombreArchivo, pdf.texto);
    if (ia) return [ia];
  }
  return [ex];
}
