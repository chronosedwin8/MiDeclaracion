# Plan de trabajo — "MiDeclaración": software de declaración de renta para personas naturales (Colombia)

## Contexto

El objetivo es construir una plataforma web de autoservicio, al estilo de Tributi, para personas naturales residentes en Colombia. El usuario sube sus documentos (certificados, extractos, información exógena de la DIAN y declaración del año anterior). El sistema los clasifica y extrae sus datos con IA, pregunta lo que falte y aplica todas las reglas del Estatuto Tributario (ET). Al final entrega el **Formulario 210 calculado renglón por renglón**, listo para que el usuario lo transcriba y firme en MUISCA con su firma electrónica.

El repositorio parte vacío: es un proyecto nuevo.

**Decisiones tomadas con el usuario**
- **Stack:** TypeScript full-stack (Next.js + NestJS + PostgreSQL), con un motor tributario en TypeScript compartido.
- **Presentación:** el sistema entrega un borrador más una guía paso a paso. El usuario presenta y firma en MUISCA. No hay RPA ni se guardan credenciales DIAN, porque la DIAN no ofrece una API pública para que terceros presenten el 210.
- **Alcance inicial:** año gravable (AG) 2026, que se declara entre agosto y octubre de 2027. El motor queda **versionado por año** para añadir después el AG 2027 (Ley de Rescate) y los años atrasados.
- **Modelo:** 100 % autoservicio, sin contadores en el flujo. Los casos fuera de alcance se **detectan y bloquean** con un mensaje claro.

**Marco legal vigente que fija el diseño** (verificado el 23-dic-2026)
- **AG 2026:** rige la Ley 2277 de 2022 (sistema cedular). La UVT 2026 es de **$52.374** (Res. DIAN 000238 de 2025).
- **Ley de Rescate Económico** (PL 477/2026 C – 328/2026 S): aprobada en conciliación el 21-dic-2026 y **pendiente de sanción**. Si se promulga en 2026, aplica desde el **AG 2027**. Cambia, entre otros: los topes para declarar (1.040 UVT de ingresos y 720 UVT de renta), la tabla del art. 241 (nuevo tramo del 9 %), el límite de rentas exentas y deducciones (1.180 UVT), el tope del 25 % (630 UVT), la eliminación de la deducción de 72 UVT por dependiente, loterías al 30 %, el impuesto al patrimonio y la normalización 2027. Hay discrepancias entre fuentes, así que se parametriza solo después de leer el texto sancionado.
- **UVT 2027:** proyecto de $55.673, con resolución final pendiente. Se usa para sanciones liquidadas en 2027 y para los umbrales de activos en el exterior y de patrimonio al 1-ene-2027.
- **Beneficio de auditoría (art. 689-3 ET, art. 69 de la Ley 2294 de 2023):** el **AG 2026 es el último año** en que aplica.
- **Formulario 210:** está prescrito en la Res. 227 de 2025 (Resolución Única), arts. 1.2.2.12 y 1.2.2.13. La DIAN suele prescribir la versión del AG 2026 entre febrero y abril de 2027.

---

## 1. Alcance funcional: matriz completa de casos

El motor cubre **todo lo que puede aparecer en un Formulario 210 de un residente**. Cada caso se marca como **[MVP]** (temporada 2027) o **[Bloqueo]**: se detecta, se explica y no se procesa en el MVP.

### 1.1 Obligación de declarar (arts. 591-594-3 y 592 ET; decreto de calendario)
El sistema incluye un verificador gratuito "¿Debo declarar?". Para el AG 2026, la persona debe declarar si **cualquiera** de estas condiciones se cumple:
- Patrimonio bruto a 31-dic-2026 mayor que 4.500 UVT (**$235.683.000**).
- Ingresos brutos iguales o mayores que 1.400 UVT (**$73.323.600**; la DIAN redondea a $73.324.000).
- Consumos con tarjeta de crédito, compras y consumos totales, o consignaciones, depósitos e inversiones mayores que 1.400 UVT (cada uno por separado).
- Ser responsable de IVA a 31-dic.

Otros puntos del verificador:
- Si la persona no está obligada, también se le ofrece la declaración voluntaria, útil para recuperar retenciones (saldo a favor).

