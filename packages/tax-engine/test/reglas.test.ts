import { describe, expect, it } from "vitest";
import { PARAMS_2026 as P } from "../src/years/2026/params.js";
import { impuestoArt241, obligacionDeclarar, mesesDeRetardo, sancionExtemporaneidad, calcularAnticipo, beneficioAuditoria, residenciaFiscal } from "../src/index.js";
import { cesantiasExentas } from "../src/rules/cesantias.js";

describe("Tabla art. 241 (AG 2026, UVT $52.374)", () => {
  it("0 % hasta 1.090 UVT", () => {
    expect(impuestoArt241(1090 * 52_374, P)).toBe(0);
  });
  it("tramo 19 %", () => {
    // (82.800.000 − 57.087.660) × 19 % = 4.885.344,6 → 4.885.000
    expect(impuestoArt241(82_800_000, P)).toBe(4_885_000);
  });
  it("tramo 28 %", () => {
    // (142.577.000 − 89.035.800) × 28 % + 116 UVT = 21.066.920 → 21.067.000
    expect(impuestoArt241(142_577_000, P)).toBe(21_067_000);
  });
  it("es casi continua en los límites de cada tramo", () => {
    // La ley redondea las constantes (p. ej. a 1.700 UVT el tramo del 19 % da 115,9 UVT y el siguiente usa 116 UVT),
    // así que se admite un salto de ±0,1 UVT (≈ $5.237) más el redondeo a miles.
    for (const t of P.tablaArt241.slice(1)) {
      const limite = t.desdeUvt * P.uvt;
      const izq = impuestoArt241(limite, P);
      const der = impuestoArt241(limite + 1000, P);
      expect(Math.abs(der - izq)).toBeLessThanOrEqual(7_000);
    }
  });
});

describe("Obligación de declarar AG 2026", () => {
  const base = { patrimonioBruto: 0, ingresosBrutos: 0, consumosTarjetaCredito: 0, comprasConsumos: 0, consignaciones: 0, responsableIva: false };
  it("topes en pesos", () => {
    const r = obligacionDeclarar(base, P);
    expect(r.topes.patrimonioBruto).toBe(235_683_000);
    expect(r.topes.ingresosBrutos).toBe(73_324_000);
    expect(r.obligado).toBe(false);
  });
  it("ingresos iguales al tope obligan; patrimonio igual al tope no", () => {
    expect(obligacionDeclarar({ ...base, ingresosBrutos: 73_324_000 }, P).obligado).toBe(true);
    expect(obligacionDeclarar({ ...base, patrimonioBruto: 235_683_000 }, P).obligado).toBe(false);
    expect(obligacionDeclarar({ ...base, patrimonioBruto: 235_684_000 }, P).obligado).toBe(true);
  });
  it("responsable de IVA siempre declara", () => {
    expect(obligacionDeclarar({ ...base, responsableIva: true }, P).obligado).toBe(true);
  });
});

describe("Residencia fiscal", () => {
  it("más de 183 días", () => {
    expect(residenciaFiscal({ diasEnColombiaEn365Consecutivos: 200, esNacional: false }).residente).toBe(true);
  });
  it("nacional con familia en Colombia pero 60 % de ingresos del exterior no es residente", () => {
    expect(residenciaFiscal({ diasEnColombiaEn365Consecutivos: 10, esNacional: true, conyugeOHijosDependientesResidentes: true, porcentajeIngresosFuenteNacional: 40 }).residente).toBe(false);
  });
});

describe("Cesantías exentas (art. 206 num. 4)", () => {
  it("100 % con salario promedio ≤ 350 UVT", () => {
    expect(cesantiasExentas(10_000_000, 15_000_000, P)).toBe(10_000_000);
  });
  it("0 % con salario promedio > 650 UVT", () => {
    expect(cesantiasExentas(10_000_000, 40_000_000, P)).toBe(0);
  });
  it("60 % entre 470 y 530 UVT", () => {
    expect(cesantiasExentas(10_000_000, 26_000_000, P)).toBe(6_000_000);
  });
});

describe("Sanciones", () => {
  it("meses o fracción de retardo", () => {
    expect(mesesDeRetardo("2027-08-12", "2027-08-12")).toBe(0);
    expect(mesesDeRetardo("2027-08-12", "2027-08-13")).toBe(1);
    expect(mesesDeRetardo("2027-08-12", "2027-09-12")).toBe(1);
    expect(mesesDeRetardo("2027-08-12", "2027-09-15")).toBe(2);
  });
  it("aplica la sanción mínima de 10 UVT del año de presentación", () => {
    // 2 meses × 5 % × 4.885.000 = 488.500 < 10 UVT 2027 (55.673 → 557.000)
    const s = sancionExtemporaneidad({ impuestoACargo: 4_885_000, ingresosBrutos: 120_000_000, patrimonioLiquidoAnterior: 0, saldoAFavor: 0, meses: 2 }, P);
    expect(s).toBe(557_000);
  });
  it("5 % por mes sobre el impuesto, máximo 100 %", () => {
    expect(sancionExtemporaneidad({ impuestoACargo: 50_000_000, ingresosBrutos: 0, patrimonioLiquidoAnterior: 0, saldoAFavor: 0, meses: 3 }, P)).toBe(7_500_000);
    expect(sancionExtemporaneidad({ impuestoACargo: 50_000_000, ingresosBrutos: 0, patrimonioLiquidoAnterior: 0, saldoAFavor: 0, meses: 30 }, P)).toBe(50_000_000);
  });
  it("reducción al 50 % (art. 640)", () => {
    expect(sancionExtemporaneidad({ impuestoACargo: 50_000_000, ingresosBrutos: 0, patrimonioLiquidoAnterior: 0, saldoAFavor: 0, meses: 3, reduccion640: "al50" }, P)).toBe(3_750_000);
  });
});

describe("Anticipo (art. 807)", () => {
  it("primer año: 25 % menos retenciones", () => {
    expect(calcularAnticipo(10_000_000, undefined, 1_000_000, 0, P).anticipo).toBe(1_500_000);
  });
  it("tercer año: menor entre procedimientos", () => {
    const a = calcularAnticipo(10_000_000, 6_000_000, 1_000_000, 3, P);
    expect(a.procedimiento1).toBe(5_000_000); // 75 % × 8.000.000 − 1.000.000
    expect(a.procedimiento2).toBe(6_500_000);
    expect(a.anticipo).toBe(5_000_000);
  });
  it("nunca es negativo", () => {
    expect(calcularAnticipo(1_000_000, 1_000_000, 5_000_000, 3, P).anticipo).toBe(0);
  });
});

describe("Beneficio de auditoría (art. 689-3)", () => {
  it("firmeza en 6 meses con incremento ≥ 35 %", () => {
    const b = beneficioAuditoria(13_500_000, 10_000_000, P);
    expect(b.firmezaMeses).toBe(6);
    expect(b.impuestoRequerido12Meses).toBe(12_500_000);
  });
  it("no procede con impuesto anterior < 71 UVT", () => {
    expect(beneficioAuditoria(10_000_000, 3_000_000, P).aplica).toBe(false);
  });
});
