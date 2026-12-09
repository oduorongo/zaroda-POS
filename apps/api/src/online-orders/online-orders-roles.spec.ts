import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import { ROLES_KEY } from '../auth/roles.decorator';
import { DeliveryStaffController } from '../delivery/delivery.controller';
import { OnlineOrdersController } from './online-orders.controller';

const reflector = new Reflector();
const rolesFor = (cls: { prototype: object }, method: string) =>
  reflector.getAllAndOverride<Role[]>(ROLES_KEY, [(cls.prototype as Record<string, () => unknown>)[method], cls as never]);

describe('who may handle online orders', () => {
  it('lets auditors read orders and their delivery', () => {
    expect(rolesFor(OnlineOrdersController, 'list')).toContain(Role.AUDITOR);
    expect(rolesFor(OnlineOrdersController, 'get')).toContain(Role.AUDITOR);
    expect(rolesFor(DeliveryStaffController, 'get')).toContain(Role.AUDITOR);
  });

  it('keeps every action from auditors and cashiers', () => {
    for (const m of ['accept', 'ready', 'complete', 'confirmPayment', 'cancel']) {
      expect(rolesFor(OnlineOrdersController, m)).not.toContain(Role.AUDITOR);
      expect(rolesFor(OnlineOrdersController, m)).not.toContain(Role.CASHIER);
    }
    for (const m of ['request', 'cancel']) expect(rolesFor(DeliveryStaffController, m)).not.toContain(Role.AUDITOR);
  });

  it('lets supervisors fulfil but only managers and owners cancel or mark paid', () => {
    for (const m of ['accept', 'ready', 'complete']) expect(rolesFor(OnlineOrdersController, m)).toContain(Role.SUPERVISOR);
    for (const m of ['confirmPayment', 'cancel']) expect(rolesFor(OnlineOrdersController, m)).toEqual([Role.MANAGER, Role.OWNER]);
  });
});
