import { describe, expect, it } from "vitest";
import type { ExtraccionDocumento, Hecho } from "@mideclaracion/doc-schemas";
import { liquidar } from "@mideclaracion/tax-engine";
import { construirEntrada } from "../src/index.js";

// Datos sintéticos.
const EMP = { nit: "900123456", nombre: "EMPRESA EJEMPLO SAS" };
const BANCO = { nit: "890903938", nombre: "BANCOLOMBIA S.A." };
const h = (categoria: Hecho["categoria"], valor: number, entidad: Hecho["entidad"], extra?: Record<string, unknown>): Hecho => ({ categoria, valor, descripcion: categoria, entidad, confianza: 1, extra });
const doc = (nombreArchivo: string, tipo: ExtraccionDocumento["tipo"], hechos: Hecho[], anioGravable = 2026): ExtraccionDocumento => ({ nombreArchivo, tipo, confianzaTipo: 1, anioGravable, titular: {}, hechos, datos: {}, advertencias: [], metodo: "plantilla" });

const c220 = doc("220.pdf", "CERTIFICADO_220", [
  h("ingreso_laboral", 70_000_000, EMP), h("cesantias", 5_000_000, EMP), h("salario_promedio_6m", 5_000_000, EMP),
  h("incr_salud", 2_400_000, EMP), h("incr_pension", 3_000_000, EMP), h("retencion", 500_000, EMP), h("dependiente", 1, EMP, { nombre: "HIJA PRUEBA" }),
]);
const exogena = doc("exo.xlsx", "EXOGENA", [
  h("ingreso_laboral", 64_999_700, EMP), h("cesantias", 4_000_000, EMP), h("cesantias", 1_000_120, EMP), h("cesantias", 5_000_120, { nit: "800170043", nombre: "FONDO" }, { origen: "fondo" }),
  h("incr_salud", 2_399_600, EMP), h("incr_pension", 3_000_300, EMP), h("retencion", 500_000, EMP),
  h("activo_cuenta", 1_234_567, BANCO), h("deuda", 9_000_000, BANCO),
  h("ingreso_no_laboral", 3_000_400, { nit: "900499068", nombre: "PASARELA SAS" }),
  h("saldo_favor_anterior", 300_000, { nit: "1234567", nombre: "PERSONA" }), h("compras_factura_electronica", 20_000_000, { nit: "800197268" }),
  h("avaluo_vehiculo", 40_000_000, { nit: "890102006" }),
]);

describe("construirEntrada", () => {
  const r = construirEntrada(2026, [c220, exogena, { ...c220, nombreArchivo: "copia.pdf" }]);
  it("usa la exógena exacta cuando el documento la confirma y redondea por entidad", () => {
    // 64.999.700 + 5.000.120 (cesantías del empleador) = 69.999.820 ≈ 220 (70.000.000)
    expect(r.entrada.trabajo?.ingresosBrutos).toBe(70_000_000);
    expect(r.entrada.trabajo?.cesantias).toEqual({ valor: 5_000_000, salarioMensualPromedio6Meses: 5_000_000 });
    // salud + pensión del mismo empleador: 5.399.900 → 5.400.000
    expect((r.entrada.trabajo?.aportesObligatoriosSalud ?? 0) + (r.entrada.trabajo?.aportesObligatoriosPension ?? 0)).toBe(5_400_000);
    expect(r.descartadas.some((d) => d.extra?.origen === "fondo")).toBe(true);
  });
  it("marca duplicados, ingresos ambiguos, vehículo y dependientes como pendientes", () => {
    expect(r.alertas.some((a) => a.codigo === "DUPLICADO")).toBe(true);
    const ids = r.preguntas.map((p) => p.id);
    expect(ids).toContain("clasif:ingreso_no_laboral:900499068");
    expect(ids).toContain("vehiculo");
    expect(ids).toContain("dependientes");
    expect(ids).toContain("saldo_favor");
    expect(r.entrada.noLaboral?.ingresosBrutos).toBe(3_000_000);
    expect(r.entrada.deducciones?.dependientes?.[0]?.cumpleRequisitos).toBe(false);
  });
  it("patrimonio, retenciones y año anterior", () => {
    expect(r.entrada.patrimonio?.activos).toEqual([expect.objectContaining({ tipo: "cuenta_bancaria", valorFiscal: 1_235_000 })]);
    expect(r.entrada.patrimonio?.deudas?.[0]?.saldo).toBe(9_000_000);
    expect(r.entrada.retenciones).toEqual({ "EMPRESA EJEMPLO SAS": 500_000 });
    expect(r.entrada.anterior?.saldoAFavorSinSolicitar).toBe(300_000);
    expect(r.entrada.deducciones?.comprasFacturaElectronica).toBe(20_000_000);
  });
  it("aplica las respuestas del usuario", () => {
    const r2 = construirEntrada(2026, [c220, exogena], {
      perfil: { declaracionesPrevias: 3 },
      clasificacionIngresos: { "ingreso_no_laboral:900499068": "trabajo" },
      dependientes: [{ id: "hija", tipo: "hijo_menor_18", cumpleRequisitos: true }],
      activos: [{ tipo: "vehiculo", descripcion: "Carro", valorFiscal: 35_000_000 }],
      saldoFavorSolicitado: true,
      excluir: ["deuda:890903938"],
    });
    expect(r2.entrada.trabajo?.ingresosBrutos).toBe(73_000_000);
    expect(r2.entrada.noLaboral?.ingresosBrutos).toBe(0);
    expect(r2.entrada.patrimonio?.deudas).toEqual([]);
    expect(r2.entrada.anterior?.saldoAFavorSinSolicitar).toBe(0);
    expect(r2.preguntas.map((p) => p.id)).not.toContain("vehiculo");
    const res = liquidar(r2.entrada);
    expect(res.bloqueos).toEqual([]);
    expect(res.cedulaGeneral.numeroDependientes72).toBe(1);
  });
  it("advierte la diferencia entre documento y exógena y prefiere el documento", () => {
    const hip = doc("hip.pdf", "CERTIFICADO_HIPOTECARIO", [h("deuda", 8_000_000, BANCO)]);
    const r3 = construirEntrada(2026, [hip, exogena]);
    expect(r3.entrada.patrimonio?.deudas?.[0]?.saldo).toBe(8_000_000);
    expect(r3.alertas.some((a) => a.codigo === "DIFERENCIA_EXOGENA")).toBe(true);
  });
  it("ignora documentos de otro año", () => {
    const viejo = doc("viejo.pdf", "CERTIFICADO_220", [h("ingreso_laboral", 1_000_000, EMP)], 2024);
    expect(construirEntrada(2026, [viejo]).alertas[0]?.codigo).toBe("OTRO_ANIO");
  });
});

