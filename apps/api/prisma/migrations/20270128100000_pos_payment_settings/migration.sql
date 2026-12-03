-- AlterTable
ALTER TABLE "mpesa_stk_requests" ADD COLUMN     "gateway" TEXT NOT NULL DEFAULT 'PLATFORM';

-- CreateTable
CREATE TABLE "pos_payment_settings" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "paymentGateway" TEXT NOT NULL DEFAULT 'TUMA',
    "tumaEmail" TEXT,
    "tumaApiKeyEncrypted" TEXT,
    "mpesaAccountType" TEXT,
    "mpesaShortcode" TEXT,
    "mpesaTillNumber" TEXT,
    "mpesaConsumerKeyEncrypted" TEXT,
    "mpesaConsumerSecretEncrypted" TEXT,
    "mpesaPasskeyEncrypted" TEXT,
    "mpesaEnvironment" TEXT NOT NULL DEFAULT 'production',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pos_payment_settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "pos_payment_settings_organizationId_key" ON "pos_payment_settings"("organizationId");

-- AddForeignKey
ALTER TABLE "pos_payment_settings" ADD CONSTRAINT "pos_payment_settings_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
