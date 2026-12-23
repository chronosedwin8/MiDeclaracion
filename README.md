# MiDeclaración

Plataforma de autoservicio para preparar la **declaración de renta de personas naturales residentes en Colombia (Formulario 210)**. El usuario sube sus documentos, el sistema los analiza y entrega el formulario calculado renglón por renglón, con una guía para presentarlo en MUISCA.

El plan completo está en [docs/PLAN.md](docs/PLAN.md).

## Estado

| Paquete | Estado |
|---|---|
| `packages/shared` | ✅ Dinero en enteros, redondeo DIAN (art. 577), conversión UVT (art. 868), DV del NIT |
| `packages/tax-engine` | ✅ Motor AG 2026: obligación de declarar, residencia, patrimonio, cédula general (4 subcédulas, límite 40 % / 1.340 UVT, 25 % / 790 UVT, 72 UVT, 1 % factura electrónica), pensiones, dividendos, ganancias ocasionales, descuentos, anticipo, sanciones, beneficio de auditoría y optimizador |
| `packages/db` | ✅ Esquema Prisma y migraciones (PostgreSQL local) |
| `packages/exogena-parser` | ✅ Lector del reporte de exógena de MUISCA (.xlsx/.xls) |
| `packages/doc-schemas` | ✅ Esquemas zod de documentos y hechos extraídos |
| `packages/doc-extraction` | ✅ Clasificación y extracción: 220, 210 (todas las versiones desde AG 2018), exógena, crédito hipotecario, cesantías, certificados bancarios (Bancolombia, Nequi, Davivienda con página girada), retenciones, avalúo de vehículo, RUT; ZIP y PDF con contraseña |
| `packages/reconciliation` | ✅ Conciliación documentos ↔ exógena ↔ respuestas: procedencia de cada valor, duplicados, diferencias, preguntas pendientes |
| `packages/pdf-render` | ✅ Borrador 210 en PDF, guía MUISCA y papeles de trabajo en Excel |
| `apps/api` | ✅ NestJS: registro/ingreso, casos, carga cifrada (AES-256-GCM), procesamiento en proceso, respuestas, liquidación, descargas, **histórico de declaraciones**, borrado de datos, auditoría |
| `apps/web` | ✅ Next.js: ¿Debo declarar?, ingreso, asistente (documentos → preguntas → resultado), descargas e histórico |
| Pendiente | Extracción con IA para escaneados (gancho `extractorIa` listo), MFA, Playwright, formulario oficial AG 2026 cuando la DIAN lo prescriba |

## Requisitos

- Node 22+ y pnpm 9
- PostgreSQL local (bases `mideclaracion_dev` y `mideclaracion_test`)

## Puesta en marcha

```bash
pnpm install
cp .env.example .env          # completar DATABASE_URL
cp .env.example .env.test     # DATABASE_URL → mideclaracion_test
pnpm db:migrate               # migraciones en dev
pnpm --filter @mideclaracion/db migrate:test
pnpm test                     # pruebas de todos los paquetes
```

Variables adicionales en `.env` (ver `.env.example`): `AUTH_SECRET` y `STORAGE_KEY` (32 bytes en hexadecimal cada una), `STORAGE_DIR`, `WEB_ORIGIN`, `API_PORT`.

```bash
pnpm --filter @mideclaracion/api dev   # API en http://localhost:4000/api
pnpm --filter @mideclaracion/web dev   # Web en http://localhost:3000 (redirige /api a la API)
```

## Histórico de declaraciones

Cada usuario guarda sus declaraciones en `/historico`: las **presentadas** (PDF del 210 de MUISCA, varias a la vez o en ZIP, o digitando sus valores) y las **calculadas** por MiDeclaración (se guardan solas al liquidar). Al liquidar un año se toma automáticamente la declaración del año anterior (la presentada; si no hay, la calculada) para el anticipo y el saldo a favor anteriores, el impuesto neto (anticipo y beneficio de auditoría) y el patrimonio líquido (comparación patrimonial). El número de años declarados define el porcentaje del anticipo (art. 807 ET). Al subir la presentada de un año ya calculado se muestran las diferencias.

## Preguntas y asistente con IA

Lo que los documentos no resuelven se pregunta en tarjetas en lenguaje sencillo: cada una explica por qué se pregunta, propone un valor cuando los documentos lo permiten ("Usar las sugerencias de la app") y ofrece respuestas de un clic ("No tuve gastos", "Sí, unos $X"). Las ya respondidas siguen visibles para corregirlas.

El **asistente con IA** (opcional) usa el modelo Claude (`claude-opus-5-5`) para sugerir la respuesta de cada pregunta pendiente, explicando en qué dato se basa o qué documento falta, y para responder preguntas puntuales sobre la declaración. Funciona así:

- Solo aparece si el servidor de la API tiene credenciales: `ant auth login` (perfil en `~/.config/anthropic`) o la variable `ANTHROPIC_API_KEY`. `MIDECLARACION_IA=0` lo desactiva.
- La persona lo autoriza **por caso** (`PUT /api/casos/:id/asistente/autorizacion`), y puede retirar la autorización. Las respuestas del formulario no la cambian.
- Al modelo se envían los valores del caso (hechos extraídos, alertas, preguntas, respuestas y renglones), **sin** nombre, documento de identidad, correo ni nombres de archivo del contribuyente, ni nombres de dependientes.
- Las sugerencias se validan en el servidor (solo preguntas existentes, opciones válidas y valores enteros no negativos) y la persona decide cuáles aplicar.
- Usa los respaldos del servidor ante rechazos del modelo (`fallbacks: "default"`).

Endpoints: `GET /api/casos/:id/asistente`, `PUT …/autorizacion`, `POST …/sugerencias`, `POST …/chat`.

## Pruebas con declaraciones reales

El flujo completo (extracción → conciliación → motor) se contrastó con tres declaraciones reales presentadas (AG 2023, 2024 y 2025) de forma **solo local**; ningún dato real está en el repositorio. En AG 2025 coinciden todos los renglones de depuración, impuesto, retenciones y saldo a favor (diferencias de ±1.000 por redondeo). Las demás diferencias corresponden a partidas que reporta la exógena y que las declaraciones presentadas omitieron (cuentas por cobrar, saldos bancarios, rendimientos financieros, algunas deudas). El histórico reconoce las ocho declaraciones reales (AG 2018 a 2025, tres versiones del formulario) y la cadena de saldos a favor cuadra año a año.

## Principios del motor tributario

- Funciones puras y deterministas; parámetros por año en `packages/tax-engine/src/years/<AG>/params.ts`.
- Dinero siempre en pesos enteros; renglones aproximados al múltiplo de mil.
- Cada valor queda en la **traza** con su fórmula y artículo del Estatuto Tributario.
- Casos fuera de alcance (no residentes, obligados a contabilidad, SIMPLE, ECE, sucesiones) se **bloquean** con explicación.

> El contribuyente revisa, firma y responde por su declaración. Este software no reemplaza la asesoría profesional.
