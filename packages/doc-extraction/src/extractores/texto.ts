import type { ExtraccionDocumento, TipoDocumento } from "@mideclaracion/doc-schemas";
import type { PdfLeido } from "../pdf.js";
import { aPesos, montoTras } from "../numeros.js";
import { anioDe, base, entidadPorTexto, hecho } from "./comun.js";
import { extraerTablaRotada } from "./tablaRotada.js";

const montos = (linea: string): number[] => [...linea.matchAll(/\$\s*(-?[\d.,]*\d)/g)].map((m) => aPesos(m[1]!) ?? 0);

export function extraerHipotecario(pdf: PdfLeido, nombreArchivo: string, conf: number): ExtraccionDocumento {
  const ex = base(nombreArchivo, "CERTIFICADO_HIPOTECARIO", conf);
  ex.metodo = "patrones";
  const t = pdf.texto;
  ex.anioGravable = anioDe(t);
  const entidad = entidadPorTexto(t);
  const intereses =
    montoTras(t, /MONTO\s+M[AÁ]XIMO\s+A\s+DEDUCIR(\s+POR\s+INTERESES)?(\s+DE\s+VIVIENDA)?:?/i) ??
    montoTras(t, /Total\s+valor\s+deducible\s+para\s+el\s+a\s*[ñn]\s*o\s+gravable\s+\d{4}/i) ??
    montoTras(t, /su\s+pago\s+por\s+intereses\s+fue/i) ??
    montoTras(t, /INTERESES(\s+Y\s+UVR.?S)?\s+PAGADOS:/i) ??
    montoTras(t, /INTERESES(\s+Y\s+UVR.?S)?\s+PAGADOS\s*\$/i) ??
    montoTras(t, /intereses\s+(corrientes\s+)?pagados\s*:?\s*(?=\$)/i);
  const anioSaldo = ex.anioGravable ?? "\\d{4}";
  const saldoRe = new RegExp(String.raw`SALDO\s+A\s+31\s+DE\s+DICIEMBRE\s+DEL\s+A[ÑN]O\s+GRAVABLE\s+${anioSaldo}\s*:?\s*\$?\s*([\d.,]+\d)`, "i");
  const saldoVivienda = new RegExp(String.raw`Saldo\s+del\s+Cr\s*[eé]\s*dito\s+de\s+Vivienda\s+a\s+31-DIC-${anioSaldo}\s*\$?\s*([\d.,]+\d)`, "i");
  const saldo = aPesos(t.match(saldoRe)?.[1] ?? "") ?? aPesos(t.match(saldoVivienda)?.[1] ?? "") ?? montoTras(t, /saldo\s+(a|al)\s+31/i);
  // Datos del crédito que ayudan a estimar el costo del inmueble (no son valores de la declaración)
  const valorInicial = montoTras(t, /Valor\s+Inicial\s+del\s+Cr\s*[eé]\s*dito(\s+de\s+Vivienda)?/i) ?? undefined;
  const fechaInicio = t.match(/Fecha\s+de\s+(?:Inicio|desembolso)\s*:?\s*(\d{4}[/-]\d{2}[/-]\d{2}|\d{2}[/-]\d{2}[/-]\d{4})/i)?.[1];
  const credito = valorInicial || fechaInicio ? { valorInicialCredito: valorInicial, fechaInicioCredito: fechaInicio } : undefined;
  if (intereses != null) ex.hechos.push(hecho("intereses_vivienda", intereses, "Intereses y corrección monetaria pagados por crédito de vivienda", entidad, 0.9, "hipotecario:intereses", credito));
  else ex.advertencias.push("No se encontró el valor de intereses pagados.");
  if (saldo != null && saldo > 0) ex.hechos.push(hecho("deuda", saldo, "Saldo del crédito hipotecario a 31 de diciembre", entidad, 0.9, "hipotecario:saldo"));
  // Certificados consolidados (p. ej. Banco de Bogotá): otras obligaciones vigentes a 31-dic
  const otras = t.match(/deb\s*[ií]\s*a\s+al\s+Banco[\s\S]{0,400}?SALDO\s+TOTAL\s*\$?\s*([\d.,]+\d)/i);
  const saldoOtras = otras ? aPesos(otras[1]!) : null;
  if (saldoOtras) ex.hechos.push(hecho("deuda", saldoOtras, "Saldo de otras obligaciones (capital, intereses y gastos) a 31 de diciembre", entidad, 0.85, "hipotecario:otras"));
  ex.datos = { intereses, saldo };
  return ex;
}

