import { Injectable } from "@nestjs/common";
import { db } from "@mideclaracion/db";

@Injectable()
export class Auditoria {
  async registrar(usuarioId: string | null, accion: string, entidad: string, entidadId?: string, detalle?: Record<string, unknown>): Promise<void> {
    await db().eventoAuditoria.create({ data: { usuarioId, accion, entidad, entidadId, detalle: detalle as object | undefined } });
  }
}
