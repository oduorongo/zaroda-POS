ALTER TABLE "etims_settings" ADD COLUMN "ownTillOnline" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "etims_settings" ADD COLUMN "ownTillStartAt" TIMESTAMP(3);
ALTER TABLE "online_orders" ADD COLUMN "kraInvoiceNo" TEXT;
ALTER TABLE "online_orders" ADD COLUMN "kraInvoiceAt" TIMESTAMP(3);
ALTER TABLE "online_orders" ADD COLUMN "kraInvoiceBy" TEXT;