export function extraerCesantias(pdf: PdfLeido, nombreArchivo: string, conf: number): ExtraccionDocumento {
  const ex = base(nombreArchivo, "CERTIFICADO_CESANTIAS", conf);
  ex.metodo = "patrones";
  const t = pdf.texto;
  ex.anioGravable = anioDe(t);
  const entidad = entidadPorTexto(t);
  const inicial = montoTras(t, /SALDO\s+INICIAL/i) ?? 0;
  const consignaciones = (montoTras(t, /como\s+dependientes/i) ?? 0) + (montoTras(t, /como\s+independientes/i) ?? 0) + (montoTras(t, /Traslado\s+de\s+entrada/i) ?? 0);
  const retiros = (montoTras(t, /hasta\s+31\s+diciembre\s+del\s+2016/i) ?? 0) + (montoTras(t, /a\s+partir\s+del\s+1ro\s+de\s+enero\s+de\s+2017/i) ?? 0) + (montoTras(t, /Traslado\s+de\s+salida/i) ?? 0);
  const rendimientos = montoTras(t, /Rendimientos\s+causados(\s+en\s+el\s+periodo)?/i) ?? 0;
  const explicito = montoTras(t, /Saldo\s+cesant[ií]as\s+acumuladas\s+a\s+partir\s+de\s+1ro\s+de\s+enero\s+de\s+2017/i) ?? montoTras(t, /SALDO\s+FINAL[^$\n]*/i);
  const calculado = inicial + consignaciones - retiros + rendimientos;
  const saldo = explicito ?? calculado;
  if (explicito != null && Math.abs(explicito - calculado) > 1000) ex.advertencias.push(`El saldo final certificado (${explicito}) difiere del calculado con los movimientos (${calculado}).`);
  ex.hechos.push(hecho("activo_cesantias", saldo, "Saldo de cesantías a 31 de diciembre", entidad, 0.85, "cesantias:saldo"));
  if (rendimientos > 0) ex.hechos.push(hecho("ingreso_capital", rendimientos, "Rendimientos de cesantías del periodo", entidad, 0.85, "cesantias:rendimientos"));
  ex.datos = { inicial, consignaciones, retiros, rendimientos, saldo };
  return ex;
}