### 1.2 Residencia fiscal (art. 10 ET) [MVP]
- Un cuestionario determina la residencia. Criterios:
  - más de 183 días en Colombia dentro de 365 días consecutivos;
  - nacionales con cónyuge o hijos dependientes residentes;
  - 50 % o más de los ingresos de fuente nacional;
  - 50 % o más de los bienes administrados en Colombia o poseídos en Colombia;
  - no acreditar residencia en el exterior;
  - residir en un paraíso fiscal.
- Los **no residentes** declaran en el Formulario 110 → **[Bloqueo]**.
- Los residentes **declaran su renta mundial**.

### 1.3 Perfiles fuera de alcance del MVP → [Bloqueo] con explicación
- Personas obligadas a llevar contabilidad (comerciantes). Exigen el Formato 2517 de conciliación fiscal y, sobre 100.000 UVT, firma de contador.
- Contribuyentes del Régimen SIMPLE (Formulario 260).
- Residentes con Entidades Controladas del Exterior (régimen ECE, art. 882 ET).
- Sucesiones ilíquidas. Usan el 210, pero se dejan para la fase 6.
- Rentas exentas especiales poco frecuentes del art. 235-2. Se ofrecen como "otras rentas exentas" con soporte, solo si no requieren reglas especiales.

### 1.4 Patrimonio (arts. 261-287 ET) [MVP]
Valor fiscal a 31-dic-2026 de cada tipo de bien:
- **Cuentas de ahorro y corrientes, billeteras digitales (Nequi, Daviplata), CDT y fiducias:** saldo certificado.
- **Fondos de inversión colectiva, fondos de pensiones voluntarias, cesantías y cuentas AFC:** saldo certificado.
- **Acciones y aportes:** costo fiscal (art. 272), no el valor de mercado. Incluye acciones en bolsa (certificado del comisionista) y participaciones en sociedades.
- **Inmuebles:** el mayor entre el costo fiscal (adquisición + reajuste del art. 70 o 73 + mejoras) y el avalúo catastral (art. 277). Si un inmueble se tiene en comunidad, se registra el porcentaje de propiedad.
- **Vehículos:** costo fiscal (costo de adquisición + reajustes).
- **Criptoactivos:** costo fiscal, según la doctrina DIAN vigente.
- **Cuentas por cobrar y préstamos a terceros:** valor nominal.
- **Bienes en el exterior:** se convierten con la TRM de 31-dic-2026 (art. 269).
- **Deudas (pasivos):** créditos hipotecarios, de vehículo, de libre inversión, tarjetas de crédito, leasing y deudas con particulares. Todas deben estar soportadas (arts. 283 y 770 ET).

Reglas transversales:
- Comparación con el patrimonio del año anterior para alertar sobre **renta por comparación patrimonial** (arts. 236-239 ET).
- Bienes con el cónyuge: solo se declara la parte propia (sociedad conyugal).

### 1.5 Cédula general (arts. 330-336 ET) [MVP]
Tiene cuatro subcédulas. Cada una lleva ingresos brutos, ingresos no constitutivos de renta (INCR), costos y deducciones procedentes, rentas exentas y renta líquida.

**a) Rentas de trabajo laborales**
- **Ingresos:** salarios, prestaciones, primas, vacaciones, bonificaciones, indemnizaciones, cesantías e intereses sobre cesantías. Las cesantías se reconocen al consignarse al fondo o, en el régimen tradicional, al pagarse.
- **INCR:**
  - aportes obligatorios a salud (art. 56) y a pensión (art. 55);
  - aportes voluntarios al RAIS: hasta el 25 % del ingreso y máximo 2.500 UVT (art. 55);
  - pagos de alimentación a terceros: hasta 41 UVT mensuales para salarios hasta 310 UVT (art. 387-1).
- **Rentas exentas:**
  - indemnizaciones por accidente de trabajo o enfermedad, licencia de maternidad y gastos de entierro (art. 206, nums. 1-3);
  - cesantías e intereses (num. 4): exención total si el salario promedio de los últimos 6 meses es de hasta 350 UVT, con tabla de reducción hasta 650 UVT;
  - gastos de representación (nums. 7 y 9);
  - beneficios de miembros de la Fuerza Pública;
  - **25 % de las rentas de trabajo (num. 10), con tope anual de 790 UVT**;
  - aportes voluntarios a fondos de pensiones voluntarias (art. 126-1) y a cuentas AFC o AVC (art. 126-4): hasta el 30 % del ingreso y máximo 3.800 UVT anuales;
  - rentas exentas de la Decisión 578 de la CAN, para ingresos de países de la Comunidad Andina.

