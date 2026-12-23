"use client";
import { useEffect, useState } from "react";
import { api, pesos } from "../../../lib/api";

export interface Pregunta { id: string; texto: string; tipo: string; clave?: string; opciones?: string[]; valorSugerido?: unknown; titulo?: string; ayuda?: string }
type Activo = { tipo: string; descripcion: string; valorFiscal?: number; costoFiscal?: number; avaluoCatastral?: number; participacionPb?: number };
export interface RespuestasPreguntas {
  perfil?: { declaracionesPrevias?: number; residente?: boolean };
  clasificacionIngresos?: Record<string, string>;
  activos?: Activo[];
  valores?: Record<string, number>;
  saldoFavorSolicitado?: boolean;
  costos?: { trabajoNoLaboral?: number; capital?: number; noLaboral?: number };
  /** Detalle de costos por partida (solo para la interfaz; el cálculo usa el total). */
  costosDetalle?: Record<string, Record<string, number>>;
  /** Compra y mejoras del inmueble (solo para la interfaz; el cálculo usa el costo fiscal). */
  inmuebleDetalle?: { compra?: number; mejoras?: number };
}

/** Opciones de clasificación en palabras sencillas. */
const OPCIONES_INGRESO: Record<string, string> = {
  trabajo_no_laboral: "Un trabajo o servicio que hice como independiente (honorarios, servicios)",
  capital: "El arriendo de un inmueble, intereses o regalías",
  no_laboral: "La venta de algo u otro ingreso",
  trabajo: "Salario o pago de un empleador",
  ignorar: "No lo reconozco o no es mío",
};
const PARTIDAS_COSTOS: Record<string, [string, string][]> = {
  capital: [["administracion", "Administración"], ["predial", "Impuesto predial"], ["comision", "Comisión de la inmobiliaria"], ["reparaciones", "Reparaciones y seguros"]],
  trabajoNoLaboral: [["gastos", "Gastos con factura para prestar el servicio"]],
  noLaboral: [["costos", "Costo de lo vendido y gastos con factura"]],
};

interface Sugerencia { preguntaId: string; opcion: string | null; valor: number | null; explicacion: string; confianza: "alta" | "media" | "baja"; datoFaltante: string | null }
interface Sugerencias { resumen: string; sugerencias: Sugerencia[]; revisar: string[] }

interface Props {
  casoId: string;
  preguntas: Pregunta[];
  /** Fuentes usadas, para mostrar de nuevo las clasificaciones ya respondidas. */
  usadas: { clave: string; valor: number; entidad: { nombre?: string; nit?: string } }[];
  resp: RespuestasPreguntas;
  actualizar: (cambio: Partial<RespuestasPreguntas>) => void;
  hijos?: React.ReactNode;
}

const OPCIONES = ["trabajo", "trabajo_no_laboral", "capital", "no_laboral", "ignorar"];
const TITULO_COSTOS: Record<string, string> = { capital: "Gastos de tus arriendos", trabajoNoLaboral: "Gastos para prestar tus servicios", noLaboral: "Gastos de tus otros ingresos" };

/**
 * La conciliación deja de preguntar lo que ya está respondido; estas tarjetas lo vuelven a mostrar para que la persona
 * pueda revisarlo o corregirlo.
 */
