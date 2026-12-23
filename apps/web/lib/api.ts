"use client";

export class ErrorApi extends Error {
  constructor(public status: number, mensaje: string) {
    super(mensaje);
  }
}

export const sesion = {
  token: () => (typeof window === "undefined" ? null : localStorage.getItem("md_token")),
  guardar: (t: string) => localStorage.setItem("md_token", t),
  cerrar: () => localStorage.removeItem("md_token"),
};

export async function api<T = unknown>(ruta: string, opciones: RequestInit & { json?: unknown } = {}): Promise<T> {
  const headers = new Headers(opciones.headers);
  const token = sesion.token();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  let body = opciones.body;
  if (opciones.json !== undefined) {
    headers.set("Content-Type", "application/json");
    body = JSON.stringify(opciones.json);
  }
  const r = await fetch(`/api${ruta}`, { ...opciones, headers, body });
  if (r.status === 401 && token) {
    sesion.cerrar();
    if (typeof window !== "undefined") window.location.href = "/ingresar";
  }
  if (!r.ok) {
    let mensaje = r.statusText;
    try {
      const j = await r.json();
      mensaje = Array.isArray(j.message) ? j.message.join("; ") : (j.message ?? mensaje);
    } catch {}
    throw new ErrorApi(r.status, mensaje);
  }
  if (r.status === 204) return undefined as T;
  return r.headers.get("content-type")?.includes("json") ? ((await r.json()) as T) : ((await r.text()) as T);
}

export async function descargar(ruta: string, nombre: string) {
  const r = await fetch(`/api${ruta}`, { headers: { Authorization: `Bearer ${sesion.token()}` } });
  if (!r.ok) throw new ErrorApi(r.status, "No se pudo descargar el archivo.");
  const url = URL.createObjectURL(await r.blob());
  const a = Object.assign(document.createElement("a"), { href: url, download: nombre });
  a.click();
  URL.revokeObjectURL(url);
}

export const pesos = (n: number) => `$ ${Math.round(n).toLocaleString("es-CO")}`;
