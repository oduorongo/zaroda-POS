-- Self sign-ups (no team member) are credited to one chosen team member; schools can be moved between members.
ALTER TABLE "sales_payout_settings" ADD COLUMN IF NOT EXISTS "selfSignupAgentId" TEXT;
ALTER TABLE "sales_schools" ADD COLUMN IF NOT EXISTS "transferredAt" TIMESTAMP(3);

-- Owner's choice (2026-12-01): TEAM ONGO's leader, ODWUOR ONGO. Only where that person exists (not on test databases).
INSERT INTO "sales_payout_settings" ("id", "updatedAt") VALUES ('default', NOW()) ON CONFLICT ("id") DO NOTHING;
UPDATE "sales_payout_settings"
   SET "selfSignupAgentId" = a."id"
  FROM "sales_agents" a
 WHERE "sales_payout_settings"."id" = 'default'
   AND "sales_payout_settings"."selfSignupAgentId" IS NULL
   AND a."id" = '04140e75-78f8-4610-b1d0-7bd21ae236b3';
