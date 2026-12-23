import type { ItemTexto } from "./pdf.js";
import { aPesos } from "./numeros.js";

/**
 * Plantillas de posición para formularios DIAN generados por MUISCA o por los agentes retenedores.
 * Las coordenadas (puntos PDF, origen abajo-izquierda) se midieron sobre formularios reales de los
 * AG 2023, 2024 y 2025, que comparten la misma disposición.
 */
export interface CeldaPlantilla {
  renglon: number;
  /** Borde derecho esperado del valor (los montos van alineados a la derecha). */
  xr: number;
  y: number;
}

/** Formulario 220: una sola columna de valores (renglones 36 a 60). */
const Y_220: Record<number, number> = {
  36: 595, 37: 585, 38: 575, 39: 564, 40: 553, 41: 541, 42: 530, 43: 518, 44: 507, 45: 496, 46: 485, 47: 473, 48: 462,
  49: 450, 50: 439, 51: 428, 52: 417, 53: 392, 54: 382, 55: 371, 56: 359, 57: 348, 58: 338, 59: 328, 60: 316,
};
export const PLANTILLA_220: CeldaPlantilla[] = Object.entries(Y_220).map(([r, y]) => ({ renglon: Number(r), xr: 563, y }));

/** Formulario 210 (versión AG 2023 en adelante). */
function plantilla210(): CeldaPlantilla[] {
  const celdas: CeldaPlantilla[] = [];
  const columnas = [230, 350, 470, 590];
  // Filas de la cédula general: y → renglones por columna (trabajo, trabajo no laboral, capital, no laborales)
  const filas: [number, (number | null)[]][] = [
    [569, [32, 43, 58, 74]],
    [557, [null, null, null, 75]],
    [545, [33, 44, 59, 76]],
    [533, [null, 45, 60, 77]],
    [521, [34, 46, 61, 78]],
    [509, [null, null, 62, 79]],
    [497, [35, 47, 63, 80]],
    [485, [36, 48, 64, 81]],
    [473, [37, 49, 65, 82]],
    [461, [38, 50, 66, 83]],
    [449, [39, 51, 67, 84]],
    [437, [40, 52, 68, 85]],
    [425, [41, 53, 69, 86]],
    [413, [null, 54, 70, 87]],
    [401, [null, 55, 71, 88]],
    [389, [null, 56, 72, 89]],
    [377, [42, 57, 73, 90]],
  ];
  for (const [y, rs] of filas) rs.forEach((r, i) => r != null && celdas.push({ renglon: r, xr: columnas[i]!, y }));
  celdas.push(
    { renglon: 91, xr: 170, y: 365 }, { renglon: 92, xr: 308, y: 365 }, { renglon: 93, xr: 446, y: 365 }, { renglon: 94, xr: 590, y: 365 },
    { renglon: 95, xr: 170, y: 353 }, { renglon: 96, xr: 308, y: 353 }, { renglon: 97, xr: 446, y: 353 }, { renglon: 98, xr: 590, y: 353 },
  );
  for (let i = 0; i <= 16; i++) celdas.push({ renglon: 99 + i, xr: 311, y: 341 - 12 * i });
  for (let i = 0; i <= 5; i++) celdas.push({ renglon: 116 + i, xr: 590, y: 341 - 12 * i });
  celdas.push({ renglon: 122, xr: 460, y: 269 }, { renglon: 123, xr: 590, y: 269 }, { renglon: 124, xr: 460, y: 257 }, { renglon: 125, xr: 590, y: 257 });
  for (let i = 0; i <= 7; i++) celdas.push({ renglon: 126 + i, xr: 590, y: 245 - 12 * i });
  celdas.push(
    { renglon: 134, xr: 167, y: 137 }, { renglon: 135, xr: 309, y: 137 }, { renglon: 136, xr: 451, y: 137 }, { renglon: 137, xr: 590, y: 137 },
    { renglon: 138, xr: 131, y: 125 }, { renglon: 139, xr: 291, y: 125 }, { renglon: 140, xr: 451, y: 125 }, { renglon: 141, xr: 590, y: 125 },
    { renglon: 29, xr: 252, y: 593 }, { renglon: 30, xr: 411, y: 593 }, { renglon: 31, xr: 590, y: 593 }, { renglon: 28, xr: 590, y: 605 },
  );
  return celdas;
}
export const PLANTILLA_210 = plantilla210();

export interface ResultadoPlantilla {
  valores: Record<number, number>;
  encontrados: number;
  total: number;
}

/** Ubica el valor de cada celda: mismo renglón visual (|Δy| ≤ 4) y borde derecho cercano (|Δx| ≤ 15). */
export function aplicarPlantilla(items: ItemTexto[], plantilla: CeldaPlantilla[], pagina = 1, toleranciaX = 15): ResultadoPlantilla {
  const valores: Record<number, number> = {};
  let encontrados = 0;
  const candidatos = items.filter((i) => i.pagina === pagina && aPesos(i.str) != null);
  for (const c of plantilla) {
    let mejor: ItemTexto | undefined;
    let dist = Infinity;
    for (const it of candidatos) {
      const dy = Math.abs(it.y - c.y);
      const dx = Math.abs(it.xr - c.xr);
      if (dy <= 4 && dx <= toleranciaX && dx + dy < dist) {
        mejor = it;
        dist = dx + dy;
      }
    }
    if (mejor) {
      valores[c.renglon] = aPesos(mejor.str)!;
      encontrados++;
    }
  }
  return { valores, encontrados, total: plantilla.length };
}
