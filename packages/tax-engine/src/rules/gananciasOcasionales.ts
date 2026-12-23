import { max0, min, pct, redondearDian as r, sum, uvtAPesos, type Pesos } from "@mideclaracion/shared";
import type { ParametrosAnio } from "../params.js";
import type { DeclaracionInput, TipoGananciaOcasional } from "../types.js";
import type { Traza } from "../trace.js";

export interface ResultadoGananciasOcasionales {
  ingresos: Pesos;
  costos: Pesos;
  noGravadasYExentas: Pesos;
  gravables: Pesos;
  gravablesLoterias: Pesos;
  impuesto: Pesos;
}

/** Arts. 299-317 ET. Topes de exención agregados por categoría para el declarante. */
export function gananciasOcasionales(inp: DeclaracionInput, p: ParametrosAnio, traza?: Traza): ResultadoGananciasOcasionales {
  const go = p.gananciasOcasionales;
  const U = (u: number) => uvtAPesos(u, p.uvt);
  const items = inp.gananciasOcasionales ?? [];
  const topes: Partial<Record<TipoGananciaOcasional | "venta_casa" | "no_legitimarios", Pesos>> = {
    herencia_vivienda_causante: U(go.viviendaCausanteUvt),
    herencia_legitimario: U(go.herenciaLegitimariosUvt),
    no_legitimarios: U(go.noLegitimariosTopeUvt),
    seguro_vida: U(go.segurosVidaUvt),
    venta_casa: U(go.ventaCasaUvt),
  };
  const consumir = (clave: keyof typeof topes, monto: Pesos): Pesos => {
    const disponible = topes[clave] ?? 0;
    const x = min(monto, disponible);
    topes[clave] = disponible - x;
    return x;
  };

  let ingresos = 0, costos = 0, exentas = 0, gravables = 0, gravablesLoterias = 0;
  for (const it of items) {
    const ingreso = r(it.ingreso);
    const costo = min(r(it.costoFiscal ?? 0), ingreso);
    const utilidad = ingreso - costo;
    let exenta = 0;
    switch (it.tipo) {
      case "herencia_vivienda_causante":
        exenta = consumir("herencia_vivienda_causante", utilidad);
        break;
      case "herencia_legitimario":
        exenta = consumir("herencia_legitimario", utilidad);
        break;
      case "herencia_no_legitimario":
      case "donacion":
        exenta = consumir("no_legitimarios", pct(utilidad, go.noLegitimariosPb));
        break;
      case "seguro_vida":
        exenta = consumir("seguro_vida", utilidad);
        break;
      case "venta_activo_fijo":
        if (it.ventaCasaHabitacion?.depositadoEnAfcOAbonoHipotecario) exenta = consumir("venta_casa", utilidad);
        break;
      default:
        break;
    }
    if (it.otraExencion) exenta += min(it.otraExencion.valor, utilidad - exenta);
    exenta = r(exenta);
    ingresos += ingreso;
    costos += costo;
    exentas += exenta;
    const gravable = max0(utilidad - exenta);
    if (it.tipo === "loteria_premio") gravablesLoterias += gravable;
    else gravables += gravable;
  }
  const impuesto = r(pct(gravables, go.tarifaGeneralPb) + pct(gravablesLoterias, go.tarifaLoteriasPb));
  const total = sum([gravables, gravablesLoterias]);
  if (traza && ingresos > 0) {
    traza.registrar("go.ingresos", "Ingresos por ganancias ocasionales", ingresos, "Arts. 299-306 ET");
    traza.registrar("go.costos", "Costos por ganancias ocasionales", costos, "Arts. 69-73 ET");
    traza.registrar("go.exentas", "Ganancias ocasionales no gravadas y exentas", exentas, "Arts. 307, 311-1 ET");
    traza.registrar("go.gravables", "Ganancias ocasionales gravables", total, "Art. 300 ET");
    traza.registrar("go.impuesto", "Impuesto de ganancias ocasionales", impuesto, "Arts. 313-317 ET", "15 % general; 20 % loterías y premios");
  }
  return { ingresos, costos, noGravadasYExentas: exentas, gravables: total, gravablesLoterias, impuesto };
}
