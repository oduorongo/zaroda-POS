-- CreateTable
CREATE TABLE "qbo_connections" (
    "organizationId" TEXT NOT NULL,
    "realmId" TEXT,
    "companyName" TEXT,
    "homeCurrency" TEXT,
    "refreshTokenEncrypted" TEXT,
    "accessTokenEncrypted" TEXT,
    "accessExpiresAt" TIMESTAMP(3),
    "refreshExpiresAt" TIMESTAMP(3),
    "stateHash" TEXT,
    "stateExpiresAt" TIMESTAMP(3),
    "startDate" DATE,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "accountMap" JSONB NOT NULL DEFAULT '{}',
    "customerRef" TEXT,
    "vendorRef" TEXT,
    "watermark" TIMESTAMP(3),
    "lockedUntil" TIMESTAMP(3),
    "lastRunAt" TIMESTAMP(3),
    "lastError" TEXT,
    "connectedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "qbo_connections_pkey" PRIMARY KEY ("organizationId")
);

-- CreateTable
CREATE TABLE "qbo_day_syncs" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "status" TEXT NOT NULL,
    "fingerprint" TEXT,
    "qboEntryId" TEXT,
    "syncToken" TEXT,
    "total" DECIMAL(14,2),
    "message" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "qbo_day_syncs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "qbo_day_syncs_organizationId_status_idx" ON "qbo_day_syncs"("organizationId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "qbo_day_syncs_organizationId_day_key" ON "qbo_day_syncs"("organizationId", "day");

-- AddForeignKey
ALTER TABLE "qbo_connections" ADD CONSTRAINT "qbo_connections_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qbo_day_syncs" ADD CONSTRAINT "qbo_day_syncs_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

