import { BadRequestException } from '@nestjs/common';
import { Prisma, PrismaClient, SalesAgentStatus } from '@prisma/client';

type Db = Prisma.TransactionClient | PrismaClient;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The last 9 digits of a Kenyan phone number, however it was typed (07.., 2547.., +254 7..). */
export const phoneKey = (phone: string | null | undefined) => {
  const digits = (phone ?? '').replace(/\D/g, '');
  return digits.length >= 9 ? digits.slice(-9) : null;
};

/**
 * The team member a self sign-up is credited to: a business that registers on its own, or a school that signs up with
 * no (or an unknown) team member. Chosen by the platform admin (Teams page); null when unset or that person is not active.
 */
export async function selfSignupAgent(db: Db): Promise<{ id: string; teamId: string } | null> {
  const settings = await db.salesPayoutSettings.findUnique({ where: { id: 'default' }, select: { selfSignupAgentId: true } });
  if (!settings?.selfSignupAgentId) return null;
  const agent = await db.salesAgent.findUnique({ where: { id: settings.selfSignupAgentId }, select: { id: true, teamId: true, status: true } });
  return agent && agent.status === SalesAgentStatus.ACTIVE ? { id: agent.id, teamId: agent.teamId } : null;
}

/** The member a reference names: their id (from their link), sign-in email or phone. */
async function agentByRef(db: Db, value: string) {
  const select = { id: true, teamId: true, status: true } as const;
  if (UUID.test(value)) return db.salesAgent.findUnique({ where: { id: value.toLowerCase() }, select });
  if (value.includes('@')) return db.salesAgent.findUnique({ where: { email: value.toLowerCase() }, select });
  const key = phoneKey(value);
  if (!key) return null;
  const withPhone = await db.salesAgent.findMany({ where: { phone: { not: null } }, select: { ...select, phone: true } });
  const matches = withPhone.filter((a) => phoneKey(a.phone) === key);
  return matches.length === 1 ? matches[0] : null;
}

/**
 * Who a business that signs itself up (Build, Shamba, the shop sign-up) is credited to: the active member its sign-up
 * link or "ZARODA team member" box names, else the self sign-up member. A typed phone or email that matches nobody is
 * refused, so a member's credit is never lost silently; a stale link just falls back.
 */
export async function signupAgent(db: Db, ref: string | null | undefined): Promise<{ id: string; teamId: string } | null> {
  const value = (ref ?? '').trim();
  const named = value ? await agentByRef(db, value) : null;
  if (value && !named && !UUID.test(value)) {
    throw new BadRequestException('No ZARODA team member has that phone number or email. Check it, or leave the box empty.');
  }
  if (named?.status === SalesAgentStatus.ACTIVE) return { id: named.id, teamId: named.teamId };
  return selfSignupAgent(db);
}
