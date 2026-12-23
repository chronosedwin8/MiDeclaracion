/**
 * Estructura de parámetros por año gravable. Los valores viven en src/years/<AG>/params.ts.
 * Todos los topes se expresan en UVT; los porcentajes en puntos básicos (1 % = 100 pb).
 * Cada parámetro dudoso lleva `verificar` en su documentación (docs/normativa).
 */
export interface TramoTabla {
  desdeUvt: number;
  hastaUvt: number; // Infinity para el último tramo
  tarifaPb: number;
  impuestoBaseUvt: number;
}

export interface ParametrosAnio {
  anioGravable: number;
  uvt: number;
  /** UVT del año en que se presenta la declaración (sanciones). Puede ser provisional. */
  uvtAnioPresentacion: { valor: number; provisional: boolean };
  topesDeclarar: {
    patrimonioBrutoUvt: number; // obligado si EXCEDE
    ingresosBrutosUvt: number; // obligado si es IGUAL O SUPERIOR
    consumosTarjetaCreditoUvt: number; // obligado si EXCEDE
    comprasConsumosUvt: number; // obligado si EXCEDE
    consignacionesUvt: number; // obligado si EXCEDE
  };
  tablaArt241: TramoTabla[];
  cedulaGeneral: {
    limiteGlobalPb: number; // 40 %
    limiteGlobalUvt: number; // 1.340
    exenta25Pb: number;
    exenta25TopeUvt: number; // 790
    interesesViviendaTopeUvt: number; // 1.200 anuales
    dependientes387Pb: number; // 10 %
    dependientes387TopeMensualUvt: number; // 32
    prepagadaTopeMensualUvt: number; // 16
    icetexTopeUvt: number; // 100
    gmfDeduciblePb: number; // 50 %
    afcFpvPb: number; // 30 %
    afcFpvTopeUvt: number; // 3.800
    voluntariosRaisPb: number; // 25 %
    voluntariosRaisTopeUvt: number; // 2.500
    alimentacion387_1TopeMensualUvt: number; // 41
    alimentacion387_1SalarioMaxUvt: number; // 310
    dependiente72Uvt: number;
    dependiente72Maximo: number;
    /** verificar: doctrina DIAN sobre usar un mismo dependiente en art. 387 y art. 336 (72 UVT). */
    mismoDependienteEnAmbasDeducciones: boolean;
    /** verificar: si los 72 UVT aplican solo a rentas de trabajo laborales. */
    dependiente72SoloRentasLaborales: boolean;
    facturaElectronicaPb: number; // 1 %
    facturaElectronicaTopeUvt: number; // 240
    /** verificar: si las exentas de la Decisión 578 CAN quedan dentro del límite del 40 %. */
    exentasCanSujetasALimite: boolean;
    /** Tabla de exención de cesantías (art. 206 num. 4) según salario mensual promedio de 6 meses. */
    cesantiasTabla: { hastaUvt: number; exentoPb: number }[];
  };
  pensiones: { exentaMensualUvt: number };
  dividendos: {
    tarifaArt240Pb: number; // 35 %
    descuento254_1Pb: number; // 19 %
    descuento254_1DesdeUvt: number; // 1.090
  };
  gananciasOcasionales: {
    tarifaGeneralPb: number; // 15 %
    tarifaLoteriasPb: number; // 20 %
    viviendaCausanteUvt: number; // 13.000
    herenciaLegitimariosUvt: number; // 3.250 por heredero
    noLegitimariosPb: number; // 20 %
    noLegitimariosTopeUvt: number; // 1.625
    segurosVidaUvt: number; // 3.250
    ventaCasaUvt: number; // 5.000 (art. 311-1)
  };
  descuentos: { donacionesPb: number; limiteDonacionesSobreImpuestoPb: number };
  anticipo: { primerAnioPb: number; segundoAnioPb: number; siguientesPb: number };
  sanciones: { minimaUvt: number; extemporaneidadMensualPb: number; extemporaneidadSinImpuestoMensualPb: number; extemporaneidadSinImpuestoTopeUvt: number };
  beneficioAuditoria: { vigente: boolean; incremento6MesesPb: number; incremento12MesesPb: number; impuestoMinimoUvt: number };
  /** Datos que dependen de decretos/resoluciones aún no expedidos. null = pendiente. */
  pendientes: {
    trm31Dic: number | null;
    reajusteFiscalArt70Pb: number | null;
    componenteInflacionarioPb: number | null;
  };
}
