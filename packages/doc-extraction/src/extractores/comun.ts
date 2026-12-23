import type { ExtraccionDocumento, Hecho, TipoDocumento } from "@mideclaracion/doc-schemas";

export type Entidad = Hecho["entidad"];

export function hecho(categoria: Hecho["categoria"], valor: number, descripcion: string, entidad: Entidad, confianza: number, referencia?: string, extra?: Record<string, unknown>): Hecho {
  return { categoria, valor: Math.round(valor), descripcion, entidad, confianza, referencia, extra };
}

export function base(nombreArchivo: string, tipo: TipoDocumento, confianzaTipo: number): ExtraccionDocumento {
  return { nombreArchivo, tipo, confianzaTipo, titular: {}, hechos: [], datos: {}, advertencias: [], metodo: "ninguno" };
}

/** Bancos y entidades frecuentes: NIT por nombre, para cruzar documentos con la exógena. */
export const ENTIDADES: [RegExp, string, string][] = [
  [/BANCOLOMBIA|NEQUI/i, "890903938", "BANCOLOMBIA S.A."],
  [/DAVIVIENDA|DAVIPLATA/i, "860034313", "BANCO DAVIVIENDA S.A."],
  [/BBVA|BILBAO\s+VIZCAYA/i, "860003020", "BBVA COLOMBIA"],
  [/BANCO\s+DE\s+BOGOT[AÁ]/i, "860002964", "BANCO DE BOGOTA"],
  [/BANCO\s+POPULAR/i, "860007738", "BANCO POPULAR"],
  [/BANCO\s+DE\s+OCCIDENTE/i, "890300279", "BANCO DE OCCIDENTE"],
  [/AV\s*VILLAS/i, "860035827", "BANCO AV VILLAS"],
  [/SCOTIABANK|COLPATRIA/i, "860034594", "SCOTIABANK COLPATRIA"],
  [/BANCO\s+CAJA\s+SOCIAL/i, "860007335", "BANCO CAJA SOCIAL"],
  [/ITA[UÚ]/i, "890903937", "ITAU"],
  [/NU\s*BANK|NU\s+COLOMBIA/i, "901658107", "NU COLOMBIA"],
  [/PORVENIR/i, "800170043", "PORVENIR"],
  [/PROTECCI[OÓ]N/i, "800138188", "PROTECCION"],
  [/COLFONDOS/i, "800149496", "COLFONDOS"],
  [/SKANDIA/i, "800148514", "SKANDIA"],
  [/COLPENSIONES/i, "900336004", "COLPENSIONES"],
  [/FONDO\s+NACIONAL\s+DEL\s+AHORRO/i, "899999284", "FONDO NACIONAL DEL AHORRO"],
];

export function entidadPorTexto(texto: string): Entidad {
  for (const [re, nit, nombre] of ENTIDADES) if (re.test(texto)) return { nit, nombre };
  const nit = texto.match(/NIT[.:\s]*([\d.]{9,13})/i)?.[1]?.replace(/\./g, "");
  return nit ? { nit: nit.slice(0, 9) } : {};
}

export function anioDe(texto: string): number | undefined {
  const m = texto.match(/A\s*[ÑN]\s*O\s+GRAVABLE[:\s]*(\d{4})/i) ?? texto.match(/Periodo\s+gravable\s+(\d{4})/i);
  return m ? Number(m[1]) : undefined;
}
