-- A bounced cheque's costs: the bank's charge (an expense) and a fee charged back to the school (an invoice).
ALTER TABLE "supplier_invoices" ADD COLUMN "bouncedPaymentId" TEXT;
ALTER TABLE "supplier_payments" ADD COLUMN "bounceExpenseId" TEXT;
CREATE UNIQUE INDEX "supplier_invoices_bouncedPaymentId_key" ON "supplier_invoices"("bouncedPaymentId");
CREATE UNIQUE INDEX "supplier_payments_bounceExpenseId_key" ON "supplier_payments"("bounceExpenseId");
