import { BadRequestException } from '@nestjs/common';
import { signupAgent } from './self-signups';

const JANE = { id: '11111111-2222-3333-4444-555555555555', teamId: 'team-1', status: 'ACTIVE', email: 'jane@zaroda.test', phone: '+254 712 345 678' };
const GONE = { id: '22222222-2222-3333-4444-555555555555', teamId: 'team-2', status: 'SUSPENDED', email: 'gone@zaroda.test', phone: '0700000001' };
const SELF = { id: '99999999-2222-3333-4444-555555555555', teamId: 'team-ongo', status: 'ACTIVE', email: 'self@zaroda.test', phone: null };
const AGENTS = [JANE, GONE, SELF];

function db() {
  return {
    salesPayoutSettings: { findUnique: jest.fn().mockResolvedValue({ selfSignupAgentId: SELF.id }) },
    salesAgent: {
      findUnique: jest.fn(({ where }) => Promise.resolve(AGENTS.find((a) => a.id === where.id || a.email === where.email) ?? null)),
      findMany: jest.fn().mockResolvedValue(AGENTS.filter((a) => a.phone)),
    },
  } as any;
}

const credit = (a: { id: string; teamId: string }) => ({ id: a.id, teamId: a.teamId });

describe('signupAgent', () => {
  it('credits the member named by their link, email or phone', async () => {
    await expect(signupAgent(db(), JANE.id)).resolves.toEqual(credit(JANE));
    await expect(signupAgent(db(), ' Jane@Zaroda.test ')).resolves.toEqual(credit(JANE));
    await expect(signupAgent(db(), '0712345678')).resolves.toEqual(credit(JANE));
  });

  it('falls back to the self sign-up member with no reference, a suspended member or a stale link', async () => {
    await expect(signupAgent(db(), undefined)).resolves.toEqual(credit(SELF));
    await expect(signupAgent(db(), '  ')).resolves.toEqual(credit(SELF));
    await expect(signupAgent(db(), 'gone@zaroda.test')).resolves.toEqual(credit(SELF));
    await expect(signupAgent(db(), '33333333-2222-3333-4444-555555555555')).resolves.toEqual(credit(SELF));
  });

  it('refuses a typed phone or email that matches no member, so the credit is not lost silently', async () => {
    await expect(signupAgent(db(), 'nobody@zaroda.test')).rejects.toBeInstanceOf(BadRequestException);
    await expect(signupAgent(db(), '0799999999')).rejects.toBeInstanceOf(BadRequestException);
  });
});