**b) Rentas de trabajo no laborales** (honorarios y servicios de independientes)
- El contribuyente **elige** entre restar costos y gastos (art. 336, num. 4) **o** tomar la renta exenta del 25 %, pero no ambos. El sistema simula las dos opciones y recomienda la mejor.
- Los costos deben estar soportados con factura electrónica o documento soporte (art. 771-2) y cumplir la bancarización (art. 771-5).
- Se restan como INCR los aportes a seguridad social de los independientes (salud, pensión y ARL), soportados con la planilla PILA.

**c) Rentas de capital**
- **Fuentes:** intereses y rendimientos financieros, arrendamientos, regalías y propiedad intelectual.
- **INCR:** componente inflacionario de los rendimientos financieros (arts. 38, 40-1 y 41; porcentaje fijado por decreto anual).
- **Costos y deducciones:** intereses, predial, ICA, mantenimiento, administración, depreciación de los inmuebles arrendados (arts. 128-140) y 50 % del GMF (art. 115).

**d) Rentas no laborales**
- **Fuentes:** ventas de bienes, actividades comerciales o agropecuarias no obligadas a contabilidad, venta de activos poseídos menos de 2 años, indemnizaciones, ingresos varios y recompensas (art. 42).
- **INCR:** utilidad en venta de acciones en bolsa, hasta el 10 % de la sociedad (art. 36-1); indemnizaciones por seguros de daño (art. 45); gananciales (art. 47); donaciones a partidos políticos (art. 47-1); apoyos económicos del Estado para estudios (art. 46).
- **Costos:** costos y gastos soportados.

**Deducciones de la cédula general** (sujetas al límite)
- Intereses de crédito de vivienda o leasing habitacional: hasta 1.200 UVT anuales (art. 119).
- Dependientes: 10 % del ingreso bruto de rentas de trabajo, máximo 32 UVT mensuales (art. 387). Califican:
  - hijos menores de 18 años;
  - hijos de 18 a 23 años que estudian;
  - hijos dependientes por discapacidad;
  - cónyuge o compañero con ingresos menores de 260 UVT;
  - padres o hermanos dependientes.
- Medicina prepagada y seguros de salud: hasta 16 UVT mensuales (art. 387).
- Intereses de créditos educativos del ICETEX: hasta 100 UVT anuales (art. 119, parágrafo).
- 50 % del GMF certificado (art. 115).

**Límite global (art. 336)**
- La suma de rentas exentas y deducciones no puede superar el **40 %** de (ingresos brutos − INCR), ni **1.340 UVT** anuales.
- **Por fuera del límite** van dos beneficios:
  - **72 UVT por dependiente**, hasta 4 dependientes. Se valida con la doctrina DIAN si un mismo dependiente puede usarse para esta deducción y para la del 10 %, y a quiénes aplica.
  - **1 % de las compras soportadas con factura electrónica**, hasta 240 UVT. Las compras deben haberse pagado por medios electrónicos y no haberse usado como costo ni deducción.
- El motor **asigna los beneficios** entre subcédulas de forma óptima y respeta los límites.

**Otros renglones de la cédula general**
- Compensación de pérdidas fiscales de años anteriores (art. 330, con reglas de subcédula).
- Excesos de renta presuntiva de años anteriores.
- **Renta presuntiva al 0 %** (art. 188). El renglón se conserva.
- **Rentas gravables:** activos omitidos, pasivos inexistentes y comparación patrimonial.

### 1.6 Cédula de pensiones (arts. 337 y 206, num. 5) [MVP]
- **Ingresos:** pensiones de vejez, invalidez, sobrevivencia y riesgos laborales; indemnizaciones sustitutivas y devoluciones de saldos.
- **INCR:** aportes a salud.
- **Renta exenta:** hasta **1.000 UVT mensuales**.
- **Pensiones del exterior:** se aplica el tratamiento vigente, que se debe validar en el instructivo y la doctrina; se marca como regla con fuente.
- **Integración:** la renta líquida de pensiones **se suma** a la de la cédula general para aplicar la tabla del art. 241 (art. 331).

