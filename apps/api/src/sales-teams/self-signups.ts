import { Prisma, PrismaClient, SalesAgentStatus } from '@prisma/client';

type Db = Prisma.TransactionClient | PrismaClient;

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