export function extraerBancario(pdf: PdfLeido, nombreArchivo: string, conf: number): ExtraccionDocumento {
  const ex = base(nombreArchivo, "CERTIFICADO_BANCARIO", conf);
  ex.metodo = "patrones";
  const t = pdf.texto;
  // Bancolombia: "Día Mes Año | Año Gravable" → "20 02 2026 2025"
  ex.anioGravable = anioDe(t) ?? (Number(t.match(/\b\d{1,2}\s+\d{1,2}\s+20\d{2}\s+(20\d{2})\b/)?.[1]) || undefined);
  const entidad = entidadPorTexto(t);
  const lineas = t.split("\n");

  if (/Dep[oó]sito\s+de\s+bajo\s+monto:\s+\*+\d+/i.test(t) && !/Saldo\s+Cuenta\s+Ahorros/i.test(t)) {
    // Certificado de Nequi (depósito de bajo monto de Bancolombia). Su saldo ya viene incluido en el certificado de Bancolombia.
    const nequi = { producto: "nequi" };
    const saldo = montoTras(t, /Saldo\s+Dep[oó]sito\s+de\s+bajo\s+monto/i);
    if (saldo) ex.hechos.push(hecho("activo_cuenta", saldo, "Saldo depósito de bajo monto Nequi a 31-dic", entidad, 0.9, "nequi:saldo", nequi));
    const intereses = montoTras(t, /Intereses\s+pagados/i);
    if (intereses) ex.hechos.push(hecho("ingreso_capital", intereses, "Rendimientos Nequi", entidad, 0.85, "nequi:intereses", nequi));
    const incr = montoTras(t, /Ingreso\s+no\s+constitutivo\s+de\s+Renta[^$\n]*/i);
    if (incr) ex.hechos.push(hecho("componente_inflacionario", incr, "Componente inflacionario Nequi", entidad, 0.85, "nequi:incr", nequi));
    const gmf = t.match(/Bajo\s+Monto\)\s+\$\s*([\d.,]+)\s+\$\s*([\d.,]+)/i);
    const vrGmf = gmf ? aPesos(gmf[2]!) : null;
    if (vrGmf) ex.hechos.push(hecho("gmf", vrGmf, "GMF (4x1000) Nequi", entidad, 0.85, "nequi:gmf", nequi));
    const prestamo = t.match(/Saldo\s+de\s+pr[eé]stamo\s+moneda\s+\$\s*([\d.,]+)\s+\$\s*([\d.,]+)\s+\$\s*([\d.,]+)/i);
    const deuda = prestamo ? [1, 2, 3].reduce((a, k) => a + (aPesos(prestamo[k]!) ?? 0), 0) : 0;
    if (deuda) ex.hechos.push(hecho("deuda", deuda, "Saldo de préstamo Nequi a 31-dic", entidad, 0.85, "nequi:prestamo", nequi));
  } else if (/Bancolombia/i.test(t)) {
    const incluyeNequi = /Incluye\s+informaci[oó]n\s+de\s+cuentas\s+Nequi/i.test(t) ? { incluyeNequi: true } : undefined;
    const ahorros = montoTras(t, /Saldo\s+Cuenta\s+Ahorros[^$\n]*/i);
    if (ahorros != null) ex.hechos.push(hecho("activo_cuenta", ahorros, "Saldo cuentas de ahorro / depósito de bajo monto a 31-dic", entidad, 0.9, "bancolombia:ahorros", incluyeNequi));
    const corriente = montoTras(t, /Saldo\s+Cuenta\s+Corriente[^$\n]*/i);
    if (corriente != null) ex.hechos.push(hecho("activo_cuenta", corriente, "Saldo cuenta corriente a 31-dic", entidad, 0.9, "bancolombia:corriente"));
    const cartera = lineas.find((l) => /Saldo\s+Cartera\s+Moneda\s+Nacional/i.test(l));
    if (cartera) {
      const total = montos(cartera).reduce((a, b) => a + b, 0);
      if (total > 0) ex.hechos.push(hecho("deuda", total, "Saldo de cartera (capital, intereses y otros conceptos) a 31-dic", entidad, 0.9, "bancolombia:cartera"));
    }
    const rend = montoTras(t, /Financieros\s+Personas\s+Naturales/i) ?? montoTras(t, /Base\s+Componente\s+Inflacionario(?=\s*\$)/i);
    const incr = montoTras(t, /Ingreso\s+No\s+Constitutivo\s+de\s+Renta[^$\n]*/i);
    if (rend) ex.hechos.push(hecho("ingreso_capital", rend, "Rendimientos financieros (base componente inflacionario)", entidad, 0.8, "bancolombia:rendimientos"));
    if (incr) ex.hechos.push(hecho("componente_inflacionario", incr, "Componente inflacionario no gravado", entidad, 0.8, "bancolombia:incr"));
    // Tabla "Base Gravable / Valor GMF": una fila por tipo de cuenta, el GMF es el segundo monto
    const tablaGmf = t.match(/Valor\s+GMF\s*\n([\s\S]*?)(?:\n\s*NOTA|$)/i)?.[1];
    const filasGmf = tablaGmf ? [...tablaGmf.matchAll(/\$\s*[\d.,]+\s+\$\s*([\d.,]+)/g)].map((m) => aPesos(m[1]!) ?? 0) : [];
    const gmf = filasGmf.length ? filasGmf.reduce((a, b) => a + b, 0) : montoTras(t, /Gravamen\s+a\s+los\s+Movimientos\s+Financieros[^$\n]*/i);
    if (gmf) ex.hechos.push(hecho("gmf", gmf, "GMF pagado", entidad, 0.8, "bancolombia:gmf"));
    const ret = montoTras(t, /Retenci[oó]n\s+en\s+la\s+Fuente\s+(practicada|a\s+t[ií]tulo\s+de\s+renta)[^$\n]*/i);
    if (ret) ex.hechos.push(hecho("retencion", ret, "Retención en la fuente", entidad, 0.8, "bancolombia:retencion"));
  } else if (pdf.items.some((i) => /^TOTALES$/i.test(i.str.trim()))) {
    // Formato de tabla girada (Davivienda)
    extraerTablaRotada(pdf, ex, entidad);
  }
  if (ex.hechos.length === 0) ex.advertencias.push("No se reconocieron valores en el certificado bancario; confírmalos manualmente o con la exógena.");
  return ex;
}