### 1.7 Cédula de dividendos y participaciones (arts. 242, 49 y 254-1) [MVP]
- **Dividendos nacionales no gravados** (art. 49, num. 3): se integran a la base de la tabla del art. 241. Llevan un **descuento del 19 %** sobre el exceso de 1.090 UVT (art. 254-1).
- **Dividendos gravados** (art. 49, parágrafo 2): primero se gravan a la tarifa del art. 240 (35 %) y el remanente va a la tabla.
- **Dividendos de sociedades del exterior** y su descuento por impuestos pagados en el exterior.
- **Utilidades de 2016 y anteriores:** régimen de transición.

### 1.8 Ganancias ocasionales (arts. 299-317 ET) [MVP]
- **Hechos que las generan:**
  - venta de activos fijos poseídos 2 años o más, como inmuebles, vehículos, acciones y criptoactivos (costo fiscal con reajuste de los arts. 69-73);
  - liquidación de sociedades con 2 años o más;
  - herencias, legados, porción conyugal y donaciones;
  - seguros de vida;
  - loterías, rifas, premios y apuestas.
- **Exenciones (art. 307 y otros):**
  - vivienda del causante: primeras 13.000 UVT;
  - porción conyugal, herencia o legado a legitimarios: primeras 3.250 UVT;
  - 20 % de las donaciones o legados a no legitimarios, con tope de 1.625 UVT;
  - seguros de vida: primeras 3.250 UVT;
  - **utilidad en la venta de la casa o apartamento de habitación: primeras 5.000 UVT** (art. 311-1), si el dinero se deposita en una cuenta AFC o se abona a un crédito hipotecario.
- **Tarifas:** **15 %** en general y **20 %** para loterías, rifas y premios.

### 1.9 Liquidación privada [MVP]
- **Impuesto sobre la renta gravable:** tabla del art. 241 en UVT.

  | Renta gravable (UVT) | Impuesto |
  |---|---|
  | 0 – 1.090 | 0 % |
  | > 1.090 – 1.700 | (renta − 1.090) × 19 % |
  | > 1.700 – 4.100 | (renta − 1.700) × 28 % + 116 UVT |
  | > 4.100 – 8.670 | (renta − 4.100) × 33 % + 788 UVT |
  | > 8.670 – 18.970 | (renta − 8.670) × 35 % + 2.296 UVT |
  | > 18.970 – 31.000 | (renta − 18.970) × 37 % + 5.901 UVT |
  | > 31.000 | (renta − 31.000) × 39 % + 10.352 UVT |

- **Descuentos tributarios:**
  - impuestos pagados en el exterior (art. 254);
  - donaciones a entidades sin ánimo de lucro: 25 % (art. 257);
  - dividendos (art. 254-1);
  - IVA en activos fijos reales productivos, cuando aplique (art. 258-1).
  - Se aplican con los límites del art. 258.
- **Resultado:** impuesto neto de renta, impuesto de ganancias ocasionales y total del impuesto a cargo.
- **Créditos a favor:**
  - anticipo liquidado el año anterior;
  - saldo a favor del año anterior que no se pidió en devolución ni compensación;
  - **retenciones en la fuente** de todos los certificados.
- **Anticipo del año siguiente (art. 807):** 25 % el primer año que se declara, 50 % el segundo y 75 % desde el tercero. El motor calcula los dos procedimientos y toma el menor.
- **Cierre:** sanciones, total saldo a pagar o saldo a favor y guía para pedir la devolución (solicitud en el Formulario 010).
- **Beneficio de auditoría AG 2026 (art. 689-3):** el impuesto neto debe crecer 25 % (firmeza en 12 meses) o 35 % (firmeza en 6 meses) frente al año anterior, y el impuesto del año base debe ser de al menos 71 UVT. Exige presentar y pagar a tiempo. El sistema simula cuánto habría que pagar de más para obtenerlo.

### 1.10 Sanciones e intereses [MVP para el cálculo]
- **Extemporaneidad (art. 641):** 5 % del impuesto por mes o fracción. Si no hay impuesto, se calcula sobre los ingresos brutos.
- **Sanción mínima:** 10 UVT del año en que se liquida (art. 639).
- **Corrección (art. 644):** 10 % del mayor valor (20 % después de un emplazamiento).
- **Reducción (art. 640):** al 50 % o al 75 %.
- **Intereses moratorios (arts. 634-635):** tasa de usura menos 2 puntos, liquidada por días.
- **Declaraciones de corrección (arts. 588-589):** el sistema genera la corrección a partir de una declaración ya presentada [MVP básico].

