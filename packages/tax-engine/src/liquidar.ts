import { max0, redondearDian as r, sum, uvtAPesos, type Pesos } from "@mideclaracion/shared";
import { parametros } from "./years/index.js";
import type { ParametrosAnio } from "./params.js";
import type { DeclaracionInput } from "./types.js";
import { Traza, type Alerta, type Bloqueo } from "./trace.js";
import { detectarBloqueos } from "./rules/alcance.js";
import { calcularPatrimonio, type ResultadoPatrimonio } from "./rules/patrimonio.js";
import { cedulaGeneral, type OpcionesCedulaGeneral, type ResultadoCedulaGeneral } from "./rules/cedulaGeneral.js";
import { cedulaPensiones, type ResultadoPensiones } from "./rules/pensiones.js";
import { cedulaDividendos, type ResultadoDividendos } from "./rules/dividendos.js";
import { gananciasOcasionales, type ResultadoGananciasOcasionales } from "./rules/gananciasOcasionales.js";
import { impuestoArt241 } from "./rules/tablaArt241.js";
import { descuentosTributarios, type ResultadoDescuentos } from "./rules/descuentos.js";
import { calcularAnticipo, type ResultadoAnticipo } from "./rules/anticipo.js";
import { mesesDeRetardo, sancionExtemporaneidad } from "./rules/sanciones.js";
import { beneficioAuditoria, type ResultadoBeneficioAuditoria } from "./rules/beneficioAuditoria.js";

export interface Liquidacion {
  impuestoSobreRentaGravable: Pesos; // art. 241 sobre general + pensiones + dividendos
  impuestoDividendosArt240: Pesos;
  totalImpuestoRentas: Pesos;
  descuentos: ResultadoDescuentos;
  impuestoNetoRenta: Pesos;
  impuestoGananciasOcasionales: Pesos;
  totalImpuestoACargo: Pesos;
  anticipoAnterior: Pesos;
  saldoAFavorAnterior: Pesos;
  retenciones: Pesos;
  anticipo: ResultadoAnticipo;
  saldoAPagarPorImpuesto: Pesos;
  sanciones: Pesos;
  totalSaldoAPagar: Pesos;
  totalSaldoAFavor: Pesos;
}

export interface ResultadoDeclaracion {
  anioGravable: number;
  bloqueos: Bloqueo[];
  alertas: Alerta[];
  opcionesElegidas: OpcionesCedulaGeneral;
  alternativasEvaluadas: { opciones: OpcionesCedulaGeneral; totalImpuestoACargo: Pesos; totalSaldoAPagar: Pesos; totalSaldoAFavor: Pesos }[];
  patrimonio: ResultadoPatrimonio;
  cedulaGeneral: ResultadoCedulaGeneral;
  pensiones: ResultadoPensiones;
  dividendos: ResultadoDividendos;
  gananciasOcasionales: ResultadoGananciasOcasionales;
  baseGravableArt241: Pesos;
  liquidacion: Liquidacion;
  beneficioAuditoria: ResultadoBeneficioAuditoria;
  traza: ReturnType<Traza["todas"]>;
}

interface Corrida {
  opciones: OpcionesCedulaGeneral;
  cg: ResultadoCedulaGeneral;
  pen: ResultadoPensiones;
  div: ResultadoDividendos;
  go: ResultadoGananciasOcasionales;
  base: Pesos;
  liq: Liquidacion;
  traza: Traza;
  alertas: Alerta[];
}

