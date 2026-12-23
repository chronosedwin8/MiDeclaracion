import type { ExtraccionDocumento } from "@mideclaracion/doc-schemas";
import type { PdfLeido } from "../pdf.js";
import { PLANTILLA_210, aplicarPlantilla } from "../plantillas.js";
import { aPesos } from "../numeros.js";
import { base, hecho } from "./comun.js";

/** Declaración de renta 210 presentada (año anterior o la del mismo año, para verificar tras presentar). */
export function extraer210(pdf: PdfLeido, nombreArchivo: string, confianzaTipo: number): ExtraccionDocumento {
  const ex = base(nombreArchivo, "DECLARACION_210", confianzaTipo);
  const { valores: r, encontrados, total } = aplicarPlantilla(pdf.items, PLANTILLA_210);
  ex.metodo = "plantilla";
  const conf = encontrados / total;
  // Año: dígitos sueltos en la casilla 1 (y≈723, x<110)
  const digitosAnio = pdf.items.filter((i) => i.pagina === 1 && Math.abs(i.y - 723) <= 3 && i.x < 110).sort((a, b) => a.x - b.x).map((i) => i.str).join("");
  const anio = Number(digitosAnio) || Number(nombreArchivo.match(/210-(\d{4})/)?.[1]) || undefined;
  const nit = pdf.items.filter((i) => i.pagina === 1 && Math.abs(i.y - 616) <= 3 && i.x > 100 && i.x < 200).sort((a, b) => a.x - b.x).map((i) => i.str).join("");
  const numeroFormulario = pdf.items.find((i) => i.pagina === 1 && Math.abs(i.y - 710) <= 3 && /^\d{10,}$/.test(i.str))?.str;
  ex.anioGravable = anio;
  ex.titular = { identificacion: nit.slice(0, -1) || undefined };
  ex.datos = { renglones: r, numeroFormulario };
  const dian = { nit: "800197268", nombre: "DIAN" };
  const v = (n: number) => r[n] ?? 0;
  const ref = (n: number) => `210-${anio ?? "?"}:${n}`;
  // Formularios de AG 2022 y anteriores: la liquidación privada está una fila (12 pt) más abajo que en la versión AG 2023+.
  const celda = (xr: number, y: number) => {
    const it = pdf.items.find((i) => i.pagina === 1 && Math.abs(i.xr - xr) <= 15 && Math.abs(i.y - y) <= 4 && aPesos(i.str) !== null);
    return it ? aPesos(it.str)! : 0;
  };
  const antiguo = anio !== undefined && anio <= 2022;
  const anticipoSiguiente = antiguo ? celda(590, 149) : v(133);
  const impuestoNeto = antiguo ? celda(590, 233) : v(126);
  if (antiguo) ex.advertencias.push(`Declaración del AG ${anio} (formulario anterior a la Ley 2277): se leen solo saldo a favor, anticipo, impuesto neto y patrimonio.`);
  ex.hechos.push(
    hecho("saldo_favor_anterior", v(137), `Total saldo a favor de la declaración ${anio ?? ""} (renglón 137)`, dian, conf, ref(137)),
    hecho("anticipo_anterior", anticipoSiguiente, `Anticipo liquidado para el año siguiente`, dian, conf, ref(antiguo ? 0 : 133)),
    hecho("impuesto_neto_anterior", impuestoNeto, `Impuesto neto de renta`, dian, conf, ref(antiguo ? 0 : 126)),
    hecho("patrimonio_liquido_anterior", v(31), `Patrimonio líquido (renglón 31)`, dian, conf, ref(31)),
    hecho("patrimonio_bruto_anterior", v(29), `Patrimonio bruto (renglón 29)`, dian, conf, ref(29)),
  );
  if (encontrados < 100) ex.advertencias.push(`Solo se ubicaron ${encontrados} de ${total} renglones de la declaración.`);
  return ex;
}
