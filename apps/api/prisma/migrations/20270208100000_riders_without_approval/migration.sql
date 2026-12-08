-- Zaroda no longer approves riders: a rider is active once their name, phone and vehicle are filled in.
UPDATE "riders"
SET "status" = 'APPROVED', "approvedAt" = NOW()
WHERE "status" = 'PENDING' AND "fullName" IS NOT NULL AND "phone" IS NOT NULL AND "vehicleType" IS NOT NULL;
