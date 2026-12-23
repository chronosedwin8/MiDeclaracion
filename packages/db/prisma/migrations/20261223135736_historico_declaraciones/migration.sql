-- CreateEnum
CREATE TYPE "OrigenDeclaracion" AS ENUM ('PRESENTADA', 'CALCULADA');

-- CreateTable
CREATE TABLE "DeclaracionHistorica" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "anioGravable" INTEGER NOT NULL,
    "origen" "OrigenDeclaracion" NOT NULL,
    "casoId" TEXT,
    "numeroFormulario" TEXT,
    "formato" TEXT,
    "fechaPresentacion" TEXT,
    "valores" JSONB NOT NULL,
    "renglones" JSONB,
    "anioConfirmado" BOOLEAN NOT NULL DEFAULT true,
    "nombreArchivo" TEXT,
    "mimeType" TEXT,
    "sha256" TEXT,
    "rutaAlmacenamiento" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DeclaracionHistorica_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DeclaracionHistorica_usuarioId_idx" ON "DeclaracionHistorica"("usuarioId");

-- CreateIndex
CREATE UNIQUE INDEX "DeclaracionHistorica_usuarioId_anioGravable_origen_key" ON "DeclaracionHistorica"("usuarioId", "anioGravable", "origen");

-- AddForeignKey
ALTER TABLE "DeclaracionHistorica" ADD CONSTRAINT "DeclaracionHistorica_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeclaracionHistorica" ADD CONSTRAINT "DeclaracionHistorica_casoId_fkey" FOREIGN KEY ("casoId") REFERENCES "Caso"("id") ON DELETE SET NULL ON UPDATE CASCADE;
