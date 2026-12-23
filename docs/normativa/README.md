# Fichas normativas

Cada regla del motor (`packages/tax-engine/src/rules/`) cita su artículo del Estatuto Tributario en el código y en la traza.
Este directorio recoge lo que **falta confirmar** antes del lanzamiento (plan §5, lista de revisión mensual).

## Parámetros AG 2026 marcados para verificar

| Parámetro (`params.ts`) | Valor actual | Qué verificar |
|---|---|---|
| `uvtAnioPresentacion` | 55.673 (provisional) | Resolución definitiva de la UVT 2027 (sanciones mínimas). |
| `mismoDependienteEnAmbasDeducciones` | `true` | Coincide con las declaraciones reales presentadas (AG 2023–2025): el mismo dependiente se usa en el art. 387 (10 %) y en los 72 UVT del art. 336. Confirmar con doctrina DIAN vigente. |
| `dependiente72SoloRentasLaborales` | `true` (conservador) | Si los 72 UVT aplican también a rentas de trabajo no laborales. |
| `exentasCanSujetasALimite` | `true` (conservador) | Tratamiento de las rentas exentas de la Decisión 578 CAN frente al límite del 40 %. |
| `pendientes.trm31Dic` | `null` | TRM certificada a 31-dic-2026. |
| `pendientes.reajusteFiscalArt70Pb` | `null` | Decreto de reajuste fiscal AG 2026. |
| `pendientes.componenteInflacionarioPb` | `null` | Decreto de componente inflacionario AG 2026. |
| Renglones del Formulario 210 | numerados según la versión AG 2023–2025 (verificada con formularios reales) | Resolución DIAN que prescriba el formulario del AG 2026. |

## Confirmado

- **Pensiones del exterior:** desde la Ley 2277 de 2022 tienen la misma exención de 1.000 UVT mensuales (art. 206 num. 5).
- **Beneficio de auditoría:** el AG 2026 es el último año (art. 69 Ley 2294 de 2023; Oficio DIAN 4223 de 2026).
- **Tabla del art. 241:** las constantes de la ley generan saltos de ±0,1 UVT en los límites de tramo (1.700, 8.670 y 31.000 UVT); el motor reproduce la ley tal cual.

## Prácticas observadas en declaraciones reales (AG 2023–2025)

- Renglón 36 = cesantías exentas + 25 % de rentas de trabajo; renglón 39 = dependientes 10 % + parte del GMF.
- Las deducciones genéricas (GMF, intereses de vivienda) se imputan primero a rentas de capital y el exceso del límite se recorta primero en capital.
- Cada fuente (entidad) se redondea a miles antes de sumar en el renglón.
- Exógena: en filas de activos y pasivos manda el "Uso declaración sugerida" (R29/R30), porque la etiqueta se escribe desde el punto de vista del informante.
- Formularios 210 de AG 2022 y anteriores: la liquidación privada está una fila más abajo que en la versión AG 2023+.