### 1.11 Obligaciones conexas que el sistema detecta y avisa
- **Formulario 160 (activos en el exterior):** lo presentan los residentes con activos en el exterior por más de 2.000 UVT al 1-ene. **Fase 6.**
- **Formulario 420 (impuesto al patrimonio):** aplica con patrimonio líquido de 72.000 UVT o más al 1-ene según la Ley 2277. La Ley de Rescate cambia el umbral a 95.500 UVT para 2027-2030 si se sanciona. **Fase 6.**
- **Impuesto de normalización y normalización de criptoactivos 2027** (si se sanciona la Ley de Rescate): solo alerta.
- **RUT:** se verifica la responsabilidad 05 (renta) y se guía la actualización.
- **Pago:** Formulario 490 por PSE o en bancos.
- **Firmeza y conservación de soportes:** regla general de 3 años (art. 714), plazos especiales con pérdidas y beneficio de auditoría. Se entrega una lista de los soportes que hay que guardar.

---

## 2. Ingesta y análisis de documentos

### 2.1 Catálogo de documentos (cada uno con un esquema `zod` y su extractor)
| Grupo | Documentos |
|---|---|
| Identidad y DIAN | RUT, **información exógena** (reporte de terceros en Excel o PDF), **declaración 210 del año anterior** (anticipo, saldo a favor, pérdidas, patrimonio y beneficio de auditoría), declaración sugerida de la DIAN si existe |
| Laboral y pensiones | **Certificado de ingresos y retenciones (Formulario 220)**, certificados de pensión, colillas, liquidación laboral |
| Independientes | Facturas electrónicas emitidas, cuentas de cobro, certificados de retención por honorarios o servicios (art. 381), planillas PILA, facturas y documentos soporte de costos |
| Bancos y finanzas | Certificados tributarios bancarios (saldos, rendimientos, retención, GMF, componente inflacionario), billeteras digitales, CDT, fiducias, fondos de inversión colectiva, certificados de comisionistas de bolsa, certificados de dividendos de sociedades |
| Fondos | Pensión obligatoria (aportes obligatorios y voluntarios), fondo de pensiones voluntarias, cuenta AFC, cesantías (saldo y retiros) |
| Deudas y deducciones | Crédito hipotecario o leasing (intereses y saldo), otros créditos y tarjetas (saldos), ICETEX, medicina prepagada y pólizas de salud, extractos de tarjeta de crédito (tope de consumos) |
| Bienes | Recibo de predial o avalúo catastral, escrituras y promesas de compraventa (costo y fecha), tarjeta de propiedad del vehículo, contratos de arrendamiento |
| Dependientes | Registro civil, certificado de estudio, certificado de discapacidad, declaración de dependencia |
| Ganancias ocasionales | Escritura o sentencia de sucesión, documento de donación, certificado de premio, pago de seguro de vida |
| Exterior | Extractos de bancos y brokers del exterior (por ejemplo, formularios 1099), certificados de impuestos pagados en el exterior, pensiones del exterior, estados de cuenta de exchanges de criptoactivos |
| Facturación electrónica | Exportación de "documentos recibidos" del portal DIAN, para el beneficio del 1 % y los costos |
| Donaciones | Certificados de donación de entidades sin ánimo de lucro (art. 125-2) |

### 2.2 Proceso de extracción
1. **Carga** de PDF, imagen, Excel o ZIP. Los archivos se guardan cifrados en un almacenamiento compatible con S3. Si el PDF tiene contraseña (como los certificados bancarios), se le pide al usuario.
2. **Detección de duplicados** (hash) y separación de archivos que traen varios certificados.
3. **Clasificación** del tipo de documento con un modelo de visión y lenguaje (API de Claude, `claude-opus-5-5`) y reglas heurísticas como encabezados, NIT del emisor o "Formulario 220".
4. **Extracción estructurada** con salidas tipadas según el esquema `zod` del documento. Cada campo lleva una puntuación de confianza y la página y zona de donde salió.
5. **Validaciones deterministas:**
   - dígito de verificación del NIT;
   - año gravable igual a 2026;
   - que los totales cuadren (por ejemplo, total de ingresos = suma de conceptos en el 220);
   - montos razonables.
