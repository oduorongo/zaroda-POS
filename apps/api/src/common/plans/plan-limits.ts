import { extraTillPrice, tillLimit } from '../../platform-admin/subscriptions.util';
import { ForbiddenException } from '@nestjs/common';
import type { TenantTx } from '../prisma/tenant-scoped-prisma.service';

// Terminals the system makes for itself (online orders, hotel desk, school credit, construction certificates): never tills.
export const SYSTEM_TERMINALS = ['Online shop', 'Front desk', 'School credit sales', 'Construction certificates'];

/**
 * Refuses a new till or branch beyond the business's plan (Basic 1 till, the free Online Shop only plan none...).
 * A business with no device plan (rentals, construction) is not limited here. What already exists keeps working.
 */
export async function assertPlanAllows(tx: TenantTx, organizationId: string, what: 'TERMINAL' | 'BRANCH'): Promise<void> {
  const sub = await tx.subscription.findUnique({ where: { organizationId }, include: { plan: true } });
  if (!sub) return;
  const { plan } = sub;
  if (what === 'TERMINAL') {
    const used = await tx.terminal.count({ where: { branch: { organizationId }, deviceLabel: { notIn: SYSTEM_TERMINALS } } });
    const limit = tillLimit(sub);
    if (used >= limit) {
      const canAddOne = sub.extraTills < plan.maxExtraTills;
      throw new ForbiddenException(
        limit === 0 && plan.tier === 'SCHOOL_ORDERS'
          ? 'The School orders only plan has no till for counter sales. Ask ZARODA to move you to the School Supplier plan to sell at the counter with ZARODA.'
          : limit === 0
          ? `The ${plan.name} plan has no tills. Ask ZARODA to move you to a paid plan to sell in-store with ZARODA.`
          : `Your ${plan.name} plan allows ${limit} till${limit === 1 ? '' : 's'}. ` +
            (canAddOne && plan.billingCycle === 'SEASONAL'
              ? `Ask ZARODA to add an extra till (KES ${Number(plan.extraTillAnnualKes).toLocaleString('en-KE')} a year).`
              : canAddOne
              ? `Ask ZARODA to add an extra till (KES ${extraTillPrice(sub).toLocaleString('en-KE')} more a month) or move you to a bigger plan.`
              : 'Ask ZARODA to move you to a bigger plan to add more.'),
      );
    }
    return;
  }
  const used = await tx.branch.count({ where: { organizationId } });
  const branches = plan.maxBranches + (sub.extraBranches ?? 0);
  if (used >= branches) {
    throw new ForbiddenException(
      `Your ${plan.name} plan allows ${branches} branch${branches === 1 ? '' : 'es'}. ` +
        (sub.extraBranches < plan.maxExtraBranches
          ? `Ask ZARODA to add an extra branch (KES ${Number(plan.extraBranchAnnualKes).toLocaleString('en-KE')} a year, with its own till).`
          : 'Ask ZARODA to move you to a bigger plan to add more.'),
    );
  }
}
