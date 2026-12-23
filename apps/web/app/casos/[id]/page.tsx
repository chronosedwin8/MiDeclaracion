"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, descargar, pesos, sesion } from "../../../lib/api";
import { PasoPreguntas, type Pregunta } from "./preguntas";

interface Hecho { categoria: string; valor: number; descripcion: string; entidad: { nit?: string; nombre?: string } }
interface Extraccion { nombreArchivo: string; tipo: string; anioGravable?: number; hechos: Hecho[]; advertencias: string[] }
interface Documento { id: string; nombreArchivo: string; estado: string; tipo?: string; error?: string; passwordRequerida: boolean; extracciones: Extraccion[] }
interface Fuente { clave: string; categoria: string; valor: number; origen: string; documento: string; entidad: { nombre?: string; nit?: string } }
interface Mensaje { codigo: string; severidad: string; mensaje: string }
interface Resultado {
  bloqueos: Mensaje[];
  alertas: Mensaje[];
  liquidacion: { totalSaldoAPagar: number; totalSaldoAFavor: number; impuestoNetoRenta: number; impuestoGananciasOcasionales: number; retenciones: number; anticipo: { anticipo: number } };
  beneficioAuditoria: { aplica: boolean; motivo: string };
  renglones: { numero: number; seccion: string; concepto: string; valor: number }[];
  conciliacion: { alertas: Mensaje[]; preguntas: Pregunta[]; usadas: Fuente[] };
}
type TipoDep = "hijo_menor_18" | "hijo_18_23_estudiante" | "hijo_discapacidad" | "conyuge_dependiente" | "padre_hermano_dependiente";
interface Respuestas {
  perfil?: { declaracionesPrevias?: number; residente?: boolean };
  clasificacionIngresos?: Record<string, string>;
  dependientes?: { id: string; tipo: TipoDep; cumpleRequisitos: boolean }[];
  activos?: { tipo: string; descripcion: string; valorFiscal?: number; costoFiscal?: number; avaluoCatastral?: number; participacionPb?: number }[];
  excluir?: string[];
  valores?: Record<string, number>;
  saldoFavorSolicitado?: boolean;
  costos?: { trabajoNoLaboral?: number; capital?: number; noLaboral?: number };
  costosDetalle?: Record<string, Record<string, number>>;
  inmuebleDetalle?: { compra?: number; mejoras?: number };
}

const TIPOS_DOC: Record<string, string> = {
  EXOGENA: "Información exógena", CERTIFICADO_220: "Certificado de ingresos y retenciones (220)", DECLARACION_210: "Declaración anterior (210)", CERTIFICADO_HIPOTECARIO: "Crédito de vivienda",
  CERTIFICADO_CESANTIAS: "Fondo de cesantías", CERTIFICADO_BANCARIO: "Certificado bancario", CERTIFICADO_RETENCION: "Certificado de retención", AVALUO_VEHICULO: "Avalúo de vehículo", RUT: "RUT", RESUMEN_TERCERO: "Resumen de otra herramienta", ZIP: "Archivo ZIP", OTRO: "No reconocido",
};
const TIPOS_DEP: [TipoDep, string][] = [["hijo_menor_18", "Hijo menor de 18 años"], ["hijo_18_23_estudiante", "Hijo de 18 a 23 años que estudia"], ["hijo_discapacidad", "Hijo con discapacidad"], ["conyuge_dependiente", "Cónyuge o compañero dependiente"], ["padre_hermano_dependiente", "Padre, madre o hermano dependiente"]];
const VALORES: [string, string][] = [["salario_promedio_6m", "Salario mensual promedio de los últimos 6 meses (exención de cesantías)"], ["gmf", "GMF (4×1000) pagado en el año"], ["medicina_prepagada", "Medicina prepagada / pólizas de salud"], ["intereses_icetex", "Intereses de crédito ICETEX"], ["afc_fpv", "Aportes voluntarios AFC / pensiones voluntarias"]];

