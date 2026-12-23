import { createHash, randomUUID } from "node:crypto";
import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { db } from "@mideclaracion/db";
import type { ExtraccionDocumento } from "@mideclaracion/doc-schemas";
import { construirEntrada, type ResultadoConciliacion, type Respuestas } from "@mideclaracion/reconciliation";
import { aniosSoportados, liquidar, renglones210, type ResultadoDeclaracion } from "@mideclaracion/tax-engine";
import { borrador210Pdf, guiaMuiscaMarkdown, papelesTrabajoXlsx, type MetaDeclaracion } from "@mideclaracion/pdf-render";
import { Almacenamiento } from "./almacenamiento.js";
import { Auditoria } from "./auditoria.js";
import { Procesamiento } from "./procesamiento.js";
import { HistoricoService } from "./historico.service.js";

export const VERSION_MOTOR = "0.1.0";
const CLAVE_RESPUESTAS = "respuestas";

interface ResultadoGuardado {
  resultado: ResultadoDeclaracion;
  conciliacion: Omit<ResultadoConciliacion, "entrada">;
}

@Injectable()
export class CasosService {
  constructor(
    @Inject(Almacenamiento) private readonly almacen: Almacenamiento,
    @Inject(Procesamiento) private readonly procesamiento: Procesamiento,
    @Inject(Auditoria) private readonly auditoria: Auditoria,
    @Inject(HistoricoService) private readonly historico: HistoricoService,
  ) {}

  private async caso(usuarioId: string, casoId: string) {
    const caso = await db().caso.findUnique({ where: { id: casoId } });
    if (!caso) throw new NotFoundException("Caso no encontrado.");
    if (caso.usuarioId !== usuarioId) throw new ForbiddenException();
    return caso;
  }

  listar(usuarioId: string) {
    return db().caso.findMany({ where: { usuarioId }, orderBy: { anioGravable: "desc" }, select: { id: true, anioGravable: true, estado: true, actualizadoEn: true } });
  }

  async crear(usuarioId: string, anioGravable: number) {
    if (!aniosSoportados().includes(anioGravable)) throw new BadRequestException(`Año gravable no soportado. Disponibles: ${aniosSoportados().join(", ")}.`);
    const existente = await db().caso.findUnique({ where: { usuarioId_anioGravable: { usuarioId, anioGravable } } });
    if (existente) return existente;
    const caso = await db().caso.create({ data: { usuarioId, anioGravable, perfil: {}, estado: "CARGA_DOCUMENTOS" } });
    await this.auditoria.registrar(usuarioId, "crear", "caso", caso.id, { anioGravable });
    return caso;
  }

  async obtener(usuarioId: string, casoId: string) {
    const caso = await this.caso(usuarioId, casoId);
    const [documentos, respuestas, ultima] = await Promise.all([
      this.documentos(usuarioId, casoId),
      this.respuestas(casoId),
      db().liquidacion.findFirst({ where: { casoId }, orderBy: { creadoEn: "desc" }, select: { id: true, creadoEn: true, totalSaldoAPagar: true, totalSaldoAFavor: true } }),
    ]);
    return { ...caso, documentos, respuestas, ultimaLiquidacion: ultima && { ...ultima, totalSaldoAPagar: Number(ultima.totalSaldoAPagar), totalSaldoAFavor: Number(ultima.totalSaldoAFavor) } };
  }

  async documentos(usuarioId: string, casoId: string) {
    await this.caso(usuarioId, casoId);
    const docs = await db().documento.findMany({ where: { casoId }, orderBy: { creadoEn: "asc" } });
    return docs.map(({ rutaAlmacenamiento: _r, extraccion, ...d }) => ({
      ...d,
      extracciones: ((extraccion ?? []) as unknown as ExtraccionDocumento[]).map((e) => ({ nombreArchivo: e.nombreArchivo, tipo: e.tipo, anioGravable: e.anioGravable, hechos: e.hechos, advertencias: e.advertencias })),
    }));
  }