function correr(inp: DeclaracionInput, p: ParametrosAnio, opciones: OpcionesCedulaGeneral, patrimonio: ResultadoPatrimonio): Corrida {
  const traza = new Traza();
  const alertas: Alerta[] = [];
  const cg = cedulaGeneral(inp, p, opciones, traza);
  const pen = cedulaPensiones(inp, p, traza);
  const div = cedulaDividendos(inp, p, traza);
  const go = gananciasOcasionales(inp, p, traza);

  const base = cg.rentaLiquidaGravable + pen.rentaLiquidaGravable + div.baseArt241;
  traza.registrar("liq.base241", "Renta líquida gravable sujeta a la tabla del art. 241", base, "Arts. 241, 331 y 242 ET", "cédula general + pensiones + dividendos");
  const impuestoSobreRentaGravable = traza.registrar("liq.impuesto241", "Impuesto sobre la renta líquida gravable", impuestoArt241(base, p), "Art. 241 ET");
  const impuestoDividendosArt240 = div.impuestoArt240;
  const totalImpuestoRentas = impuestoSobreRentaGravable + impuestoDividendosArt240;

  const descuentos = descuentosTributarios(inp, p, impuestoSobreRentaGravable, base, div.descuento254_1Maximo, alertas);
  traza.registrar("liq.descuentos", "Total descuentos tributarios", descuentos.total, "Arts. 254, 254-1, 257, 258 ET");
  const impuestoNetoRenta = traza.registrar("liq.impuestoNeto", "Impuesto neto de renta", max0(totalImpuestoRentas - descuentos.total), "Art. 241 ET", "impuesto − descuentos");
  const impuestoGananciasOcasionales = go.impuesto;
  const totalImpuestoACargo = traza.registrar("liq.impuestoACargo", "Total impuesto a cargo", impuestoNetoRenta + impuestoGananciasOcasionales, undefined, "impuesto neto de renta + impuesto ganancias ocasionales");

  const ant = inp.anterior ?? {};
  const anticipoAnterior = r(ant.anticipoLiquidado ?? 0);
  const saldoAFavorAnterior = r(ant.saldoAFavorSinSolicitar ?? 0);
  const retenciones = traza.registrar("liq.retenciones", "Retenciones año gravable", r(sum(Object.values(inp.retenciones ?? {}))), "Arts. 365-419 ET");
  const anticipo = calcularAnticipo(impuestoNetoRenta, ant.impuestoNetoRenta, retenciones, inp.perfil.declaracionesPrevias, p);
  traza.registrar("liq.anticipo", "Anticipo renta año gravable siguiente", anticipo.anticipo, "Art. 807 ET", "menor entre procedimiento 1 y 2");

  const neto = totalImpuestoACargo + anticipo.anticipo - anticipoAnterior - saldoAFavorAnterior - retenciones;
  const saldoAPagarPorImpuesto = max0(neto);

  let sanciones = 0;
  if (inp.presentacion) {
    const meses = mesesDeRetardo(inp.presentacion.fechaVencimiento, inp.presentacion.fechaPresentacion);
    if (meses > 0) {
      const ingresosBrutos =
        sum(Object.values(cg.sub).map((s) => s.ingresosBrutos)) + pen.ingresosBrutos + div.nacionalesNoGravados + div.nacionalesGravados + div.exterior + go.ingresos;
      sanciones = sancionExtemporaneidad(
        {
          impuestoACargo: totalImpuestoACargo,
          ingresosBrutos,
          patrimonioLiquidoAnterior: inp.patrimonio?.patrimonioLiquidoAnterior ?? 0,
          saldoAFavor: max0(-neto),
          meses,
          reduccion640: inp.presentacion.reduccion640,
        },
        p,
      );
      traza.registrar("liq.sanciones", `Sanción por extemporaneidad (${meses} mes(es))`, sanciones, "Arts. 639, 640, 641 ET");
      if (p.uvtAnioPresentacion.provisional)
        alertas.push({ codigo: "UVT_SANCION_PROVISIONAL", severidad: "advertencia", mensaje: "La sanción usa la UVT del año de presentación, que aún es provisional." });
      alertas.push({ codigo: "INTERESES_MORA", severidad: "advertencia", mensaje: "Al pagar después del vencimiento se causan intereses moratorios (arts. 634-635 ET) que deben liquidarse a la fecha de pago." });
    }
  }
  const totalSaldoAPagar = traza.registrar("liq.totalPagar", "Total saldo a pagar", max0(neto + sanciones));
  const totalSaldoAFavor = traza.registrar("liq.totalFavor", "Total saldo a favor", max0(-(neto + sanciones)));

  return {
    opciones,
    cg,
    pen,
    div,
    go,
    base,
    traza,
    alertas,
    liq: {
      impuestoSobreRentaGravable,
      impuestoDividendosArt240,
      totalImpuestoRentas,
      descuentos,
      impuestoNetoRenta,
      impuestoGananciasOcasionales,
      totalImpuestoACargo,
      anticipoAnterior,
      saldoAFavorAnterior,
      retenciones,
      anticipo,
      saldoAPagarPorImpuesto,
      sanciones,
      totalSaldoAPagar,
      totalSaldoAFavor,
    },
  };
}

/** Genera las combinaciones legales de opciones que el contribuyente puede elegir. */
function alternativas(inp: DeclaracionInput, p: ParametrosAnio): OpcionesCedulaGeneral[] {
  const tnl = inp.trabajoNoLaboral ?? {};
  const costosOpc = (tnl.ingresosBrutos ?? 0) > 0 && (tnl.costosGastos ?? 0) > 0 ? [true, false] : [false];
  const n = (inp.deducciones?.dependientes ?? []).filter((d) => d.cumpleRequisitos).length;
  const max72 = p.cedulaGeneral.dependiente72Maximo;
  const depOpc: [number, number][] = n === 0 ? [[0, 0]] : p.cedulaGeneral.mismoDependienteEnAmbasDeducciones ? [[1, Math.min(n, max72)]] : [[1, Math.min(n - 1, max72)], [0, Math.min(n, max72)]];
  // "otras_primero" va primero: ante empate se prefiere, como lo presenta el Formulario 210 (deducciones generales a capital/no laborales).
  const imputOpc: OpcionesCedulaGeneral["imputacionGenerica"][] = ["otras_primero", "trabajo_primero"];
  const out: OpcionesCedulaGeneral[] = [];
  for (const c of costosOpc) for (const [d387, d336] of depOpc) for (const im of imputOpc)
    out.push({ trabajoNoLaboralConCostos: c, dependientesArt387: d387, dependientesArt336: d336, imputacionGenerica: im });
  return out;
}

