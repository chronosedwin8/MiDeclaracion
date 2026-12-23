import { Module } from "@nestjs/common";
import { Almacenamiento } from "./almacenamiento.js";
import { Auditoria } from "./auditoria.js";
import { CasosService } from "./casos.service.js";
import { AuthController, CasosController, HistoricoController, PublicoController } from "./controladores.js";
import { HistoricoService } from "./historico.service.js";
import { Procesamiento } from "./procesamiento.js";

@Module({
  controllers: [AuthController, PublicoController, CasosController, HistoricoController],
  providers: [Almacenamiento, Auditoria, Procesamiento, HistoricoService, CasosService],
})
export class AppModule {}
