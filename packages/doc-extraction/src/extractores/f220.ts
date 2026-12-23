import type { ExtraccionDocumento } from "@mideclaracion/doc-schemas";
import type { ItemTexto, PdfLeido } from "../pdf.js";
import { aPesos } from "../numeros.js";
import { PLANTILLA_220, aplicarPlantilla } from "../plantillas.js";
import { base, hecho } from "./comun.js";

/** Certificado de ingresos y retenciones por rentas de trabajo y de pensiones (Formulario 220). */
/**
 * Variante del 220 que imprime el número de renglón junto a cada valor (p. ej. los generados por algunos
 * programas de nómina, en página más grande): el valor es el monto más cercano a la derecha del número, en la misma fila.
 */
function leerPorNumeros(items: ItemTexto[], desde: number, hasta: number): Record<number, number> {
  const numeros = items.filter((i) => /^\d{2}$/.test(i.str.trim()) && Number(i.str) >= desde && Number(i.str) <= hasta);
  const r: Record<number, number> = {};
  for (const n of numeros) {
    const enFila = items.filter((i) => i !== n && Math.abs(i.y - n.y) <= 3 && i.x > n.xr).sort((a, b) => a.x - b.x);
    const siguienteNumero = enFila.find((i) => numeros.includes(i));
    const valor = enFila.filter((i) => (!siguienteNumero || i.x < siguienteNumero.x) && (aPesos(i.str) !== null || i.str.trim() === "-")).pop();
    if (valor && r[Number(n.str)] === undefined) r[Number(n.str)] = aPesos(valor.str) ?? 0;
  }
  return r;
}

/** Texto del primer elemento debajo de una etiqueta (hasta 45 pt) que cumpla el filtro. */
function debajoDe(items: ItemTexto[], etiqueta: RegExp, filtro: (s: string) => boolean): string | undefined {
  const e = items.find((i) => etiqueta.test(i.str));
  if (!e) return undefined;
  return items
    .filter((i) => i.y < e.y && i.y >= e.y - 45 && i.xr > e.x - 20 && i.x < e.xr + 120 && filtro(i.str.trim()))
    .sort((a, b) => b.y - a.y || a.x - b.x)[0]?.str.trim();
}

export function extraer220(pdf: PdfLeido, nombreArchivo: string, confianzaTipo: number): ExtraccionDocumento {
  const ex = base(nombreArchivo, "CERTIFICADO_220", confianzaTipo);
  const plantilla = aplicarPlantilla(pdf.items, PLANTILLA_220);
  const p1 = pdf.items.filter((i) => i.pagina === 1);
  const porNumeros = plantilla.encontrados < 10 ? leerPorNumeros(p1, 36, 75) : {};
  const usaNumeros = Object.keys(porNumeros).filter((k) => Number(k) <= 60).length >= 20;
  const r = usaNumeros ? porNumeros : plantilla.valores;
  const encontrados = usaNumeros ? Object.keys(porNumeros).filter((k) => Number(k) <= 60).length : plantilla.encontrados;
  const total = plantilla.total;
  ex.metodo = "plantilla";
  ex.datos = { renglones: r };
  const conf = Math.min(1, encontrados / total);
  const fila = (y: number) => p1.filter((i) => Math.abs(i.y - y) <= 3).sort((a, b) => a.x - b.x);
  let anio = fila(724).map((i) => Number(i.str)).find((n) => n > 2000 && n < 2100);
  let nit = fila(675).map((i) => i.str.replace(/\D/g, "")).find((s) => s.length >= 8);
  let razon = fila(663).map((i) => i.str).join(" ").trim() || undefined;
  let empleado = fila(640).map((i) => i.str.replace(/\D/g, "")).find((s) => s.length >= 6);
  let nombreEmpleado = fila(642).map((i) => i.str).join(" ").trim() || undefined;
  if (usaNumeros) {
    const m = pdf.texto.match(/A[ñn]o\s+gravable\s+(20\d{2})/i);
    anio = m ? Number(m[1]) : undefined;
    nit = debajoDe(p1, /N[uú]mero\s+de\s+Identificaci[oó]n\s+Tributaria/i, (s) => /^\d{8,10}$/.test(s));
    razon = debajoDe(p1, /Raz[oó]n\s+Social/i, (s) => /[A-Za-zÁÉÍÓÚÑ]{2,}/.test(s) && !/^Retenedor$/i.test(s));
    empleado = debajoDe(p1, /N[uú]mero\s+de\s+documento\s+de\s+identificaci[oó]n/i, (s) => /^[\d.]{6,}$/.test(s))?.replace(/\D/g, "");
    nombreEmpleado = undefined;
  }
  ex.anioGravable = anio;
  ex.titular = { identificacion: empleado, nombre: nombreEmpleado };
  const entidad = { nit, nombre: razon };
  const v = (n: number) => r[n] ?? 0;

  // Validación: total ingresos (52) = suma de 36 a 51
  let suma = 0;
  for (let n = 36; n <= 51; n++) suma += v(n);
  if (Math.abs(suma - v(52)) > 1000) ex.advertencias.push(`El total de ingresos (renglón 52: ${v(52)}) no coincide con la suma de los renglones 36 a 51 (${suma}).`);
  if (encontrados < total && !usaNumeros) ex.advertencias.push(`Solo se ubicaron ${encontrados} de ${total} renglones del certificado; revisa los valores.`);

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
