ALTER TABLE "supplier_invoices" ADD COLUMN "isOpening" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "supplier_bills" ADD COLUMN "isOpening" BOOLEAN NOT NULL DEFAULT false;
