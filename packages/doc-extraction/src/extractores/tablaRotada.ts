import type { ExtraccionDocumento } from "@mideclaracion/doc-schemas";
import type { ItemTexto, PdfLeido } from "../pdf.js";
import { aPesos } from "../numeros.js";
import { hecho } from "./comun.js";

/**
 * Certificados tributarios con la página girada (p. ej. Davivienda): cada producto es una columna (x
 * constante) y los campos avanzan en y. Se toma la columna "TOTALES" de cada sección y se empareja, en
 * orden, con los grupos de etiquetas que están a su izquierda.
 */
type Seccion = "cuenta" | "tarjeta" | "credito";

interface Campo {
  etiqueta: string;
  valor: number;
}

const esMonto = (s: string) => /^\$-?[\d,.]+$/.test(s.trim());

function gruposEtiquetas(items: ItemTexto[], desde: number, hasta: number): string[] {
  const et = items.filter((i) => i.x >= desde && i.x <= hasta && !esMonto(i.str) && !/^\d{1,4}[/-]\d{1,2}[/-]\d{1,4}$/.test(i.str.trim()) && i.y > 150 && i.y < 760).sort((a, b) => b.y - a.y);
  const grupos: ItemTexto[][] = [];
  for (const i of et) {
    const g = grupos[grupos.length - 1];
    if (g && g[g.length - 1]!.y - i.y <= 30) g.push(i);
    else grupos.push([i]);
  }
  // Dentro de cada grupo las líneas de la etiqueta van por x (de izquierda a derecha = de arriba abajo al girar)
  return grupos.map((g) => g.sort((a, b) => a.x - b.x).map((i) => i.str).join(" "));
}

export function leerTablaRotada(pdf: PdfLeido): { seccion: Seccion; campos: Campo[] }[] {
  const salida: { seccion: Seccion; campos: Campo[] }[] = [];
  for (let p = 1; p <= pdf.paginas; p++) {
    const items = pdf.items.filter((i) => i.pagina === p);
    const totales = items.filter((i) => /^TOTALES$/i.test(i.str.trim())).sort((a, b) => a.x - b.x);
    let previo = 0;
    for (const t of totales) {
      const encabezados = items.filter((i) => Math.abs(i.y - t.y) <= 3 && i.x > previo && i.x < t.x).map((i) => i.str).join(" ");
      const seccion: Seccion = /tarjeta/i.test(encabezados) ? "tarjeta" : /CUENTA|AHORRO/i.test(encabezados) ? "cuenta" : "credito";
      const valores = items.filter((i) => Math.abs(i.x - t.x) <= 3 && esMonto(i.str)).sort((a, b) => b.y - a.y);
      const etiquetas = gruposEtiquetas(items, t.x - 110, t.x - 40);
      salida.push({ seccion, campos: valores.map((v, k) => ({ etiqueta: etiquetas[k] ?? "", valor: aPesos(v.str) ?? 0 })) });
      previo = t.x;
    }
  }
  return salida;
}

export function extraerTablaRotada(pdf: PdfLeido, ex: ExtraccionDocumento, entidad: { nit?: string; nombre?: string }): void {
  const anio = pdf.items.map((i) => i.str.match(/^(20\d{2})\s*\/$/)?.[1]).find(Boolean);
  if (anio && !ex.anioGravable) ex.anioGravable = Number(anio);
  const nombres: Record<Seccion, string> = { cuenta: "cuentas", tarjeta: "tarjetas de crédito", credito: "otros créditos" };
  for (const s of leerTablaRotada(pdf)) {
    for (const c of s.campos) {
      const e = c.etiqueta.toUpperCase();
      const ref = `rotada:${s.seccion}:${e.slice(0, 30)}`;
      if (/GRAVAMEN/.test(e)) {
        if (c.valor > 0) ex.hechos.push(hecho("gmf", c.valor, `GMF pagado (${nombres[s.seccion]})`, entidad, 0.8, ref));
      } else if (/RETENCI/.test(e)) {
        if (c.valor > 0) ex.hechos.push(hecho("retencion", c.valor, `Retención en la fuente (${nombres[s.seccion]})`, entidad, 0.8, ref));
      } else if (/NO\s+GRAVADOS/.test(e)) {
        if (c.valor > 0) ex.hechos.push(hecho("componente_inflacionario", c.valor, "Rendimientos no gravados (componente inflacionario)", entidad, 0.8, ref));
      } else if (/RENDIMIENTOS/.test(e)) {
        if (c.valor > 0) ex.hechos.push(hecho("ingreso_capital", c.valor, "Rendimientos financieros", entidad, 0.8, ref));
      } else if (/SALDO/.test(e)) {
        const y = Number(e.match(/(20\d{2})/)?.[1]);
        if (ex.anioGravable && y && y !== ex.anioGravable) continue; // saldo del año anterior
        if (c.valor === 0) continue;
        if (s.seccion === "cuenta") ex.hechos.push(hecho("activo_cuenta", c.valor, "Saldo de cuentas a 31-dic", entidad, 0.8, ref));
        else ex.hechos.push(hecho("deuda", c.valor, `Saldo de ${nombres[s.seccion]} a 31-dic`, entidad, 0.8, ref));
      }
    }
  }
}
