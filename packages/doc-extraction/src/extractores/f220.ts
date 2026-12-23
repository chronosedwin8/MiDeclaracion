import type { ExtraccionDocumento } from "@mideclaracion/doc-schemas";
import type { PdfLeido } from "../pdf.js";
import { PLANTILLA_220, aplicarPlantilla } from "../plantillas.js";
import { base, hecho } from "./comun.js";

/** Certificado de ingresos y retenciones por rentas de trabajo y de pensiones (Formulario 220). */
export function extraer220(pdf: PdfLeido, nombreArchivo: string, confianzaTipo: number): ExtraccionDocumento {
  const ex = base(nombreArchivo, "CERTIFICADO_220", confianzaTipo);
  const { valores: r, encontrados, total } = aplicarPlantilla(pdf.items, PLANTILLA_220);
  ex.metodo = "plantilla";
  ex.datos = { renglones: r };
  const conf = encontrados / total;
  const fila = (y: number) => pdf.items.filter((i) => i.pagina === 1 && Math.abs(i.y - y) <= 3).sort((a, b) => a.x - b.x);
  const anio = fila(724).map((i) => Number(i.str)).find((n) => n > 2000 && n < 2100);
  const nit = fila(675).map((i) => i.str.replace(/\D/g, "")).find((s) => s.length >= 8);
  const razon = fila(663).map((i) => i.str).join(" ").trim() || undefined;
  const empleado = fila(640).map((i) => i.str.replace(/\D/g, "")).find((s) => s.length >= 6);
  const nombreEmpleado = fila(642).map((i) => i.str).join(" ").trim() || undefined;
  ex.anioGravable = anio;
  ex.titular = { identificacion: empleado, nombre: nombreEmpleado };
  const entidad = { nit, nombre: razon };
  const v = (n: number) => r[n] ?? 0;

  // Validación: total ingresos (52) = suma de 36 a 51
  let suma = 0;
  for (let n = 36; n <= 51; n++) suma += v(n);
  if (Math.abs(suma - v(52)) > 1000) ex.advertencias.push(`El total de ingresos (renglón 52: ${v(52)}) no coincide con la suma de los renglones 36 a 51 (${suma}).`);
  if (encontrados < total) ex.advertencias.push(`Solo se ubicaron ${encontrados} de ${total} renglones del certificado; revisa los valores.`);

  const pensiones = v(50);
  const apoyosEducativos = v(51);
  ex.hechos.push(hecho("ingreso_laboral", v(52) - pensiones, "Ingresos brutos por rentas de trabajo (220, renglón 52 sin pensiones)", entidad, conf, "220:52"));
  if (pensiones > 0) ex.hechos.push(hecho("ingreso_pension", pensiones, "Pensiones de jubilación, vejez o invalidez (220, renglón 50)", entidad, conf, "220:50"));
  if (apoyosEducativos > 0) ex.hechos.push(hecho("incr_otros", apoyosEducativos, "Apoyos educativos no reembolsables (220, renglón 51)", entidad, conf, "220:51"));
  const cesantias = v(47) + v(48) + v(49);
  if (cesantias > 0) ex.hechos.push(hecho("cesantias", cesantias, "Cesantías e intereses (220, renglones 47-49)", entidad, conf, "220:47-49"));
  if (v(59) > 0) ex.hechos.push(hecho("salario_promedio_6m", v(59), "Ingreso laboral promedio últimos seis meses (220, renglón 59)", entidad, conf, "220:59"));
  if (v(53) > 0) ex.hechos.push(hecho("incr_salud", v(53), "Aportes obligatorios a salud (220, renglón 53)", entidad, conf, "220:53"));
  if (v(54) > 0) ex.hechos.push(hecho("incr_pension", v(54), "Aportes obligatorios a pensión y solidaridad (220, renglón 54)", entidad, conf, "220:54"));
  if (v(55) > 0) ex.hechos.push(hecho("incr_voluntario_rais", v(55), "Cotizaciones voluntarias RAIS (220, renglón 55)", entidad, conf, "220:55"));
  const afc = v(56) + v(57) + v(58);
  if (afc > 0) ex.hechos.push(hecho("afc_fpv", afc, "Aportes voluntarios a pensiones, AFC y AVC (220, renglones 56-58)", entidad, conf, "220:56-58"));
  if (v(60) > 0) ex.hechos.push(hecho("retencion", v(60), "Retención en la fuente por rentas de trabajo (220, renglón 60)", entidad, conf, "220:60"));

  // Dependiente económico (renglones 79-82)
  const dep = pdf.items.filter((i) => i.pagina === 1 && i.y > 90 && i.y < 115);
  const parentesco = dep.find((i) => /HIJ|C[OÓ]NYUGE|COMPA[NÑ]ER|PADRE|MADRE|HERMAN/i.test(i.str));
  if (parentesco) {
    const nombre = dep.filter((i) => i !== parentesco && /[A-ZÁÉÍÓÚÑ]{2,}/.test(i.str) && i.x < parentesco.x).map((i) => i.str).join(" ");
    ex.hechos.push(hecho("dependiente", 1, `Dependiente reportado por el empleador: ${nombre} (${parentesco.str})`, entidad, 0.8, "220:79-82", { nombre, parentesco: parentesco.str }));
  }
  return ex;
}
