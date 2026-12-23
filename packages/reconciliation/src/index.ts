import type { CategoriaHecho, ExtraccionDocumento, Hecho } from "@mideclaracion/doc-schemas";
import type { Activo, DeclaracionInput, Deuda, Dependiente } from "@mideclaracion/tax-engine";
import { redondearDian } from "@mideclaracion/shared";

/**
 * Conciliación de tres fuentes: documentos soporte, información exógena y respuestas del usuario.
 * Produce la entrada del motor con la procedencia de cada valor, las diferencias frente a la exógena
 * (que la DIAN cruza) y las preguntas que ningún documento responde.
 */

export type Cedula = "trabajo" | "trabajo_no_laboral" | "capital" | "no_laboral" | "ignorar";

export interface Respuestas {
  perfil?: Partial<DeclaracionInput["perfil"]>;
  /** Cédula de ingresos ambiguos, por clave `categoria:nit` (p. ej. "ingreso_no_laboral:900499068"). */
  clasificacionIngresos?: Record<string, Cedula>;
  /** Dependientes confirmados por el usuario (sustituyen a los reportados en certificados). */
  dependientes?: Dependiente[];
  /** Bienes declarados por el usuario: vehículos a costo fiscal, inmuebles, saldos a favor por cobrar… */
  activos?: Activo[];
  deudas?: Deuda[];
  /** Claves `categoria:nit` que no se deben usar (p. ej. un producto que no es del contribuyente). */
  excluir?: string[];
  /** Valores que el usuario conoce y no están en documentos (sustituyen la suma de la categoría). */
  valores?: Partial<Record<CategoriaHecho, number>>;
  /** El saldo a favor del año anterior ya se solicitó en devolución o compensación. */
  saldoFavorSolicitado?: boolean;
  presentacion?: DeclaracionInput["presentacion"];
  /** Redondear cada fuente al múltiplo de 1.000 antes de sumar, como en el formulario oficial. Por defecto true. */
  redondearPorFuente?: boolean;
}

export type Origen = "documento" | "exogena" | "respuesta";

export interface Fuente {
  clave: string;
  categoria: CategoriaHecho;
  valor: number;
  origen: Origen;
  documento: string;
  descripcion: string;
  entidad: { nit?: string; nombre?: string };
  extra?: Record<string, unknown>;
}

export interface AlertaConciliacion {
  codigo: string;
  severidad: "info" | "advertencia" | "error";
  mensaje: string;
}

export interface Pregunta {
  id: string;
  texto: string;
  tipo: "clasificacion" | "valor" | "confirmacion" | "documento";
  clave?: string;
  opciones?: string[];
  valorSugerido?: unknown;
}

export interface ResultadoConciliacion {
  entrada: DeclaracionInput;
  /** Fuentes usadas en la entrada. */
  usadas: Fuente[];
  /** Fuentes descartadas (duplicadas, sustituidas por un documento, de otro año…) con su motivo. */
  descartadas: (Fuente & { motivo: string })[];
  alertas: AlertaConciliacion[];
  preguntas: Pregunta[];
}

/** Categorías cuyo valor no depende del NIT del informante (vienen de la DIAN o de la declaración anterior). */
const SIN_NIT = new Set<CategoriaHecho>(["saldo_favor_anterior", "anticipo_anterior", "impuesto_neto_anterior", "patrimonio_liquido_anterior", "patrimonio_bruto_anterior", "compras_factura_electronica", "tope_ingresos", "tope_patrimonio", "tope_consumos_tc", "tope_consignaciones", "tope_compras"]);
const INFORMATIVAS = new Set<CategoriaHecho>(["tope_ingresos", "tope_patrimonio", "tope_consumos_tc", "tope_consignaciones", "tope_compras", "patrimonio_bruto_anterior", "avaluo_vehiculo", "adquisicion_inmueble", "salario_promedio_6m", "dependiente"]);
const INGRESOS_AMBIGUOS = new Set<CategoriaHecho>(["ingreso_no_laboral", "ingreso_trabajo_no_laboral"]);
const DIAN = "800197268";