6. **Confirmación del usuario:** cada valor extraído se muestra junto al recorte del documento. Los campos con baja confianza se marcan para revisión obligatoria.
7. **Lector de exógena:** interpreta los formatos que trae el reporte de terceros: 1001 pagos, 1003 retenciones, 1007 ingresos, 1008 cuentas por cobrar, 1009 pasivos, 1012 inversiones y cuentas, 2276 rentas de trabajo y pensiones, 1004 descuentos, 1647 ingresos para terceros, entre otros. Con eso **prellena** el caso.
8. **Conciliación de tres fuentes:** exógena, documentos y respuestas del usuario. Cada diferencia genera una alerta ("la DIAN tiene un reporte del Banco X por $Y que no has cargado"), porque la DIAN cruza esta información.

**Privacidad:** se usa la API de Claude bajo un acuerdo de tratamiento de datos o retención cero. Antes de enviar un documento al modelo se reduce la información personal que no hace falta.

---

## 3. Experiencia de usuario (asistente)

1. Registro con MFA y autorización de tratamiento de datos (Ley 1581 de 2012).
2. "¿Debo declarar?" con el verificador de topes.
3. **Perfilamiento por preguntas sí o no.** Ejemplos: ¿fuiste empleado?, ¿independiente?, ¿tienes inmuebles?, ¿recibiste herencias?, ¿tienes cuentas en el exterior?, ¿criptoactivos?, ¿dependientes? Las respuestas generan una **lista de documentos personalizada** y detectan los casos que se bloquean.
4. **Carga de documentos** con progreso por categoría. Se incluye una guía para descargar la exógena y la declaración anterior desde MUISCA.
5. Revisión y confirmación de los datos extraídos.
6. **Preguntas complementarias** para lo que ningún documento trae: fecha y costo de compra de bienes, tipo de dependiente, uso de la vivienda, si los costos se pagaron por medios electrónicos, etc.
7. **Optimización:** independientes (costos frente al 25 %), asignación de dependientes, beneficio del 1 % por factura electrónica, simulación del beneficio de auditoría y recomendaciones para el año siguiente (AFC, fondo de pensiones voluntarias, solicitar factura electrónica).
8. **Resultado:**
   - resumen ("pagas $X" o "tienes saldo a favor de $Y");
   - explicación por renglón con su artículo del ET y los documentos fuente;
   - semáforo de riesgo según las diferencias con la exógena.
9. **Entregables:**
   - PDF con el borrador del 210 renglón por renglón;
   - **guía MUISCA paso a paso**, en orden de casillas, con capturas;
   - papeles de trabajo en Excel;
   - lista de soportes que hay que conservar;
   - instrucciones de pago (490/PSE) o de devolución (010);
   - fecha de vencimiento según los dos últimos dígitos del NIT.
10. **Después de presentar:** el usuario sube el 210 presentado, el sistema verifica que coincida con lo calculado y lo guarda para el año siguiente.

---

## 4. Arquitectura técnica

Monorepo con **pnpm + Turborepo**:

```
apps/
  web/        Next.js (App Router), React, Tailwind, shadcn/ui: asistente, carga, revisión, resultados
  api/        NestJS (REST + OpenAPI): autenticación, casos, documentos, liquidación, pagos
  worker/     BullMQ (Redis): OCR y extracción con IA, lectura de exógena, generación de PDF
packages/
  tax-engine/        motor tributario PURO y determinista (sin E/S), versionado por año
    src/years/2026/params.ts     UVT, topes, tabla art. 241, límites (40 %, 1.340, 790, 1.200…), TRM 31-dic, % reajuste art. 70, % componente inflacionario
    src/years/2026/form210.ts    correspondencia concepto → renglón del 210 del AG 2026 (se ajusta cuando salga la resolución)
    src/rules/                   una regla por archivo, cada una con su referencia legal y su traza
    src/trace.ts                 árbol de explicación por renglón
  doc-schemas/       esquemas zod por tipo de documento
  doc-extraction/    clasificador y extractores (API de Claude con salidas estructuradas) + validadores
  exogena-parser/    lector de los formatos de exógena (1001, 1003, 1007, 1008, 1009, 1012, 2276…)
  reconciliation/    conciliación entre exógena, documentos y respuestas
  pdf-render/        borrador 210, guía MUISCA y papeles de trabajo (Excel con exceljs)
  shared/            tipos de dinero (enteros en pesos y redondeo DIAN al múltiplo de 1.000), fechas, NIT
docs/normativa/      fichas de cada regla: artículo, texto, doctrina y casos de prueba
```

