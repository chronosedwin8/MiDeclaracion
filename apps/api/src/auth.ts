import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { createParamDecorator, Injectable, UnauthorizedException, type CanActivate, type ExecutionContext } from "@nestjs/common";
import type { Request } from "express";
import { config } from "./config.js";

const b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url");

export function hashPassword(password: string): string {
  const sal = randomBytes(16);
  return `${sal.toString("hex")}:${scryptSync(password, sal, 64).toString("hex")}`;
}

export function verificarPassword(password: string, guardado: string): boolean {
  const [sal, hash] = guardado.split(":");
  if (!sal || !hash) return false;
  const calculado = scryptSync(password, Buffer.from(sal, "hex"), 64);
  const esperado = Buffer.from(hash, "hex");
  return esperado.length === calculado.length && timingSafeEqual(esperado, calculado);
}

const firmar = (datos: string) => createHmac("sha256", config().authSecret).update(datos).digest("base64url");

/** Token de sesión firmado con HMAC-SHA256 (12 horas). */
export function emitirToken(usuarioId: string, horas = 12): string {
  const cuerpo = b64(JSON.stringify({ sub: usuarioId, exp: Math.floor(Date.now() / 1000) + horas * 3600 }));
  return `${cuerpo}.${firmar(cuerpo)}`;
}

export function verificarToken(token: string): string | null {
  const [cuerpo, firma] = token.split(".");
  if (!cuerpo || !firma) return null;
  const esperada = Buffer.from(firmar(cuerpo));
  const recibida = Buffer.from(firma);
  if (esperada.length !== recibida.length || !timingSafeEqual(esperada, recibida)) return null;
  try {
    const { sub, exp } = JSON.parse(Buffer.from(cuerpo, "base64url").toString()) as { sub: string; exp: number };
    return exp > Date.now() / 1000 ? sub : null;
  } catch {
    return null;
  }
}

type RequestConUsuario = Request & { usuarioId?: string };

@Injectable()
export class AuthGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<RequestConUsuario>();
    const token = req.headers.authorization?.replace(/^Bearer\s+/i, "");
    const usuarioId = token ? verificarToken(token) : null;
    if (!usuarioId) throw new UnauthorizedException("Sesión inválida o vencida.");
    req.usuarioId = usuarioId;
    return true;
  }
}

export const UsuarioId = createParamDecorator((_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<RequestConUsuario>().usuarioId!);