function yaRespondidas(preguntas: Pregunta[], resp: RespuestasPreguntas, usadas: Props["usadas"]): Pregunta[] {
  const hay = (prefijo: string) => preguntas.some((p) => p.id === prefijo || p.id.startsWith(`${prefijo}:`));
  const out: Pregunta[] = [];
  for (const [clave] of Object.entries(resp.clasificacionIngresos ?? {})) {
    if (preguntas.some((p) => p.clave === clave)) continue;
    const f = usadas.find((u) => u.clave === clave);
    const quien = f ? (f.entidad.nombre ?? f.entidad.nit) : undefined;
    out.push({ id: `clasif:${clave}`, clave, tipo: "clasificacion", titulo: quien ? `¿Por qué te pagó ${quien}?` : "Ingreso reportado por la DIAN", texto: f ? `Reportado por ${pesos(f.valor)}.` : "Ya no se incluye en la declaración.", opciones: OPCIONES });
  }
  for (const [k, v] of Object.entries(resp.costos ?? {}))
    if (v !== undefined && !hay(`costos:${k}`)) out.push({ id: `costos:${k}`, tipo: "valor", titulo: TITULO_COSTOS[k] ?? "Gastos", texto: "¿Pagaste gastos para obtener estos ingresos?" });
  if (resp.activos?.some((a) => a.tipo === "inmueble") && !hay("inmueble")) out.push({ id: "inmueble:respondido", tipo: "valor", titulo: "Tu inmueble", texto: "Costo fiscal, avalúo catastral y tu porcentaje de propiedad." });
  if (resp.activos?.some((a) => a.tipo === "vehiculo") && !hay("vehiculo")) out.push({ id: "vehiculo", tipo: "valor", titulo: "Tu vehículo", texto: "Su valor en la declaración es el precio de compra, no el avalúo." });
  if (resp.valores?.salario_promedio_6m !== undefined && !hay("salario_promedio")) out.push({ id: "salario_promedio", tipo: "valor", titulo: "Tu salario promedio de los últimos 6 meses", texto: "Define cuánto de tus cesantías queda exento." });
  if (resp.saldoFavorSolicitado !== undefined && !hay("saldo_favor")) out.push({ id: "saldo_favor", tipo: "confirmacion", titulo: "El saldo a favor del año anterior", texto: "¿Ya lo pediste en devolución o compensación?" });
  if (resp.perfil?.declaracionesPrevias !== undefined && !hay("declaraciones_previas")) out.push({ id: "declaraciones_previas", tipo: "valor", titulo: "Tus declaraciones anteriores", texto: "¿Cuántas declaraciones de renta presentaste antes de esta?" });
  return out;
}

