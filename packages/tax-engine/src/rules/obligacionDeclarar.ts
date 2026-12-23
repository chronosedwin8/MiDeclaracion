import { uvtAPesos, type Pesos } from "@mideclaracion/shared";
import type { ParametrosAnio } from "../params.js";

export interface DatosObligacion {
  patrimonioBruto: Pesos;
  ingresosBrutos: Pesos;
  consumosTarjetaCredito: Pesos;
  comprasConsumos: Pesos;
  consignaciones: Pesos;
  responsableIva: boolean;
}

export interface ResultadoObligacion {
  obligado: boolean;
  motivos: string[];
  topes: Record<string, Pesos>;
}

/** Arts. 591-594-3 ET y decreto de calendario: basta superar UNO de los topes. */
export function obligacionDeclarar(d: DatosObligacion, p: ParametrosAnio): ResultadoObligacion {
  const t = p.topesDeclarar;
  const topes = {
    patrimonioBruto: uvtAPesos(t.patrimonioBrutoUvt, p.uvt),
    ingresosBrutos: uvtAPesos(t.ingresosBrutosUvt, p.uvt),
    consumosTarjetaCredito: uvtAPesos(t.consumosTarjetaCreditoUvt, p.uvt),
    comprasConsumos: uvtAPesos(t.comprasConsumosUvt, p.uvt),
    consignaciones: uvtAPesos(t.consignacionesUvt, p.uvt),
  };
  const motivos: string[] = [];
  if (d.patrimonioBruto > topes.patrimonioBruto) motivos.push(`Patrimonio bruto a 31-dic superior a ${t.patrimonioBrutoUvt} UVT`);
  if (d.ingresosBrutos >= topes.ingresosBrutos) motivos.push(`Ingresos brutos iguales o superiores a ${t.ingresosBrutosUvt} UVT`);
  if (d.consumosTarjetaCredito > topes.consumosTarjetaCredito) motivos.push(`Consumos con tarjeta de crédito superiores a ${t.consumosTarjetaCreditoUvt} UVT`);
  if (d.comprasConsumos > topes.comprasConsumos) motivos.push(`Compras y consumos superiores a ${t.comprasConsumosUvt} UVT`);
  if (d.consignaciones > topes.consignaciones) motivos.push(`Consignaciones, depósitos o inversiones superiores a ${t.consignacionesUvt} UVT`);
  if (d.responsableIva) motivos.push("Responsable de IVA a 31 de diciembre");
  return { obligado: motivos.length > 0, motivos, topes };
}
