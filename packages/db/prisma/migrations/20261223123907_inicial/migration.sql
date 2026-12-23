-- CreateEnum
CREATE TYPE "EstadoCaso" AS ENUM ('PERFILAMIENTO', 'CARGA_DOCUMENTOS', 'REVISION', 'LIQUIDADO', 'PRESENTADO', 'BLOQUEADO');

-- CreateEnum
CREATE TYPE "EstadoDocumento" AS ENUM ('CARGADO', 'CLASIFICADO', 'EXTRAIDO', 'CONFIRMADO', 'ERROR');

-- CreateTable
CREATE TABLE "Usuario" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "nombre" TEXT,
    "tipoDocumento" TEXT NOT NULL DEFAULT 'CC',
    "numeroDocumento" TEXT,
    "mfaHabilitado" BOOLEAN NOT NULL DEFAULT false,
    "autorizacionDatosEn" TIMESTAMP(3),
    "autorizacionDatosVersion" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Usuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Caso" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "anioGravable" INTEGER NOT NULL,
    "estado" "EstadoCaso" NOT NULL DEFAULT 'PERFILAMIENTO',
    "perfil" JSONB NOT NULL,
    "bloqueos" JSONB,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Caso_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Documento" (
    "id" TEXT NOT NULL,
    "casoId" TEXT NOT NULL,
    "nombreArchivo" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "tamanoBytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "rutaAlmacenamiento" TEXT NOT NULL,
    "tipo" TEXT,
    "confianzaTipo" DOUBLE PRECISION,
    "estado" "EstadoDocumento" NOT NULL DEFAULT 'CARGADO',
    "error" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Documento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampoExtraido" (
    "id" TEXT NOT NULL,
    "documentoId" TEXT NOT NULL,
    "clave" TEXT NOT NULL,
    "valor" JSONB NOT NULL,
    "confianza" DOUBLE PRECISION NOT NULL,
    "pagina" INTEGER,
    "zona" JSONB,
    "confirmadoEn" TIMESTAMP(3),
    "valorConfirmado" JSONB,

    CONSTRAINT "CampoExtraido_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Respuesta" (
    "id" TEXT NOT NULL,
    "casoId" TEXT NOT NULL,
    "pregunta" TEXT NOT NULL,
    "valor" JSONB NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Respuesta_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Liquidacion" (
    "id" TEXT NOT NULL,
    "casoId" TEXT NOT NULL,
    "versionMotor" TEXT NOT NULL,
    "entrada" JSONB NOT NULL,
    "resultado" JSONB NOT NULL,
    "totalSaldoAPagar" BIGINT NOT NULL,
    "totalSaldoAFavor" BIGINT NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Liquidacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventoAuditoria" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT,
    "accion" TEXT NOT NULL,
    "entidad" TEXT NOT NULL,
    "entidadId" TEXT,
    "detalle" JSONB,
    "ip" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EventoAuditoria_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Usuario_email_key" ON "Usuario"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Usuario_numeroDocumento_key" ON "Usuario"("numeroDocumento");

-- CreateIndex
CREATE UNIQUE INDEX "Caso_usuarioId_anioGravable_key" ON "Caso"("usuarioId", "anioGravable");

-- CreateIndex
CREATE UNIQUE INDEX "Documento_casoId_sha256_key" ON "Documento"("casoId", "sha256");

-- CreateIndex
CREATE INDEX "CampoExtraido_documentoId_idx" ON "CampoExtraido"("documentoId");

-- CreateIndex
CREATE UNIQUE INDEX "Respuesta_casoId_pregunta_key" ON "Respuesta"("casoId", "pregunta");

-- CreateIndex
CREATE INDEX "Liquidacion_casoId_creadoEn_idx" ON "Liquidacion"("casoId", "creadoEn");

-- CreateIndex
CREATE INDEX "EventoAuditoria_usuarioId_creadoEn_idx" ON "EventoAuditoria"("usuarioId", "creadoEn");

-- AddForeignKey
ALTER TABLE "Caso" ADD CONSTRAINT "Caso_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Documento" ADD CONSTRAINT "Documento_casoId_fkey" FOREIGN KEY ("casoId") REFERENCES "Caso"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampoExtraido" ADD CONSTRAINT "CampoExtraido_documentoId_fkey" FOREIGN KEY ("documentoId") REFERENCES "Documento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Respuesta" ADD CONSTRAINT "Respuesta_casoId_fkey" FOREIGN KEY ("casoId") REFERENCES "Caso"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Liquidacion" ADD CONSTRAINT "Liquidacion_casoId_fkey" FOREIGN KEY ("casoId") REFERENCES "Caso"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventoAuditoria" ADD CONSTRAINT "EventoAuditoria_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
