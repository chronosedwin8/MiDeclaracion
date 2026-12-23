import { Inject, Injectable, Logger } from "@nestjs/common";
import { db } from "@mideclaracion/db";
import { extraerDocumento } from "@mideclaracion/doc-extraction";
import { Almacenamiento } from "./almacenamiento.js";

/**
 * Procesa los documentos en el mismo proceso de la API (sin colas externas); el estado queda en Postgres.
 * Las contraseñas de los PDF se usan solo en memoria y no se guardan.
 */
@Injectable()
export class Procesamiento {
  private readonly log = new Logger("Procesamiento");
  private readonly pendientes = new Set<Promise<void>>();

  constructor(@Inject(Almacenamiento) private readonly almacen: Almacenamiento) {}

  encolar(documentoId: string, password?: string): void {
    const p = this.procesar(documentoId, password)
      .catch((e: unknown) => this.log.error(`Documento ${documentoId}: ${(e as Error).message}`))
      .finally(() => this.pendientes.delete(p));
    this.pendientes.add(p);
  }

  /** Espera a que terminen los trabajos en curso (pruebas y apagado ordenado). */
  async esperar(): Promise<void> {
    await Promise.all([...this.pendientes]);
  }

  async procesar(documentoId: string, password?: string): Promise<void> {
    const doc = await db().documento.findUniqueOrThrow({ where: { id: documentoId } });
    try {
      const datos = await this.almacen.leer(doc.rutaAlmacenamiento);
      const extracciones = await extraerDocumento(datos, doc.nombreArchivo, { password });
      const protegido = extracciones.some((e) => e.advertencias.some((a) => a.startsWith("PDF_PROTEGIDO")));
      const principal = extracciones[0];
      await db().$transaction([
        db().campoExtraido.deleteMany({ where: { documentoId } }),
        db().documento.update({
          where: { id: documentoId },
          data: {
            tipo: extracciones.length > 1 ? "ZIP" : principal?.tipo,
            confianzaTipo: principal?.confianzaTipo,
            estado: protegido ? "ERROR" : "EXTRAIDO",
            error: protegido ? "El PDF tiene contraseña." : null,
            passwordRequerida: protegido,
            extraccion: JSON.parse(JSON.stringify(extracciones)),
          },
        }),
        db().campoExtraido.createMany({
          data: extracciones.flatMap((e) =>
            e.hechos.map((h) => ({ documentoId, clave: h.categoria, valor: { valor: h.valor, descripcion: h.descripcion, entidad: h.entidad, archivo: e.nombreArchivo }, confianza: h.confianza })),
          ),
        }),
      ]);
    } catch (e) {
      await db().documento.update({ where: { id: documentoId }, data: { estado: "ERROR", error: (e as Error).message.slice(0, 500) } });
      throw e;
    }
  }
}
