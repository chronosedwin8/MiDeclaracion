"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, sesion } from "../../lib/api";

interface Caso { id: string; anioGravable: number; estado: string; actualizadoEn: string }

const ESTADOS: Record<string, string> = { CARGA_DOCUMENTOS: "Cargando documentos", REVISION: "En revisión", LIQUIDADO: "Liquidado", PRESENTADO: "Presentado", BLOQUEADO: "Fuera de alcance", PERFILAMIENTO: "Perfilamiento" };

export default function Casos() {
  const router = useRouter();
  const [casos, setCasos] = useState<Caso[]>([]);
  const [anio, setAnio] = useState(2026);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!sesion.token()) { router.push("/ingresar"); return; }
    api<Caso[]>("/casos").then(setCasos).catch((e) => setError(e.message));
  }, [router]);

  async function crear() {
    try {
      const c = await api<Caso>("/casos", { method: "POST", json: { anioGravable: anio } });
      router.push(`/casos/${c.id}`);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function borrarCuenta() {
    if (!confirm("Se borrarán tu cuenta, tus declaraciones y todos tus documentos. Esta acción no se puede deshacer. ¿Continuar?")) return;
    await api("/auth/yo", { method: "DELETE" });
    sesion.cerrar();
    router.push("/");
  }

  return (
    <>
      <section className="tarjeta">
        <h1>Mis declaraciones</h1>
        {casos.length === 0 && <p className="nota">Aún no tienes declaraciones.</p>}
        <p className="nota">Las declaraciones de años anteriores van en tu <Link href="/historico">histórico</Link>: la del año anterior se usa automáticamente al liquidar.</p>
        <table>
          <tbody>
            {casos.map((c) => (
              <tr key={c.id}>
                <td><Link href={`/casos/${c.id}`}>Año gravable {c.anioGravable}</Link></td>
                <td><span className="chip">{ESTADOS[c.estado] ?? c.estado}</span></td>
                <td className="nota">{new Date(c.actualizadoEn).toLocaleDateString("es-CO")}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="fila" style={{ marginTop: 16 }}>
          <div>
            <label>Nueva declaración</label>
            <select value={anio} onChange={(e) => setAnio(Number(e.target.value))}>
              {[2026, 2025, 2024, 2023].map((a) => <option key={a} value={a}>Año gravable {a}</option>)}
            </select>
          </div>
          <div><button onClick={crear}>Crear</button></div>
        </div>
        {error && <p className="error">{error}</p>}
      </section>
      <section className="tarjeta">
        <h2>Privacidad</h2>
        <p className="nota">Tus documentos se guardan cifrados. Puedes borrar una declaración desde su página o eliminar toda tu cuenta.</p>
        <button className="secundario" onClick={() => { sesion.cerrar(); router.push("/"); }}>Cerrar sesión</button>{" "}
        <button className="peligro" onClick={borrarCuenta}>Eliminar mi cuenta y mis datos</button>
      </section>
    </>
  );
}
