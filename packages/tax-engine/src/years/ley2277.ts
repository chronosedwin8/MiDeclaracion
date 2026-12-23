import type { ParametrosAnio } from "../params.js";

/**
 * Régimen de la Ley 2277 de 2022 (años gravables 2023 en adelante, hasta que una nueva ley lo cambie).
 * Los años solo difieren en la UVT y en los datos que fijan decretos anuales.
 *
 * mismoDependienteEnAmbasDeducciones = true: el art. 336 dice "adicionalmente" y las declaraciones reales
 * revisadas (AG 2023-2025) usan los mismos dependientes en el art. 387 y en los 72 UVT (renglones 39 y 139).
 */
export interface OpcionesAnio {
  anioGravable: number;
  uvt: number;
  uvtAnioPresentacion: ParametrosAnio["uvtAnioPresentacion"];
  pendientes?: ParametrosAnio["pendientes"];
}

export function paramsLey2277(o: OpcionesAnio): ParametrosAnio {
  return {
  anioGravable: o.anioGravable,
  uvt: o.uvt,
  uvtAnioPresentacion: o.uvtAnioPresentacion,
  topesDeclarar: {
    patrimonioBrutoUvt: 4_500,
    ingresosBrutosUvt: 1_400,
    consumosTarjetaCreditoUvt: 1_400,
    comprasConsumosUvt: 1_400,
    consignacionesUvt: 1_400,
  },
  // Art. 241 ET
  tablaArt241: [
    { desdeUvt: 0, hastaUvt: 1_090, tarifaPb: 0, impuestoBaseUvt: 0 },
    { desdeUvt: 1_090, hastaUvt: 1_700, tarifaPb: 1_900, impuestoBaseUvt: 0 },
    { desdeUvt: 1_700, hastaUvt: 4_100, tarifaPb: 2_800, impuestoBaseUvt: 116 },
    { desdeUvt: 4_100, hastaUvt: 8_670, tarifaPb: 3_300, impuestoBaseUvt: 788 },
    { desdeUvt: 8_670, hastaUvt: 18_970, tarifaPb: 3_500, impuestoBaseUvt: 2_296 },
    { desdeUvt: 18_970, hastaUvt: 31_000, tarifaPb: 3_700, impuestoBaseUvt: 5_901 },
    { desdeUvt: 31_000, hastaUvt: Infinity, tarifaPb: 3_900, impuestoBaseUvt: 10_352 },
  ],
  cedulaGeneral: {
    limiteGlobalPb: 4_000,
    limiteGlobalUvt: 1_340,
    exenta25Pb: 2_500,
    exenta25TopeUvt: 790,
    interesesViviendaTopeUvt: 1_200,
    dependientes387Pb: 1_000,
    dependientes387TopeMensualUvt: 32,
    prepagadaTopeMensualUvt: 16,
    icetexTopeUvt: 100,
    gmfDeduciblePb: 5_000,
    afcFpvPb: 3_000,
    afcFpvTopeUvt: 3_800,
    voluntariosRaisPb: 2_500,
    voluntariosRaisTopeUvt: 2_500,
    alimentacion387_1TopeMensualUvt: 41,
    alimentacion387_1SalarioMaxUvt: 310,
    dependiente72Uvt: 72,
    dependiente72Maximo: 4,
    mismoDependienteEnAmbasDeducciones: true,
    dependiente72SoloRentasLaborales: true,
    facturaElectronicaPb: 100,
    facturaElectronicaTopeUvt: 240,
    exentasCanSujetasALimite: true,
    cesantiasTabla: [
      { hastaUvt: 350, exentoPb: 10_000 },
      { hastaUvt: 410, exentoPb: 9_000 },
      { hastaUvt: 470, exentoPb: 8_000 },
      { hastaUvt: 530, exentoPb: 6_000 },
      { hastaUvt: 590, exentoPb: 4_000 },
      { hastaUvt: 650, exentoPb: 2_000 },
      { hastaUvt: Infinity, exentoPb: 0 },
    ],
  },
  pensiones: { exentaMensualUvt: 1_000 },
  dividendos: { tarifaArt240Pb: 3_500, descuento254_1Pb: 1_900, descuento254_1DesdeUvt: 1_090 },
  gananciasOcasionales: {
    tarifaGeneralPb: 1_500,
    tarifaLoteriasPb: 2_000,
    viviendaCausanteUvt: 13_000,
    herenciaLegitimariosUvt: 3_250,
    noLegitimariosPb: 2_000,
    noLegitimariosTopeUvt: 1_625,
    segurosVidaUvt: 3_250,
    ventaCasaUvt: 5_000,
  },
  descuentos: { donacionesPb: 2_500, limiteDonacionesSobreImpuestoPb: 2_500 },
  anticipo: { primerAnioPb: 2_500, segundoAnioPb: 5_000, siguientesPb: 7_500 },
  sanciones: {
    minimaUvt: 10,
    extemporaneidadMensualPb: 500,
    extemporaneidadSinImpuestoMensualPb: 50,
    extemporaneidadSinImpuestoTopeUvt: 2_500,
  },
  // Art. 689-3 ET prorrogado por art. 69 Ley 2294 de 2023 hasta el AG 2026 (último año).
  beneficioAuditoria: { vigente: true, incremento6MesesPb: 3_500, incremento12MesesPb: 2_500, impuestoMinimoUvt: 71 },
  pendientes: o.pendientes ?? { trm31Dic: null, reajusteFiscalArt70Pb: null, componenteInflacionarioPb: null },
};
}