/** Certificados de retención en la fuente distintos a salarios (formato de pares "Base sometida / Valor retenido"). */
export function extraerRetencion(pdf: PdfLeido, nombreArchivo: string, conf: number): ExtraccionDocumento {
  const ex = base(nombreArchivo, "CERTIFICADO_RETENCION", conf);
  ex.metodo = "patrones";
  const t = pdf.texto;
  ex.anioGravable = anioDe(t);
  const entidad = entidadPorTexto(t);
  // Certificado de retención a título de GMF (4x1000): el total retenido es el GMF pagado (50 % deducible, art. 115 ET)
  if (/T[IÍ]TULO\s+DE\s+GMF|HECHOS\s+GENERADORES\s+DEL\s+GRAVAMEN/i.test(t)) {
    ex.anioGravable ??= Number(t.match(/A[ÑN]O\s+GRAVABLE[\s\S]{0,120}?\b(20\d{2})\b/i)?.[1]) || undefined;
    const total = t.match(/TOTALES\s+([\d.,]+)\s+([\d.,]+)/i);
    const gmf = total ? aPesos(total[2]!) : null;
    if (gmf) ex.hechos.push(hecho("gmf", gmf, "GMF retenido (certificado de retención a título de GMF)", entidad, 0.9, "retencion:gmf"));
    else ex.advertencias.push("No se encontró el total del GMF retenido.");
    ex.datos = { gmf };
    return ex;
  }
  const lineas = t.split("\n");
  let conceptos: string[] = [];
  const bases: { concepto: string; base: number; retenido: number }[] = [];
  let pendientes: { concepto: string; base: number }[] = [];
  for (const l of lineas) {
    if (/\((ARTS?\.|D\.R\.)/i.test(l)) {
      conceptos = l.split(/\((?:ARTS?\.|D\.R\.)[^)]*\)/i).map((s) => s.replace(/\s+/g, " ").trim()).filter((s) => /[A-Z]{4,}/.test(s));
      continue;
    }
    if (/Base\s+sometida/i.test(l)) {
      const vals = [...l.matchAll(/Base\s+sometida\s+(-?[\d.,]+)/gi)].map((m) => aPesos(m[1]!) ?? 0);
      pendientes = vals.map((b, i) => ({ concepto: conceptos[i] ?? "OTRO", base: b }));
      continue;
    }
    if (/Valor\s+retenido/i.test(l)) {
      const vals = [...l.matchAll(/Valor\s+retenido\s+(-?[\d.,]+)/gi)].map((m) => aPesos(m[1]!) ?? 0);
      vals.forEach((r, i) => pendientes[i] && bases.push({ ...pendientes[i]!, retenido: r }));
      pendientes = [];
    }
  }
  for (const b of bases) {
    if (b.base > 0) {
      const c = b.concepto.toUpperCase();
      const cat = /DIVIDENDO/.test(c) ? "dividendo_no_gravado" : /HONORARIO|COMISION|SERVICIO/.test(c) ? "ingreso_trabajo_no_laboral" : /RENDIMIENTO|ARRENDAMIENTO/.test(c) ? "ingreso_capital" : /LOTER|RIFA|APUESTA/.test(c) ? "ganancia_ocasional" : "ingreso_no_laboral";
      ex.hechos.push(hecho(cat, b.base, `Base sometida a retención: ${b.concepto}`, entidad, 0.75, "retencion:base"));
    }
    if (b.retenido > 0) ex.hechos.push(hecho("retencion", b.retenido, `Retención: ${b.concepto}`, entidad, 0.85, "retencion:valor"));
  }
  ex.datos = { conceptos: bases };
  return ex;
}

