-- School orders only: a school supplier that keeps its other POS for counter sales. KES 8,500 a year in 2 termly instalments, no tills.
INSERT INTO "plans" ("id", "tier", "name", "priceKes", "billingPeriodDays", "billingCycle", "annualPriceKes", "instalmentCount", "instalmentKes",
  "maxDevices", "maxBranches", "maxExtraTills", "active", "createdAt", "updatedAt")
VALUES (gen_random_uuid()::text, 'SCHOOL_ORDERS', 'School orders only', 8500, 365, 'SEASONAL', 8500, 2, 4250, 0, 1, 0, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("tier") DO NOTHING;
