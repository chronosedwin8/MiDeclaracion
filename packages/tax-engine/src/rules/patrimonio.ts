import { mulDiv, max0, redondearDian, sum, type Pesos } from "@mideclaracion/shared";
import type { Activo, DeclaracionInput } from "../types.js";
import type { ParametrosAnio } from "../params.js";
import type { Alerta, Traza } from "../trace.js";

export interface ResultadoPatrimonio {
  patrimonioBruto: Pesos;
  deudas: Pesos;
  patrimonioLiquido: Pesos;
  activosExterior: Pesos;
  detalle: { descripcion: string; valor: Pesos }[];
}

function valorActivo(a: Activo, trm: number | null, alertas: Alerta[]): Pesos {
  let valor: Pesos;
  if (a.exterior) {
    if (trm == null) {
      alertas.push({ codigo: "TRM_PENDIENTE", severidad: "advertencia", mensaje: `Falta la TRM a 31-dic para valorar "${a.descripcion}" (art. 269 ET).` });
      return 0;
    }
    // TRM con 2 decimales → centavos: valorUsdCentavos × (trm×100) / 10.000
    valor = mulDiv(a.exterior.valorUsdCentavos, Math.round(trm * 100), 10_000);
  } else if (a.tipo === "inmueble") {
    // Art. 277: mayor entre costo fiscal y avalúo catastral
    valor = Math.max(a.costoFiscal ?? 0, a.avaluoCatastral ?? 0, a.valorFiscal ?? 0);
  } else {
    valor = a.valorFiscal ?? a.costoFiscal ?? 0;
  }
  const part = a.participacionPb ?? 10_000;
  return mulDiv(valor, part, 10_000);
}

/** Arts. 261-287 ET. */
export function calcularPatrimonio(inp: DeclaracionInput, p: ParametrosAnio, traza: Traza, alertas: Alerta[]): ResultadoPatrimonio {
  const trm = inp.trm31Dic ?? p.pendientes.trm31Dic;
  const activos = inp.patrimonio?.activos ?? [];
  const detalle = activos.map((a) => ({ descripcion: a.descripcion, valor: valorActivo(a, trm, alertas) }));
  const activosExterior = sum(activos.map((a, i) => (a.exterior ? detalle[i]!.valor : 0)));
  const patrimonioBruto = traza.registrar("patrimonio.bruto", "Total patrimonio bruto", redondearDian(sum(detalle.map((d) => d.valor))), "Arts. 261-287 ET");
  const deudas = traza.registrar("patrimonio.deudas", "Deudas", redondearDian(sum((inp.patrimonio?.deudas ?? []).map((d) => d.saldo))), "Arts. 283, 770 ET");
  const patrimonioLiquido = traza.registrar("patrimonio.liquido", "Total patrimonio líquido", max0(patrimonioBruto - deudas), "Art. 282 ET", "bruto − deudas");
  return { patrimonioBruto, deudas, patrimonioLiquido, activosExterior, detalle };
}
