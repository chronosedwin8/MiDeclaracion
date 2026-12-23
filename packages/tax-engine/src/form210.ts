import { max0, type Pesos } from "@mideclaracion/shared";
import type { ResultadoDeclaracion } from "./liquidar.js";
import type { ResultadoSubcedula } from "./rules/cedulaGeneral.js";

/**
 * Formulario 210 — versión vigente desde el AG 2023 (Ley 2277), renglones 27 a 141.
 * Numeración verificada contra declaraciones presentadas de los AG 2023, 2024 y 2025.
 * Si la DIAN prescribe cambios para un año nuevo, se agrega aquí un mapa por año.
 */
export interface Renglon210 {
  numero: number;
  seccion: string;
  concepto: string;
  valor: Pesos;
}

export const ETIQUETAS_210: Record<number, [string, string]> = {
  27: ["Encabezado", "Fracción año gravable siguiente"],
  28: ["Encabezado", "1 % de compras con factura electrónica"],
  29: ["Patrimonio", "Total patrimonio bruto"],
  30: ["Patrimonio", "Deudas"],
  31: ["Patrimonio", "Total patrimonio líquido"],
  32: ["Rentas de trabajo", "Ingresos brutos"],
  33: ["Rentas de trabajo", "Ingresos no constitutivos de renta"],
  34: ["Rentas de trabajo", "Renta líquida"],
  35: ["Rentas de trabajo", "Rentas exentas: aportes voluntarios AFC, FVP y AVC"],
  36: ["Rentas de trabajo", "Rentas exentas: otras rentas exentas"],
  37: ["Rentas de trabajo", "Total rentas exentas"],
  38: ["Rentas de trabajo", "Deducciones: intereses de vivienda"],
  39: ["Rentas de trabajo", "Deducciones: otras deducciones imputables"],
  40: ["Rentas de trabajo", "Total deducciones imputables"],
  41: ["Rentas de trabajo", "Rentas exentas y/o deducciones imputables (limitadas)"],
  42: ["Rentas de trabajo", "Renta líquida ordinaria"],
  43: ["Rentas de trabajo no laborales", "Ingresos brutos"],
  44: ["Rentas de trabajo no laborales", "Ingresos no constitutivos de renta"],
  45: ["Rentas de trabajo no laborales", "Costos y deducciones procedentes"],
  46: ["Rentas de trabajo no laborales", "Renta líquida"],
  47: ["Rentas de trabajo no laborales", "Rentas exentas: aportes voluntarios AFC, FVP y AVC"],
  48: ["Rentas de trabajo no laborales", "Rentas exentas: otras rentas exentas"],
  49: ["Rentas de trabajo no laborales", "Total rentas exentas"],
  50: ["Rentas de trabajo no laborales", "Deducciones: intereses de vivienda"],
  51: ["Rentas de trabajo no laborales", "Deducciones: otras deducciones imputables"],
  52: ["Rentas de trabajo no laborales", "Total deducciones imputables"],
  53: ["Rentas de trabajo no laborales", "Rentas exentas y/o deducciones imputables (limitadas)"],
  54: ["Rentas de trabajo no laborales", "Renta líquida ordinaria del ejercicio"],
  55: ["Rentas de trabajo no laborales", "Pérdida líquida del ejercicio"],
  56: ["Rentas de trabajo no laborales", "Compensaciones por pérdidas"],
  57: ["Rentas de trabajo no laborales", "Renta líquida ordinaria"],
  58: ["Rentas de capital", "Ingresos brutos"],
  59: ["Rentas de capital", "Ingresos no constitutivos de renta"],
  60: ["Rentas de capital", "Costos y deducciones procedentes"],
  61: ["Rentas de capital", "Renta líquida"],
  62: ["Rentas de capital", "Rentas líquidas pasivas - ECE"],
  63: ["Rentas de capital", "Rentas exentas: aportes voluntarios AFC, FVP y AVC"],
  64: ["Rentas de capital", "Rentas exentas: otras rentas exentas"],
  65: ["Rentas de capital", "Total rentas exentas"],
  66: ["Rentas de capital", "Deducciones: intereses de vivienda"],
  67: ["Rentas de capital", "Deducciones: otras deducciones imputables"],
  68: ["Rentas de capital", "Total deducciones imputables"],
  69: ["Rentas de capital", "Rentas exentas y/o deducciones imputables (limitadas)"],
  70: ["Rentas de capital", "Renta líquida ordinaria del ejercicio"],
  71: ["Rentas de capital", "Pérdida líquida del ejercicio"],
  72: ["Rentas de capital", "Compensaciones por pérdidas"],
  73: ["Rentas de capital", "Renta líquida ordinaria"],
  74: ["Rentas no laborales", "Ingresos brutos"],
  75: ["Rentas no laborales", "Devoluciones, rebajas y descuentos"],
  76: ["Rentas no laborales", "Ingresos no constitutivos de renta"],
  77: ["Rentas no laborales", "Costos y deducciones procedentes"],
  78: ["Rentas no laborales", "Renta líquida"],
  79: ["Rentas no laborales", "Rentas líquidas pasivas - ECE"],
  80: ["Rentas no laborales", "Rentas exentas: aportes voluntarios AFC, FVP y AVC"],
  81: ["Rentas no laborales", "Rentas exentas: otras rentas exentas"],
  82: ["Rentas no laborales", "Total rentas exentas"],
  83: ["Rentas no laborales", "Deducciones: intereses de vivienda"],
  84: ["Rentas no laborales", "Deducciones: otras deducciones imputables"],
  85: ["Rentas no laborales", "Total deducciones imputables"],
  86: ["Rentas no laborales", "Rentas exentas y/o deducciones imputables (limitadas)"],
  87: ["Rentas no laborales", "Renta líquida ordinaria del ejercicio"],
  88: ["Rentas no laborales", "Pérdida líquida del ejercicio"],
  89: ["Rentas no laborales", "Compensaciones por pérdidas"],
  90: ["Rentas no laborales", "Renta líquida ordinaria"],
  91: ["Cédula general", "Renta líquida cédula general"],
  92: ["Cédula general", "Rentas exentas y deducciones imputables"],
  93: ["Cédula general", "Renta líquida ordinaria cédula general"],
  94: ["Cédula general", "Compensación pérdidas año 2018 y anteriores"],
  95: ["Cédula general", "Compensación exceso renta presuntiva"],
  96: ["Cédula general", "Rentas gravables"],
  97: ["Cédula general", "Renta líquida gravable cédula general"],
  98: ["Cédula general", "Renta presuntiva"],
  99: ["Cédula de pensiones", "Ingresos brutos por rentas de pensiones del país y del exterior"],
  100: ["Cédula de pensiones", "Ingresos no constitutivos de renta"],
  101: ["Cédula de pensiones", "Renta líquida"],
  102: ["Cédula de pensiones", "Rentas exentas de pensiones"],
  103: ["Cédula de pensiones", "Renta líquida gravable cédula de pensiones"],
  104: ["Cédula de dividendos", "Dividendos y participaciones 2016 y anteriores, y otros"],
  105: ["Cédula de dividendos", "Ingresos no constitutivos de renta"],
  106: ["Cédula de dividendos", "Renta líquida ordinaria año 2016 y anteriores"],
  107: ["Cédula de dividendos", "1a. subcédula años 2017 y siguientes (num. 3 art. 49 ET)"],
  108: ["Cédula de dividendos", "2a. subcédula años 2017 y siguientes (par. 2 art. 49 ET)"],
  109: ["Cédula de dividendos", "Dividendos y participaciones recibidos del exterior"],
  110: ["Cédula de dividendos", "Rentas exentas de la casilla 109"],
  111: ["Renta líquida gravable", "Renta líquida gravable (cédula general, pensiones y dividendos, art. 241 ET)"],
  112: ["Ganancias ocasionales", "Ingresos por ganancias ocasionales del país y del exterior"],
  113: ["Ganancias ocasionales", "Costos por ganancias ocasionales"],
  114: ["Ganancias ocasionales", "Ganancias ocasionales no gravadas y exentas"],
  115: ["Ganancias ocasionales", "Ganancias ocasionales gravables"],
  116: ["Liquidación privada", "Impuesto: cédula general, de pensiones y de dividendos"],
  117: ["Liquidación privada", "Impuesto: renta presuntiva, pensiones y dividendos"],
  118: ["Liquidación privada", "Impuesto: dividendos 2017 y siguientes, 2a. subcédula (art. 240 ET)"],
  119: ["Liquidación privada", "Impuesto: dividendos año 2016"],
  120: ["Liquidación privada", "Impuesto: dividendos recibidos del exterior"],
  121: ["Liquidación privada", "Total impuesto sobre las rentas líquidas gravables"],
  122: ["Liquidación privada", "Descuento: impuestos pagados en el exterior"],
  123: ["Liquidación privada", "Descuento: donaciones"],
  124: ["Liquidación privada", "Descuento: dividendos y participaciones, y otros"],
  125: ["Liquidación privada", "Total descuentos tributarios"],
  126: ["Liquidación privada", "Impuesto neto de renta"],
  127: ["Liquidación privada", "Impuesto de ganancias ocasionales"],
  128: ["Liquidación privada", "Descuento por impuestos pagados en el exterior por ganancias ocasionales"],
  129: ["Liquidación privada", "Total impuesto a cargo"],
  130: ["Liquidación privada", "Anticipo renta liquidado año gravable anterior"],
  131: ["Liquidación privada", "Saldo a favor del año gravable anterior sin solicitud de devolución y/o compensación"],
  132: ["Liquidación privada", "Retenciones año gravable a declarar"],
  133: ["Liquidación privada", "Anticipo renta para el año gravable siguiente"],
  134: ["Liquidación privada", "Saldo a pagar por impuesto"],
  135: ["Liquidación privada", "Sanciones"],
  136: ["Liquidación privada", "Total saldo a pagar"],
  137: ["Liquidación privada", "Total saldo a favor"],
  138: ["Liquidación privada", "Número de dependientes económicos"],
  139: ["Liquidación privada", "Adición por dependientes a la casilla 92"],
  140: ["Liquidación privada", "Superó tope indicativo art. 336-1 ET (marque X)"],
  141: ["Liquidación privada", "Aporte voluntario"],
};