describe("Casos especiales (sintéticos)", () => {
  const FONDO = { nit: "900111222", nombre: "ASEGURADORA PENSIONES" };
  const exo = doc("exo.xlsx", "EXOGENA", [
    h("ingreso_laboral", 36_000_000, EMP), h("cesantias", 3_000_000, EMP), h("salario_promedio_6m", 18_000_000, EMP),
    h("incr_salud", 1_500_000, EMP), h("ingreso_pension", 20_000_000, FONDO), h("incr_salud", 700_000, FONDO),
    h("ingreso_no_laboral", 2_500_000, { nit: "900333444", nombre: "INMOBILIARIA" }),
    h("activo_inmueble", 50_000_000, { nit: "800094386", nombre: "MUNICIPIO" }),
  ], 2025);
  exo.hechos[6]!.descripcion = "Ingresos brutos Mandato (Concepto: 4040) — INMOBILIARIA";
  const r = construirEntrada(2025, [exo]);

  it("la salud descontada de la pensión va a la cédula de pensiones", () => {
    expect(r.entrada.trabajo?.aportesObligatoriosSalud).toBe(1_500_000);
    expect(r.entrada.pensiones?.aportesSalud).toBe(700_000);
  });
  it("un promedio salarial imposible se toma como suma de seis meses", () => {
    expect(r.entrada.trabajo?.cesantias?.salarioMensualPromedio6Meses).toBe(3_000_000);
    expect(r.alertas.some((a) => a.codigo === "PROMEDIO_SALARIO")).toBe(true);
  });
  it("lo recaudado por mandato se sugiere como renta de capital y se preguntan costos", () => {
    expect(r.entrada.capital?.ingresosBrutos).toBe(2_500_000);
    expect(r.preguntas.map((p) => p.id)).toContain("costos:capital");
    const r2 = construirEntrada(2025, [exo], { costos: { capital: 1_000_000 } });
    expect(r2.entrada.capital?.costosGastos).toBe(1_000_000);
  });
  it("el avalúo catastral de la exógena pide el costo fiscal y se sustituye con la respuesta", () => {
    expect(r.preguntas.some((p) => p.id.startsWith("inmueble:"))).toBe(true);
    expect(r.entrada.patrimonio?.activos).toContainEqual(expect.objectContaining({ tipo: "inmueble", valorFiscal: 50_000_000 }));
    const r2 = construirEntrada(2025, [exo], { activos: [{ tipo: "inmueble", descripcion: "Casa", costoFiscal: 150_000_000, avaluoCatastral: 50_000_000 }] });
    expect(r2.entrada.patrimonio?.activos?.filter((a) => a.tipo === "inmueble")).toHaveLength(1);
    expect(r2.preguntas.some((p) => p.id.startsWith("inmueble:"))).toBe(false);
  });
});
