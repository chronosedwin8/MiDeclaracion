import { Module } from "@nestjs/common";
import { Almacenamiento } from "./almacenamiento.js";
import { Auditoria } from "./auditoria.js";
import { CasosService } from "./casos.service.js";
import { AuthController, CasosController, PublicoController } from "./controladores.js";
import { Procesamiento } from "./procesamiento.js";

@Module({
  controllers: [AuthController, PublicoController, CasosController],
  providers: [Almacenamiento, Auditoria, Procesamiento, CasosService],
})
export class AppModule {}
