import type { Pesos } from "@mideclaracion/shared";

/** Entrada del motor: todo en pesos enteros. Los campos omitidos valen 0 / vacío. */

export type TipoActivo =
  | "cuenta_bancaria"
  | "inversion" // CDT, fiducia, FIC, FPV, cesantías, AFC
  | "acciones"
  | "inmueble"
  | "vehiculo"
  | "criptoactivo"
  | "cuenta_por_cobrar"
  | "otro";

export interface Activo {
  tipo: TipoActivo;
  descripcion: string;
  /** Valor fiscal ya determinado (saldo certificado, costo fiscal…). */
  valorFiscal?: Pesos;
  /** Solo inmuebles: art. 277 → mayor entre costo fiscal y avalúo catastral. */
  costoFiscal?: Pesos;
  avaluoCatastral?: Pesos;
  /** Porcentaje de propiedad en puntos básicos (10000 = 100 %). */
  participacionPb?: number;
  /** Bienes en el exterior: valor en USD (u otra moneda convertida a USD) × TRM 31-dic. */
  exterior?: { valorUsdCentavos: number };
  documentoIds?: string[];
}

export interface Deuda {
  descripcion: string;
  saldo: Pesos;
  documentoIds?: string[];
}

export type TipoDependiente =
  | "hijo_menor_18"
  | "hijo_18_23_estudiante"
  | "hijo_discapacidad"
  | "conyuge_dependiente"
  | "padre_hermano_dependiente";

export interface Dependiente {
  id: string;
  tipo: TipoDependiente;
  /** El usuario confirma que cumple los requisitos del art. 387 / art. 336 y que no lo reclama otro contribuyente. */
  cumpleRequisitos: boolean;
}

export type TipoGananciaOcasional =
  | "venta_activo_fijo" // poseído ≥ 2 años
  | "liquidacion_sociedad" // ≥ 2 años
  | "herencia_vivienda_causante"
  | "herencia_legitimario" // porción conyugal / herencia / legado a cónyuge o herederos
  | "herencia_no_legitimario"
  | "donacion"
  | "seguro_vida"
  | "loteria_premio" // loterías, rifas, apuestas, premios
  | "otra";

export interface GananciaOcasional {
  tipo: TipoGananciaOcasional;
  descripcion: string;
  ingreso: Pesos;
  costoFiscal?: Pesos;
  /** Venta de la casa o apartamento de habitación (art. 311-1). */
  ventaCasaHabitacion?: { depositadoEnAfcOAbonoHipotecario: boolean };
  /** Exención soportada no modelada (se reporta con su fundamento). */
  otraExencion?: { valor: Pesos; fundamento: string };
}

export interface DeclaracionInput {
  anioGravable: number;
  perfil: {
    residente: boolean;
    obligadoContabilidad?: boolean;
    regimenSimple?: boolean;
    tieneEntidadesControladasExterior?: boolean;
    esSucesionIliquida?: boolean;
    /** Número de declaraciones de renta presentadas antes de esta (0 = primera vez). Determina el % de anticipo. */
    declaracionesPrevias: number;
  };
  patrimonio?: { activos?: Activo[]; deudas?: Deuda[]; patrimonioLiquidoAnterior?: Pesos };
  trabajo?: {
    ingresosBrutos?: Pesos;
    aportesObligatoriosSalud?: Pesos;
    aportesObligatoriosPension?: Pesos; // incluye fondo de solidaridad pensional
    aportesVoluntariosRais?: Pesos;
    pagosAlimentacion387_1?: Pesos;
    salarioMensual?: Pesos;
    otrosIncr?: Pesos;
    cesantias?: { valor: Pesos; salarioMensualPromedio6Meses: Pesos };
    indemnizacionesExentas?: Pesos; // art. 206 num. 1-3
    gastosRepresentacionExentos?: Pesos;
    exentasDecision578?: Pesos;
    otrasRentasExentas?: Pesos;
  };
  trabajoNoLaboral?: {
    ingresosBrutos?: Pesos;
    aportesSeguridadSocial?: Pesos;
    otrosIncr?: Pesos;
    costosGastos?: Pesos; // soportados (art. 771-2, 771-5)
    exentasDecision578?: Pesos;
    otrasRentasExentas?: Pesos;
  };
  capital?: { ingresosBrutos?: Pesos; componenteInflacionario?: Pesos; otrosIncr?: Pesos; costosGastos?: Pesos };
  noLaboral?: { ingresosBrutos?: Pesos; incr?: Pesos; costosGastos?: Pesos };
  aportesAfcFpv?: Pesos;
  deducciones?: {
    interesesVivienda?: Pesos;
    medicinaPrepagada?: Pesos;
    interesesIcetex?: Pesos;
    gmfPagado?: Pesos;
    dependientes?: Dependiente[];
    /** Compras con factura electrónica pagadas por medios electrónicos y no usadas como costo/deducción. */
    comprasFacturaElectronica?: Pesos;
  };
  perdidasFiscalesAnteriores?: { trabajoNoLaboral?: Pesos; capital?: Pesos; noLaboral?: Pesos };
  rentasGravables?: Pesos; // activos omitidos, pasivos inexistentes, comparación patrimonial
  pensiones?: { ingresosNacionales?: Pesos; ingresosExterior?: Pesos; aportesSalud?: Pesos; mesesConPago?: number };
  dividendos?: {
    nacionalesNoGravados?: Pesos; // art. 49 num. 3
    nacionalesGravados?: Pesos; // art. 49 parágrafo 2
    exterior?: Pesos;
    utilidadesHasta2016NoGravados?: Pesos; // régimen de transición → INCR
  };
  gananciasOcasionales?: GananciaOcasional[];
  descuentos?: {
    impuestosPagadosExterior?: Pesos;
    /** Renta gravable de fuente extranjera incluida en la base (para el límite del art. 254). */
    rentaGravableExterior?: Pesos;
    donaciones?: Pesos; // a ESAL calificadas (art. 257)
  };
  retenciones?: Record<string, Pesos>;
  anterior?: { impuestoNetoRenta?: Pesos; anticipoLiquidado?: Pesos; saldoAFavorSinSolicitar?: Pesos };
  presentacion?: { fechaVencimiento: string; fechaPresentacion: string; reduccion640?: "ninguna" | "al50" | "al75" };
  /** TRM a 31-dic si el decreto/certificación aún no está en los parámetros. */
  trm31Dic?: number;
}
