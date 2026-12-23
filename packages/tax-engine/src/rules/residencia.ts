/** Art. 10 ET: residencia fiscal de personas naturales. */
export interface DatosResidencia {
  diasEnColombiaEn365Consecutivos: number;
  esNacional: boolean;
  conyugeOHijosDependientesResidentes?: boolean;
  porcentajeIngresosFuenteNacional?: number; // 0-100
  porcentajeBienesAdministradosEnColombia?: number;
  porcentajeActivosPoseidosEnColombia?: number;
  acreditaResidenciaExterior?: boolean;
  resideEnJurisdiccionNoCooperante?: boolean;
  /** Excepción: nacionales con ≥50 % de ingresos de fuente extranjera o ≥50 % de activos fuera (num. 3 parágrafo 2). */
}

export interface ResultadoResidencia {
  residente: boolean;
  motivos: string[];
}

export function residenciaFiscal(d: DatosResidencia): ResultadoResidencia {
  const motivos: string[] = [];
  if (d.diasEnColombiaEn365Consecutivos > 183) motivos.push("Permanencia superior a 183 días en un periodo de 365 días");
  if (d.esNacional) {
    const excepcionExterior =
      (d.porcentajeIngresosFuenteNacional ?? 100) <= 50 || (d.porcentajeActivosPoseidosEnColombia ?? 100) <= 50;
    const criterios: string[] = [];
    if (d.conyugeOHijosDependientesResidentes) criterios.push("cónyuge o hijos dependientes residentes en Colombia");
    if ((d.porcentajeIngresosFuenteNacional ?? 0) >= 50) criterios.push("50 % o más de ingresos de fuente nacional");
    if ((d.porcentajeBienesAdministradosEnColombia ?? 0) >= 50) criterios.push("50 % o más de bienes administrados en Colombia");
    if ((d.porcentajeActivosPoseidosEnColombia ?? 0) >= 50) criterios.push("50 % o más de activos poseídos en Colombia");
    if (d.acreditaResidenciaExterior === false) criterios.push("no acredita residencia fiscal en el exterior");
    if (d.resideEnJurisdiccionNoCooperante) criterios.push("reside en una jurisdicción no cooperante o de baja imposición");
    if (criterios.length > 0 && !excepcionExterior) motivos.push(`Nacional: ${criterios.join("; ")}`);
  }
  return { residente: motivos.length > 0, motivos };
}
