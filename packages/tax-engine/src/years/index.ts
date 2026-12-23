import type { ParametrosAnio } from "../params.js";
import { PARAMS_2023 } from "./2023/params.js";
import { PARAMS_2024 } from "./2024/params.js";
import { PARAMS_2025 } from "./2025/params.js";
import { PARAMS_2026 } from "./2026/params.js";

const REGISTRO: Record<number, ParametrosAnio> = { 2023: PARAMS_2023, 2024: PARAMS_2024, 2025: PARAMS_2025, 2026: PARAMS_2026 };

export function parametros(anioGravable: number): ParametrosAnio {
  const p = REGISTRO[anioGravable];
  if (!p) throw new Error(`Año gravable ${anioGravable} no soportado. Soportados: ${Object.keys(REGISTRO).join(", ")}`);
  return p;
}

export const aniosSoportados = (): number[] => Object.keys(REGISTRO).map(Number);
