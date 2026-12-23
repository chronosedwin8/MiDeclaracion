import { describe, expect, it } from "vitest";
import { liquidar, type DeclaracionInput } from "../src/index.js";

/**
 * Casos golden calculados a mano (AG 2026, UVT $52.374). Cada caso documenta su cálculo.
 * Antes del lanzamiento deben contrastarse con un liquidador externo y revisarse por un contador (plan §6).
 */
const perfil = { residente: true, declaracionesPrevias: 3 };

describe("Golden 01 — asalariado sin deducciones", () => {
  const inp: DeclaracionInput = {
    anioGravable: 2026,
    perfil,
    trabajo: { ingresosBrutos: 120_000_000, aportesObligatoriosSalud: 4_800_000, aportesObligatoriosPension: 4_800_000 },
    retenciones: { laborales: 4_500_000 },
    anterior: { impuestoNetoRenta: 4_000_000 },
  };
  const r = liquidar(inp);
  it("depura la cédula general", () => {
    const t = r.cedulaGeneral.sub.trabajo;
    expect(t.ingresosNetos).toBe(110_400_000);
    expect(t.exenta25).toBe(27_600_000);
    expect(r.cedulaGeneral.limiteGlobal).toBe(44_160_000);
    expect(r.cedulaGeneral.rentaLiquidaGravable).toBe(82_800_000);
  });
  it("liquida impuesto, anticipo y saldo", () => {
    expect(r.liquidacion.impuestoNetoRenta).toBe(4_885_000);
    expect(r.liquidacion.anticipo.anticipo).toBe(0);
    expect(r.liquidacion.totalSaldoAPagar).toBe(385_000);
    expect(r.bloqueos).toHaveLength(0);
  });
});

describe("Golden 02 — asalariado alto con dependientes: el límite de 1.340 UVT se activa", () => {
  const inp: DeclaracionInput = {
    anioGravable: 2026,
    perfil,
    trabajo: { ingresosBrutos: 240_000_000, aportesObligatoriosSalud: 9_600_000, aportesObligatoriosPension: 9_600_000 },
    aportesAfcFpv: 10_000_000,
    deducciones: {
      interesesVivienda: 30_000_000,
      medicinaPrepagada: 6_000_000,
      comprasFacturaElectronica: 50_000_000,
      dependientes: [
        { id: "h1", tipo: "hijo_menor_18", cumpleRequisitos: true },
        { id: "h2", tipo: "hijo_menor_18", cumpleRequisitos: true },
      ],
    },
  };
  const r = liquidar(inp);
  it("usa los dependientes en el art. 387 y también en los 72 UVT (art. 336: «adicionalmente»)", () => {
    expect(r.opcionesElegidas.dependientesArt387).toBe(1);
    expect(r.opcionesElegidas.dependientesArt336).toBe(2);
  });
  it("aplica el límite y las deducciones adicionales", () => {
    expect(r.cedulaGeneral.limiteGlobal).toBe(70_181_000); // 1.340 UVT
    expect(r.cedulaGeneral.limitablesAplicados).toBe(70_181_000);
    expect(r.cedulaGeneral.deduccionDependientes72).toBe(7_542_000); // 144 UVT
    expect(r.cedulaGeneral.deduccionFacturaElectronica).toBe(500_000);
    expect(r.cedulaGeneral.rentaLiquidaGravable).toBe(142_577_000);
    expect(r.liquidacion.impuestoNetoRenta).toBe(21_067_000);
  });
});

describe("Golden 03 — pensionado con dividendos y herencia", () => {
  const inp: DeclaracionInput = {
    anioGravable: 2026,
    perfil,
    pensiones: { ingresosNacionales: 180_000_000, aportesSalud: 21_600_000, mesesConPago: 12 },
    dividendos: { nacionalesNoGravados: 100_000_000 },
    gananciasOcasionales: [{ tipo: "herencia_legitimario", descripcion: "Herencia en dinero", ingreso: 300_000_000 }],
  };
  const r = liquidar(inp);
  it("la pensión queda totalmente exenta", () => {
    expect(r.pensiones.rentaLiquidaGravable).toBe(0);
  });
  it("dividendos: tabla del art. 241 menos descuento del 19 % sobre el exceso de 1.090 UVT", () => {
    expect(r.liquidacion.impuestoSobreRentaGravable).toBe(9_145_000);
    expect(r.liquidacion.descuentos.dividendos).toBe(8_153_000); // 19 % × (100.000.000 − 57.088.000)
    expect(r.liquidacion.impuestoNetoRenta).toBe(992_000);
  });
  it("ganancia ocasional con exención de 3.250 UVT", () => {
    expect(r.gananciasOcasionales.noGravadasYExentas).toBe(170_216_000);
    expect(r.gananciasOcasionales.impuesto).toBe(19_468_000);
    expect(r.liquidacion.totalImpuestoACargo).toBe(20_460_000);
  });
});

describe("Golden 04 — independiente: costos frente al 25 %", () => {
  const inp: DeclaracionInput = {
    anioGravable: 2026,
    perfil,
    trabajoNoLaboral: { ingresosBrutos: 150_000_000, aportesSeguridadSocial: 17_100_000, costosGastos: 60_000_000 },
  };
  const r = liquidar(inp);
  it("elige restar costos porque resulta en menor impuesto", () => {
    expect(r.opcionesElegidas.trabajoNoLaboralConCostos).toBe(true);
    expect(r.cedulaGeneral.rentaLiquidaGravable).toBe(72_900_000);
    expect(r.liquidacion.impuestoNetoRenta).toBe(3_004_000);
  });
  it("la alternativa del 25 % daría 9.054.000", () => {
    const alt = r.alternativasEvaluadas.find((a) => !a.opciones.trabajoNoLaboralConCostos);
    expect(alt?.totalImpuestoACargo).toBe(9_054_000);
  });
});

describe("Golden 05 — perfiles bloqueados", () => {
  it("no residente y obligado a contabilidad", () => {
    const r = liquidar({ anioGravable: 2026, perfil: { residente: false, obligadoContabilidad: true, declaracionesPrevias: 0 } });
    expect(r.bloqueos.map((b) => b.codigo)).toEqual(["NO_RESIDENTE", "OBLIGADO_CONTABILIDAD"]);
  });
});
