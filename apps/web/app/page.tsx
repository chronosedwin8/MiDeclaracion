"use client";
import Link from "next/link";
import { useState } from "react";
import { api, pesos } from "../lib/api";

interface ResultadoObligacion {
  obligado: boolean;
  motivos: string[];
  topes: Record<string, number>;
}

const CAMPOS: [keyof Omit<Datos, "responsableIva">, string][] = [
  ["patrimonioBruto", "Patrimonio bruto a 31 de diciembre (todo lo que tenías)"],
  ["ingresosBrutos", "Ingresos brutos del año (salarios, honorarios, arriendos, etc.)"],
  ["consumosTarjetaCredito", "Consumos con tarjeta de crédito"],
  ["comprasConsumos", "Compras y consumos totales"],
  ["consignaciones", "Consignaciones, depósitos e inversiones"],
];
interface Datos {
  patrimonioBruto: number;
  ingresosBrutos: number;
  consumosTarjetaCredito: number;
  comprasConsumos: number;
  consignaciones: number;
  responsableIva: boolean;
}

export default function Inicio() {
  const [anio, setAnio] = useState(2026);
  const [datos, setDatos] = useState<Datos>({ patrimonioBruto: 0, ingresosBrutos: 0, consumosTarjetaCredito: 0, comprasConsumos: 0, consignaciones: 0, responsableIva: false });
  const [res, setRes] = useState<ResultadoObligacion | null>(null);
  const [error, setError] = useState("");

  async function verificar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      setRes(await api<ResultadoObligacion>("/debo-declarar", { method: "POST", json: { anioGravable: anio, ...datos } }));
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <>
      <section className="tarjeta">
        <h1>Tu declaración de renta, sin enredos</h1>
        <p>Sube tus certificados y la información exógena de la DIAN. MiDeclaración los analiza, te pregunta lo que falte, aplica el Estatuto Tributario y te entrega el Formulario 210 calculado renglón por renglón, con una guía para presentarlo en MUISCA.</p>
        <Link href="/ingresar"><button>Empezar mi declaración</button></Link>
      </section>
      <section className="tarjeta">
        <h2>¿Debo declarar?</h2>
        <form onSubmit={verificar}>
          <label>Año gravable</label>
          <select value={anio} onChange={(e) => setAnio(Number(e.target.value))}>
            {[2026, 2025, 2024, 2023].map((a) => <option key={a} value={a}>{a} (se declara en {a + 1})</option>)}
          </select>
          <div className="fila">
            {CAMPOS.map(([k, etiqueta]) => (
              <div key={k}>
                <label>{etiqueta}</label>
                <input type="number" min={0} value={datos[k] || ""} placeholder="0" onChange={(e) => setDatos({ ...datos, [k]: Math.max(0, Math.round(Number(e.target.value))) })} />
              </div>
            ))}
          </div>
          <label><input type="checkbox" checked={datos.responsableIva} onChange={(e) => setDatos({ ...datos, responsableIva: e.target.checked })} />Era responsable de IVA a 31 de diciembre</label>
          <p><button type="submit">Verificar</button></p>
        </form>
        {error && <p className="error">{error}</p>}
        {res && (
          <div>
            <p className={res.obligado ? "error" : "ok"}><strong>{res.obligado ? "Sí debes declarar." : "No estás obligado a declarar."}</strong></p>
            <ul>{res.motivos.map((m) => <li key={m}>{m}</li>)}</ul>
            <p className="nota">Topes del año {anio}: patrimonio {pesos(res.topes.patrimonioBruto ?? 0)} · ingresos {pesos(res.topes.ingresosBrutos ?? 0)}. {!res.obligado && "Aun así puedes declarar voluntariamente para recuperar retenciones."}</p>
          </div>
        )}
      </section>
    </>
  );
}
