-- CreateEnum
CREATE TYPE "DataImportStatus" AS ENUM ('DONE', 'UNDONE');

-- AlterTable
ALTER TABLE "products" ADD COLUMN     "importId" TEXT;

-- AlterTable
ALTER TABLE "product_variants" ADD COLUMN     "importId" TEXT;

-- AlterTable
ALTER TABLE "customers" ADD COLUMN     "importId" TEXT;

-- AlterTable
ALTER TABLE "suppliers" ADD COLUMN     "importId" TEXT;

-- AlterTable
ALTER TABLE "supplier_bills" ADD COLUMN     "importId" TEXT;

-- CreateTable
CREATE TABLE "data_imports" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "industryType" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "rowCount" INTEGER NOT NULL,
    "created" JSONB NOT NULL,
    "limitExempt" BOOLEAN NOT NULL DEFAULT false,
    "status" "DataImportStatus" NOT NULL DEFAULT 'DONE',
    "createdByOrgUserId" TEXT,
    "createdByPlatformAdminId" TEXT,
    "assisted" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "undoneAt" TIMESTAMP(3),
    "undoneByOrgUserId" TEXT,
    "undoneByPlatformAdminId" TEXT,
    "undoReason" TEXT,

    CONSTRAINT "data_imports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "data_imports_organizationId_kind_status_idx" ON "data_imports"("organizationId", "kind", "status");

-- CreateIndex
CREATE INDEX "products_importId_idx" ON "products"("importId");

-- CreateIndex
CREATE INDEX "product_variants_importId_idx" ON "product_variants"("importId");

-- CreateIndex
CREATE INDEX "customers_importId_idx" ON "customers"("importId");

-- CreateIndex
CREATE INDEX "suppliers_importId_idx" ON "suppliers"("importId");

-- CreateIndex
CREATE INDEX "supplier_bills_importId_idx" ON "supplier_bills"("importId");

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_importId_fkey" FOREIGN KEY ("importId") REFERENCES "data_imports"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_importId_fkey" FOREIGN KEY ("importId") REFERENCES "data_imports"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customers" ADD CONSTRAINT "customers_importId_fkey" FOREIGN KEY ("importId") REFERENCES "data_imports"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_importId_fkey" FOREIGN KEY ("importId") REFERENCES "data_imports"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_bills" ADD CONSTRAINT "supplier_bills_importId_fkey" FOREIGN KEY ("importId") REFERENCES "data_imports"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "data_imports" ADD CONSTRAINT "data_imports_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

