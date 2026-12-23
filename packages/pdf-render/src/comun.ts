export interface MetaDeclaracion {
  nombre?: string;
  identificacion?: string;
  /** Fecha de generación (ISO). */
  generado?: string;
}

export const pesos = (n: number) => `$ ${Math.round(n).toLocaleString("es-CO")}`;

export const AVISO_LEGAL =
  "Borrador elaborado con la información suministrada por el contribuyente. No es asesoría tributaria ni reemplaza la revisión del contribuyente, " +
  "quien presenta, firma y responde por su declaración en los servicios en línea de la DIAN (MUISCA).";
