import { createHash, randomUUID } from "node:crypto";
import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { db } from "@mideclaracion/db";
import { extraccionDesdeHistorico, extraerDocumento, type ResumenDeclaracion, type ValoresDeclaracion } from "@mideclaracion/doc-extraction";
import type { ExtraccionDocumento } from "@mideclaracion/doc-schemas";
import type { ResultadoDeclaracion } from "@mideclaracion/tax-engine";
import { Almacenamiento } from "./almacenamiento.js";
import { Auditoria } from "./auditoria.js";

/** Valores que se guardan de cada declaración (los que usa el año siguiente y los totales). */
export const CAMPOS_VALORES = [
  "patrimonioBruto", "deudas", "patrimonioLiquido", "impuestoNetoRenta", "impuestoGananciasOcasionales", "totalImpuestoACargo",
  "anticipoAnterior", "saldoFavorAnterior", "retenciones", "anticipoSiguiente", "saldoPagarImpuesto", "sanciones", "totalSaldoPagar", "totalSaldoFavor",
] as const;
export type Valores = Record<(typeof CAMPOS_VALORES)[number], number>;

const ANIO_MIN = 2015;

function soloValores(r: Partial<Valores>): Valores {
  return Object.fromEntries(CAMPOS_VALORES.map((c) => [c, Math.round(Number(r[c] ?? 0)) || 0])) as Valores;
}

export interface ResultadoCarga {
  archivo: string;
  estado: "guardada" | "reemplazada" | "repetida" | "sin_anio" | "no_es_210" | "protegido" | "conflicto";
  mensaje: string;
  id?: string;
  anioGravable?: number;
  /** Diferencias con el borrador calculado del mismo año, si existe. */
  diferencias?: { campo: string; calculado: number; presentado: number }[];
}

type Archivo = { originalname: string; mimetype: string; buffer: Buffer; size: number };

@Injectable()
export class HistoricoService {
  constructor(
    @Inject(Almacenamiento) private readonly almacen: Almacenamiento,
    @Inject(Auditoria) private readonly auditoria: Auditoria,
  ) {}

  private async propia(usuarioId: string, id: string) {
    const d = await db().declaracionHistorica.findUnique({ where: { id } });
    if (!d) throw new NotFoundException("Declaración no encontrada.");
    if (d.usuarioId !== usuarioId) throw new ForbiddenException();
    return d;
  }

  async listar(usuarioId: string) {
    const filas = await db().declaracionHistorica.findMany({ where: { usuarioId }, orderBy: [{ anioGravable: "desc" }, { origen: "asc" }] });
    return filas.map(({ rutaAlmacenamiento, renglones: _r, sha256: _s, ...d }) => ({ ...d, tieneArchivo: !!rutaAlmacenamiento }));
  }

  /** Carga uno o varios 210 presentados (PDF o ZIP). El año se detecta; `anioGravable` lo fuerza (solo con un 210 en el archivo). */
  async subir(usuarioId: string, archivo: Archivo, opc: { anioGravable?: number; password?: string } = {}): Promise<ResultadoCarga[]> {
    if (!/\.(pdf|zip)$/i.test(archivo.originalname)) throw new BadRequestException("Sube el PDF del formulario 210 (o un ZIP con varios).");
    const extracciones = await extraerDocumento(new Uint8Array(archivo.buffer), archivo.originalname, { password: opc.password });
    const declaraciones = extracciones.filter((e) => e.tipo === "DECLARACION_210" && (e.datos as { resumen?: ResumenDeclaracion }).resumen);
    const resultados: ResultadoCarga[] = [];
    for (const e of extracciones) {
      if (e.advertencias.some((a) => a.startsWith("PDF_PROTEGIDO")))
        resultados.push({ archivo: e.nombreArchivo, estado: "protegido", mensaje: "El PDF tiene contraseña: ingrésala y vuelve a subirlo." });
      else if (!declaraciones.includes(e) && /\.pdf$/i.test(e.nombreArchivo))
        resultados.push({ archivo: e.nombreArchivo, estado: "no_es_210", mensaje: "No es un formulario 210 de la DIAN (los resúmenes de otras plataformas no sirven)." });
    }
    if (opc.anioGravable !== undefined && declaraciones.length > 1) throw new BadRequestException("Para indicar el año sube un solo formulario.");
    if (!declaraciones.length) return resultados;

    const sha256 = createHash("sha256").update(archivo.buffer).digest("hex");
    let clave: string | undefined;
    for (const e of declaraciones) {
      const r = (e.datos as { resumen: ResumenDeclaracion }).resumen;
      const anio = opc.anioGravable ?? r.anioGravable;
      if (!anio || anio < ANIO_MIN || anio > new Date().getFullYear()) {
        resultados.push({ archivo: e.nombreArchivo, estado: "sin_anio", mensaje: "No se pudo detectar el año gravable: vuelve a subirlo indicando el año." });
        continue;
      }
      const existente = await db().declaracionHistorica.findUnique({ where: { usuarioId_anioGravable_origen: { usuarioId, anioGravable: anio, origen: "PRESENTADA" } } });
      if (existente && r.numeroFormulario && existente.numeroFormulario === r.numeroFormulario) {
        resultados.push({ archivo: e.nombreArchivo, estado: "repetida", mensaje: `Ya está en el histórico (AG ${anio}).`, id: existente.id, anioGravable: anio });
        continue;
      }
      if (!clave) {
        clave = randomUUID();
        await this.almacen.guardar(clave, archivo.buffer);
      }
      const datos = {
        numeroFormulario: r.numeroFormulario ?? null,
        formato: r.formato,
        fechaPresentacion: r.fechaPresentacion ?? null,
        valores: soloValores(r),
        renglones: r.renglones ? (r.renglones as object) : undefined,
        anioConfirmado: opc.anioGravable !== undefined || r.anioFuente !== "fechaPresentacion",
        nombreArchivo: e.nombreArchivo.slice(0, 255),
        mimeType: archivo.mimetype,
        sha256,
        rutaAlmacenamiento: clave,
      };
      const guardada = existente
        ? await db().declaracionHistorica.update({ where: { id: existente.id }, data: datos })
        : await db().declaracionHistorica.create({ data: { usuarioId, anioGravable: anio, origen: "PRESENTADA", ...datos } });
      if (existente?.rutaAlmacenamiento) await this.borrarArchivoSiHuerfano(existente.rutaAlmacenamiento);
      await this.auditoria.registrar(usuarioId, existente ? "reemplazar" : "subir", "declaracion_historica", guardada.id, { anioGravable: anio, numeroFormulario: r.numeroFormulario });
      resultados.push({
        archivo: e.nombreArchivo,
        estado: existente ? "reemplazada" : "guardada",
        mensaje: existente
          ? `Reemplaza la declaración del AG ${anio} que había (formulario ${existente.numeroFormulario ?? "sin número"}), p. ej. por una corrección.`
          : datos.anioConfirmado ? `Guardada como declaración del AG ${anio}.` : `Guardada como AG ${anio} según la fecha de presentación (${r.fechaPresentacion}); confirma el año.`,
        id: guardada.id,
        anioGravable: anio,
        diferencias: await this.diferenciasConCalculada(usuarioId, anio, datos.valores),
      });
    }
    return resultados;
  }

