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
import { CAMPOS_VALORES, HistoricoService } from "./historico.service.js";
import { AsistenteService } from "./asistente.service.js";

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
    const historico = await db().declaracionHistorica.findMany({ where: { usuarioId, rutaAlmacenamiento: { not: null } }, select: { rutaAlmacenamiento: true } });
    for (const d of [...docs, ...historico]) if (d.rutaAlmacenamiento) await this.almacen.borrar(d.rutaAlmacenamiento);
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

const AnioHistorico = z.coerce.number().int().min(2015).max(2100);
const ValoresEsquema = z.object(Object.fromEntries(CAMPOS_VALORES.map((c) => [c, z.number().int().min(0).optional()])) as Record<(typeof CAMPOS_VALORES)[number], z.ZodOptional<z.ZodNumber>>).strict();
const CargaHistorico = z.object({ anioGravable: AnioHistorico.optional(), password: z.string().min(1).max(100).optional() });
const ManualHistorico = z.object({ anioGravable: AnioHistorico, valores: ValoresEsquema, numeroFormulario: z.string().regex(/^\d{6,20}$/).optional() });
const EdicionHistorico = z.object({ anioGravable: AnioHistorico.optional(), valores: ValoresEsquema.optional() });

/** Histórico de declaraciones: la del año anterior se usa automáticamente al liquidar el siguiente. */
@Controller("historico")
@UseGuards(AuthGuard)
export class HistoricoController {
  constructor(@Inject(HistoricoService) private readonly historico: HistoricoService) {}

  @Get()
  listar(@UsuarioId() u: string) {
    return this.historico.listar(u);
  }

  @Post()
  @UseInterceptors(FileInterceptor("archivo", { limits: { fileSize: 32 * 1024 * 1024 } }))
  subir(@UsuarioId() u: string, @Body() body: unknown, @UploadedFile() archivo?: { originalname: string; mimetype: string; buffer: Buffer; size: number }) {
    if (!archivo) throw new BadRequestException("Adjunta un archivo en el campo 'archivo'.");
    const originalname = Buffer.from(archivo.originalname, "latin1").toString("utf8");
    const limpio = Object.fromEntries(Object.entries((body ?? {}) as Record<string, unknown>).filter(([, v]) => v !== ""));
    return this.historico.subir(u, { ...archivo, originalname }, validar(CargaHistorico, limpio));
  }

  @Post("manual")
  crearManual(@UsuarioId() u: string, @Body() body: unknown) {
    const d = validar(ManualHistorico, body);
    return this.historico.crearManual(u, d.anioGravable, d.valores, d.numeroFormulario);
  }

  @Put(":id")
  actualizar(@UsuarioId() u: string, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.historico.actualizar(u, id, validar(EdicionHistorico, body));
  }

  @Delete(":id")
  @HttpCode(204)
  eliminar(@UsuarioId() u: string, @Param("id", ParseUUIDPipe) id: string) {
    return this.historico.eliminar(u, id);
  }

  @Get(":id/archivo")
  async archivo(@UsuarioId() u: string, @Param("id", ParseUUIDPipe) id: string, @Res() res: Response) {
    const { datos, mime, nombre } = await this.historico.archivo(u, id);
    res.setHeader("Content-Type", mime);
    res.setHeader("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(nombre)}`);
    res.send(Buffer.from(datos));
  }
}

const Autorizacion = z.object({ autoriza: z.boolean() });
const Chat = z.object({ mensajes: z.array(z.object({ rol: z.enum(["usuario", "asistente"]), texto: z.string().min(1).max(2000) })).min(1).max(20) });

/** Asistente con IA (opcional): requiere credenciales de la API de Claude y la autorización de la persona por caso. */
@Controller("casos/:id/asistente")
@UseGuards(AuthGuard)
export class AsistenteController {
  constructor(@Inject(AsistenteService) private readonly asistente: AsistenteService) {}

  @Get()
  estado(@UsuarioId() u: string, @Param("id", ParseUUIDPipe) id: string) {
    return this.asistente.estado(u, id);
  }

  @Put("autorizacion")
  autorizar(@UsuarioId() u: string, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.asistente.autorizar(u, id, validar(Autorizacion, body).autoriza);
  }

  @Post("sugerencias")
  @HttpCode(200)
  sugerir(@UsuarioId() u: string, @Param("id", ParseUUIDPipe) id: string) {
    return this.asistente.sugerir(u, id);
  }

  @Post("chat")
  @HttpCode(200)
  conversar(@UsuarioId() u: string, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.asistente.conversar(u, id, validar(Chat, body).mensajes);
  }
}
