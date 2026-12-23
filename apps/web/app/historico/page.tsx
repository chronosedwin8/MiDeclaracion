"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, descargar, pesos, sesion } from "../../lib/api";

type Valores = Record<string, number>;
interface Declaracion {
  id: string;
  anioGravable: number;
  origen: "PRESENTADA" | "CALCULADA";
  casoId: string | null;
  numeroFormulario: string | null;
  formato: string | null;
  fechaPresentacion: string | null;
  valores: Valores;
  anioConfirmado: boolean;
  nombreArchivo: string | null;
  tieneArchivo: boolean;
}
interface ResultadoCarga { archivo: string; estado: string; mensaje: string; anioGravable?: number; diferencias?: { campo: string; calculado: number; presentado: number }[] }

const CAMPOS: [string, string][] = [
  ["patrimonioBruto", "Patrimonio bruto"],
  ["deudas", "Deudas"],
  ["patrimonioLiquido", "Patrimonio líquido"],
  ["impuestoNetoRenta", "Impuesto neto de renta"],
  ["impuestoGananciasOcasionales", "Impuesto de ganancias ocasionales"],
  ["totalImpuestoACargo", "Total impuesto a cargo"],
  ["anticipoAnterior", "Anticipo del año anterior"],
  ["saldoFavorAnterior", "Saldo a favor del año anterior"],
  ["retenciones", "Retenciones"],
  ["anticipoSiguiente", "Anticipo para el año siguiente"],
  ["saldoPagarImpuesto", "Saldo a pagar por impuesto"],
  ["sanciones", "Sanciones"],
  ["totalSaldoPagar", "Total saldo a pagar"],
  ["totalSaldoFavor", "Total saldo a favor"],
];
const ETIQUETA = Object.fromEntries(CAMPOS);
const ESTADO_CARGA: Record<string, string> = { guardada: "ok", reemplazada: "ok", repetida: "", sin_anio: "error", no_es_210: "error", protegido: "error", conflicto: "error" };

