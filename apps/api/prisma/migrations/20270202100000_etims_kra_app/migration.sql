-- AlterTable
ALTER TABLE "etims_settings" ADD COLUMN "kraAppMode" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "etims_kra_app_invoices" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "saleClientId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'WAITING',
    "buyerPin" TEXT,
    "buyerName" TEXT,
    "kraInvoiceNo" TEXT,
    "issuedAt" TIMESTAMP(3),
    "issuedByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "etims_kra_app_invoices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "etims_kra_app_invoices_organizationId_status_createdAt_idx" ON "etims_kra_app_invoices"("organizationId", "status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "etims_kra_app_invoices_organizationId_saleClientId_key" ON "etims_kra_app_invoices"("organizationId", "saleClientId");

-- AddForeignKey
ALTER TABLE "etims_kra_app_invoices" ADD CONSTRAINT "etims_kra_app_invoices_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