  async subir(usuarioId: string, casoId: string, archivo: { originalname: string; mimetype: string; buffer: Buffer; size: number }) {
    await this.caso(usuarioId, casoId);
    if (!/\.(pdf|xlsx|xls|zip)$/i.test(archivo.originalname)) throw new BadRequestException("Formatos admitidos: PDF, Excel (exógena) y ZIP.");
    const sha256 = createHash("sha256").update(archivo.buffer).digest("hex");
    const duplicado = await db().documento.findUnique({ where: { casoId_sha256: { casoId, sha256 } } });
    if (duplicado) return { id: duplicado.id, duplicado: true };
    const clave = randomUUID();
    await this.almacen.guardar(clave, archivo.buffer);
    const doc = await db().documento.create({
      data: { casoId, nombreArchivo: archivo.originalname.slice(0, 255), mimeType: archivo.mimetype, tamanoBytes: archivo.size, sha256, rutaAlmacenamiento: clave },
    });
    await this.auditoria.registrar(usuarioId, "subir", "documento", doc.id, { nombre: doc.nombreArchivo, sha256 });
    this.procesamiento.encolar(doc.id);
    return { id: doc.id, duplicado: false };
  }

  async reprocesarConPassword(usuarioId: string, casoId: string, documentoId: string, password: string) {
    await this.caso(usuarioId, casoId);
    const doc = await db().documento.findFirst({ where: { id: documentoId, casoId } });
    if (!doc) throw new NotFoundException("Documento no encontrado.");
    await this.procesamiento.procesar(doc.id, password);
    return (await this.documentos(usuarioId, casoId)).find((d) => d.id === doc.id);
  }

  async eliminarDocumento(usuarioId: string, casoId: string, documentoId: string) {
    await this.caso(usuarioId, casoId);
    const doc = await db().documento.findFirst({ where: { id: documentoId, casoId } });
    if (!doc) throw new NotFoundException("Documento no encontrado.");
    await this.almacen.borrar(doc.rutaAlmacenamiento);
    await db().documento.delete({ where: { id: doc.id } });
    await this.auditoria.registrar(usuarioId, "eliminar", "documento", doc.id);
  }

  async respuestas(casoId: string): Promise<Respuestas> {
    const r = await db().respuesta.findUnique({ where: { casoId_pregunta: { casoId, pregunta: CLAVE_RESPUESTAS } } });
    return (r?.valor ?? {}) as Respuestas;
  }

  /**
   * Guarda las respuestas del formulario. La autorización del asistente con IA no se toma del formulario (podría venir
   * desactualizada): solo la cambia `autorizaAsistenteIa`, desde su propio endpoint.
   */
  async guardarRespuestas(usuarioId: string, casoId: string, respuestas: Respuestas, autorizaAsistenteIa?: boolean) {
    await this.caso(usuarioId, casoId);
    const { autorizaAsistenteIa: _cliente, ...resto } = respuestas as Respuestas & { autorizaAsistenteIa?: unknown };
    const autoriza = autorizaAsistenteIa ?? ((await this.respuestas(casoId)) as { autorizaAsistenteIa?: boolean }).autorizaAsistenteIa;
    respuestas = (autoriza === undefined ? resto : { ...resto, autorizaAsistenteIa: autoriza }) as Respuestas;
    await db().respuesta.upsert({
      where: { casoId_pregunta: { casoId, pregunta: CLAVE_RESPUESTAS } },
      create: { casoId, pregunta: CLAVE_RESPUESTAS, valor: respuestas as object },
      update: { valor: respuestas as object },
    });
    return respuestas;
  }

  /** Concilia y liquida sin guardar nada (lo usan la liquidación y el asistente). */
  async calcular(usuarioId: string, casoId: string) {
    const caso = await this.caso(usuarioId, casoId);
    await this.procesamiento.esperar();
    const docs = await db().documento.findMany({ where: { casoId } });
    const delCaso = docs.flatMap((d) => (d.extraccion ?? []) as unknown as ExtraccionDocumento[]);
    const enProceso = docs.filter((d) => d.estado === "CARGADO").length;
    // Las declaraciones anteriores cargadas en el caso pasan al histórico; las que faltan se toman de él.
    const previas = delCaso.filter((e) => e.tipo === "DECLARACION_210" && e.anioGravable && e.anioGravable < caso.anioGravable);
    await this.historico.registrarDesdeDocumentos(usuarioId, previas);
    const extracciones = [...delCaso, ...(await this.historico.paraConciliacion(usuarioId, caso.anioGravable, new Set(previas.map((e) => e.anioGravable!))))];
    const respuestas = await this.respuestas(casoId);
    const conciliacion = construirEntrada(caso.anioGravable, extracciones, respuestas);
    return { caso, enProceso, respuestas, conciliacion, resultado: liquidar(conciliacion.entrada) };
  }