export function extraerAvaluo(pdf: PdfLeido, nombreArchivo: string, conf: number): ExtraccionDocumento {
  const ex = base(nombreArchivo, "AVALUO_VEHICULO", conf);
  ex.metodo = "patrones";
  const t = pdf.texto;
  const valor = montoTras(t, /Base\s+Gravable:/i);
  const vigencia = Number(t.match(/Vigencia\s+Fiscal\s+(\d{4})/i)?.[1]) || undefined;
  const modelo = t.match(/Modelo:?\s+(\d{4})/i)?.[1];
  const marca = t.match(/Marca:?\s+([^\n]+?)\s{2,}|Marca:?\s+(\S+)/i);
  const linea = t.match(/L[ií]nea:?\s+([^\n]+)/i)?.[1]?.trim();
  if (valor != null)
    ex.hechos.push(hecho("avaluo_vehiculo", valor, `Avalúo comercial (base gravable) del vehículo ${[marca?.[1] ?? marca?.[2], linea, modelo].filter(Boolean).join(" ")}`.trim(), { nombre: "Ministerio de Transporte" }, 0.9, "avaluo", { vigencia, modelo }));
  ex.datos = { valor, vigencia, modelo, linea };
  ex.advertencias.push("El avalúo es informativo: el valor patrimonial del vehículo es su costo fiscal (art. 267 ET).");
  return ex;
}

export function extraerRut(pdf: PdfLeido, nombreArchivo: string, conf: number): ExtraccionDocumento {
  const ex = base(nombreArchivo, "RUT", conf);
  ex.metodo = "patrones";
  const t = pdf.texto;
  const responsabilidades = [...new Set([...t.matchAll(/\b(\d{2})\s*-\s*(Impuesto|Retenci|Ventas|IVA|Declaraci|Informante|Obligado|Usuario|R[eé]gimen|Facturador|No responsable)/gi)].map((m) => m[1]!))];
  ex.datos = { responsabilidades, responsableIva: responsabilidades.includes("48"), simple: responsabilidades.includes("47"), obligadoContabilidad: responsabilidades.includes("42") };
  return ex;
}

export const EXTRACTORES_TEXTO: Partial<Record<TipoDocumento, (pdf: PdfLeido, n: string, c: number) => ExtraccionDocumento>> = {
  CERTIFICADO_HIPOTECARIO: extraerHipotecario,
  CERTIFICADO_CESANTIAS: extraerCesantias,
  CERTIFICADO_BANCARIO: extraerBancario,
  CERTIFICADO_RETENCION: extraerRetencion,
  AVALUO_VEHICULO: extraerAvaluo,
  RUT: extraerRut,
};
