import type { ExtraccionDocumento } from "@mideclaracion/doc-schemas";
import type { PdfLeido } from "../pdf.js";
import { resumirDeclaracion210, type ResumenDeclaracion } from "../resumen210.js";
import { base, hecho } from "./comun.js";

/** Declaración de renta 210 presentada (cualquier versión del formulario desde AG 2018). */
export function extraer210(pdf: PdfLeido, nombreArchivo: string, confianzaTipo: number): ExtraccionDocumento {
  const ex = base(nombreArchivo, "DECLARACION_210", confianzaTipo);
  ex.metodo = "plantilla";
  const r = resumirDeclaracion210(pdf, nombreArchivo);
  if (!r) {
    ex.advertencias.push("No se pudo leer el contenido de la declaración.");
    return ex;
  }
  ex.datos = { resumen: r, renglones: r.renglones, numeroFormulario: r.numeroFormulario };
  if (r.anioFuente === "fechaPresentacion") ex.advertencias.push(`Año gravable deducido de la fecha de presentación (${r.fechaPresentacion}); confírmalo.`);
  if (r.formato !== "2023+") ex.advertencias.push(`Formulario versión ${r.formato}: se leen patrimonio y liquidación privada.`);
  agregarHechos210(ex, r, r.anioFuente === "fechaPresentacion" ? 0.7 : 0.95);
  return ex;
}

/** Valores de una declaración que sirven al año siguiente. */
export type ValoresDeclaracion = Pick<ResumenDeclaracion, "patrimonioBruto" | "deudas" | "patrimonioLiquido" | "impuestoNetoRenta" | "totalSaldoFavor" | "anticipoSiguiente"> & Partial<ResumenDeclaracion>;

function agregarHechos210(ex: ExtraccionDocumento, r: ValoresDeclaracion, conf: number) {
  ex.anioGravable = r.anioGravable;
  const dian = { nit: "800197268", nombre: "DIAN" };
  const ag = r.anioGravable ?? "";
  ex.hechos.push(
    hecho("saldo_favor_anterior", r.totalSaldoFavor, `Total saldo a favor de la declaración ${ag}`, dian, conf, `210-${ag}:saldo_favor`),
    hecho("anticipo_anterior", r.anticipoSiguiente, `Anticipo liquidado para el año siguiente (declaración ${ag})`, dian, conf, `210-${ag}:anticipo`),
    hecho("impuesto_neto_anterior", r.impuestoNetoRenta, `Impuesto neto de renta (declaración ${ag})`, dian, conf, `210-${ag}:impuesto_neto`),
    hecho("patrimonio_liquido_anterior", r.patrimonioLiquido, `Patrimonio líquido (declaración ${ag})`, dian, conf, `210-${ag}:patrimonio_liquido`),
    hecho("patrimonio_bruto_anterior", r.patrimonioBruto, `Patrimonio bruto (declaración ${ag})`, dian, conf, `210-${ag}:patrimonio_bruto`),
  );
}

/** Extracción equivalente a una declaración guardada en el histórico (presentada o calculada). */
export function extraccionDesdeHistorico(anioGravable: number, valores: ValoresDeclaracion, nombre: string): ExtraccionDocumento {
  const ex = base(nombre, "DECLARACION_210", 1);
  ex.metodo = "plantilla";
  ex.datos = { historico: true };
  agregarHechos210(ex, { ...valores, anioGravable }, 1);
  return ex;
}
