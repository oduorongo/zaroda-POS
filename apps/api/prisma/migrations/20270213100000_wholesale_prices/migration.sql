-- AlterTable
ALTER TABLE "product_variants" ADD COLUMN "wholesalePrice" DECIMAL(12,2);

-- AlterTable
ALTER TABLE "customers" ADD COLUMN "isWholesale" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "buyerId" TEXT,
ADD COLUMN "wholesaleLinkHash" TEXT,
ADD COLUMN "wholesaleLinkExpiresAt" TIMESTAMP(3);

-- CreateIndex
CREATE UNIQUE INDEX "customers_wholesaleLinkHash_key" ON "customers"("wholesaleLinkHash");

-- CreateIndex
CREATE UNIQUE INDEX "customers_organizationId_buyerId_key" ON "customers"("organizationId", "buyerId");

-- AddForeignKey
ALTER TABLE "customers" ADD CONSTRAINT "customers_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "buyers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
