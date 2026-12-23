import { esFormatoAntiguo210 } from "./resumen210.js";
import type { TipoDocumento } from "@mideclaracion/doc-schemas";
import type { PdfLeido } from "./pdf.js";
import { PLANTILLA_210, PLANTILLA_220, aplicarPlantilla } from "./plantillas.js";

export interface Clasificacion {
  tipo: TipoDocumento;
  confianza: number;
}

const REGLAS: [TipoDocumento, RegExp, number][] = [
  ["CERTIFICADO_HIPOTECARIO", /PR[EÉ]STAMOS?\s+HIPOTECARIOS?|CR[EÉ]DITO\s+HIPOTECARIO|LEASING\s+HABITACIONAL|DEDUCIR\s+POR\s+INTERESES\s+DE\s+VIVIENDA|INTERESES\s+Y\s+UVR/i, 0.95],
  ["CERTIFICADO_CESANTIAS", /FONDO\s+DE\s+CESANT[IÍ]AS/i, 0.9],
  ["CERTIFICADO_PENSION_OBLIGATORIA", /FONDO\s+DE\s+PENSIONES\s+OBLIGATORIAS|APORTES\s+OBLIGATORIOS\s+A\s+PENSI[OÓ]N/i, 0.85],
  ["AVALUO_VEHICULO", /Base\s+Gravable[\s\S]{0,400}(Veh[ií]culo|Modelo)|Aval[uú]os?\s+de\s+veh[ií]culos/i, 0.9],
  ["RUT", /REGISTRO\s+[UÚ]NICO\s+TRIBUTARIO|Formulario\s+del\s+Registro\s+[UÚ]nico\s+Tributario/i, 0.9],
  ["RESUMEN_TERCERO", /Elaborada el:|BORRADOR ILUSTRATIVO DE C[OÓ]MO/i, 0.8],
  ["CERTIFICADO_BANCARIO", /CERTIFICA(DO|CI[OÓ]N)\s+(ANUAL\s+DE\s+RETENCI[OÓ]N\s+EN\s+LA\s+FUENTE\s+E\s+INFORMACI[OÓ]N\s+ADICIONAL|TRIBUTARI[OA])|CERTIFI.{0,20}TRIBUTARIA|Dep[oó]sito\s+de\s+bajo\s+monto:\s+\*+\d+/i, 0.85],
  ["CERTIFICADO_RETENCION", /CERTIFICADO\s+DE\s+RETENCI[OÓ]N\s+EN\s+LA\s+FUENTE|RETENCI[OÓ]N\s+EN\s+LA\s+FUENTE\s+A\s+T[IÍ]TULO\s+DE\s+RENTA/i, 0.75],
];

export function clasificarPdf(pdf: PdfLeido, nombreArchivo = ""): Clasificacion {
  // Formularios DIAN: se reconocen por estructura (su plantilla es una imagen y casi no traen texto).
  const p210 = aplicarPlantilla(pdf.items, PLANTILLA_210);
  if (p210.encontrados >= 90 || (/formulario\s*210/i.test(nombreArchivo) && p210.encontrados >= 60))
    return { tipo: "DECLARACION_210", confianza: Math.min(1, p210.encontrados / p210.total + 0.05) };
  if (esFormatoAntiguo210(pdf)) return { tipo: "DECLARACION_210", confianza: 0.85 };
  const p220 = aplicarPlantilla(pdf.items, PLANTILLA_220);
  if (p220.encontrados >= 22) return { tipo: "CERTIFICADO_220", confianza: p220.encontrados / p220.total };
  if (/Certificado\s+de\s+ingresos\s+y\s+retenciones\s+por\s+rentas\s+de\s+trabajo/i.test(pdf.texto)) return { tipo: "CERTIFICADO_220", confianza: 0.7 };
  for (const [tipo, re, conf] of REGLAS) if (re.test(pdf.texto)) return { tipo, confianza: conf };
  return { tipo: "OTRO", confianza: 0.3 };
}
