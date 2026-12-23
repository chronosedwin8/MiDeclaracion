import { z } from "zod";

/** Tipos de documento que el sistema reconoce (plan §2.1). */
export const TipoDocumento = z.enum([
  "EXOGENA",
  "CERTIFICADO_220",
  "DECLARACION_210",
  "CERTIFICADO_HIPOTECARIO",
  "CERTIFICADO_CESANTIAS",
  "CERTIFICADO_PENSION_OBLIGATORIA",
  "CERTIFICADO_BANCARIO",
  "CERTIFICADO_RETENCION",
  "AVALUO_VEHICULO",
  "RUT",
  "RESUMEN_TERCERO",
  "OTRO",
]);
export type TipoDocumento = z.infer<typeof TipoDocumento>;

/** Categorías normalizadas de los hechos extraídos; la conciliación las convierte en la entrada del motor. */
export const CategoriaHecho = z.enum([
  // Rentas de trabajo (certificado 220)
  "ingreso_laboral",
  "incr_salud",
  "incr_pension",
  "incr_voluntario_rais",
  "incr_otros",
  "cesantias",
  "salario_promedio_6m",
  "afc_fpv",
  // Otros ingresos
  "ingreso_trabajo_no_laboral",
  "ingreso_capital",
  "ingreso_no_laboral",
  "ingreso_pension",
  "componente_inflacionario",
  "dividendo_no_gravado",
  "dividendo_gravado",
  "ganancia_ocasional",
  // Deducciones
  "intereses_vivienda",
  "medicina_prepagada",
  "intereses_icetex",
  "gmf",
  "compras_factura_electronica",
  // Retenciones
  "retencion",
  // Patrimonio
  "activo_cuenta",
  "activo_inversion",
  "activo_cesantias",
  "activo_vehiculo",
  "activo_inmueble",
  "activo_cuenta_por_cobrar",
  "activo_otro",
  "deuda",
  // Declaración anterior
  "saldo_favor_anterior",
  "anticipo_anterior",
  "impuesto_neto_anterior",
  "patrimonio_liquido_anterior",
  "patrimonio_bruto_anterior",
  // Dependientes y topes
  "dependiente",
  "tope_ingresos",
  "tope_patrimonio",
  "tope_consumos_tc",
  "tope_consignaciones",
  "tope_compras",
  // Informativos (no entran a la liquidación sin confirmación)
  "avaluo_vehiculo",
  "adquisicion_inmueble",
]);
export type CategoriaHecho = z.infer<typeof CategoriaHecho>;

export const Hecho = z.object({
  categoria: CategoriaHecho,
  /** Pesos enteros (sin redondear a miles). Para "dependiente" vale 1. */
  valor: z.number().int(),
  descripcion: z.string(),
  entidad: z.object({ nit: z.string().optional(), nombre: z.string().optional() }).default({}),
  /** Renglón del formulario, concepto de exógena, etc. */
  referencia: z.string().optional(),
  confianza: z.number().min(0).max(1),
  /** Datos adicionales (p. ej. nombre del dependiente, fecha de adquisición). */
  extra: z.record(z.unknown()).optional(),
});
export type Hecho = z.infer<typeof Hecho>;

export const ExtraccionDocumento = z.object({
  nombreArchivo: z.string(),
  tipo: TipoDocumento,
  confianzaTipo: z.number().min(0).max(1),
  anioGravable: z.number().int().optional(),
  titular: z.object({ identificacion: z.string().optional(), nombre: z.string().optional() }).default({}),
  hechos: z.array(Hecho),
  /** Valores crudos por renglón/campo, útiles para auditoría. */
  datos: z.record(z.unknown()).default({}),
  advertencias: z.array(z.string()).default([]),
  metodo: z.enum(["plantilla", "patrones", "ia", "ninguno"]),
});
export type ExtraccionDocumento = z.infer<typeof ExtraccionDocumento>;
