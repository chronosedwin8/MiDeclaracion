"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, sesion } from "../../lib/api";

export default function Ingresar() {
  const router = useRouter();
  const [modo, setModo] = useState<"login" | "registro">("login");
  const [f, setF] = useState({ email: "", password: "", nombre: "", numeroDocumento: "", aceptaTratamientoDatos: false });
  const [error, setError] = useState("");

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      const r = await api<{ token: string }>(`/auth/${modo}`, { method: "POST", json: modo === "login" ? { email: f.email, password: f.password } : f });
      sesion.guardar(r.token);
      router.push("/casos");
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <section className="tarjeta" style={{ maxWidth: 480, margin: "0 auto" }}>
      <h1>{modo === "login" ? "Ingresar" : "Crear cuenta"}</h1>
      <form onSubmit={enviar}>
        {modo === "registro" && (
          <>
            <label>Nombre completo</label>
            <input required value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} />
            <label>Número de cédula</label>
            <input required inputMode="numeric" value={f.numeroDocumento} onChange={(e) => setF({ ...f, numeroDocumento: e.target.value.replace(/\D/g, "") })} />
          </>
        )}
        <label>Correo</label>
        <input required type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <label>Contraseña {modo === "registro" && "(mínimo 10 caracteres)"}</label>
        <input required type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        {modo === "registro" && (
          <label style={{ color: "var(--texto)" }}>
            <input type="checkbox" checked={f.aceptaTratamientoDatos} onChange={(e) => setF({ ...f, aceptaTratamientoDatos: e.target.checked })} />
            Autorizo el tratamiento de mis datos personales, incluidos datos financieros y de mis dependientes, para preparar mi declaración (Ley 1581 de 2012). Puedo borrar mi cuenta y mis documentos en cualquier momento.
          </label>
        )}
        {error && <p className="error">{error}</p>}
        <p><button type="submit">{modo === "login" ? "Ingresar" : "Crear cuenta"}</button></p>
      </form>
      <p className="nota">
        {modo === "login" ? "¿No tienes cuenta? " : "¿Ya tienes cuenta? "}
        <a href="#" onClick={(e) => { e.preventDefault(); setModo(modo === "login" ? "registro" : "login"); }}>{modo === "login" ? "Crear una" : "Ingresar"}</a>
      </p>
    </section>
  );
}