const claveDe = (categoria: CategoriaHecho, nit?: string) => `${categoria}:${SIN_NIT.has(categoria) ? "" : (nit ?? "")}`;
const fmt = (n: number) => n.toLocaleString("es-CO");

function firma(ex: ExtraccionDocumento): string {
  return `${ex.tipo}|${ex.anioGravable}|${ex.hechos.map((h) => `${h.categoria}=${h.valor}@${h.entidad.nit ?? ""}`).sort().join(",")}`;
}

export function construirEntrada(anioGravable: number, extracciones: ExtraccionDocumento[], respuestas: Respuestas = {}): ResultadoConciliacion {
  const alertas: AlertaConciliacion[] = [];
  const preguntas: Pregunta[] = [];
  const descartadas: ResultadoConciliacion["descartadas"] = [];
  const candidatas: Fuente[] = [];
  const redondear = respuestas.redondearPorFuente !== false;
  const excluir = new Set(respuestas.excluir ?? []);
  const vistos = new Set<string>();
  const aniosDeclarados = new Set<number>();
  let usada210Anterior = false;

  const aFuente = (ex: ExtraccionDocumento, h: Hecho, origen: Origen): Fuente => ({
    clave: claveDe(h.categoria, h.entidad.nit),
    categoria: h.categoria,
    valor: h.valor,
    origen,
    documento: ex.nombreArchivo,
    descripcion: h.descripcion,
    entidad: h.entidad,
    extra: h.extra,
  });

  // 1. Filtrado de documentos
  for (const ex of extracciones) {
    for (const a of ex.advertencias) {
      const sinClasificar = a.match(/^Fila de exógena sin clasificar: "(.+)" de (.+) por (-?\d+)\.$/);
      if (sinClasificar && (!ex.anioGravable || ex.anioGravable === anioGravable))
        preguntas.push({ id: `exo:${sinClasificar[1]}:${sinClasificar[2]}`, tipo: "clasificacion", texto: `La exógena reporta "${sinClasificar[1]}" de ${sinClasificar[2]} por ${fmt(Number(sinClasificar[3]))}. ¿Qué es y debe incluirse en la declaración?` });
      if (a.startsWith("PDF_PROTEGIDO")) preguntas.push({ id: `pwd:${ex.nombreArchivo}`, tipo: "documento", texto: `El archivo "${ex.nombreArchivo}" tiene contraseña. Ingrésala o súbelo sin protección.` });
      else if (/escaneado/i.test(a)) preguntas.push({ id: `scan:${ex.nombreArchivo}`, tipo: "documento", texto: `"${ex.nombreArchivo}" es una imagen sin texto. Sube el PDF original o ingresa sus valores.` });
    }
    if (ex.tipo === "DECLARACION_210") {
      if (ex.anioGravable && ex.anioGravable < anioGravable) aniosDeclarados.add(ex.anioGravable);
      if (ex.anioGravable !== anioGravable - 1) continue; // solo la del año anterior aporta datos
      if (usada210Anterior) {
        // Una sola declaración del año anterior aporta datos: la primera (los documentos del caso van antes que el histórico).
        alertas.push({ codigo: "DUPLICADO", severidad: "info", mensaje: `"${ex.nombreArchivo}": ya se usa otra declaración del año ${ex.anioGravable}.` });
        continue;
      }
      usada210Anterior = true;
    } else if (ex.hechos.length === 0) continue;
    else if (ex.anioGravable && ex.anioGravable !== anioGravable) {
      alertas.push({ codigo: "OTRO_ANIO", severidad: "advertencia", mensaje: `"${ex.nombreArchivo}" corresponde al año ${ex.anioGravable}, no al ${anioGravable}; no se usa.` });
      continue;
    }
    const f = firma(ex);
    if (vistos.has(f)) {
      alertas.push({ codigo: "DUPLICADO", severidad: "info", mensaje: `"${ex.nombreArchivo}" repite la información de otro documento; se usa una sola vez.` });
      continue;
    }
    vistos.add(f);
    const origen: Origen = ex.tipo === "EXOGENA" ? "exogena" : "documento";
    for (const h of ex.hechos) candidatas.push(aFuente(ex, h, origen));
  }

  // 2a. El certificado de Bancolombia ya incluye el saldo de Nequi: no se suma dos veces.
  if (candidatas.some((c) => c.extra?.incluyeNequi))
    for (const c of [...candidatas])
      if (c.extra?.producto === "nequi" && c.categoria === "activo_cuenta") {
        descartadas.push({ ...c, motivo: "Saldo incluido en el certificado de Bancolombia." });
        candidatas.splice(candidatas.indexOf(c), 1);
      }

  // 2. Ajustes propios de la exógena
  const cesantiasEmpleador = candidatas.some((c) => c.categoria === "cesantias" && c.extra?.origen !== "fondo");
  for (const c of [...candidatas]) {
    if (c.origen !== "exogena") continue;
    if (c.categoria === "cesantias" && c.extra?.origen === "fondo" && cesantiasEmpleador) {
      descartadas.push({ ...c, motivo: "Reporte del fondo de cesantías: se usa el del empleador para no duplicar." });
      candidatas.splice(candidatas.indexOf(c), 1);
    } else if (c.categoria === "cesantias") {
      // En la exógena los pagos laborales no incluyen las cesantías; en el 220 (renglón 52) sí.
      candidatas.push({ ...c, categoria: "ingreso_laboral", clave: claveDe("ingreso_laboral", c.entidad.nit), descripcion: `${c.descripcion} (parte del ingreso laboral)` });
    }
  }

  // 3. Documento > exógena por clave
  const porClave = new Map<string, Fuente[]>();
  for (const c of candidatas) {
    if (excluir.has(c.clave)) {
      descartadas.push({ ...c, motivo: "Excluido por el usuario." });
      continue;
    }
    porClave.set(c.clave, [...(porClave.get(c.clave) ?? []), c]);
  }
  const usadas: Fuente[] = [];
  for (const [clave, fs] of porClave) {
    const docs = fs.filter((f) => f.origen === "documento");
    const exo = fs.filter((f) => f.origen === "exogena");
    if (docs.length && exo.length) {
      const sd = docs.reduce((a, f) => a + f.valor, 0);
      const se = exo.reduce((a, f) => a + f.valor, 0);
      if (Math.abs(sd - se) <= 1000) {
        // El documento confirma la exógena: se usa el valor exacto reportado a la DIAN (los certificados suelen venir redondeados).
        docs.forEach((f) => descartadas.push({ ...f, motivo: "Soporte que confirma la exógena." }));
        usadas.push(...exo);
        continue;
      }
      if (!INFORMATIVAS.has(docs[0]!.categoria))
        alertas.push({ codigo: "DIFERENCIA_EXOGENA", severidad: "advertencia", mensaje: `${docs[0]!.categoria} de ${docs[0]!.entidad.nombre ?? clave}: documentos ${fmt(sd)} vs. exógena ${fmt(se)}. Se usa el documento; conserva el soporte.` });
      exo.forEach((f) => descartadas.push({ ...f, motivo: "Sustituido por el documento soporte." }));
      usadas.push(...docs);
    } else usadas.push(...(docs.length ? docs : exo));
  }

  // 4. Agregación por categoría (redondeo por fuente)
  const total = (cat: CategoriaHecho, filtro: (f: Fuente) => boolean = () => true): number => {
    if (respuestas.valores?.[cat] !== undefined) return respuestas.valores[cat]!;
    const grupos = new Map<string, number>();
    for (const f of usadas) if (f.categoria === cat && filtro(f)) grupos.set(f.clave, (grupos.get(f.clave) ?? 0) + f.valor);
    let s = 0;
    for (const v of grupos.values()) s += redondear ? redondearDian(v) : v;
    return s;
  };
  const hay = (cat: CategoriaHecho) => usadas.some((f) => f.categoria === cat);
  /** Varias categorías que van al mismo renglón: se suman por entidad y se redondea cada entidad. */
  const totalRenglon = (cats: CategoriaHecho[]): number => {
    if (cats.some((c) => respuestas.valores?.[c] !== undefined)) return cats.reduce((a, c) => a + total(c), 0);
    const grupos = new Map<string, number>();
    for (const f of usadas) if (cats.includes(f.categoria)) grupos.set(f.entidad.nit ?? f.clave, (grupos.get(f.entidad.nit ?? f.clave) ?? 0) + f.valor);
    let s = 0;
    for (const v of grupos.values()) s += redondear ? redondearDian(v) : v;
    return s;
  };

  // Ingresos ambiguos → cédula según respuesta
  const cedulaDe = (f: Fuente): Cedula => respuestas.clasificacionIngresos?.[f.clave] ?? (f.categoria === "ingreso_trabajo_no_laboral" ? "trabajo_no_laboral" : "no_laboral");
  for (const f of usadas) {
    if (INGRESOS_AMBIGUOS.has(f.categoria) && f.origen === "exogena" && !respuestas.clasificacionIngresos?.[f.clave] && !preguntas.some((p) => p.clave === f.clave))
      preguntas.push({
        id: `clasif:${f.clave}`,
        clave: f.clave,
        tipo: "clasificacion",
        texto: `La exógena reporta un ingreso de ${fmt(f.valor)} pagado por ${f.entidad.nombre ?? f.entidad.nit} ("${f.descripcion.split(" — ")[0]}"). ¿De qué tipo es?`,
        opciones: ["trabajo", "trabajo_no_laboral", "capital", "no_laboral", "ignorar"],
        valorSugerido: cedulaDe(f),
      });
  }
  const ambiguos = (ced: Cedula) => total("ingreso_no_laboral", (f) => cedulaDe(f) === ced) + total("ingreso_trabajo_no_laboral", (f) => cedulaDe(f) === ced);
  const sinValoresAmbiguos = respuestas.valores?.ingreso_no_laboral === undefined && respuestas.valores?.ingreso_trabajo_no_laboral === undefined;

  const ingresoLaboral = total("ingreso_laboral") + (sinValoresAmbiguos ? ambiguos("trabajo") : 0);
  const cesantias = total("cesantias");
  const promedio = Math.max(0, ...usadas.filter((f) => f.categoria === "salario_promedio_6m").map((f) => f.valor), respuestas.valores?.salario_promedio_6m ?? 0);
  if (cesantias > 0 && promedio === 0) preguntas.push({ id: "salario_promedio", tipo: "valor", texto: "¿Cuál fue tu salario mensual promedio de los últimos seis meses? Se necesita para la exención de cesantías (art. 206 num. 4)." });

  // 5. Patrimonio
  const activos: Activo[] = [];
  const tipoActivo: Partial<Record<CategoriaHecho, Activo["tipo"]>> = { activo_cuenta: "cuenta_bancaria", activo_inversion: "inversion", activo_cesantias: "inversion", activo_vehiculo: "vehiculo", activo_inmueble: "inmueble", activo_cuenta_por_cobrar: "cuenta_por_cobrar", activo_otro: "otro" };
  const deudas: Deuda[] = [];
  const porEntidad = new Map<string, { cat: CategoriaHecho; valor: number; nombre: string; docs: Set<string> }>();
  for (const f of usadas) {
    if (!(f.categoria in tipoActivo) && f.categoria !== "deuda") continue;
    const e = porEntidad.get(f.clave) ?? { cat: f.categoria, valor: 0, nombre: f.entidad.nombre ?? f.entidad.nit ?? "", docs: new Set<string>() };
    e.valor += f.valor;
    e.docs.add(f.documento);
    porEntidad.set(f.clave, e);
  }
  for (const e of porEntidad.values()) {
    const valor = redondear ? redondearDian(e.valor) : e.valor;
    if (e.cat === "deuda") deudas.push({ descripcion: e.nombre, saldo: valor, documentoIds: [...e.docs] });
    else activos.push({ tipo: tipoActivo[e.cat]!, descripcion: e.nombre, valorFiscal: valor, documentoIds: [...e.docs] });
  }
  activos.push(...(respuestas.activos ?? []));
  deudas.push(...(respuestas.deudas ?? []));

  const tieneVehiculo = (respuestas.activos ?? []).some((a) => a.tipo === "vehiculo");
  for (const f of usadas.filter((u) => u.categoria === "avaluo_vehiculo"))
    if (!tieneVehiculo && !preguntas.some((p) => p.id === "vehiculo"))
      preguntas.push({ id: "vehiculo", tipo: "valor", texto: `Hay un vehículo con avalúo de ${fmt(f.valor)}. Su valor patrimonial es el costo fiscal (precio de compra más reajustes, art. 267 y 70 ET), no el avalúo. ¿Cuál es su costo fiscal?`, valorSugerido: f.valor });
  const tieneInmueble = (respuestas.activos ?? []).some((a) => a.tipo === "inmueble");
  for (const f of usadas.filter((u) => u.categoria === "adquisicion_inmueble"))
    if (!tieneInmueble)
      preguntas.push({ id: `inmueble:${f.clave}`, tipo: "valor", texto: `La notaría reporta una adquisición por ${fmt(f.valor)}. Indica el costo fiscal, el avalúo catastral y tu porcentaje de propiedad del inmueble.`, valorSugerido: f.valor });

  // 6. Dependientes
  let dependientes: Dependiente[] = respuestas.dependientes ?? [];
  const reportados = usadas.filter((f) => f.categoria === "dependiente");
  if (!respuestas.dependientes && reportados.length) {
    dependientes = reportados.map((f, i) => ({ id: String(f.extra?.nombre ?? `dep${i}`), tipo: "hijo_menor_18", cumpleRequisitos: false }));
    preguntas.push({ id: "dependientes", tipo: "confirmacion", texto: `Tu empleador reporta ${reportados.length} dependiente(s) (${reportados.map((f) => f.extra?.nombre).filter(Boolean).join(", ")}). Confirma el tipo de cada uno, que cumple los requisitos del art. 387 ET y si tienes otros dependientes.` });
  }

  // 7. Año anterior y perfil
  const saldoFavorAnterior = total("saldo_favor_anterior");
  if (saldoFavorAnterior > 0 && respuestas.saldoFavorSolicitado === undefined)
    preguntas.push({ id: "saldo_favor", tipo: "confirmacion", texto: `Tu declaración anterior tuvo saldo a favor de ${fmt(saldoFavorAnterior)}. ¿Lo solicitaste en devolución o compensación? Si no, se imputa en esta declaración.` });
  if (!hay("impuesto_neto_anterior") && respuestas.valores?.impuesto_neto_anterior === undefined)
    preguntas.push({ id: "declaracion_anterior", tipo: "documento", texto: "Sube la declaración de renta del año anterior (anticipo, saldo a favor e impuesto neto)." });
  const declaracionesPreviasDetectadas = aniosDeclarados.size;
  if (respuestas.perfil?.declaracionesPrevias === undefined && declaracionesPreviasDetectadas > 0)
    alertas.push({ codigo: "DECLARACIONES_PREVIAS", severidad: "info", mensaje: `Se toman ${declaracionesPreviasDetectadas} declaraciones previas (años ${[...aniosDeclarados].sort().join(", ")}) para el porcentaje del anticipo. Corrígelo si presentaste otras.` });
  if (respuestas.perfil?.declaracionesPrevias === undefined && declaracionesPreviasDetectadas === 0)
    preguntas.push({ id: "declaraciones_previas", tipo: "valor", texto: "¿Cuántas declaraciones de renta has presentado antes de esta? Define el porcentaje del anticipo (art. 807 ET).", valorSugerido: declaracionesPreviasDetectadas });

  // 8. Retenciones
  const retenciones: Record<string, number> = {};
  const porRet = new Map<string, number>();
  for (const f of usadas) if (f.categoria === "retencion") porRet.set(f.entidad.nombre ?? f.clave, (porRet.get(f.entidad.nombre ?? f.clave) ?? 0) + f.valor);
  for (const [k, v] of porRet) retenciones[k] = redondear ? redondearDian(v) : v;
  if (respuestas.valores?.retencion !== undefined) {
    for (const k of Object.keys(retenciones)) delete retenciones[k];
    retenciones.total = respuestas.valores.retencion;
  }

  // 9. Alertas de completitud frente a la exógena
  for (const f of usadas)
    if (f.origen === "exogena" && ["ingreso_laboral", "ingreso_pension", "retencion", "intereses_vivienda", "ingreso_capital"].includes(f.categoria) && f.entidad.nit !== DIAN && !usadas.some((u) => u.origen === "documento" && u.entidad.nit === f.entidad.nit))
      alertas.push({ codigo: "SIN_SOPORTE", severidad: "info", mensaje: `Se usa la exógena para ${f.categoria} de ${f.entidad.nombre} (${fmt(f.valor)}). Conserva el certificado del informante como soporte.` });

  const entrada: DeclaracionInput = {
    anioGravable,
    perfil: { residente: true, declaracionesPrevias: declaracionesPreviasDetectadas, ...respuestas.perfil },
    patrimonio: { activos, deudas, patrimonioLiquidoAnterior: total("patrimonio_liquido_anterior") || undefined },
    trabajo: {
      ingresosBrutos: ingresoLaboral,
      // Salud y pensión van al mismo renglón (33): se redondea la suma por entidad.
      aportesObligatoriosSalud: totalRenglon(["incr_salud", "incr_pension"]) - total("incr_pension"),
      aportesObligatoriosPension: total("incr_pension"),
      aportesVoluntariosRais: total("incr_voluntario_rais"),
      otrosIncr: total("incr_otros"),
      cesantias: cesantias > 0 ? { valor: cesantias, salarioMensualPromedio6Meses: promedio } : undefined,
    },
    trabajoNoLaboral: { ingresosBrutos: sinValoresAmbiguos ? ambiguos("trabajo_no_laboral") : total("ingreso_trabajo_no_laboral") },
    capital: { ingresosBrutos: total("ingreso_capital") + (sinValoresAmbiguos ? ambiguos("capital") : 0), componenteInflacionario: total("componente_inflacionario") },
    noLaboral: { ingresosBrutos: sinValoresAmbiguos ? ambiguos("no_laboral") : total("ingreso_no_laboral") },
    aportesAfcFpv: total("afc_fpv"),
    deducciones: {
      interesesVivienda: total("intereses_vivienda"),
      medicinaPrepagada: total("medicina_prepagada"),
      interesesIcetex: total("intereses_icetex"),
      gmfPagado: total("gmf"),
      comprasFacturaElectronica: total("compras_factura_electronica"),
      dependientes,
    },
    pensiones: { ingresosNacionales: total("ingreso_pension") },
    dividendos: { nacionalesNoGravados: total("dividendo_no_gravado"), nacionalesGravados: total("dividendo_gravado") },
    retenciones,
    anterior: {
      impuestoNetoRenta: total("impuesto_neto_anterior"),
      anticipoLiquidado: total("anticipo_anterior"),
      saldoAFavorSinSolicitar: respuestas.saldoFavorSolicitado ? 0 : saldoFavorAnterior,
    },
    presentacion: respuestas.presentacion,
  };
  if (total("ganancia_ocasional") > 0) preguntas.push({ id: "ganancia_ocasional", tipo: "clasificacion", texto: "Hay ingresos por loterías, rifas o premios. Confirma el tipo de ganancia ocasional y la retención practicada." });
  return { entrada, usadas, descartadas, alertas, preguntas };
}
