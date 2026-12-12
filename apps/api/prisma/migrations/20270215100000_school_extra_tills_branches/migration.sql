-- Extra tills and branches for school suppliers: KES 5,000 a year per extra till, KES 10,000 a year per extra branch (with its own till).
ALTER TABLE "plans" ADD COLUMN "maxExtraBranches" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "extraBranchAnnualKes" DECIMAL(12,2) NOT NULL DEFAULT 10000;
ALTER TABLE "subscriptions" ADD COLUMN "extraBranches" INTEGER NOT NULL DEFAULT 0;
UPDATE "plans" SET "maxExtraTills" = 10, "extraTillAnnualKes" = 5000, "maxExtraBranches" = 5, "extraBranchAnnualKes" = 10000, "updatedAt" = CURRENT_TIMESTAMP
WHERE "tier" = 'SEASONAL';
