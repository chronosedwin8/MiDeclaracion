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
| `packages/doc-extraction` | ✅ Clasificación y extracción: 220, 210 (AG 2020+), exógena, crédito hipotecario, cesantías, certificados bancarios (Bancolombia, Davivienda con página girada), retenciones, avalúo de vehículo, RUT; ZIP y PDF con contraseña |
| `packages/reconciliation` | ✅ Conciliación documentos ↔ exógena ↔ respuestas: procedencia de cada valor, duplicados, diferencias, preguntas pendientes |
| `packages/pdf-render` | ✅ Borrador 210 en PDF, guía MUISCA y papeles de trabajo en Excel |
| `apps/api` | ✅ NestJS: registro/ingreso, casos, carga cifrada (AES-256-GCM), procesamiento en proceso, respuestas, liquidación, descargas, borrado de datos, auditoría |
| `apps/web` | ✅ Next.js: ¿Debo declarar?, ingreso, asistente (documentos → preguntas → resultado) y descargas |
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

## Pruebas con declaraciones reales

El flujo completo (extracción → conciliación → motor) se contrastó con tres declaraciones reales presentadas (AG 2023, 2024 y 2025) de forma **solo local**; ningún dato real está en el repositorio. En AG 2025 coinciden todos los renglones de depuración, impuesto, retenciones y saldo a favor (diferencias de ±1.000 por redondeo). Las demás diferencias corresponden a partidas que reporta la exógena y que las declaraciones presentadas omitieron (cuentas por cobrar, saldos bancarios, rendimientos financieros, algunas deudas).

## Principios del motor tributario

- Funciones puras y deterministas; parámetros por año en `packages/tax-engine/src/years/<AG>/params.ts`.
- Dinero siempre en pesos enteros; renglones aproximados al múltiplo de mil.
- Cada valor queda en la **traza** con su fórmula y artículo del Estatuto Tributario.
- Casos fuera de alcance (no residentes, obligados a contabilidad, SIMPLE, ECE, sucesiones) se **bloquean** con explicación.

> El contribuyente revisa, firma y responde por su declaración. Este software no reemplaza la asesoría profesional.
