import { describe, it } from "vitest";
import fc from "fast-check";
import { uvtAPesos } from "@mideclaracion/shared";
import { liquidar, type DeclaracionInput } from "../src/index.js";
import { PARAMS_2026 as P } from "../src/years/2026/params.js";

const monto = (max: number) => fc.integer({ min: 0, max }).map((x) => x * 1000);

const entrada = fc.record({
  brutosTrabajo: monto(800_000),
  brutosTnl: monto(400_000),
  costosTnl: monto(300_000),
  brutosCapital: monto(200_000),
  vivienda: monto(80_000),
  prepagada: monto(20_000),
  afc: monto(150_000),
  deps: fc.integer({ min: 0, max: 6 }),
  compras: monto(500_000),
  retenciones: monto(50_000),
});

describe("Propiedades del motor", () => {
  it("las rentas exentas y deducciones limitadas nunca superan el 40 % ni 1.340 UVT; el 25 % no supera 790 UVT; renglones múltiplos de 1.000", () => {
    fc.assert(
      fc.property(entrada, (e) => {
        const inp: DeclaracionInput = {
          anioGravable: 2026,
          perfil: { residente: true, declaracionesPrevias: 2 },
          trabajo: { ingresosBrutos: e.brutosTrabajo, aportesObligatoriosSalud: Math.round(e.brutosTrabajo * 0.04 / 1000) * 1000 },
          trabajoNoLaboral: { ingresosBrutos: e.brutosTnl, costosGastos: e.costosTnl },
          capital: { ingresosBrutos: e.brutosCapital },
          aportesAfcFpv: e.afc,
          deducciones: {
            interesesVivienda: e.vivienda,
            medicinaPrepagada: e.prepagada,
            comprasFacturaElectronica: e.compras,
            dependientes: Array.from({ length: e.deps }, (_, i) => ({ id: `d${i}`, tipo: "hijo_menor_18" as const, cumpleRequisitos: true })),
          },
          retenciones: { varias: e.retenciones },
        };
        const r = liquidar(inp);
        const cg = r.cedulaGeneral;
        const netos = Object.values(cg.sub).reduce((a, s) => a + s.ingresosNetos, 0);
        const ok40 = cg.limitablesAplicados <= Math.max(Math.round((netos * 0.4) / 1000) * 1000, 0);
        const ok1340 = cg.limitablesAplicados <= uvtAPesos(1340, P.uvt);
        const total25 = cg.sub.trabajo.exenta25 + cg.sub.trabajoNoLaboral.exenta25;
        const ok790 = total25 <= uvtAPesos(790, P.uvt);
        const l = r.liquidacion;
        const mil = [cg.rentaLiquidaGravable, l.impuestoNetoRenta, l.totalImpuestoACargo, l.totalSaldoAPagar, l.totalSaldoAFavor].every((x) => x % 1000 === 0);
        const noNeg = Object.values(cg.sub).every((s) => s.rentaLiquidaOrdinaria >= 0);
        const exclusivo = !(l.totalSaldoAPagar > 0 && l.totalSaldoAFavor > 0);
        return ok40 && ok1340 && ok790 && mil && noNeg && exclusivo;
      }),
      { numRuns: 300 },
    );
  });
});
