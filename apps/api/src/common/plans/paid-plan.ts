import { CallHandler, ExecutionContext, ForbiddenException, Injectable, NestInterceptor, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { from, Observable, switchMap } from 'rxjs';
import { ONLINE_ONLY_TIER } from '../../platform-admin/subscriptions.util';
import type { TenantTx } from '../prisma/tenant-scoped-prisma.service';
import { TenantScopedPrismaService } from '../prisma/tenant-scoped-prisma.service';
import { tenantContext } from '../tenant/tenant-context';

export const PAID_PLAN_KEY = 'paidPlanFeature';

/** A feature the free Online Shop only plan does not include (what it is called, for the upgrade message). Checked on the server. */
export const PaidPlan = (feature: string) => SetMetadata(PAID_PLAN_KEY, feature);

export const isOnlineOnly = async (tx: TenantTx, organizationId: string) =>
  (await tx.subscription.findUnique({ where: { organizationId }, select: { plan: { select: { tier: true } } } }))?.plan.tier === ONLINE_ONLY_TIER;

export const upgradeError = (feature: string) =>
  new ForbiddenException({
    statusCode: 403,
    code: 'PLAN_UPGRADE',
    feature,
    message: `The free Online Shop only plan does not include this: ${feature}. Move to a paid plan (from Basic) to use it: ask ZARODA or your ZARODA team member.`,
  });

/**
 * Refuses a @PaidPlan() feature to a business on the free Online Shop only plan, whatever the request (reading too), so a hidden
 * menu is never the only lock. Runs after the tenant context; does nothing for requests that are not a business's.
 */
@Injectable()
export class PaidPlanInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly tenantPrisma: TenantScopedPrismaService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const feature = this.reflector.getAllAndOverride<string | undefined>(PAID_PLAN_KEY, [context.getHandler(), context.getClass()]);
    const store = tenantContext.getStore();
    if (!feature || !store?.organizationId) return next.handle();
    const handled = next.handle();
    return from(this.tenantPrisma.run((tx) => isOnlineOnly(tx, store.organizationId))).pipe(
      switchMap((free) => {
        if (free) throw upgradeError(feature);
        return handled;
      }),
    );
  }
}