  private async diferenciasConCalculada(usuarioId: string, anio: number, presentado: Valores) {
    const calc = await db().declaracionHistorica.findUnique({ where: { usuarioId_anioGravable_origen: { usuarioId, anioGravable: anio, origen: "CALCULADA" } } });
    if (!calc) return undefined;
    const v = calc.valores as unknown as Valores;
    return CAMPOS_VALORES.filter((c) => (v[c] ?? 0) !== presentado[c]).map((c) => ({ campo: c, calculado: v[c] ?? 0, presentado: presentado[c] }));
  }

  /** Declaración sin PDF: el usuario digita los valores del formulario presentado. */
  async crearManual(usuarioId: string, anioGravable: number, valores: Partial<Valores>, numeroFormulario?: string) {
    if (anioGravable < ANIO_MIN || anioGravable > new Date().getFullYear()) throw new BadRequestException("Año gravable inválido.");
    const existente = await db().declaracionHistorica.findUnique({ where: { usuarioId_anioGravable_origen: { usuarioId, anioGravable, origen: "PRESENTADA" } } });
    if (existente) throw new ConflictException(`Ya tienes la declaración presentada del AG ${anioGravable}; edítala.`);
    const d = await db().declaracionHistorica.create({
      data: { usuarioId, anioGravable, origen: "PRESENTADA", valores: soloValores(valores), numeroFormulario: numeroFormulario ?? null, formato: "manual" },
    });
    await this.auditoria.registrar(usuarioId, "crear", "declaracion_historica", d.id, { anioGravable, manual: true });
    return d;
  }

  async actualizar(usuarioId: string, id: string, cambios: { anioGravable?: number; valores?: Partial<Valores> }) {
    const d = await this.propia(usuarioId, id);
    if (cambios.anioGravable !== undefined && cambios.anioGravable !== d.anioGravable) {
      if (cambios.anioGravable < ANIO_MIN || cambios.anioGravable > new Date().getFullYear()) throw new BadRequestException("Año gravable inválido.");
      const choque = await db().declaracionHistorica.findUnique({ where: { usuarioId_anioGravable_origen: { usuarioId, anioGravable: cambios.anioGravable, origen: d.origen } } });
      if (choque) throw new ConflictException(`Ya hay una declaración del AG ${cambios.anioGravable}. Elimínala primero.`);
    }
    const act = await db().declaracionHistorica.update({
      where: { id },
      data: {
        anioGravable: cambios.anioGravable ?? d.anioGravable,
        anioConfirmado: true,
        ...(cambios.valores ? { valores: soloValores({ ...(d.valores as unknown as Valores), ...cambios.valores }) } : {}),
      },
    });
    await this.auditoria.registrar(usuarioId, "actualizar", "declaracion_historica", id, cambios);
    const { rutaAlmacenamiento, renglones: _r, sha256: _s, ...resto } = act;
    return { ...resto, tieneArchivo: !!rutaAlmacenamiento };
  }

