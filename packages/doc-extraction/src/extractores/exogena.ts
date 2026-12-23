import type { ExtraccionDocumento, Hecho } from "@mideclaracion/doc-schemas";
import { parsearExogena, type FilaExogena } from "@mideclaracion/exogena-parser";
import { base, hecho } from "./comun.js";

type Regla = [RegExp, Hecho["categoria"] | null, string?];

/**
 * Reglas por "Detalle" del reporte de exógena (orden importa). null = informativo, no genera hecho.
 * Las filas de rentas de trabajo (concepto 2276) se marcan con extra.formato para poder cruzarlas con el 220.
 */
const REGLAS: Regla[] = [
  [/aportes\s+parafiscales/i, null],
  [/Pr[eé]stamo\s+(de\s+)?consumo|Monto\s+inicial/i, null],
  [/Saldo\s+Final\s+Cuenta/i, "activo_cuenta"],
  [/Cartera\s+Colectiva\s+Rendimientos/i, null],
  [/Retenci[oó]n/i, "retencion"],
  [/Aportes?\s+obligatorios?\s+a\s+salud/i, "incr_salud"],
  [/Aporte\s+obligatorio\s+fondos?\s+pensiones/i, "incr_pension"],
  [/Cotizaciones\s+voluntarias|aportes\s+voluntarios\s+al\s+r[eé]gimen\s+de\s+ahorro\s+individual/i, "incr_voluntario_rais"],
  [/Aportes?\s+(a\s+cuentas\s+)?AFC|AVC|Aportes?\s+voluntarios\s+a\s+fondos\s+de\s+pensiones/i, "afc_fpv"],
  [/ingreso\s+laboral\s+promedio/i, "salario_promedio_6m"],
  [/Valor\s+total\s+de\s+las\s+cesant[ií]as\s+abonadas/i, "cesantias", "fondo"],
  [/Cesant[ií]as/i, "cesantias"],
  [/Pensiones?\s+de\s+jubilaci[oó]n|Pagos?\s+por\s+pensiones/i, "ingreso_pension"],
  [/Pagos?\s+por\s+(salarios|prestaciones|vi[aá]ticos|gastos\s+de\s+representaci[oó]n|comisiones|compensaciones)|Otros\s+pagos\s+Rentas\s+de\s+trabajo|bonos\s+electr[oó]nicos|exceso\s+de\s+los\s+pagos\s+por\s+alimentaci[oó]n/i, "ingreso_laboral"],
  [/Pagos?\s+por\s+(honorarios|servicios)/i, "ingreso_trabajo_no_laboral"],
  [/facturaci[oó]n\s+electr[oó]nica\s+susceptible\s+de\s+beneficio/i, "compras_factura_electronica"],
  [/Total\s+saldo\s+a\s+favor/i, "saldo_favor_anterior"],
  [/patrimonio\s+bruto\s+declarado\s+en\s+el\s+a[ñn]o\s+anterior/i, "patrimonio_bruto_anterior"],
  [/Saldo\s+cuentas?\s+bancarias|Saldo\s+(de\s+)?(cuentas?\s+de\s+)?ahorros?/i, "activo_cuenta"],
  [/Cuentas\s+por\s+pagar|Saldo\s+(de\s+)?(los\s+)?pasivos|Deudas/i, "deuda"],
  [/Cuentas\s+por\s+cobrar/i, "activo_cuenta_por_cobrar"],
  [/Valor\s+aval[uú]o\s+veh[ií]culo/i, "avaluo_vehiculo"],
  [/Valor\s+aval[uú]o\s+catastral/i, "activo_inmueble"],
  [/Adquisici[oó]n\s+de\s+bienes\s+o\s+derechos\s+reportados\s+en\s+Notar[ií]as/i, "adquisicion_inmueble"],
  [/Intereses?\s+(pagados\s+)?(por\s+)?pr[eé]stamos?\s+(de\s+)?vivienda|leasing\s+habitacional/i, "intereses_vivienda"],
  [/medicina\s+prepagada|planes\s+complementarios|seguros\s+de\s+salud/i, "medicina_prepagada"],
  [/ICETEX/i, "intereses_icetex"],
  [/Gravamen\s+a\s+los\s+movimientos|GMF/i, "gmf"],
  [/Componente\s+inflacionario/i, "componente_inflacionario"],
  [/Dividendos/i, "dividendo_no_gravado"],
  [/Rendimientos?\s+financieros|Intereses\s+y\s+rendimientos|Rendimientos\s+pagados/i, "ingreso_capital"],
  [/Total\s+consumos/i, "tope_consumos_tc"],
  [/Valor\s+total\s+de\s+los\s+movimientos/i, "tope_consignaciones"],
  [/Suma\s+valor\s+total\s+facturas/i, "tope_compras"],
];