export function PasoPreguntas({ casoId, preguntas, usadas, resp, actualizar, hijos }: Props) {
  const inmueble = resp.activos?.find((a) => a.tipo === "inmueble");
  const vehiculo = resp.activos?.find((a) => a.tipo === "vehiculo");
  const fijarActivo = (tipo: string, datos: Partial<Activo>) => {
    const otros = (resp.activos ?? []).filter((a) => a.tipo !== tipo);
    const previo = (resp.activos ?? []).find((a) => a.tipo === tipo);
    actualizar({ activos: [...otros, { tipo, descripcion: tipo === "vehiculo" ? "Vehículo" : "Inmueble", ...previo, ...datos }] });
  };

  /** Aplica una respuesta (del usuario, de la sugerencia de la app o del asistente) a la pregunta. */
  function aplicar(p: Pregunta, r: { opcion?: string | null; valor?: number | null }) {
    const v = r.valor ?? undefined;
    if (p.id.startsWith("clasif:") && p.clave && r.opcion) actualizar({ clasificacionIngresos: { ...resp.clasificacionIngresos, [p.clave]: r.opcion } });
    else if (p.id.startsWith("costos:") && v !== undefined) {
      const k = p.id.slice(7) as keyof NonNullable<RespuestasPreguntas["costos"]>;
      actualizar({ costos: { ...resp.costos, [k]: v } });
    } else if (p.id.startsWith("inmueble:") && v !== undefined) fijarActivo("inmueble", { costoFiscal: v, avaluoCatastral: inmueble?.avaluoCatastral ?? (p.valorSugerido as number | undefined) });
    else if (p.id === "vehiculo" && v !== undefined) fijarActivo("vehiculo", { valorFiscal: v });
    else if (p.id === "salario_promedio" && v !== undefined) actualizar({ valores: { ...resp.valores, salario_promedio_6m: v } });
    else if (p.id === "declaraciones_previas" && v !== undefined) actualizar({ perfil: { ...resp.perfil, declaracionesPrevias: v } });
  }

  function respondida(p: Pregunta): boolean {
    if (p.id.startsWith("clasif:")) return !!(p.clave && resp.clasificacionIngresos?.[p.clave]);
    if (p.id.startsWith("costos:")) return resp.costos?.[p.id.slice(7) as "capital"] !== undefined;
    if (p.id.startsWith("inmueble")) return !!inmueble?.costoFiscal;
    if (p.id === "vehiculo") return !!vehiculo?.valorFiscal;
    if (p.id === "salario_promedio") return resp.valores?.salario_promedio_6m !== undefined;
    if (p.id === "declaraciones_previas") return resp.perfil?.declaracionesPrevias !== undefined;
    if (p.id === "saldo_favor") return resp.saldoFavorSolicitado !== undefined;
    return false;
  }

  const respondibles = [...preguntas, ...yaRespondidas(preguntas, resp, usadas)].filter((p) => p.tipo !== "documento" && p.id !== "dependientes" && !(p.tipo === "clasificacion" && !p.clave));
  const pendientesDoc = preguntas.filter((p) => p.tipo === "documento" || (p.tipo === "clasificacion" && !p.clave));
  const hechas = respondibles.filter(respondida).length;
  const conSugerencia = respondibles.filter((p) => !respondida(p) && (p.valorSugerido !== undefined && p.valorSugerido !== null));

  function aceptarSugerencias() {
    for (const p of conSugerencia) {
      if (p.id.startsWith("clasif:")) aplicar(p, { opcion: String(p.valorSugerido) });
      else if (p.id.startsWith("inmueble:")) continue; // el avalúo no es el costo: lo debe confirmar la persona
      else aplicar(p, { valor: Number(p.valorSugerido) });
    }
  }

  return (
    <>
      <div className="fila" style={{ alignItems: "center" }}>
        <div>
          <h2 style={{ margin: 0 }}>Responde lo que falta</h2>
          <p className="nota" style={{ margin: "4px 0 0" }}>{respondibles.length ? `${hechas} de ${respondibles.length} respondidas` : "No hay preguntas pendientes."}</p>
        </div>
        {conSugerencia.length > 0 && (
          <div style={{ flex: "0 0 auto" }}><button className="secundario" onClick={aceptarSugerencias}>Usar las sugerencias de la app</button></div>
        )}
      </div>

      <Asistente casoId={casoId} preguntas={preguntas} aplicar={aplicar} />

      {respondibles.map((p) => (
        <div key={p.id} className="tarjeta" style={{ marginTop: 12, borderColor: respondida(p) ? "var(--verde)" : undefined }}>
          <div className="fila" style={{ alignItems: "baseline" }}>
            <h3 style={{ margin: 0 }}>{p.titulo ?? p.texto}</h3>
            {respondida(p) && <span className="chip ok" style={{ flex: "0 0 auto" }}>Respondida</span>}
          </div>
          {p.titulo && <p style={{ margin: "6px 0" }}>{p.texto}</p>}
          {p.ayuda && <details><summary className="nota">¿Por qué te lo preguntamos?</summary><p className="nota">{p.ayuda}</p></details>}
          <div style={{ marginTop: 8 }}>{control(p)}</div>
        </div>
      ))}

      {hijos}

      {pendientesDoc.length > 0 && (
        <>
          <h3 style={{ marginTop: 20 }}>Te falta</h3>
          {pendientesDoc.map((p) => <div key={p.id} className="alerta">{p.texto}</div>)}
        </>
      )}
    </>
  );

  function control(p: Pregunta) {
    if (p.id.startsWith("clasif:") && p.clave) {
      const actual = resp.clasificacionIngresos?.[p.clave];
      return (
        <div>
          {(p.opciones ?? []).map((o) => (
            <label key={o} style={{ display: "block", color: "var(--texto)", fontWeight: actual === o ? 600 : 400 }}>
              <input type="radio" name={p.id} checked={actual === o} onChange={() => aplicar(p, { opcion: o })} /> {OPCIONES_INGRESO[o] ?? o}
              {!actual && o === p.valorSugerido && <span className="chip" style={{ marginLeft: 6 }}>Sugerida</span>}
            </label>
          ))}
        </div>
      );
    }
    if (p.id.startsWith("costos:")) {
      const k = p.id.slice(7) as keyof NonNullable<RespuestasPreguntas["costos"]>;
      const partidas = PARTIDAS_COSTOS[k] ?? [];
      const primera = partidas[0]![0];
      const total = resp.costos?.[k];
      // El detalle por partida marca "Sí tuve" aunque aún sume 0; un total sin detalle (respuestas anteriores) va en la primera partida.
      const guardado = resp.costosDetalle?.[k];
      const detalle = guardado && Object.keys(guardado).length ? guardado : total ? { [primera]: total } : {};
      const tuvo = Object.keys(detalle).length ? true : total === 0 ? false : undefined;
      // En el detalle, "<partida>@mes" = 1 marca un valor mensual y "@meses" dice cuántos meses se pagaron (12 si no se indica).
      const meses = detalle["@meses"] ?? 12;
      const mensual = (id: string) => detalle[`${id}@mes`] === 1;
      const hayMensual = partidas.some(([id]) => mensual(id));
      const anual = (d: Record<string, number>) => {
        const m = d["@meses"] ?? 12;
        return partidas.reduce((a, [id]) => a + (d[id] || 0) * (d[`${id}@mes`] === 1 ? m : 1), 0);
      };
      const fijar = (cambio: Record<string, number | undefined>) => {
        const d: Record<string, number> = { ...detalle };
        for (const [c, v] of Object.entries(cambio)) if (v === undefined) delete d[c]; else d[c] = v;
        actualizar({ costosDetalle: { ...resp.costosDetalle, [k]: d }, costos: { ...resp.costos, [k]: anual(d) } });
      };
      return (
        <>
          <div className="fila">
            <div style={{ flex: "0 0 auto" }}><button className={tuvo === false ? "" : "secundario"} onClick={() => actualizar({ costos: { ...resp.costos, [k]: 0 }, costosDetalle: { ...resp.costosDetalle, [k]: {} } })}>No tuve gastos</button></div>
            <div style={{ flex: "0 0 auto" }}><button className={tuvo ? "" : "secundario"} onClick={() => { if (!tuvo) actualizar({ costosDetalle: { ...resp.costosDetalle, [k]: { [primera]: 0 } }, costos: { ...resp.costos, [k]: 0 } }); }}>Sí tuve</button></div>
          </div>
          {tuvo && (
            <>
              <p className="nota" style={{ margin: "10px 0 0" }}>Para cada gasto, escribe el valor y elige si es lo que pagaste <strong>en todo el año</strong> o lo que pagabas <strong>cada mes</strong>. Nosotros calculamos el total del año.</p>
              <div className="fila" style={{ marginTop: 4 }}>
                {partidas.map(([id, etiqueta]) => (
                  <div key={id}>
                    <label>{etiqueta}</label>
                    <input type="number" min={0} value={detalle[id] || ""} onChange={(e) => fijar({ [id]: Number(e.target.value) })} />
                    <select aria-label={`Periodo de ${etiqueta}`} value={mensual(id) ? "mes" : "anio"} onChange={(e) => fijar({ [`${id}@mes`]: e.target.value === "mes" ? 1 : undefined })} style={{ marginTop: 4 }}>
                      <option value="anio">en todo el año</option>
                      <option value="mes">cada mes</option>
                    </select>
                  </div>
                ))}
              </div>
              <div className="fila" style={{ marginTop: 8 }}>
                {hayMensual && (
                  <div style={{ flex: "0 0 180px" }}>
                    <label>Meses que pagaste</label>
                    <input type="number" min={1} max={12} value={meses} onChange={(e) => fijar({ "@meses": Math.min(12, Math.max(1, Number(e.target.value) || 12)) })} />
                  </div>
                )}
                <div>
                  <label>Total del año</label>
                  <input readOnly value={pesos(anual(detalle))} />
                </div>
              </div>
              {(() => {
                const ingreso = Number(/por ([\d.]+)/.exec(p.texto)?.[1]?.replace(/\./g, "")) || 0;
                return ingreso > 0 && anual(detalle) > ingreso ? <div className="alerta">Los gastos del año ({pesos(anual(detalle))}) superan los ingresos ({pesos(ingreso)}). Revisa si escribiste un valor mensual como si fuera del año.</div> : null;
              })()}
            </>
          )}
        </>
      );
    }
    if (p.id.startsWith("inmueble")) {
      const d = resp.inmuebleDetalle ?? {};
      const fijar = (cambio: Partial<NonNullable<RespuestasPreguntas["inmuebleDetalle"]>>) => {
        const n = { ...d, ...cambio };
        actualizar({ inmuebleDetalle: n });
        const costo = (n.compra ?? 0) + (n.mejoras ?? 0);
        fijarActivo("inmueble", { costoFiscal: costo || undefined, avaluoCatastral: inmueble?.avaluoCatastral ?? (p.valorSugerido as number | undefined) });
      };
      return (
        <div className="fila">
          <div><label>Precio de compra (escritura)</label><input type="number" min={0} value={d.compra ?? inmueble?.costoFiscal ?? ""} onChange={(e) => fijar({ compra: Number(e.target.value) })} /></div>
          <div><label>Mejoras o remodelaciones</label><input type="number" min={0} value={d.mejoras ?? ""} onChange={(e) => fijar({ mejoras: Number(e.target.value) })} /></div>
          <div><label>Avalúo catastral</label><input type="number" min={0} placeholder={p.valorSugerido ? String(p.valorSugerido) : ""} value={inmueble?.avaluoCatastral ?? ""} onChange={(e) => fijarActivo("inmueble", { avaluoCatastral: Number(e.target.value) })} /></div>
          <div><label>Tu porcentaje</label><input type="number" min={1} max={100} value={(inmueble?.participacionPb ?? 10000) / 100} onChange={(e) => fijarActivo("inmueble", { participacionPb: Math.round(Number(e.target.value) * 100) })} /></div>
        </div>
      );
    }
    if (p.id === "vehiculo") {
      return (
        <div className="fila">
          <div><label>Precio de compra</label><input type="number" min={0} value={vehiculo?.valorFiscal ?? ""} onChange={(e) => fijarActivo("vehiculo", { valorFiscal: Number(e.target.value) })} /></div>
        </div>
      );
    }
    if (p.id === "salario_promedio") {
      const sug = Number(p.valorSugerido) || undefined;
      return (
        <div className="fila">
          {sug && <div style={{ flex: "0 0 auto" }}><button className={resp.valores?.salario_promedio_6m === sug ? "" : "secundario"} onClick={() => aplicar(p, { valor: sug })}>Sí, unos {pesos(sug)}</button></div>}
          <div><label>{sug ? "No, fue otro valor" : "Salario mensual promedio"}</label><input type="number" min={0} value={resp.valores?.salario_promedio_6m ?? ""} onChange={(e) => aplicar(p, { valor: Number(e.target.value) })} /></div>
        </div>
      );
    }
    if (p.id === "declaraciones_previas") {
      const actual = resp.perfil?.declaracionesPrevias;
      return (
        <div className="fila">
          {[[0, "Esta es la primera"], [1, "Una"], [2, "Dos"], [3, "Tres o más"]].map(([n, t]) => (
            <div key={n} style={{ flex: "0 0 auto" }}><button className={actual === n || (n === 3 && (actual ?? 0) > 3) ? "" : "secundario"} onClick={() => aplicar(p, { valor: n as number })}>{t}</button></div>
          ))}
        </div>
      );
    }
    if (p.id === "saldo_favor") {
      return (
        <div className="fila">
          <div style={{ flex: "0 0 auto" }}><button className={resp.saldoFavorSolicitado === false ? "" : "secundario"} onClick={() => actualizar({ saldoFavorSolicitado: false })}>No, úsalo en esta declaración</button></div>
          <div style={{ flex: "0 0 auto" }}><button className={resp.saldoFavorSolicitado === true ? "" : "secundario"} onClick={() => actualizar({ saldoFavorSolicitado: true })}>Sí, ya lo pedí o lo compensé</button></div>
        </div>
      );
    }
    return null;
  }
}

