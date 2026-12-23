import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

/** Carga el .env de la raíz del monorepo (o el indicado en MIDECLARACION_ENV, p. ej. ".env.test"). */
export function cargarEntorno(archivo = process.env.MIDECLARACION_ENV ?? ".env"): void {
  const ruta = resolve(RAIZ, archivo);
  if (existsSync(ruta)) process.loadEnvFile(ruta);
}

function requerida(nombre: string): string {
  const v = process.env[nombre];
  if (!v) throw new Error(`Falta la variable de entorno ${nombre} (ver .env.example).`);
  return v;
}

export interface Config {
  authSecret: Buffer;
  storageDir: string;
  storageKey: Buffer;
  webOrigin: string;
  port: number;
}

export function config(): Config {
  const storageKey = Buffer.from(requerida("STORAGE_KEY"), "hex");
  if (storageKey.length !== 32) throw new Error("STORAGE_KEY debe tener 32 bytes en hexadecimal.");
  return {
    authSecret: Buffer.from(requerida("AUTH_SECRET"), "hex"),
    storageDir: resolve(RAIZ, process.env.STORAGE_DIR ?? ".almacenamiento"),
    storageKey,
    webOrigin: process.env.WEB_ORIGIN ?? "http://localhost:3000",
    port: Number(process.env.API_PORT ?? 4000),
  };
}