export default function Historico() {
  const router = useRouter();
  const [lista, setLista] = useState<Declaracion[]>([]);
  const [resultados, setResultados] = useState<ResultadoCarga[]>([]);
  const [anioForzado, setAnioForzado] = useState("");
  const [password, setPassword] = useState("");
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const [edicion, setEdicion] = useState<{ id?: string; anioGravable: string; valores: Valores } | null>(null);
  const archivo = useRef<HTMLInputElement>(null);

  const recargar = useCallback(() => api<Declaracion[]>("/historico").then(setLista).catch((e) => setError(e.message)), []);
  useEffect(() => {
    if (!sesion.token()) { router.push("/ingresar"); return; }
    recargar();
  }, [router, recargar]);

  async function subir(archivos: FileList | null) {
    if (!archivos?.length) return;
    setCargando(true);
    setError("");
    const salida: ResultadoCarga[] = [];
    for (const f of Array.from(archivos)) {
      const fd = new FormData();
      fd.append("archivo", f);
      if (anioForzado) fd.append("anioGravable", anioForzado);
      if (password) fd.append("password", password);
      try {
        salida.push(...(await api<ResultadoCarga[]>("/historico", { method: "POST", body: fd })));
      } catch (e) {
        salida.push({ archivo: f.name, estado: "error", mensaje: (e as Error).message });
      }
    }
    setResultados(salida);
    setCargando(false);
    if (archivo.current) archivo.current.value = "";
    recargar();
  }

  async function guardarEdicion() {
    if (!edicion) return;
    setError("");
    try {
      const valores = Object.fromEntries(Object.entries(edicion.valores).map(([k, v]) => [k, Math.max(0, Math.round(Number(v) || 0))]));
      if (edicion.id) await api(`/historico/${edicion.id}`, { method: "PUT", json: { anioGravable: Number(edicion.anioGravable), valores } });
      else await api("/historico/manual", { method: "POST", json: { anioGravable: Number(edicion.anioGravable), valores } });
      setEdicion(null);
      recargar();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function eliminar(d: Declaracion) {
    if (!confirm(`¿Eliminar la declaración ${d.origen === "PRESENTADA" ? "presentada" : "calculada"} del año gravable ${d.anioGravable}?`)) return;
    await api(`/historico/${d.id}`, { method: "DELETE" });
    recargar();
  }

  const presentadas = new Set(lista.filter((d) => d.origen === "PRESENTADA").map((d) => d.anioGravable));

  return (
    <>
      <section className="tarjeta">
        <h1>Histórico de declaraciones</h1>
        <p className="nota">
          Guarda aquí tus declaraciones de renta (Formulario 210) ya presentadas. Al liquidar un año, MiDeclaración toma automáticamente la del año
          anterior (anticipo, saldo a favor, impuesto neto y patrimonio) y cuenta las declaraciones previas para el porcentaje del anticipo. Si un año
          no tiene la presentada, se usa la que calculaste aquí.
        </p>
        {lista.length === 0 && <p className="nota">Aún no hay declaraciones en tu histórico.</p>}
        {lista.length > 0 && (
          <div style={{ overflowX: "auto" }}>
            <table>
              <thead>
                <tr>
                  <th>Año gravable</th><th>Origen</th><th className="num">Patrimonio líquido</th><th className="num">Impuesto neto</th>
                  <th className="num">Saldo a pagar</th><th className="num">Saldo a favor</th><th className="num">Anticipo siguiente</th><th></th>
                </tr>
              </thead>
              <tbody>
                {lista.map((d) => (
                  <tr key={d.id} style={d.origen === "CALCULADA" && presentadas.has(d.anioGravable) ? { opacity: 0.6 } : undefined}>
                    <td>
                      <strong>{d.anioGravable}</strong>
                      {!d.anioConfirmado && <> <span className="chip error" title="El año se dedujo de la fecha de presentación">Confirma el año</span></>}
                      <div className="nota">{d.numeroFormulario ? `Formulario ${d.numeroFormulario}` : d.formato === "manual" ? "Digitada" : ""}{d.fechaPresentacion ? ` · presentada ${d.fechaPresentacion}` : ""}</div>
                    </td>
                    <td>
                      <span className={`chip ${d.origen === "PRESENTADA" ? "ok" : ""}`}>{d.origen === "PRESENTADA" ? "Presentada" : "Calculada"}</span>
                      {d.origen === "CALCULADA" && d.casoId && <div className="nota"><Link href={`/casos/${d.casoId}`}>Ver caso</Link></div>}
                    </td>
                    <td className="num">{pesos(d.valores.patrimonioLiquido ?? 0)}</td>
                    <td className="num">{pesos(d.valores.impuestoNetoRenta ?? 0)}</td>
                    <td className="num">{pesos(d.valores.totalSaldoPagar ?? 0)}</td>
                    <td className="num">{pesos(d.valores.totalSaldoFavor ?? 0)}</td>
                    <td className="num">{pesos(d.valores.anticipoSiguiente ?? 0)}</td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      <button className="secundario" onClick={() => setEdicion({ id: d.id, anioGravable: String(d.anioGravable), valores: { ...d.valores } })}>Ver / editar</button>{" "}
                      {d.tieneArchivo && <button className="secundario" onClick={() => descargar(`/historico/${d.id}/archivo`, (d.nombreArchivo ?? "declaracion.pdf").split("/").pop()!)}>PDF</button>}{" "}
                      <button className="peligro" onClick={() => eliminar(d)}>Eliminar</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {error && <p className="error">{error}</p>}
      </section>

      {edicion && (
        <section className="tarjeta">
          <h2>{edicion.id ? "Declaración del año gravable " + edicion.anioGravable : "Agregar declaración digitando sus valores"}</h2>
          <p className="nota">Copia los valores del formulario presentado. Solo son necesarios los que usa el año siguiente: patrimonio, impuesto neto, anticipo para el año siguiente y total saldo a favor.</p>
          <div className="fila">
            <div>
              <label>Año gravable</label>
              <input type="number" min={2015} max={2100} value={edicion.anioGravable} onChange={(e) => setEdicion({ ...edicion, anioGravable: e.target.value })} />
            </div>
          </div>
          <div className="fila" style={{ marginTop: 8 }}>
            {CAMPOS.map(([c, etiqueta]) => (
              <div key={c}>
                <label>{etiqueta}</label>
                <input type="number" min={0} step={1000} value={edicion.valores[c] ?? 0} onChange={(e) => setEdicion({ ...edicion, valores: { ...edicion.valores, [c]: Number(e.target.value) } })} />
              </div>
            ))}
          </div>
          <div style={{ marginTop: 12 }}>
            <button onClick={guardarEdicion}>Guardar</button>{" "}
            <button className="secundario" onClick={() => setEdicion(null)}>Cancelar</button>
          </div>
        </section>
      )}

      <section className="tarjeta">
        <h2>Agregar declaraciones presentadas</h2>
        <p className="nota">
          Sube el PDF del Formulario 210 que descargas de la DIAN (MUISCA → Consultar formularios), uno o varios a la vez, o un ZIP. Se reconocen las
          versiones del formulario desde el año gravable 2018. El año se detecta solo; si no se puede, indícalo y vuelve a subirlo.
        </p>
        <div className="fila">
          <div>
            <label>Año gravable (opcional, solo para un formulario)</label>
            <input type="number" min={2015} max={2100} placeholder="Detectar" value={anioForzado} onChange={(e) => setAnioForzado(e.target.value)} />
          </div>
          <div>
            <label>Contraseña del PDF (si tiene)</label>
            <input type="password" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
        </div>
        <div className="zona-carga" style={{ marginTop: 12 }} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); subir(e.dataTransfer.files); }}>
          {cargando ? "Procesando…" : <>Arrastra aquí tus declaraciones o <input ref={archivo} type="file" multiple accept=".pdf,.zip" style={{ width: "auto" }} onChange={(e) => subir(e.target.files)} /></>}
        </div>
        {resultados.map((r, i) => (
          <div key={i} className={`alerta ${ESTADO_CARGA[r.estado] === "error" || r.estado === "error" ? "error" : ""}`}>
            <strong>{r.archivo.split("/").pop()}</strong>: {r.mensaje}
            {r.diferencias && r.diferencias.length > 0 && (
              <div className="nota">
                Diferencias con lo calculado en MiDeclaración: {r.diferencias.map((x) => `${ETIQUETA[x.campo] ?? x.campo} ${pesos(x.calculado)} → ${pesos(x.presentado)}`).join("; ")}
              </div>
            )}
            {r.diferencias && r.diferencias.length === 0 && <div className="nota ok">Coincide con lo calculado en MiDeclaración.</div>}
          </div>
        ))}
        <p style={{ marginTop: 12 }}>
          <button className="secundario" onClick={() => setEdicion({ anioGravable: String(new Date().getFullYear() - 1), valores: {} })}>No tengo el PDF: digitar los valores</button>
        </p>
      </section>
    </>
  );
}
