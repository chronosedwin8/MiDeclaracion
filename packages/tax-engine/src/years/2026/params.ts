import { paramsLey2277 } from "../ley2277.js";

/**
 * Año gravable 2026 (se declara ago–oct 2027). UVT 2026: $52.374 (Res. DIAN 000238 de 2025).
 * UVT 2027 (sanciones): proyecto DIAN $55.673 — PROVISIONAL hasta la resolución definitiva.
 * Si se sanciona la Ley de Rescate Económico, sus cambios rigen desde el AG 2027 (no afectan este año).
 */
export const PARAMS_2026 = paramsLey2277({ anioGravable: 2026, uvt: 52_374, uvtAnioPresentacion: { valor: 55_673, provisional: true } });
