import { max0, min, pct, redondearDian as r, sum, uvtAPesos, type Pesos } from "@mideclaracion/shared";
import type { ParametrosAnio } from "../params.js";
import type { DeclaracionInput } from "../types.js";
import type { Traza } from "../trace.js";
import { cesantiasExentas } from "./cesantias.js";

export type Subcedula = "trabajo" | "trabajoNoLaboral" | "capital" | "noLaboral";
export const SUBCEDULAS: readonly Subcedula[] = ["trabajo", "trabajoNoLaboral", "capital", "noLaboral"];

/** Categorías con las que el Formulario 210 presenta las rentas exentas y deducciones de cada subcédula. */
export type CategoriaBeneficio = "afc" | "otrasExentas" | "vivienda" | "otrasDeducciones";

export interface OpcionesCedulaGeneral {
  /** Rentas de trabajo no laborales: restar costos (true) o tomar la renta exenta del 25 % (false). */
  trabajoNoLaboralConCostos: boolean;
  /** Dependientes asignados a la deducción del art. 387 (la deducción es una sola: 0 o 1 basta). */
  dependientesArt387: number;
  /** Dependientes asignados a la deducción de 72 UVT del art. 336 (máx. 4). */
  dependientesArt336: number;
  /** Orden de imputación de deducciones no ligadas a una subcédula. */
  imputacionGenerica: "trabajo_primero" | "otras_primero";
}

export interface ResultadoSubcedula {
  ingresosBrutos: Pesos;
  incr: Pesos;
  ingresosNetos: Pesos;
  costos: Pesos;
  rentaLiquida: Pesos;
  perdida: Pesos;
  /** Valores antes del límite, por categoría (renglones 35-40 y equivalentes). */
  beneficiosPorCategoria: Record<CategoriaBeneficio, Pesos>;
  exenta25: Pesos;
  /** Rentas exentas y deducciones imputables, después del límite (renglones 41/53/69/86). */
  exentasYDeduccionesLimitadas: Pesos;
  /** Renta líquida ordinaria del ejercicio (renglones 42/54/70/87). */
  rentaLiquidaOrdinariaEjercicio: Pesos;
  compensaciones: Pesos;
  /** Renta líquida ordinaria (renglones 42/57/73/90). */
  rentaLiquidaOrdinaria: Pesos;
}

export interface BeneficioImputado {
  concepto: string;
  baseLegal: string;
  solicitado: Pesos;
  procedente: Pesos;
}

export interface ResultadoCedulaGeneral {
  sub: Record<Subcedula, ResultadoSubcedula>;
  limiteGlobal: Pesos;
  limitablesAntesDelLimite: Pesos;
  limitablesAplicados: Pesos;
  deduccionDependientes72: Pesos;
  numeroDependientes72: number;
  deduccionFacturaElectronica: Pesos;
  /** Renglón 91: suma de rentas líquidas. */
  rentaLiquidaCedula: Pesos;
  /** Renglón 92: exentas y deducciones imputables, incluidas las de fuera del límite. */
  exentasYDeduccionesCedula: Pesos;
  /** Renglón 93. */
  rentaLiquidaOrdinariaCedula: Pesos;
  rentasGravables: Pesos;
  /** Renglón 97. */
  rentaLiquidaGravable: Pesos;
  beneficios: BeneficioImputado[];
}

const ceros = (): Record<Subcedula, Pesos> => ({ trabajo: 0, trabajoNoLaboral: 0, capital: 0, noLaboral: 0 });
const cerosCat = (): Record<CategoriaBeneficio, Pesos> => ({ afc: 0, otrasExentas: 0, vivienda: 0, otrasDeducciones: 0 });