- **Entorno de desarrollo:** se usa la **instancia local de PostgreSQL** que ya existe (`localhost:5432`, usuario `postgres`). La contraseña que dio el usuario va solo en `.env` (`DATABASE_URL=postgresql://postgres:<clave>@localhost:5432/mideclaracion_dev`); `.env` se incluye en `.gitignore` y se versiona un `.env.example` sin la clave. En la fase 0 se crean las bases `mideclaracion_dev` y `mideclaracion_test`. Redis para BullMQ también corre en local (o con Docker si no está instalado).
- **Datos:** PostgreSQL con Prisma. Tablas: usuarios, casos (uno por año gravable), documentos, campos extraídos (valor, confianza, origen), respuestas, liquidaciones versionadas y auditoría.
- **Principios del motor:**
  - funciones puras;
  - dinero en enteros (pesos), nunca en decimales de punto flotante;
  - redondeo de los renglones al múltiplo de 1.000 más cercano, como exige la DIAN;
  - parámetros por año en datos, no en el código;
  - **cada valor del 210 lleva su traza:** regla, artículo y documentos usados.
- **Seguridad y cumplimiento:**
  - TLS y cifrado de datos en reposo con KMS;
  - MFA y registro de auditoría;
  - borrado por solicitud y política de retención;
  - Ley 1581 de 2012 y Decreto 1377 de 2013: autorización para datos sensibles y de menores (dependientes), revisar la obligación de registro en el RNBD ante la SIC, transferencia internacional a un país con nivel adecuado;
  - términos y condiciones que dejan claro que el contribuyente revisa, firma y responde por su declaración;
  - los pagos del servicio por una pasarela (Wompi, PayU o Mercado Pago) sin guardar tarjetas.
- **Observabilidad:** OpenTelemetry y Sentry, más métricas de precisión de extracción por tipo de documento.

---

## 5. Fases y cronograma (hoy: 23-dic-2026; la temporada AG 2026 va aproximadamente del 11-ago al 26-oct-2027)

| Fase | Fechas | Entregables |
|---|---|---|
| **0. Fundaciones** | ene 2027 (3 sem.) | Monorepo, CI, entornos, autenticación. Fichas normativas de **todas** las reglas de la sección 1 en `docs/normativa/`. Matriz de casos de prueba "golden" (60 o más perfiles). Asesoría legal externa: términos, habeas data, aviso de "no es asesoría". |
| **1. Motor tributario AG 2026** | ene–mar | `tax-engine` completo: patrimonio, 4 subcédulas, límites, pensiones, dividendos, ganancias ocasionales, liquidación, anticipo, descuentos, sanciones, beneficio de auditoría, verificador de topes y optimizador (costos frente al 25 %, dependientes). Todos los casos golden en verde. |
| **2. Ingesta documental** | feb–abr | Carga, clasificación, extractores para los 30 o más tipos de documento, validadores, lector de exógena y conciliación. Conjunto etiquetado de 300 o más documentos reales anonimizados. |
| **3. Asistente y UX** | mar–may | Perfilamiento, listas de documentos personalizadas, revisión campo a campo, preguntas complementarias, resultados con explicación y semáforo de riesgo. Detección y bloqueo de los perfiles fuera de alcance. |
| **4. Salidas y ajuste oficial** | abr–jun | Al salir la resolución del 210 del AG 2026: actualizar `form210.ts` e instructivo. Cargar el decreto de calendario 2027, el reajuste del art. 70, el componente inflacionario y la TRM. Generar el PDF del 210, la guía MUISCA, el Excel de papeles de trabajo, la guía de pago y devolución y la corrección básica. Pagos del servicio. Pruebas de seguridad (pentest). |
| **5. Beta y lanzamiento** | jun–jul | Beta cerrada con casos reales. Cada borrador se transcribe en MUISCA y se guarda **sin presentar**, para comprobar que pasa las validaciones del formulario. Cálculo de control con un liquidador externo. Lanzamiento cuando la DIAN publique la exógena (mediados de julio de 2027). |
| **6. Después de la temporada** | nov 2027 → | Parámetros del AG 2027 con la **Ley de Rescate** ya sancionada (nueva tabla, topes y límites). Años atrasados 2023-2025 con sanciones. Formularios 160 y 420. Sucesiones ilíquidas. Evaluar si se habilitan perfiles hoy bloqueados (contabilidad/2517, ECE). |