  async liquidar(usuarioId: string, casoId: string) {
    const { caso, enProceso, conciliacion, resultado } = await this.calcular(usuarioId, casoId);
    if (!resultado.bloqueos.length)
      await this.historico.registrarCalculada(usuarioId, casoId, caso.anioGravable, resultado, Object.fromEntries(renglones210(resultado).map((r) => [r.numero, r.valor])));
    const { entrada, ...resto } = conciliacion;
    const guardado: ResultadoGuardado = { resultado, conciliacion: resto };
    const liq = await db().liquidacion.create({
      data: {
        casoId,
        versionMotor: VERSION_MOTOR,
        entrada: JSON.parse(JSON.stringify(entrada)),
        resultado: JSON.parse(JSON.stringify(guardado)),
        totalSaldoAPagar: BigInt(resultado.liquidacion.totalSaldoAPagar),
        totalSaldoAFavor: BigInt(resultado.liquidacion.totalSaldoAFavor),
      },
    });
    await db().caso.update({ where: { id: casoId }, data: { estado: resultado.bloqueos.length ? "BLOQUEADO" : "LIQUIDADO", bloqueos: resultado.bloqueos as object[] } });
    await this.auditoria.registrar(usuarioId, "liquidar", "caso", casoId, { liquidacionId: liq.id });
    return {
      liquidacionId: liq.id,
      documentosEnProceso: enProceso,
      bloqueos: resultado.bloqueos,
      alertas: resultado.alertas,
      liquidacion: resultado.liquidacion,
      beneficioAuditoria: resultado.beneficioAuditoria,
      renglones: renglones210(resultado),
      traza: resultado.traza,
      conciliacion: resto,
      entrada,
    };
  }

  private async ultima(usuarioId: string, casoId: string): Promise<ResultadoGuardado & { meta: MetaDeclaracion }> {
    await this.caso(usuarioId, casoId);
    const liq = await db().liquidacion.findFirst({ where: { casoId }, orderBy: { creadoEn: "desc" } });
    if (!liq) throw new NotFoundException("Aún no hay una liquidación para este caso.");
    const usuario = await db().usuario.findUniqueOrThrow({ where: { id: usuarioId } });
    return { ...(liq.resultado as unknown as ResultadoGuardado), meta: { nombre: usuario.nombre ?? undefined, identificacion: usuario.numeroDocumento ?? undefined, generado: liq.creadoEn.toISOString().slice(0, 10) } };
  }

  async descarga(usuarioId: string, casoId: string, tipo: "borrador.pdf" | "papeles.xlsx" | "guia.md"): Promise<{ datos: Uint8Array | string; mime: string }> {
    const { resultado, conciliacion, meta } = await this.ultima(usuarioId, casoId);
    const conc = { ...conciliacion, entrada: undefined as never };
    await this.auditoria.registrar(usuarioId, "descargar", "caso", casoId, { tipo });
    if (tipo === "borrador.pdf") return { datos: await borrador210Pdf(resultado, meta, conc), mime: "application/pdf" };
    if (tipo === "papeles.xlsx") return { datos: await papelesTrabajoXlsx(resultado, meta, conc), mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" };
    return { datos: guiaMuiscaMarkdown(resultado, meta), mime: "text/markdown; charset=utf-8" };
  }

  /** Borrado definitivo del caso y sus documentos (derecho de supresión, Ley 1581 de 2012). */
  async eliminar(usuarioId: string, casoId: string) {
    await this.caso(usuarioId, casoId);
    const docs = await db().documento.findMany({ where: { casoId }, select: { rutaAlmacenamiento: true } });
    for (const d of docs) await this.almacen.borrar(d.rutaAlmacenamiento);
    await db().caso.delete({ where: { id: casoId } });
    await this.auditoria.registrar(usuarioId, "eliminar", "caso", casoId);
  }
}
