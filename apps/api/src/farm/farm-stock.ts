import { BadRequestException } from '@nestjs/common';
import { TenantTx } from '../common/prisma/tenant-scoped-prisma.service';

/** Refuses taking more than is in store, so stock never goes below zero: record the delivery first. */
export async function assertInStock(tx: TenantTx, branchId: string | null, variantId: string, qty: number) {
  if (!branchId || qty <= 0) return;
  const item = await tx.inventoryItem.findUnique({ where: { branchId_variantId: { branchId, variantId } } });
  const onHand = Number(item?.quantity ?? 0);
  if (onHand + 1e-9 >= qty) return;
  const v = await tx.productVariant.findUnique({ where: { id: variantId }, include: { product: { select: { name: true, baseUnit: true } } } });
  const unit = v?.product.baseUnit ?? '';
  throw new BadRequestException(
    `Only ${Math.max(0, Math.round(onHand * 1000) / 1000)} ${unit} of ${v?.product.name ?? 'this item'} in store, not ${qty}. Record the delivery first (Farm inputs, Add stock).`,
  );
}