/** Punto de entrada: liquida la declaración y elige la alternativa más favorable dentro de la ley. */
export function liquidar(inp: DeclaracionInput, opcionesForzadas?: OpcionesCedulaGeneral): ResultadoDeclaracion {
  const p = parametros(inp.anioGravable);
  const bloqueos = detectarBloqueos(inp);
  const alertasBase: Alerta[] = [];
  const trazaPat = new Traza();
  const patrimonio = calcularPatrimonio(inp, p, trazaPat, alertasBase);

  const candidatas = opcionesForzadas ? [opcionesForzadas] : alternativas(inp, p);
  const corridas = candidatas.map((o) => correr(inp, p, o, patrimonio));
  const mejor = corridas.reduce((a, b) => {
    const ka = a.liq.totalSaldoAPagar - a.liq.totalSaldoAFavor;
    const kb = b.liq.totalSaldoAPagar - b.liq.totalSaldoAFavor;
    if (kb !== ka) return kb < ka ? b : a;
    return b.liq.anticipo.anticipo < a.liq.anticipo.anticipo ? b : a;
  });

  const alertas = [...alertasBase, ...mejor.alertas];
  // Alertas de obligaciones conexas y riesgos
  const uvt = p.uvt;
  if (patrimonio.activosExterior > uvtAPesos(2_000, uvt))
    alertas.push({ codigo: "F160", severidad: "advertencia", mensaje: "Tus activos en el exterior superan 2.000 UVT: debes presentar la declaración anual de activos en el exterior (Formulario 160) con valores al 1 de enero." });
  if (patrimonio.patrimonioLiquido >= uvtAPesos(72_000, uvt))
    alertas.push({ codigo: "F420", severidad: "advertencia", mensaje: "Tu patrimonio líquido podría estar sujeto al impuesto al patrimonio (Formulario 420). Verifica el umbral vigente (Ley 2277 o Ley de Rescate)." });
  const pla = inp.patrimonio?.patrimonioLiquidoAnterior;
  if (pla != null) {
    const incremento = patrimonio.patrimonioLiquido - pla;
    const justificado =
      sum(Object.values(mejor.cg.sub).map((s) => s.ingresosNetos)) + mejor.pen.rentaLiquida + mejor.div.baseArt241 + mejor.div.impuestoArt240 + mejor.div.ingresosNoGravadosTransicion + mejor.go.ingresos - (inp.anterior?.impuestoNetoRenta ?? 0);
    if (incremento > justificado && incremento > 0)
      alertas.push({ codigo: "COMPARACION_PATRIMONIAL", severidad: "riesgo", mensaje: `El incremento patrimonial (${incremento.toLocaleString("es-CO")}) supera las rentas declaradas (${justificado.toLocaleString("es-CO")}). La DIAN podría liquidar renta por comparación patrimonial (arts. 236-239 ET).` });
  }
  if (p.pendientes.componenteInflacionarioPb == null && (inp.capital?.ingresosBrutos ?? 0) > 0 && inp.capital?.componenteInflacionario == null)
    alertas.push({ codigo: "COMPONENTE_INFLACIONARIO", severidad: "info", mensaje: "El decreto del componente inflacionario del AG aún no está cargado: usa el valor del certificado bancario." });

  const beneficio = beneficioAuditoria(mejor.liq.impuestoNetoRenta, inp.anterior?.impuestoNetoRenta, p);

  return {
    anioGravable: p.anioGravable,
    bloqueos,
    alertas,
    opcionesElegidas: mejor.opciones,
    alternativasEvaluadas: corridas.map((c) => ({ opciones: c.opciones, totalImpuestoACargo: c.liq.totalImpuestoACargo, totalSaldoAPagar: c.liq.totalSaldoAPagar, totalSaldoAFavor: c.liq.totalSaldoAFavor })),
    patrimonio,
    cedulaGeneral: mejor.cg,
    pensiones: mejor.pen,
    dividendos: mejor.div,
    gananciasOcasionales: mejor.go,
    baseGravableArt241: mejor.base,
    liquidacion: mejor.liq,
    beneficioAuditoria: beneficio,
    traza: [...trazaPat.todas(), ...mejor.traza.todas()],
  };
}