export function cedulaGeneral(inp: DeclaracionInput, p: ParametrosAnio, opc: OpcionesCedulaGeneral, traza?: Traza): ResultadoCedulaGeneral {
  const cg = p.cedulaGeneral;
  const U = (uvts: number) => uvtAPesos(uvts, p.uvt);
  const t = inp.trabajo ?? {};
  const tnl = inp.trabajoNoLaboral ?? {};
  const cap = inp.capital ?? {};
  const nl = inp.noLaboral ?? {};
  const ded = inp.deducciones ?? {};
  const beneficios: BeneficioImputado[] = [];

  // 1. Ingresos brutos
  const brutos: Record<Subcedula, Pesos> = {
    trabajo: r(t.ingresosBrutos ?? 0),
    trabajoNoLaboral: r(tnl.ingresosBrutos ?? 0),
    capital: r(cap.ingresosBrutos ?? 0),
    noLaboral: r(nl.ingresosBrutos ?? 0),
  };
  const brutosCG = sum(Object.values(brutos));

  // 2. Ingresos no constitutivos de renta
  const voluntariosRais = min(t.aportesVoluntariosRais ?? 0, pct(brutosCG, cg.voluntariosRaisPb), U(cg.voluntariosRaisTopeUvt));
  const salarioMensual = t.salarioMensual ?? 0;
  const alimentacion =
    salarioMensual <= U(cg.alimentacion387_1SalarioMaxUvt) ? min(t.pagosAlimentacion387_1 ?? 0, U(cg.alimentacion387_1TopeMensualUvt * 12)) : 0;
  const incrSolicitado: Record<Subcedula, Pesos> = {
    trabajo: (t.aportesObligatoriosSalud ?? 0) + (t.aportesObligatoriosPension ?? 0) + voluntariosRais + alimentacion + (t.otrosIncr ?? 0),
    trabajoNoLaboral: (tnl.aportesSeguridadSocial ?? 0) + (tnl.otrosIncr ?? 0),
    capital: (cap.componenteInflacionario ?? 0) + (cap.otrosIncr ?? 0),
    noLaboral: nl.incr ?? 0,
  };
  const incr = ceros();
  const netos = ceros();
  for (const s of SUBCEDULAS) {
    incr[s] = min(r(incrSolicitado[s]), brutos[s]);
    netos[s] = brutos[s] - incr[s];
  }

  // 3. Costos y renta líquida
  const costos: Record<Subcedula, Pesos> = {
    trabajo: 0,
    trabajoNoLaboral: opc.trabajoNoLaboralConCostos ? r(tnl.costosGastos ?? 0) : 0,
    capital: r(cap.costosGastos ?? 0),
    noLaboral: r(nl.costosGastos ?? 0),
  };
  const rentaLiquida = ceros();
  const perdida = ceros();
  for (const s of SUBCEDULAS) {
    rentaLiquida[s] = max0(netos[s] - costos[s]);
    perdida[s] = max0(costos[s] - netos[s]);
  }

  // 4. Imputación de rentas exentas y deducciones (antes del límite)
  const capacidad: Record<Subcedula, Pesos> = { ...rentaLiquida };
  const imputado = ceros();
  const porCategoria: Record<Subcedula, Record<CategoriaBeneficio, Pesos>> = {
    trabajo: cerosCat(),
    trabajoNoLaboral: cerosCat(),
    capital: cerosCat(),
    noLaboral: cerosCat(),
  };
  const imputar = (
    concepto: string,
    baseLegal: string,
    categoria: CategoriaBeneficio,
    solicitado: Pesos,
    procedenteMax: Pesos,
    orden: readonly Subcedula[],
  ): void => {
    let resto = r(min(solicitado, procedenteMax));
    const total = resto;
    for (const s of orden) {
      const x = min(resto, capacidad[s]);
      capacidad[s] -= x;
      imputado[s] += x;
      porCategoria[s][categoria] += x;
      resto -= x;
    }
    if (solicitado > 0) beneficios.push({ concepto, baseLegal, solicitado: r(solicitado), procedente: total - resto });
  };

  const tieneTrabajo = brutos.trabajo > 0;
  const tieneTnl = brutos.trabajoNoLaboral > 0;
  const ordenTrabajo: Subcedula[] = ["trabajo", "trabajoNoLaboral"];
  const ordenGenerico: Subcedula[] =
    opc.imputacionGenerica === "trabajo_primero"
      ? ["trabajo", "trabajoNoLaboral", "capital", "noLaboral"]
      : ["capital", "noLaboral", ...(opc.trabajoNoLaboralConCostos ? (["trabajoNoLaboral", "trabajo"] as const) : (["trabajo", "trabajoNoLaboral"] as const))];

  // 4a. Rentas exentas específicas de rentas de trabajo
  if (t.cesantias) {
    imputar("Cesantías e intereses exentos", "Art. 206 num. 4 ET", "otrasExentas", t.cesantias.valor, cesantiasExentas(t.cesantias.valor, t.cesantias.salarioMensualPromedio6Meses, p), ["trabajo"]);
  }
  imputar("Indemnizaciones, maternidad y gastos de entierro", "Art. 206 num. 1-3 ET", "otrasExentas", t.indemnizacionesExentas ?? 0, Infinity, ["trabajo"]);
  imputar("Gastos de representación", "Art. 206 num. 7 y 9 ET", "otrasExentas", t.gastosRepresentacionExentos ?? 0, Infinity, ["trabajo"]);
  imputar("Otras rentas exentas de trabajo", "Art. 206 ET", "otrasExentas", t.otrasRentasExentas ?? 0, Infinity, ["trabajo"]);
  imputar("Otras rentas exentas de trabajo no laboral", "Art. 206 ET", "otrasExentas", tnl.otrasRentasExentas ?? 0, Infinity, ["trabajoNoLaboral"]);
  if (cg.exentasCanSujetasALimite) {
    imputar("Rentas exentas Decisión 578 CAN (trabajo)", "Decisión 578 de 2004", "otrasExentas", t.exentasDecision578 ?? 0, Infinity, ["trabajo"]);
    imputar("Rentas exentas Decisión 578 CAN (trabajo no laboral)", "Decisión 578 de 2004", "otrasExentas", tnl.exentasDecision578 ?? 0, Infinity, ["trabajoNoLaboral"]);
  }

  // 4b. Aportes voluntarios FPV y AFC/AVC
  imputar("Aportes voluntarios FPV y AFC/AVC", "Arts. 126-1 y 126-4 ET", "afc", inp.aportesAfcFpv ?? 0, min(pct(brutosCG, cg.afcFpvPb), U(cg.afcFpvTopeUvt)), ordenGenerico);

  // 4c. Deducciones
  imputar("Intereses de vivienda / leasing habitacional", "Art. 119 ET", "vivienda", ded.interesesVivienda ?? 0, U(cg.interesesViviendaTopeUvt), ordenGenerico);
  if ((tieneTrabajo || tieneTnl) && opc.dependientesArt387 > 0) {
    const base = brutos.trabajo + brutos.trabajoNoLaboral;
    imputar("Dependientes (10 %)", "Art. 387 ET", "otrasDeducciones", pct(base, cg.dependientes387Pb), U(cg.dependientes387TopeMensualUvt * 12), ordenTrabajo);
  }
  imputar("Medicina prepagada y seguros de salud", "Art. 387 ET", "otrasDeducciones", ded.medicinaPrepagada ?? 0, U(cg.prepagadaTopeMensualUvt * 12), ordenTrabajo);
  imputar("Intereses créditos ICETEX", "Art. 119 parágrafo ET", "otrasDeducciones", ded.interesesIcetex ?? 0, U(cg.icetexTopeUvt), ordenGenerico);
  imputar("50 % del GMF", "Art. 115 ET", "otrasDeducciones", pct(ded.gmfPagado ?? 0, cg.gmfDeduciblePb), Infinity, ordenGenerico);

  // 4d. Renta exenta del 25 % (después de INCR, deducciones y demás exentas), tope anual 790 UVT
  const exenta25 = ceros();
  let tope25 = U(cg.exenta25TopeUvt);
  const subs25: Subcedula[] = opc.trabajoNoLaboralConCostos ? ["trabajo"] : ["trabajo", "trabajoNoLaboral"];
  for (const s of subs25) {
    const e = r(min(pct(capacidad[s], cg.exenta25Pb), tope25));
    tope25 -= e;
    capacidad[s] -= e;
    imputado[s] += e;
    porCategoria[s].otrasExentas += e;
    exenta25[s] = e;
  }
  const total25 = exenta25.trabajo + exenta25.trabajoNoLaboral;
  if (total25 > 0) beneficios.push({ concepto: "Renta exenta del 25 %", baseLegal: "Art. 206 num. 10 ET", solicitado: total25, procedente: total25 });

  // 5. Límite global: 40 % de (ingresos brutos − INCR) sin exceder 1.340 UVT.
  // El exceso se recorta primero en rentas de capital y no laborales, como lo presenta el Formulario 210.
  const limiteGlobal = min(r(pct(sum(Object.values(netos)), cg.limiteGlobalPb)), U(cg.limiteGlobalUvt));
  const limitablesAntesDelLimite = sum(Object.values(imputado));
  let exceso = max0(limitablesAntesDelLimite - limiteGlobal);
  for (const s of ["capital", "noLaboral", "trabajoNoLaboral", "trabajo"] as const) {
    const x = min(exceso, imputado[s]);
    imputado[s] -= x;
    capacidad[s] += x;
    exceso -= x;
  }
  const limitablesAplicados = sum(Object.values(imputado));

  // 6. Renta ordinaria y compensaciones por subcédula
  const perdAnt = inp.perdidasFiscalesAnteriores ?? {};
  const sub = {} as Record<Subcedula, ResultadoSubcedula>;
  for (const s of SUBCEDULAS) {
    const ordinariaEjercicio = capacidad[s];
    const disponible = s === "trabajo" ? 0 : r(perdAnt[s] ?? 0);
    const compensaciones = min(disponible, ordinariaEjercicio);
    sub[s] = {
      ingresosBrutos: brutos[s],
      incr: incr[s],
      ingresosNetos: netos[s],
      costos: costos[s],
      rentaLiquida: rentaLiquida[s],
      perdida: perdida[s],
      beneficiosPorCategoria: porCategoria[s],
      exenta25: exenta25[s],
      exentasYDeduccionesLimitadas: imputado[s],
      rentaLiquidaOrdinariaEjercicio: ordinariaEjercicio,
      compensaciones,
      rentaLiquidaOrdinaria: ordinariaEjercicio - compensaciones,
    };
  }
  const sumaOrdinarias = sum(SUBCEDULAS.map((s) => sub[s].rentaLiquidaOrdinaria));

  // 7. Deducciones por fuera del límite (art. 336 num. 3 y num. 5): se restan en el total de la cédula (renglón 92).
  let capacidadFuera = sumaOrdinarias;
  const tomarFuera = (monto: Pesos): Pesos => {
    const x = min(r(monto), capacidadFuera);
    capacidadFuera -= x;
    return x;
  };
  const n72 = Math.min(opc.dependientesArt336, cg.dependiente72Maximo);
  const puede72 = tieneTrabajo || (!cg.dependiente72SoloRentasLaborales && tieneTnl);
  const solicitado72 = puede72 && n72 > 0 ? U(cg.dependiente72Uvt * n72) : 0;
  const deduccionDependientes72 = tomarFuera(solicitado72);
  if (solicitado72 > 0) beneficios.push({ concepto: `Dependientes 72 UVT × ${n72}`, baseLegal: "Art. 336 num. 3 ET", solicitado: solicitado72, procedente: deduccionDependientes72 });
  const solicitadoFactura = min(pct(ded.comprasFacturaElectronica ?? 0, cg.facturaElectronicaPb), U(cg.facturaElectronicaTopeUvt));
  const deduccionFacturaElectronica = tomarFuera(solicitadoFactura);
  if (solicitadoFactura > 0) beneficios.push({ concepto: "1 % compras con factura electrónica", baseLegal: "Art. 336 num. 5 ET", solicitado: r(solicitadoFactura), procedente: deduccionFacturaElectronica });

  const rentaLiquidaCedula = sum(SUBCEDULAS.map((s) => sub[s].rentaLiquida));
  const exentasYDeduccionesCedula = limitablesAplicados + deduccionDependientes72 + deduccionFacturaElectronica;
  const rentaLiquidaOrdinariaCedula = sumaOrdinarias - deduccionDependientes72 - deduccionFacturaElectronica;
  const rentasGravables = r(inp.rentasGravables ?? 0);
  const rentaLiquidaGravable = rentaLiquidaOrdinariaCedula + rentasGravables;

  if (traza) {
    for (const s of SUBCEDULAS) {
      const x = sub[s];
      if (x.ingresosBrutos === 0) continue;
      traza.registrar(`cg.${s}.brutos`, `Ingresos brutos (${s})`, x.ingresosBrutos, "Art. 335 ET");
      traza.registrar(`cg.${s}.incr`, `Ingresos no constitutivos (${s})`, x.incr, "Arts. 36-57-2, 387-1 ET");
      traza.registrar(`cg.${s}.costos`, `Costos y gastos procedentes (${s})`, x.costos, "Arts. 336 num. 4, 771-2, 771-5 ET");
      traza.registrar(`cg.${s}.rentaLiquida`, `Renta líquida (${s})`, x.rentaLiquida, "Art. 336 ET", "brutos − INCR − costos");
      traza.registrar(`cg.${s}.limitadas`, `Rentas exentas y deducciones imputables, limitadas (${s})`, x.exentasYDeduccionesLimitadas, "Art. 336 num. 3 ET");
      traza.registrar(`cg.${s}.ordinaria`, `Renta líquida ordinaria (${s})`, x.rentaLiquidaOrdinaria, "Art. 336 ET");
    }
    traza.registrar("cg.limite", "Límite rentas exentas y deducciones (40 % / 1.340 UVT)", limiteGlobal, "Art. 336 num. 3 ET", "min(40 % × (brutos − INCR), 1.340 UVT)");
    traza.registrar("cg.dependientes72", "Deducción 72 UVT por dependiente", deduccionDependientes72, "Art. 336 num. 3 ET");
    traza.registrar("cg.facturaElectronica", "Deducción 1 % compras factura electrónica", deduccionFacturaElectronica, "Art. 336 num. 5 ET");
    traza.registrar("cg.rentaLiquidaGravable", "Renta líquida gravable cédula general", rentaLiquidaGravable, "Art. 336 ET");
  }

  return {
    sub,
    limiteGlobal,
    limitablesAntesDelLimite,
    limitablesAplicados,
    deduccionDependientes72,
    numeroDependientes72: puede72 ? n72 : 0,
    deduccionFacturaElectronica,
    rentaLiquidaCedula,
    exentasYDeduccionesCedula,
    rentaLiquidaOrdinariaCedula,
    rentasGravables,
    rentaLiquidaGravable,
    beneficios,
  };
}