  async eliminar(usuarioId: string, id: string) {
    const d = await this.propia(usuarioId, id);
    await db().declaracionHistorica.delete({ where: { id } });
    if (d.rutaAlmacenamiento) await this.borrarArchivoSiHuerfano(d.rutaAlmacenamiento);
    await this.auditoria.registrar(usuarioId, "eliminar", "declaracion_historica", id);
  }

  async archivo(usuarioId: string, id: string) {
    const d = await this.propia(usuarioId, id);
    if (!d.rutaAlmacenamiento) throw new NotFoundException("Esta declaración no tiene archivo.");
    const nombre = (d.nombreArchivo ?? "declaracion.pdf").split("/").pop()!;
    return { datos: await this.almacen.leer(d.rutaAlmacenamiento), mime: d.mimeType ?? "application/octet-stream", nombre };
  }

  /** Un ZIP con varias declaraciones comparte archivo: solo se borra cuando ya nadie lo usa. */
  private async borrarArchivoSiHuerfano(clave: string) {
    const usos = await db().declaracionHistorica.count({ where: { rutaAlmacenamiento: clave } });
    if (!usos) await this.almacen.borrar(clave);
  }

  /** Declaraciones 210 de años anteriores subidas dentro de un caso: se agregan al histórico si ese año no tiene una presentada. */
  async registrarDesdeDocumentos(usuarioId: string, extracciones: ExtraccionDocumento[]) {
    for (const e of extracciones) {
      const r = (e.datos as { resumen?: ResumenDeclaracion }).resumen;
      if (!r || !e.anioGravable) continue;
      const existe = await db().declaracionHistorica.findUnique({ where: { usuarioId_anioGravable_origen: { usuarioId, anioGravable: e.anioGravable, origen: "PRESENTADA" } } });
      if (existe) continue;
      const d = await db().declaracionHistorica.create({
        data: {
          usuarioId, anioGravable: e.anioGravable, origen: "PRESENTADA", numeroFormulario: r.numeroFormulario ?? null, formato: r.formato,
          fechaPresentacion: r.fechaPresentacion ?? null, valores: soloValores(r), renglones: r.renglones ? (r.renglones as object) : undefined,
          anioConfirmado: r.anioFuente !== "fechaPresentacion", nombreArchivo: e.nombreArchivo.slice(0, 255),
        },
      });
      await this.auditoria.registrar(usuarioId, "subir", "declaracion_historica", d.id, { anioGravable: e.anioGravable, desdeCaso: true });
    }
  }

  /** Guarda (o actualiza) el borrador calculado de un caso en el histórico. */
  async registrarCalculada(usuarioId: string, casoId: string, anioGravable: number, res: ResultadoDeclaracion, renglones: Record<number, number>) {
    const l = res.liquidacion;
    const valores = soloValores({
      patrimonioBruto: res.patrimonio.patrimonioBruto, deudas: res.patrimonio.deudas, patrimonioLiquido: res.patrimonio.patrimonioLiquido,
      impuestoNetoRenta: l.impuestoNetoRenta, impuestoGananciasOcasionales: l.impuestoGananciasOcasionales, totalImpuestoACargo: l.totalImpuestoACargo,
      anticipoAnterior: l.anticipoAnterior, saldoFavorAnterior: l.saldoAFavorAnterior, retenciones: l.retenciones, anticipoSiguiente: l.anticipo.anticipo,
      saldoPagarImpuesto: l.saldoAPagarPorImpuesto, sanciones: l.sanciones, totalSaldoPagar: l.totalSaldoAPagar, totalSaldoFavor: l.totalSaldoAFavor,
    });
    await db().declaracionHistorica.upsert({
      where: { usuarioId_anioGravable_origen: { usuarioId, anioGravable, origen: "CALCULADA" } },
      create: { usuarioId, anioGravable, origen: "CALCULADA", casoId, formato: "2023+", valores, renglones },
      update: { casoId, valores, renglones },
    });
  }

  /**
   * Declaraciones anteriores al año del caso, una por año (la presentada si existe; si no, la calculada),
   * como extracciones para la conciliación. Se omiten los años que el caso ya trae como documento.
   */
  async paraConciliacion(usuarioId: string, anioGravable: number, aniosEnDocumentos: Set<number>): Promise<ExtraccionDocumento[]> {
    const filas = await db().declaracionHistorica.findMany({ where: { usuarioId, anioGravable: { lt: anioGravable } }, orderBy: { origen: "asc" } });
    const porAnio = new Map<number, (typeof filas)[number]>();
    for (const f of filas) if (!porAnio.has(f.anioGravable) || f.origen === "PRESENTADA") porAnio.set(f.anioGravable, f);
    return [...porAnio.values()]
      .filter((f) => !aniosEnDocumentos.has(f.anioGravable))
      .sort((a, b) => b.anioGravable - a.anioGravable)
      .map((f) => extraccionDesdeHistorico(f.anioGravable, f.valores as unknown as ValoresDeclaracion, `Histórico: declaración AG ${f.anioGravable} (${f.origen === "PRESENTADA" ? "presentada" : "calculada en MiDeclaración"})`));
  }
}
