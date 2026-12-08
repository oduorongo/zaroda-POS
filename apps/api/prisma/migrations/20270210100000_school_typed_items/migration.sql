-- CreateEnum
CREATE TYPE "SchoolOrderRequestStatus" AS ENUM ('PENDING', 'ADDED', 'UNAVAILABLE');

-- AlterEnum
ALTER TYPE "SchoolOrderStatus" ADD VALUE 'AWAITING_SCHOOL';

-- AlterTable
ALTER TABLE "school_orders" ADD COLUMN     "schoolAcceptedAt" TIMESTAMP(3),
ADD COLUMN     "schoolAcceptedBy" TEXT;

-- CreateTable
CREATE TABLE "school_order_requests" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(14,3) NOT NULL,
    "status" "SchoolOrderRequestStatus" NOT NULL DEFAULT 'PENDING',
    "lineId" TEXT,
    "supplierNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "school_order_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "school_order_requests_lineId_key" ON "school_order_requests"("lineId");

-- CreateIndex
CREATE INDEX "school_order_requests_orderId_idx" ON "school_order_requests"("orderId");

-- AddForeignKey
ALTER TABLE "school_order_requests" ADD CONSTRAINT "school_order_requests_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "school_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_order_requests" ADD CONSTRAINT "school_order_requests_lineId_fkey" FOREIGN KEY ("lineId") REFERENCES "school_order_lines"("id") ON DELETE SET NULL ON UPDATE CASCADE;