function categoriaPorRenglon(f: FilaExogena): Hecho["categoria"] | null {
  if (f.renglones.includes(132)) return "retencion";
  if (f.renglones.includes(32)) return "ingreso_laboral";
  if (f.renglones.includes(43)) return "ingreso_trabajo_no_laboral";
  if (f.renglones.includes(58)) return "ingreso_capital";
  if (f.renglones.includes(74)) return "ingreso_no_laboral";
  if (f.renglones.includes(99)) return "ingreso_pension";
  if (f.renglones.includes(30)) return "deuda";
  if (f.renglones.includes(29)) return "activo_otro";
  return null;
}

export function extraerExogena(datos: Uint8Array, nombreArchivo: string): ExtraccionDocumento {
  const ex = base(nombreArchivo, "EXOGENA", 1);
  ex.metodo = "plantilla";
  const rep = parsearExogena(datos);
  ex.anioGravable = rep.anioGravable;
  ex.titular = { identificacion: rep.identificacion, nombre: rep.nombre };
  ex.datos = { topes: rep.topes, filas: rep.filas.length };
  const t = rep.topes;
  const dian = { nit: "800197268", nombre: "DIAN" };
  if (t.ingresos != null) ex.hechos.push(hecho("tope_ingresos", t.ingresos, "Tope 1 - Ingresos (exógena)", dian, 1, "exogena:tope1"));
  if (t.patrimonio != null) ex.hechos.push(hecho("tope_patrimonio", t.patrimonio, "Tope 2 - Patrimonio (exógena)", dian, 1, "exogena:tope2"));

  for (const f of rep.filas) {
    let categoria: Hecho["categoria"] | null | undefined;
    let marca: string | undefined;
    for (const [re, cat, m] of REGLAS) {
      if (re.test(f.detalle)) {
        categoria = cat;
        marca = m;
        break;
      }
    }
    if (categoria === undefined) categoria = categoriaPorRenglon(f);
    if (categoria === null || categoria === undefined) {
      if (categoria === undefined) ex.advertencias.push(`Fila de exógena sin clasificar: "${f.detalle}" de ${f.nombreInformante} por ${f.valor}.`);
      continue;
    }
    // En activos y pasivos manda el uso sugerido por la DIAN: la etiqueta se escribe desde el punto de vista del
    // informante ("Cuentas por cobrar clientes" de un banco es una deuda del contribuyente).
    const esPatrimonial = categoria === "deuda" || categoria.startsWith("activo_");
    const sugiereDeuda = /\bR30\b|Deudas/i.test(f.usoSugerido);
    const sugiereActivo = /\bR29\b|Patrimonio\s+bruto/i.test(f.usoSugerido);
    if (esPatrimonial && sugiereDeuda && !sugiereActivo) categoria = "deuda";
    else if (esPatrimonial && categoria === "deuda" && sugiereActivo && !sugiereDeuda) categoria = "activo_cuenta_por_cobrar";
    // Saldos bancarios negativos son deudas
    if (categoria === "activo_cuenta" && f.valor < 0) categoria = "deuda";
    ex.hechos.push(
      hecho(categoria, Math.abs(f.valor), `${f.detalle} — ${f.nombreInformante}`, { nit: f.nitInformante.replace(/\D/g, "").slice(0, 9), nombre: f.nombreInformante }, 0.95, `exogena:${f.concepto ?? f.detalle}`, {
        formato: f.concepto,
        origen: marca,
        usoSugerido: f.usoSugerido,
        informacionAdicional: f.informacionAdicional || undefined,
      }),
    );
  }
  return ex;
}