function bloqueSubcedula(s: ResultadoSubcedula) {
  const c = s.beneficiosPorCategoria;
  return {
    brutos: s.ingresosBrutos,
    incr: s.incr,
    costos: s.costos,
    rentaLiquida: s.rentaLiquida,
    afc: c.afc,
    otrasExentas: c.otrasExentas,
    totalExentas: c.afc + c.otrasExentas,
    vivienda: c.vivienda,
    otrasDeducciones: c.otrasDeducciones,
    totalDeducciones: c.vivienda + c.otrasDeducciones,
    limitadas: s.exentasYDeduccionesLimitadas,
    ordinariaEjercicio: s.rentaLiquidaOrdinariaEjercicio,
    perdida: s.perdida,
    compensaciones: s.compensaciones,
    ordinaria: s.rentaLiquidaOrdinaria,
  };
}

/** Convierte el resultado del motor en los valores de cada renglón del Formulario 210. */
export function formulario210(res: ResultadoDeclaracion): Record<number, Pesos> {
  const cg = res.cedulaGeneral;
  const t = bloqueSubcedula(cg.sub.trabajo);
  const n = bloqueSubcedula(cg.sub.trabajoNoLaboral);
  const k = bloqueSubcedula(cg.sub.capital);
  const nl = bloqueSubcedula(cg.sub.noLaboral);
  const pen = res.pensiones;
  const div = res.dividendos;
  const go = res.gananciasOcasionales;
  const l = res.liquidacion;
  const v: Record<number, Pesos> = {
    27: 0,
    28: cg.deduccionFacturaElectronica,
    29: res.patrimonio.patrimonioBruto,
    30: res.patrimonio.deudas,
    31: res.patrimonio.patrimonioLiquido,
    32: t.brutos, 33: t.incr, 34: t.rentaLiquida, 35: t.afc, 36: t.otrasExentas, 37: t.totalExentas, 38: t.vivienda, 39: t.otrasDeducciones, 40: t.totalDeducciones, 41: t.limitadas, 42: t.ordinaria,
    43: n.brutos, 44: n.incr, 45: n.costos, 46: n.rentaLiquida, 47: n.afc, 48: n.otrasExentas, 49: n.totalExentas, 50: n.vivienda, 51: n.otrasDeducciones, 52: n.totalDeducciones, 53: n.limitadas, 54: n.ordinariaEjercicio, 55: n.perdida, 56: n.compensaciones, 57: n.ordinaria,
    58: k.brutos, 59: k.incr, 60: k.costos, 61: k.rentaLiquida, 62: 0, 63: k.afc, 64: k.otrasExentas, 65: k.totalExentas, 66: k.vivienda, 67: k.otrasDeducciones, 68: k.totalDeducciones, 69: k.limitadas, 70: k.ordinariaEjercicio, 71: k.perdida, 72: k.compensaciones, 73: k.ordinaria,
    74: nl.brutos, 75: 0, 76: nl.incr, 77: nl.costos, 78: nl.rentaLiquida, 79: 0, 80: nl.afc, 81: nl.otrasExentas, 82: nl.totalExentas, 83: nl.vivienda, 84: nl.otrasDeducciones, 85: nl.totalDeducciones, 86: nl.limitadas, 87: nl.ordinariaEjercicio, 88: nl.perdida, 89: nl.compensaciones, 90: nl.ordinaria,
    91: cg.rentaLiquidaCedula,
    92: cg.exentasYDeduccionesCedula,
    93: cg.rentaLiquidaOrdinariaCedula,
    94: 0,
    95: 0,
    96: cg.rentasGravables,
    97: cg.rentaLiquidaGravable,
    98: 0,
    99: pen.ingresosBrutos, 100: pen.incr, 101: pen.rentaLiquida, 102: pen.rentasExentas, 103: pen.rentaLiquidaGravable,
    104: div.ingresosNoGravadosTransicion, 105: div.ingresosNoGravadosTransicion, 106: 0,
    107: div.nacionalesNoGravados, 108: div.nacionalesGravados, 109: div.exterior, 110: 0,
    111: res.baseGravableArt241,
    112: go.ingresos, 113: go.costos, 114: go.noGravadasYExentas, 115: go.gravables,
    116: l.impuestoSobreRentaGravable, 117: 0, 118: l.impuestoDividendosArt240, 119: 0, 120: 0,
    121: l.totalImpuestoRentas,
    122: l.descuentos.impuestosExterior, 123: l.descuentos.donaciones, 124: l.descuentos.dividendos, 125: l.descuentos.total,
    126: l.impuestoNetoRenta,
    127: l.impuestoGananciasOcasionales,
    128: 0,
    129: l.totalImpuestoACargo,
    130: l.anticipoAnterior,
    131: l.saldoAFavorAnterior,
    132: l.retenciones,
    133: l.anticipo.anticipo,
    134: l.saldoAPagarPorImpuesto,
    135: l.sanciones,
    136: l.totalSaldoAPagar,
    137: l.totalSaldoAFavor,
    138: cg.numeroDependientes72,
    139: cg.deduccionDependientes72,
    140: 0,
    141: 0,
  };
  for (const key of Object.keys(v)) v[Number(key)] = max0(v[Number(key)]!);
  return v;
}

export function renglones210(res: ResultadoDeclaracion): Renglon210[] {
  const v = formulario210(res);
  return Object.entries(ETIQUETAS_210).map(([num, [seccion, concepto]]) => ({ numero: Number(num), seccion, concepto, valor: v[Number(num)] ?? 0 }));
}
