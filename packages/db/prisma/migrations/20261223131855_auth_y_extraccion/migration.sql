-- AlterTable
ALTER TABLE "Documento" ADD COLUMN     "extraccion" JSONB,
ADD COLUMN     "passwordRequerida" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Usuario" ADD COLUMN     "passwordHash" TEXT;