/** Panel del asistente con IA: autorización, sugerencias por pregunta y preguntas puntuales. */
function Asistente({ casoId, preguntas, aplicar }: { casoId: string; preguntas: Pregunta[]; aplicar: (p: Pregunta, r: { opcion?: string | null; valor?: number | null }) => void }) {
  const [estado, setEstado] = useState<{ disponible: boolean; autorizado: boolean } | null>(null);
  const [sug, setSug] = useState<Sugerencias | null>(null);
  const [aplicadas, setAplicadas] = useState<Set<string>>(new Set());
  const [chat, setChat] = useState<{ rol: "usuario" | "asistente"; texto: string }[]>([]);
  const [pregunta, setPregunta] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ disponible: boolean; autorizado: boolean }>(`/casos/${casoId}/asistente`).then(setEstado).catch(() => setEstado(null));
  }, [casoId]);
  if (!estado?.disponible) return null;

  const porId = new Map(preguntas.map((p) => [p.id, p]));
  async function ejecutar<T>(f: () => Promise<T>) {
    setOcupado(true);
    setError("");
    try { return await f(); } catch (e) { setError((e as Error).message); } finally { setOcupado(false); }
  }

  return (
    <div className="tarjeta" style={{ marginTop: 12, background: "var(--azul-claro)" }}>
      <h3 style={{ marginTop: 0 }}>Asistente con IA</h3>
      {!estado.autorizado ? (
        <>
          <p className="nota">El asistente revisa los datos extraídos de tus documentos y te sugiere cómo responder cada pregunta, explicando en qué se basa. Para hacerlo, los valores de tu caso (sin tu nombre ni tu número de documento) se envían al modelo Claude de Anthropic. Tú decides qué sugerencias aplicar.</p>
          <button onClick={() => ejecutar(async () => setEstado(await api(`/casos/${casoId}/asistente/autorizacion`, { method: "PUT", json: { autoriza: true } })))}>Autorizo usar el asistente en este caso</button>
        </>
      ) : (
        <>
          <div className="fila">
            <div style={{ flex: "0 0 auto" }}>
              <button disabled={ocupado} onClick={() => ejecutar(async () => { setSug(await api<Sugerencias>(`/casos/${casoId}/asistente/sugerencias`, { method: "POST" })); setAplicadas(new Set()); })}>{ocupado && !chat.length ? "Analizando…" : "Sugerir respuestas"}</button>
            </div>
            <div style={{ flex: "0 0 auto" }}>
              <button className="secundario" onClick={() => ejecutar(async () => { setEstado(await api(`/casos/${casoId}/asistente/autorizacion`, { method: "PUT", json: { autoriza: false } })); setSug(null); setChat([]); })}>Retirar autorización</button>
            </div>
          </div>
          {sug && (
            <>
              <p>{sug.resumen}</p>
              {sug.sugerencias.map((s) => {
                const p = porId.get(s.preguntaId);
                if (!p) return null;
                const aplicable = s.opcion !== null || s.valor !== null;
                return (
                  <div key={s.preguntaId} className="alerta" style={{ background: "white" }}>
                    <strong>{p.titulo ?? p.texto}</strong>{" "}
                    <span className={`chip ${s.confianza === "alta" ? "ok" : s.confianza === "baja" ? "error" : ""}`}>Confianza {s.confianza}</span>
                    <div>
                      {s.opcion && <>Sugerencia: <strong>{OPCIONES_INGRESO[s.opcion] ?? s.opcion}</strong>. </>}
                      {s.valor !== null && <>Sugerencia: <strong>{pesos(s.valor)}</strong>. </>}
                      {s.explicacion}
                    </div>
                    {s.datoFaltante && <div className="nota">Para confirmarlo: {s.datoFaltante}</div>}
                    {aplicable && (
                      <button className="secundario" style={{ marginTop: 6 }} disabled={aplicadas.has(s.preguntaId)} onClick={() => { aplicar(p, s); setAplicadas(new Set([...aplicadas, s.preguntaId])); }}>
                        {aplicadas.has(s.preguntaId) ? "Aplicada" : "Aplicar"}
                      </button>
                    )}
                  </div>
                );
              })}
              {sug.revisar.length > 0 && (
                <>
                  <p className="nota" style={{ marginBottom: 2 }}>También conviene revisar:</p>
                  <ul className="nota" style={{ marginTop: 0 }}>{sug.revisar.map((r, i) => <li key={i}>{r}</li>)}</ul>
                </>
              )}
            </>
          )}
          <h4 style={{ marginBottom: 4 }}>Pregúntale algo puntual</h4>
          {chat.map((m, i) => (
            <p key={i} style={{ margin: "4px 0", textAlign: m.rol === "usuario" ? "right" : "left" }}>
              <span style={{ display: "inline-block", padding: "6px 10px", borderRadius: 8, background: m.rol === "usuario" ? "var(--azul)" : "white", color: m.rol === "usuario" ? "white" : "var(--texto)", whiteSpace: "pre-wrap" }}>{m.texto}</span>
            </p>
          ))}
          <form
            className="fila"
            onSubmit={(e) => {
              e.preventDefault();
              const texto = pregunta.trim();
              if (!texto) return;
              const nuevo = [...chat, { rol: "usuario" as const, texto }].slice(-20);
              setChat(nuevo);
              setPregunta("");
              ejecutar(async () => {
                const r = await api<{ respuesta: string }>(`/casos/${casoId}/asistente/chat`, { method: "POST", json: { mensajes: nuevo } });
                setChat([...nuevo, { rol: "asistente", texto: r.respuesta }]);
              });
            }}
          >
            <div><input maxLength={2000} placeholder="Ej.: ¿qué gastos de mi arriendo puedo restar?" value={pregunta} onChange={(e) => setPregunta(e.target.value)} /></div>
            <div style={{ flex: "0 0 auto" }}><button disabled={ocupado || !pregunta.trim()}>{ocupado && chat.length ? "Pensando…" : "Preguntar"}</button></div>
          </form>
        </>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  );
}
