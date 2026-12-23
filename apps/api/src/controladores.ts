import {
  BadRequestException, Body, ConflictException, Controller, Delete, Get, HttpCode, Inject, Param, ParseUUIDPipe, Post, Put, Res, UnauthorizedException, UploadedFile, UseGuards, UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Response } from "express";
import { z } from "zod";
import { db } from "@mideclaracion/db";
import { obligacionDeclarar, parametros, aniosSoportados } from "@mideclaracion/tax-engine";
import { AuthGuard, emitirToken, hashPassword, UsuarioId, verificarPassword } from "./auth.js";
import { Auditoria } from "./auditoria.js";
import { CasosService } from "./casos.service.js";
import { Almacenamiento } from "./almacenamiento.js";

const VERSION_AUTORIZACION = "2027-01";

function validar<S extends z.ZodTypeAny>(esquema: S, datos: unknown): z.output<S> {
  const r = esquema.safeParse(datos);
  if (!r.success) throw new BadRequestException(r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  return r.data;
}

const Registro = z.object({
  email: z.string().email().max(200),
  password: z.string().min(10, "La contraseña debe tener al menos 10 caracteres").max(200),
  nombre: z.string().min(2).max(200),
  numeroDocumento: z.string().regex(/^\d{5,12}$/, "Número de documento inválido"),
  aceptaTratamientoDatos: z.literal(true, { errorMap: () => ({ message: "Debes autorizar el tratamiento de datos personales (Ley 1581 de 2012)." }) }),
});
const Login = z.object({ email: z.string().email(), password: z.string().min(1) });

@Controller("auth")
export class AuthController {
  constructor(@Inject(Auditoria) private readonly auditoria: Auditoria, @Inject(Almacenamiento) private readonly almacen: Almacenamiento) {}

  @Post("registro")
  async registro(@Body() body: unknown) {
    const d = validar(Registro, body);
    const email = d.email.toLowerCase();
    if (await db().usuario.findFirst({ where: { OR: [{ email }, { numeroDocumento: d.numeroDocumento }] } })) throw new ConflictException("Ya existe una cuenta con ese correo o documento.");
    const u = await db().usuario.create({
      data: { email, nombre: d.nombre, numeroDocumento: d.numeroDocumento, passwordHash: hashPassword(d.password), autorizacionDatosEn: new Date(), autorizacionDatosVersion: VERSION_AUTORIZACION },
    });
    await this.auditoria.registrar(u.id, "registro", "usuario", u.id);
    return { token: emitirToken(u.id), usuario: { id: u.id, email: u.email, nombre: u.nombre } };
  }

  @Post("login")
  @HttpCode(200)
  async login(@Body() body: unknown) {
    const d = validar(Login, body);
    const u = await db().usuario.findUnique({ where: { email: d.email.toLowerCase() } });
    if (!u?.passwordHash || !verificarPassword(d.password, u.passwordHash)) throw new UnauthorizedException("Correo o contraseña incorrectos.");
    await this.auditoria.registrar(u.id, "login", "usuario", u.id);
    return { token: emitirToken(u.id), usuario: { id: u.id, email: u.email, nombre: u.nombre } };
  }

  @Get("yo")
  @UseGuards(AuthGuard)
  async yo(@UsuarioId() usuarioId: string) {
    const u = await db().usuario.findUniqueOrThrow({ where: { id: usuarioId } });
    return { id: u.id, email: u.email, nombre: u.nombre, numeroDocumento: u.numeroDocumento };
  }

  /** Supresión total de la cuenta, casos y documentos. */
  @Delete("yo")
  @UseGuards(AuthGuard)
  @HttpCode(204)
  async eliminarCuenta(@UsuarioId() usuarioId: string) {
    const docs = await db().documento.findMany({ where: { caso: { usuarioId } }, select: { rutaAlmacenamiento: true } });
    for (const d of docs) await this.almacen.borrar(d.rutaAlmacenamiento);
    await db().usuario.delete({ where: { id: usuarioId } });
    await this.auditoria.registrar(null, "eliminar_cuenta", "usuario", usuarioId);
  }
}

const Obligacion = z.object({
  anioGravable: z.number().int(),
  patrimonioBruto: z.number().int().min(0).default(0),
  ingresosBrutos: z.number().int().min(0).default(0),
  consumosTarjetaCredito: z.number().int().min(0).default(0),
  comprasConsumos: z.number().int().min(0).default(0),
  consignaciones: z.number().int().min(0).default(0),
  responsableIva: z.boolean().default(false),
});

@Controller()
export class PublicoController {
  @Get("salud")
  salud() {
    return { ok: true, aniosSoportados: aniosSoportados() };
  }

  @Post("debo-declarar")
  @HttpCode(200)
  deboDeclarar(@Body() body: unknown) {
    const { anioGravable, ...datos } = validar(Obligacion, body);
    if (!aniosSoportados().includes(anioGravable)) throw new BadRequestException("Año gravable no soportado.");
    return obligacionDeclarar(datos, parametros(anioGravable));
  }
}

const NuevoCaso = z.object({ anioGravable: z.number().int() });
const Password = z.object({ password: z.string().min(1).max(100) });
const RespuestasEsquema = z.record(z.unknown());

@Controller("casos")
@UseGuards(AuthGuard)
export class CasosController {
  constructor(@Inject(CasosService) private readonly casos: CasosService) {}

  @Get()
  listar(@UsuarioId() u: string) {
    return this.casos.listar(u);
  }

  @Post()
  crear(@UsuarioId() u: string, @Body() body: unknown) {
    return this.casos.crear(u, validar(NuevoCaso, body).anioGravable);
  }

  @Get(":id")
  obtener(@UsuarioId() u: string, @Param("id", ParseUUIDPipe) id: string) {
    return this.casos.obtener(u, id);
  }

  @Delete(":id")
  @HttpCode(204)
  eliminar(@UsuarioId() u: string, @Param("id", ParseUUIDPipe) id: string) {
    return this.casos.eliminar(u, id);
  }

  @Get(":id/documentos")
  documentos(@UsuarioId() u: string, @Param("id", ParseUUIDPipe) id: string) {
    return this.casos.documentos(u, id);
  }

  @Post(":id/documentos")
  @UseInterceptors(FileInterceptor("archivo", { limits: { fileSize: 32 * 1024 * 1024 } }))
  subir(@UsuarioId() u: string, @Param("id", ParseUUIDPipe) id: string, @UploadedFile() archivo?: { originalname: string; mimetype: string; buffer: Buffer; size: number }) {
    if (!archivo) throw new BadRequestException("Adjunta un archivo en el campo 'archivo'.");
    // multer entrega el nombre en latin1
    const originalname = Buffer.from(archivo.originalname, "latin1").toString("utf8");
    return this.casos.subir(u, id, { ...archivo, originalname });
  }

  @Post(":id/documentos/:docId/password")
  @HttpCode(200)
  password(@UsuarioId() u: string, @Param("id", ParseUUIDPipe) id: string, @Param("docId", ParseUUIDPipe) docId: string, @Body() body: unknown) {
    return this.casos.reprocesarConPassword(u, id, docId, validar(Password, body).password);
  }

  @Delete(":id/documentos/:docId")
  @HttpCode(204)
  eliminarDocumento(@UsuarioId() u: string, @Param("id", ParseUUIDPipe) id: string, @Param("docId", ParseUUIDPipe) docId: string) {
    return this.casos.eliminarDocumento(u, id, docId);
  }

  @Get(":id/respuestas")
  async respuestas(@UsuarioId() u: string, @Param("id", ParseUUIDPipe) id: string) {
    await this.casos.obtener(u, id);
    return this.casos.respuestas(id);
  }

  @Put(":id/respuestas")
  guardarRespuestas(@UsuarioId() u: string, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.casos.guardarRespuestas(u, id, validar(RespuestasEsquema, body));
  }

  @Post(":id/liquidar")
  @HttpCode(200)
  liquidar(@UsuarioId() u: string, @Param("id", ParseUUIDPipe) id: string) {
    return this.casos.liquidar(u, id);
  }

  @Get(":id/descargas/:tipo")
  async descarga(@UsuarioId() u: string, @Param("id", ParseUUIDPipe) id: string, @Param("tipo") tipo: string, @Res() res: Response) {
    if (!["borrador.pdf", "papeles.xlsx", "guia.md"].includes(tipo)) throw new BadRequestException("Descarga no disponible.");
    const { datos, mime } = await this.casos.descarga(u, id, tipo as "borrador.pdf");
    res.setHeader("Content-Type", mime);
    res.setHeader("Content-Disposition", `attachment; filename="${tipo}"`);
    res.send(typeof datos === "string" ? datos : Buffer.from(datos));
  }
}
