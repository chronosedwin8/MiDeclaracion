import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Injectable } from "@nestjs/common";
import { config } from "./config.js";

/**
 * Almacenamiento local de documentos cifrados con AES-256-GCM (iv 12 B | tag 16 B | datos).
 * En producción se sustituye por un almacenamiento compatible con S3 con cifrado KMS.
 */
@Injectable()
export class Almacenamiento {
  private readonly cfg = config();

  private ruta(clave: string) {
    if (!/^[\w-]+$/.test(clave)) throw new Error("Clave de almacenamiento inválida");
    return join(this.cfg.storageDir, `${clave}.bin`);
  }

  async guardar(clave: string, datos: Uint8Array): Promise<void> {
    await mkdir(this.cfg.storageDir, { recursive: true });
    const iv = randomBytes(12);
    const c = createCipheriv("aes-256-gcm", this.cfg.storageKey, iv);
    const cifrado = Buffer.concat([c.update(datos), c.final()]);
    await writeFile(this.ruta(clave), Buffer.concat([iv, c.getAuthTag(), cifrado]));
  }

  async leer(clave: string): Promise<Uint8Array> {
    const b = await readFile(this.ruta(clave));
    const d = createDecipheriv("aes-256-gcm", this.cfg.storageKey, b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return new Uint8Array(Buffer.concat([d.update(b.subarray(28)), d.final()]));
  }

  async borrar(clave: string): Promise<void> {
    await rm(this.ruta(clave), { force: true });
  }
}
