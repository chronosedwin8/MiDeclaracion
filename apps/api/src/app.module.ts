import { Module } from "@nestjs/common";
import { Almacenamiento } from "./almacenamiento.js";
import { Auditoria } from "./auditoria.js";
import { CasosService } from "./casos.service.js";
import { AsistenteController, AuthController, CasosController, HistoricoController, PublicoController } from "./controladores.js";
import { AsistenteService } from "./asistente.service.js";
import { HistoricoService } from "./historico.service.js";
import { Procesamiento } from "./procesamiento.js";

@Module({
  controllers: [AuthController, PublicoController, CasosController, HistoricoController, AsistenteController],
  providers: [Almacenamiento, Auditoria, Procesamiento, HistoricoService, CasosService, AsistenteService],
})
export class AppModule {}
