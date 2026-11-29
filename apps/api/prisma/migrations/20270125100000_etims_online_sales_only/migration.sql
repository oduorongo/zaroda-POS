-- Send only online shop sales to KRA (the shop uses another till system).
ALTER TABLE "etims_settings" ADD COLUMN "onlineSalesOnly" BOOLEAN NOT NULL DEFAULT false;