**Lista de normas que hay que revisar cada mes** (cada una actualiza `params.ts` o `form210.ts`):
- sanción, número y texto final de la Ley de Rescate;
- resolución final de la UVT 2027;
- resolución que prescribe el Formulario 210 del AG 2026 y su instructivo;
- decreto de calendario tributario 2027;
- decretos de reajuste fiscal (art. 70) y de componente inflacionario del AG 2026;
- TRM de 31-dic-2026;
- estado de los decretos de emergencia 2025-2026 ante la Corte Constitucional (impuesto al patrimonio);
- conceptos de la DIAN sobre dependientes, el 1 % por factura electrónica y pensiones del exterior.

---

## 6. Verificación

1. **Pruebas unitarias por regla** (Vitest) en `packages/tax-engine`. Cada ficha normativa trae al menos un caso con el valor esperado y su artículo.
2. **Pruebas de propiedades** (fast-check). Ejemplos: las rentas exentas y deducciones nunca superan el 40 % ni 1.340 UVT; el 25 % nunca pasa de 790 UVT; los renglones siempre son múltiplos de 1.000; los totales del formulario son consistentes.
3. **Casos golden (60 o más perfiles)**, desde el asalariado básico hasta el caso mixto con inmuebles, dividendos, herencia, cuentas en el exterior, criptoactivos e independiente con costos. El valor esperado de cada renglón se calcula a mano, se contrasta con un liquidador externo y lo revisa un contador público durante el desarrollo, aunque el producto sea de autoservicio.
4. **Contraste con la DIAN:** se transcriben los casos en MUISCA y en el "Programa Ayuda Renta" y se guarda el borrador sin presentar, para confirmar que las validaciones del formulario no fallan.
5. **Precisión de extracción** sobre el conjunto etiquetado: 98 % o más a nivel de campo en los documentos principales (220, certificados bancarios, exógena). Revisión obligatoria cuando la confianza sea baja.
6. **Pruebas de extremo a extremo** (Playwright): perfilamiento → carga de documentos de muestra → revisión → resultado → descarga del PDF y la guía. Se ejecutan en CI con `pnpm turbo test` y `pnpm turbo e2e`.
7. **Seguridad:** pentest externo, revisión de cumplimiento de la Ley 1581 y prueba de borrado de datos.

---

## Fuentes principales consultadas
- UVT 2026 (Res. 000238/2025): https://normograma.dian.gov.co/dian/compilacion/docs/resolucion_dian_0238_2025.htm
- Proyecto de UVT 2027: https://incp.org.co/publicaciones/infoincp-publicaciones/impuestos/2026/11/la-unidad-de-valor-tributario-de-2027-de-fijaria-en-55-673/
- Ley de Rescate (aprobada y pendiente de sanción): https://www.portafolio.co/economia/ley-de-rescate-fiscal-asi-quedaron-los-nuevos-topes-para-declarar-renta-de-personas-naturales-508745 · https://www.hklaw.com/en/insights/publications/2026/11/proyecto-de-ley-de-rescate-economico-en-colombia · https://cwmas.com.co/poder/2026/12/21/ley-rescate-fiscal-aprobada-congreso/
- Resolución Única 227/2025 (Formulario 210): https://normograma.dian.gov.co/dian/compilacion/docs/resolucion_dian_0227_2025.htm
- Beneficio de auditoría hasta el AG 2026: https://actualicese.com/beneficio-de-auditoria-en-declaracion-de-renta-2026-sera-el-ultimo-ano-gravable/ · https://normograma.dian.gov.co/dian/compilacion/docs/oficio_dian_4223_2026.htm
- Formato 2517: https://www.dian.gov.co/Prensa/Paginas/NG-Prevalidador-Reporte-de-Conciliacion-Fiscal-para-personas-naturales-AG-2020.aspx
- Tributi (referencia de producto): https://www.tributi.com/blog/ayuda/tema/como-usamos-la-informacion-exogena-en-tributi · https://www.tributi.com/planes-tributi
- Micrositio DIAN de renta para personas naturales: https://micrositios.dian.gov.co/renta-personas-naturales-ag-2025/
