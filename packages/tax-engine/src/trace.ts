import type { Pesos } from "@mideclaracion/shared";

export interface EntradaTraza {
  clave: string;
  concepto: string;
  valor: Pesos;
  formula?: string;
  baseLegal?: string;
}

/** Árbol (plano) de explicación: cada valor relevante de la liquidación queda con su fórmula y artículo. */
export class Traza {
  private readonly entradas = new Map<string, EntradaTraza>();

  registrar(clave: string, concepto: string, valor: Pesos, baseLegal?: string, formula?: string): Pesos {
    this.entradas.set(clave, { clave, concepto, valor, baseLegal, formula });
    return valor;
  }

  obtener(clave: string): EntradaTraza | undefined {
    return this.entradas.get(clave);
  }

  todas(): EntradaTraza[] {
    return [...this.entradas.values()];
  }
}

export type Severidad = "info" | "advertencia" | "riesgo";
export interface Alerta {
  codigo: string;
  severidad: Severidad;
  mensaje: string;
}
export interface Bloqueo {
  codigo: string;
  mensaje: string;
}
