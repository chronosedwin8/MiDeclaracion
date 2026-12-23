import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { digitoVerificacion, mulDiv, pct, redondearDian, uvtAPesos, ultimosDosDigitos } from "../src/index.js";

describe("redondearDian (art. 577)", () => {
  it("aproxima al múltiplo de mil más cercano", () => {
    expect(redondearDian(73_323_600)).toBe(73_324_000);
    expect(redondearDian(1_499)).toBe(1_000);
    expect(redondearDian(1_500)).toBe(2_000);
    expect(redondearDian(0)).toBe(0);
  });
  it("siempre devuelve múltiplos de 1.000 a menos de 500 del original", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 1e13 }), (n) => {
        const r = redondearDian(n);
        return r % 1000 === 0 && Math.abs(r - n) <= 500;
      }),
    );
  });
});

describe("uvtAPesos (art. 868)", () => {
  const UVT_2025 = 49_799;
  const UVT_2026 = 52_374;
  it("reproduce los topes publicados por la DIAN para el AG 2025", () => {
    expect(uvtAPesos(1400, UVT_2025)).toBe(69_719_000);
    expect(uvtAPesos(4500, UVT_2025)).toBe(224_096_000);
  });
  it("topes AG 2026", () => {
    expect(uvtAPesos(1400, UVT_2026)).toBe(73_324_000);
    expect(uvtAPesos(4500, UVT_2026)).toBe(235_683_000);
  });
  it("sanción mínima 10 UVT", () => {
    expect(uvtAPesos(10, UVT_2026)).toBe(524_000);
  });
});

describe("mulDiv / pct", () => {
  it("calcula porcentajes sin flotantes", () => {
    expect(pct(1_000_000, 1900)).toBe(190_000);
    expect(mulDiv(10, 1, 3)).toBe(3);
    expect(mulDiv(5, 1, 2)).toBe(3);
  });
});

describe("NIT", () => {
  it("calcula el DV de NIT conocidos", () => {
    expect(digitoVerificacion("800197268")).toBe(4); // DIAN
    expect(digitoVerificacion("899999034")).toBe(1); // SENA
  });
  it("últimos dos dígitos", () => {
    expect(ultimosDosDigitos("1.020.304.507")).toBe("07");
  });
});