export default function CasoPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [paso, setPaso] = useState<"documentos" | "preguntas" | "resultado">("documentos");
  const [anio, setAnio] = useState<number>();
  const [docs, setDocs] = useState<Documento[]>([]);
  const [resp, setResp] = useState<Respuestas>({});
  const [res, setRes] = useState<Resultado | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const [passwords, setPasswords] = useState<Record<string, string>>({});
  const archivo = useRef<HTMLInputElement>(null);

  const recargarDocs = useCallback(() => api<Documento[]>(`/casos/${id}/documentos`).then(setDocs), [id]);

  useEffect(() => {
    if (!sesion.token()) { router.push("/ingresar"); return; }
    api<{ anioGravable: number; respuestas: Respuestas }>(`/casos/${id}`).then((c) => { setAnio(c.anioGravable); setResp(c.respuestas ?? {}); }).catch((e) => setError(e.message));
    recargarDocs().catch(() => {});
  }, [id, router, recargarDocs]);

  useEffect(() => {
    if (!docs.some((d) => d.estado === "CARGADO")) return;
    const t = setTimeout(() => recargarDocs().catch(() => {}), 1500);
    return () => clearTimeout(t);
  }, [docs, recargarDocs]);

  async function subir(files: FileList | null) {
    if (!files) return;
    setError("");
    for (const f of Array.from(files)) {
      const fd = new FormData();
      fd.append("archivo", f);
      try { await api(`/casos/${id}/documentos`, { method: "POST", body: fd }); } catch (e) { setError(`${f.name}: ${(e as Error).message}`); }
    }
    if (archivo.current) archivo.current.value = "";
    await recargarDocs();
  }

  async function enviarPassword(docId: string) {
    try { await api(`/casos/${id}/documentos/${docId}/password`, { method: "POST", json: { password: passwords[docId] ?? "" } }); await recargarDocs(); } catch (e) { setError((e as Error).message); }
  }

  async function liquidar(r: Respuestas = resp) {
    setCargando(true);
    setError("");
    try {
      await api(`/casos/${id}/respuestas`, { method: "PUT", json: r });
      const out = await api<Resultado>(`/casos/${id}/liquidar`, { method: "POST" });
      setRes(out);
      return out;
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCargando(false);
    }
  }

  const actualizar = (cambio: Partial<Respuestas>) => setResp((r) => ({ ...r, ...cambio }));
  const preguntas = res?.conciliacion.preguntas ?? [];
  const hay = (prefijo: string) => preguntas.some((p) => p.id.startsWith(prefijo));

  return (
    <>
      <h1>Declaración de renta — año gravable {anio ?? "…"}</h1>
      <div className="pasos">
        {(["documentos", "preguntas", "resultado"] as const).map((p, i) => (
          <button key={p} className={paso === p ? "activo" : ""} onClick={async () => { if (p !== "documentos" && !res) await liquidar(); setPaso(p); }}>{i + 1}. {p[0]!.toUpperCase() + p.slice(1)}</button>
        ))}
      </div>
      {error && <p className="error">{error}</p>}

      {paso === "documentos" && (
        <section className="tarjeta">
          <h2>Sube tus documentos</h2>
          <p className="nota">Empieza por el reporte de información exógena (Excel descargado de MUISCA → "Consultar información reportada por terceros") y tu declaración del año anterior (si ya está en tu <Link href="/historico">histórico</Link> se toma de allí automáticamente). Luego certificados de ingresos (220), bancos, crédito de vivienda, cesantías, pensiones voluntarias, etc. Puedes subir PDF, Excel o ZIP.</p>
          <div className="zona-carga" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); subir(e.dataTransfer.files); }}>
            Arrastra aquí tus archivos o <input ref={archivo} type="file" multiple accept=".pdf,.xlsx,.xls,.zip" style={{ width: "auto" }} onChange={(e) => subir(e.target.files)} />
          </div>
          <table style={{ marginTop: 16 }}>
            <thead><tr><th>Archivo</th><th>Tipo</th><th>Estado</th><th className="num">Datos</th><th /></tr></thead>
            <tbody>
              {docs.map((d) => (
                <tr key={d.id}>
                  <td>{d.nombreArchivo}
                    {d.extracciones.flatMap((x) => x.advertencias.filter((a) => !a.startsWith("Fila de exógena")).map((a) => <div key={a} className="nota">⚠ {a}</div>))}
                    {d.passwordRequerida && (
                      <div className="fila"><input type="password" placeholder="Contraseña del PDF" value={passwords[d.id] ?? ""} onChange={(e) => setPasswords({ ...passwords, [d.id]: e.target.value })} /><button onClick={() => enviarPassword(d.id)}>Abrir</button></div>
                    )}
                  </td>
                  <td>{TIPOS_DOC[d.tipo ?? ""] ?? d.tipo ?? "…"}</td>
                  <td><span className={`chip ${d.estado === "ERROR" ? "error" : d.estado === "EXTRAIDO" ? "ok" : ""}`}>{d.estado === "CARGADO" ? "Analizando…" : d.estado === "EXTRAIDO" ? "Listo" : "Revisar"}</span></td>
                  <td className="num">{d.extracciones.reduce((a, x) => a + x.hechos.length, 0)}</td>
                  <td><button className="secundario" onClick={async () => { await api(`/casos/${id}/documentos/${d.id}`, { method: "DELETE" }); await recargarDocs(); }}>Quitar</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          <p><button disabled={!docs.length || cargando} onClick={async () => { if (await liquidar()) setPaso("preguntas"); }}>Analizar y continuar</button></p>
        </section>
      )}

      {paso === "preguntas" && (
        <section className="tarjeta">
          <PasoPreguntas
            casoId={id}
            preguntas={preguntas}
            usadas={res?.conciliacion.usadas ?? []}
            resp={resp}
            actualizar={actualizar}
            hijos={
              <>
                <h3 style={{ marginTop: 20 }}>Dependientes económicos</h3>
                {preguntas.filter((p) => p.id === "dependientes").map((p) => <p key={p.id} className="nota">{p.texto}</p>)}
                {(resp.dependientes ?? []).map((d, i) => (
                  <div className="fila" key={i}>
                    <div><label>Nombre</label><input value={d.id} onChange={(e) => { const l = [...(resp.dependientes ?? [])]; l[i] = { ...d, id: e.target.value }; actualizar({ dependientes: l }); }} /></div>
                    <div><label>Tipo</label><select value={d.tipo} onChange={(e) => { const l = [...(resp.dependientes ?? [])]; l[i] = { ...d, tipo: e.target.value as TipoDep }; actualizar({ dependientes: l }); }}>{TIPOS_DEP.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></div>
                    <div><label><input type="checkbox" checked={d.cumpleRequisitos} onChange={(e) => { const l = [...(resp.dependientes ?? [])]; l[i] = { ...d, cumpleRequisitos: e.target.checked }; actualizar({ dependientes: l }); }} />Depende de mí económicamente y nadie más lo incluye en su declaración</label></div>
                    <div><button className="secundario" onClick={() => actualizar({ dependientes: (resp.dependientes ?? []).filter((_, j) => j !== i) })}>Quitar</button></div>
                  </div>
                ))}
                <button className="secundario" onClick={() => actualizar({ dependientes: [...(resp.dependientes ?? []), { id: "", tipo: "hijo_menor_18", cumpleRequisitos: true }] })}>Agregar dependiente</button>

                <details style={{ marginTop: 20 }}>
                  <summary><strong>Otros valores que no están en tus documentos</strong> <span className="nota">(opcional)</span></summary>
                  <div className="fila">
                    {VALORES.filter(([k]) => k !== "salario_promedio_6m" || !hay("salario_promedio")).map(([k, t]) => (
                      <div key={k}><label>{t}</label><input type="number" min={0} value={resp.valores?.[k] ?? ""} onChange={(e) => { const v = { ...resp.valores }; if (e.target.value === "") delete v[k]; else v[k] = Number(e.target.value); actualizar({ valores: v }); }} /></div>
                    ))}
                  </div>
                </details>
              </>
            }
          />

          <h2 style={{ marginTop: 20 }}>Información usada</h2>
          <p className="nota">Desmarca lo que no te corresponda (por ejemplo, un producto que no es tuyo).</p>
          <table>
            <tbody>
              {[...new Map((res?.conciliacion.usadas ?? []).filter((f) => !f.categoria.startsWith("tope_")).map((f) => [f.clave, f])).values()].map((f) => (
                <tr key={f.clave}>
                  <td><input type="checkbox" checked={!(resp.excluir ?? []).includes(f.clave)} onChange={(e) => actualizar({ excluir: e.target.checked ? (resp.excluir ?? []).filter((c) => c !== f.clave) : [...(resp.excluir ?? []), f.clave] })} /></td>
                  <td>{f.categoria.replace(/_/g, " ")}</td>
                  <td>{f.entidad.nombre ?? f.entidad.nit}</td>
                  <td className="nota">{f.origen}</td>
                  <td className="num">{pesos((res?.conciliacion.usadas ?? []).filter((u) => u.clave === f.clave).reduce((a, u) => a + u.valor, 0))}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p><button disabled={cargando} onClick={async () => { if (await liquidar()) setPaso("resultado"); }}>{cargando ? "Calculando…" : "Calcular mi declaración"}</button></p>
        </section>
      )}

      {paso === "resultado" && res && (
        <>
          <section className="tarjeta">
            {res.bloqueos.length > 0 ? (
              <>
                <h2 className="error">Este caso está fuera del alcance del servicio</h2>
                {res.bloqueos.map((b) => <div key={b.codigo} className="alerta error">{b.mensaje}</div>)}
              </>
            ) : (
              <>
                <div className="resultado">{res.liquidacion.totalSaldoAPagar > 0 ? `Pagas ${pesos(res.liquidacion.totalSaldoAPagar)}` : res.liquidacion.totalSaldoAFavor > 0 ? `Saldo a favor de ${pesos(res.liquidacion.totalSaldoAFavor)}` : "Sin saldo a pagar ni a favor"}</div>
                <p className="nota">Impuesto neto de renta {pesos(res.liquidacion.impuestoNetoRenta)} · Retenciones {pesos(res.liquidacion.retenciones)} · Anticipo para el próximo año {pesos(res.liquidacion.anticipo.anticipo)}</p>
                <p className="nota">Beneficio de auditoría: {res.beneficioAuditoria.motivo}</p>
              </>
            )}
            <div className="fila">
              <button onClick={() => descargar(`/casos/${id}/descargas/borrador.pdf`, `borrador-210-${anio}.pdf`)}>Borrador 210 (PDF)</button>
              <button className="secundario" onClick={() => descargar(`/casos/${id}/descargas/guia.md`, `guia-muisca-${anio}.md`)}>Guía MUISCA</button>
              <button className="secundario" onClick={() => descargar(`/casos/${id}/descargas/papeles.xlsx`, `papeles-trabajo-${anio}.xlsx`)}>Papeles de trabajo (Excel)</button>
            </div>
          </section>
          {[...res.alertas, ...res.conciliacion.alertas.filter((a) => a.severidad !== "info")].length > 0 && (
            <section className="tarjeta">
              <h2>Revisa antes de presentar</h2>
              {[...res.alertas, ...res.conciliacion.alertas.filter((a) => a.severidad !== "info")].map((a, i) => <div key={i} className={`alerta ${a.severidad}`}>{a.mensaje}</div>)}
            </section>
          )}
          <section className="tarjeta">
            <h2>Formulario 210</h2>
            <table>
              <thead><tr><th className="num">Renglón</th><th>Concepto</th><th className="num">Valor</th></tr></thead>
              <tbody>
                {res.renglones.filter((r) => r.valor !== 0).map((r) => (
                  <tr key={r.numero}><td className="num">{r.numero}</td><td><span className="nota">{r.seccion} · </span>{r.concepto}</td><td className="num">{r.numero === 138 ? r.valor : pesos(r.valor)}</td></tr>
                ))}
              </tbody>
            </table>
            <p className="nota">Los renglones que no aparecen van en cero.</p>
          </section>
          <section className="tarjeta">
            <button className="peligro" onClick={async () => { if (confirm("¿Borrar esta declaración y sus documentos?")) { await api(`/casos/${id}`, { method: "DELETE" }); router.push("/casos"); } }}>Borrar esta declaración</button>
          </section>
        </>
      )}
    </>
  );
}
