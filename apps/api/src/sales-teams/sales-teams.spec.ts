import { BadRequestException, ConflictException, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { generateTempPassword } from '../common/crypto/temp-password';
import { SalesAgentJwtStrategy } from './sales-agent-auth';
import { SalesAgentService } from './sales-agent.service';
import { SalesTeamsService } from './sales-teams.service';

/* eslint-disable @typescript-eslint/no-explicit-any */
const TEAM = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const ADMIN = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

const agentRow = (overrides: Record<string, unknown> = {}) => ({
  id: 'agent-1',
  teamId: TEAM,
  role: 'MEMBER',
  fullName: 'Amina Otieno',
  email: 'amina@example.com',
  phone: null,
  passwordHash: bcrypt.hashSync('right-password', 4),
  mustChangePassword: true,
  status: 'ACTIVE',
  lastLoginAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

const teamRow = (overrides: Record<string, unknown> = {}) => ({
  id: TEAM,
  name: 'Western Team',
  region: 'Kisumu',
  status: 'ACTIVE',
  memberShareRate: 0.3,
  leaderOverrideRate: 0.05,
  onboardingBonusKes: 500,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

function teamsSetup() {
  const tx: any = {
    salesAgent: { findFirst: jest.fn().mockResolvedValue(null), update: jest.fn(), create: jest.fn().mockImplementation(({ data }) => Promise.resolve(agentRow(data))) },
  };
  const prisma: any = {
    salesTeam: { findUnique: jest.fn().mockResolvedValue(teamRow()), create: jest.fn().mockImplementation(({ data }) => Promise.resolve(teamRow(data))), update: jest.fn() },
    salesAgent: { findUnique: jest.fn().mockResolvedValue(null), findFirst: jest.fn().mockResolvedValue(null), update: jest.fn().mockImplementation(({ data }) => Promise.resolve(agentRow(Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined))))) },
    platformAuditLog: { create: jest.fn().mockResolvedValue({}) },
    $transaction: jest.fn((fn: (t: any) => unknown) => fn(tx)),
  };
  const config: any = { get: jest.fn((k: string) => (k === 'BACKOFFICE_BASE_URL' ? 'https://office.example.com/' : undefined)) };
  const email: any = { sendEmail: jest.fn().mockResolvedValue({ sent: true }) };
  const sms: any = { sendSms: jest.fn().mockResolvedValue({ sent: true }) };
  return { service: new SalesTeamsService(prisma, config, email, sms), prisma, tx, email, sms };
}

describe('generateTempPassword', () => {
  it('is 12 characters, avoids look-alike characters, and differs each time', () => {
    const a = generateTempPassword();
    const b = generateTempPassword();
    expect(a).toHaveLength(12);
    expect(a).not.toMatch(/[01OIl]/);
    expect(a).not.toBe(b);
  });
});

describe('SalesTeamsService.createTeam', () => {
  it('refuses terms that pay out more than Zaroda collects', async () => {
    const { service } = teamsSetup();
    await expect(service.createTeam(ADMIN, { name: 'X Team', memberShareRate: 0.8, leaderOverrideRate: 0.3 })).rejects.toThrow(BadRequestException);
  });

  it('creates a team on the spec defaults (left to the schema) and logs it', async () => {
    const { service, prisma } = teamsSetup();
    await service.createTeam(ADMIN, { name: ' Coast Team ' });
    expect(prisma.salesTeam.create).toHaveBeenCalledWith({ data: expect.objectContaining({ name: 'Coast Team', memberShareRate: undefined, leaderOverrideRate: undefined, onboardingBonusKes: undefined }) });
    expect(prisma.platformAuditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ action: 'sales_team.create', platformAdminId: ADMIN }) });
  });
});

describe('SalesTeamsService.addAgent', () => {
  it('refuses an email that already has an account', async () => {
    const { service, prisma } = teamsSetup();
    prisma.salesAgent.findUnique.mockResolvedValue(agentRow());
    await expect(service.addAgent(ADMIN, TEAM, 'MEMBER' as any, { fullName: 'A B', email: 'AMINA@example.com' })).rejects.toThrow(ConflictException);
  });

  it('returns a temporary password once, and stores only its hash', async () => {
    const { service, tx } = teamsSetup();
    const result = await service.addAgent(ADMIN, TEAM, 'MEMBER' as any, { fullName: 'New Person', email: ' New@Example.com ' });
    const stored = tx.salesAgent.create.mock.calls[0][0].data;
    expect(stored.email).toBe('new@example.com');
    expect(stored.passwordHash).not.toBe(result.temporaryPassword);
    expect(await bcrypt.compare(result.temporaryPassword, stored.passwordHash)).toBe(true);
    expect(JSON.stringify(result.agent)).not.toContain('passwordHash');
  });

  it('emails and texts the sign-in link with the temporary password', async () => {
    const { service, email, sms } = teamsSetup();
    const result = await service.addAgent(ADMIN, TEAM, 'MEMBER' as any, { fullName: 'New Person', email: 'new@example.com', phone: '0712 345678' });
    expect(result.sent).toEqual({ email: true, sms: true });
    expect(result.loginUrl).toBe('https://office.example.com/team/login');
    const mail = email.sendEmail.mock.calls[0][0];
    expect(mail.to).toBe('new@example.com');
    expect(mail.html).toContain(result.temporaryPassword);
    expect(mail.html).toContain('https://office.example.com/team/login');
    expect(sms.sendSms).toHaveBeenCalledWith({ to: '+254712345678', message: expect.stringContaining(result.temporaryPassword) });
  });

  it('keeps one active leader per team unless told to replace them', async () => {
    const { service, tx } = teamsSetup();
    tx.salesAgent.findFirst.mockResolvedValue(agentRow({ id: 'old-leader', role: 'LEADER', fullName: 'Old Leader' }));
    await expect(service.addAgent(ADMIN, TEAM, 'LEADER' as any, { fullName: 'New Leader', email: 'nl@example.com' })).rejects.toThrow(/already this team's leader/);
    expect(tx.salesAgent.create).not.toHaveBeenCalled();

    await service.addAgent(ADMIN, TEAM, 'LEADER' as any, { fullName: 'New Leader', email: 'nl@example.com', replaceExistingLeader: true });
    expect(tx.salesAgent.update).toHaveBeenCalledWith({ where: { id: 'old-leader' }, data: { status: 'SUSPENDED' } });
    expect(tx.salesAgent.create).toHaveBeenCalled();
  });
});

describe('SalesTeamsService.setAgentStatus', () => {
  it('will not reactivate a leader while the team has another active leader', async () => {
    const { service, prisma } = teamsSetup();
    prisma.salesAgent.findUnique.mockResolvedValue(agentRow({ role: 'LEADER', status: 'SUSPENDED' }));
    prisma.salesAgent.findFirst.mockResolvedValue(agentRow({ id: 'other', role: 'LEADER', fullName: 'Current Leader' }));
    await expect(service.setAgentStatus(ADMIN, 'agent-1', 'ACTIVE' as any)).rejects.toThrow(ConflictException);
  });
});

describe('SalesTeamsService.resetAgentPassword', () => {
  it('issues a new temporary password and forces a change', async () => {
    const { service, prisma } = teamsSetup();
    prisma.salesAgent.findUnique.mockResolvedValue(agentRow());
    const result = await service.resetAgentPassword(ADMIN, 'agent-1');
    const data = prisma.salesAgent.update.mock.calls[0][0].data;
    expect(data.mustChangePassword).toBe(true);
    expect(await bcrypt.compare(result.temporaryPassword, data.passwordHash)).toBe(true);
  });
});

describe('SalesTeamsService.updateAgent', () => {
  it('fixes a wrong email and sends a new temporary password to the right address when they never signed in', async () => {
    const { service, prisma, email } = teamsSetup();
    prisma.salesAgent.findUnique.mockResolvedValueOnce(agentRow({ email: 'amina@exmaple.com' })).mockResolvedValueOnce(null);
    const result = await service.updateAgent(ADMIN, 'agent-1', { email: ' Amina@Example.com ' });
    const data = prisma.salesAgent.update.mock.calls[0][0].data;
    expect(data.email).toBe('amina@example.com');
    expect(result.emailChanged).toBe(true);
    expect(await bcrypt.compare(result.temporaryPassword!, data.passwordHash)).toBe(true);
    expect(email.sendEmail.mock.calls[0][0].to).toBe('amina@example.com');
    expect(prisma.platformAuditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ action: 'sales_agent.update_details', entityId: 'agent-1' }) });
  });

  it('keeps the password of someone who already set their own, and changes only their sign-in email', async () => {
    const { service, prisma, email } = teamsSetup();
    prisma.salesAgent.findUnique.mockResolvedValueOnce(agentRow({ mustChangePassword: false })).mockResolvedValueOnce(null);
    const result = await service.updateAgent(ADMIN, 'agent-1', { email: 'new@example.com' });
    expect(prisma.salesAgent.update.mock.calls[0][0].data.passwordHash).toBeUndefined();
    expect(result.temporaryPassword).toBeNull();
    expect(email.sendEmail).not.toHaveBeenCalled();
  });

  it("refuses an email someone else signs in with", async () => {
    const { service, prisma } = teamsSetup();
    prisma.salesAgent.findUnique.mockResolvedValueOnce(agentRow()).mockResolvedValueOnce(agentRow({ id: 'other', fullName: 'Brian Ouma' }));
    await expect(service.updateAgent(ADMIN, 'agent-1', { email: 'brian@example.com' })).rejects.toThrow('Brian Ouma already signs in with that email');
  });

  it('changes the name and clears the phone without touching the password', async () => {
    const { service, prisma, email } = teamsSetup();
    prisma.salesAgent.findUnique.mockResolvedValueOnce(agentRow({ phone: '0712345678' }));
    await service.updateAgent(ADMIN, 'agent-1', { fullName: ' Amina A. Otieno ', phone: '' });
    const data = prisma.salesAgent.update.mock.calls[0][0].data;
    expect([data.fullName, data.phone, data.email, data.passwordHash]).toEqual(['Amina A. Otieno', null, 'amina@example.com', undefined]);
    expect(email.sendEmail).not.toHaveBeenCalled();
  });
});

function agentSetup(agent: Record<string, unknown> | null, teamStatus = 'ACTIVE') {
  const prisma: any = {
    salesAgent: {
      findUnique: jest.fn().mockResolvedValue(agent ? { ...agent, team: teamRow({ status: teamStatus }) } : null),
      update: jest.fn().mockResolvedValue({}),
    },
  };
  const jwt: any = { signAsync: jest.fn().mockResolvedValue('signed-token') };
  return { service: new SalesAgentService(prisma, jwt), prisma, jwt };
}

describe('SalesAgentService.login', () => {
  it('signs in with the right password and returns a token with the sales-agent scope', async () => {
    const { service, jwt } = agentSetup(agentRow());
    const result = await service.login({ email: 'Amina@Example.com', password: 'right-password' });
    expect(result.accessToken).toBe('signed-token');
    expect(jwt.signAsync).toHaveBeenCalledWith({ sub: 'agent-1', scope: 'sales-agent' });
    expect(result.agent.mustChangePassword).toBe(true);
    expect(JSON.stringify(result)).not.toContain('passwordHash');
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    const wrongPassword = agentSetup(agentRow());
    const unknownEmail = agentSetup(null);
    await expect(wrongPassword.service.login({ email: 'amina@example.com', password: 'nope' })).rejects.toThrow('Invalid email or password');
    await expect(unknownEmail.service.login({ email: 'ghost@example.com', password: 'nope' })).rejects.toThrow('Invalid email or password');
  });

  it('turns away a suspended person, and anyone on a paused team, even with the right password', async () => {
    await expect(agentSetup(agentRow({ status: 'SUSPENDED' })).service.login({ email: 'amina@example.com', password: 'right-password' })).rejects.toThrow(/suspended/);
    await expect(agentSetup(agentRow(), 'PAUSED').service.login({ email: 'amina@example.com', password: 'right-password' })).rejects.toThrow(/paused/);
  });
});

describe('SalesAgentService.changePassword', () => {
  it('needs the current password', async () => {
    const { service } = agentSetup(agentRow());
    await expect(service.changePassword('agent-1', { currentPassword: 'wrong', newPassword: 'a-new-password' })).rejects.toThrow(BadRequestException);
  });

  it('rejects reusing the current password', async () => {
    const { service } = agentSetup(agentRow());
    await expect(service.changePassword('agent-1', { currentPassword: 'right-password', newPassword: 'right-password' })).rejects.toThrow(/different/);
  });

  it('saves the new one hashed and clears the must-change flag', async () => {
    const { service, prisma } = agentSetup(agentRow());
    await service.changePassword('agent-1', { currentPassword: 'right-password', newPassword: 'a-new-password' });
    const data = prisma.salesAgent.update.mock.calls[0][0].data;
    expect(data.mustChangePassword).toBe(false);
    expect(await bcrypt.compare('a-new-password', data.passwordHash)).toBe(true);
  });
});

describe('SalesAgentJwtStrategy', () => {
  const strategy = (agent: Record<string, unknown> | null) => {
    const prisma: any = { salesAgent: { findUnique: jest.fn().mockResolvedValue(agent) } };
    const config: any = { getOrThrow: () => 'test-secret' };
    return new SalesAgentJwtStrategy(config, prisma);
  };

  it('accepts an active person on an active team', async () => {
    const s = strategy({ id: 'agent-1', teamId: TEAM, role: 'LEADER', status: 'ACTIVE', mustChangePassword: false, team: { status: 'ACTIVE' } });
    await expect(s.validate({ sub: 'agent-1', scope: 'sales-agent' })).resolves.toEqual({ agentId: 'agent-1', teamId: TEAM, role: 'LEADER', mustChangePassword: false });
  });

  it('refuses a token with another scope (a rider or shopper token)', async () => {
    const s = strategy({ id: 'agent-1', teamId: TEAM, role: 'MEMBER', status: 'ACTIVE', team: { status: 'ACTIVE' } });
    await expect(s.validate({ sub: 'agent-1', scope: 'rider' } as any)).resolves.toBe(false);
  });

  it('cuts off a person who was suspended after their token was issued', async () => {
    const s = strategy({ id: 'agent-1', teamId: TEAM, role: 'MEMBER', status: 'SUSPENDED', team: { status: 'ACTIVE' } });
    await expect(s.validate({ sub: 'agent-1', scope: 'sales-agent' })).resolves.toBe(false);
  });

  it('cuts off everyone on a paused team', async () => {
    const s = strategy({ id: 'agent-1', teamId: TEAM, role: 'MEMBER', status: 'ACTIVE', team: { status: 'PAUSED' } });
    await expect(s.validate({ sub: 'agent-1', scope: 'sales-agent' })).resolves.toBe(false);
  });
});

describe('SalesTeamsService.assignShop', () => {
  it('gives the shop to the person as that business (row-level security), stamps when, and logs it', async () => {
    const { service, prisma } = teamsSetup();
    prisma.organization = { findUnique: jest.fn().mockResolvedValue({ id: 'org-1' }), update: jest.fn() };
    const executeRaw = jest.fn();
    prisma.$transaction = jest.fn((fn: (tx: unknown) => unknown) => fn({ $executeRaw: executeRaw, organization: prisma.organization }));
    prisma.salesAgent.findUnique.mockResolvedValue(agentRow({ id: 'member-1', teamId: 'team-2' }));
    await service.assignShop(ADMIN, 'org-1', { teamId: 'team-2', agentId: 'member-1' });
    expect(executeRaw).toHaveBeenCalled();
    expect(prisma.organization.update).toHaveBeenCalledWith({ where: { id: 'org-1' }, data: { salesTeamId: 'team-2', salesAgentId: 'member-1', salesAssignedAt: expect.any(Date) } });
    expect(prisma.platformAuditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ action: 'sales_team.assign_shop', platformAdminId: ADMIN }) });
  });

  it('refuses a person who is not in that team', async () => {
    const { service, prisma } = teamsSetup();
    prisma.organization = { findUnique: jest.fn().mockResolvedValue({ id: 'org-1' }), update: jest.fn() };
    prisma.salesAgent.findUnique.mockResolvedValue(agentRow({ id: 'member-1', teamId: 'team-9' }));
    await expect(service.assignShop(ADMIN, 'org-1', { teamId: 'team-2', agentId: 'member-1' })).rejects.toThrow(/not in that team/);
    expect(prisma.organization.update).not.toHaveBeenCalled();
  });
});

describe('SalesTeamsService.setPayoutDetails', () => {
  it('saves a gateway and phone number', async () => {
    const { service, prisma } = teamsSetup();
    prisma.salesAgent.findUnique.mockResolvedValue(agentRow({ id: 'member-1' }));
    await service.setPayoutDetails(ADMIN, 'member-1', { payoutGateway: 'MPESA_B2C', payoutAccount: '0712345678' });
    expect(prisma.salesAgent.update).toHaveBeenCalledWith({ where: { id: 'member-1' }, data: { payoutGateway: 'MPESA_B2C', payoutAccount: '0712345678' } });
  });

  it('refuses a gateway with no phone number to pay', async () => {
    const { service, prisma } = teamsSetup();
    prisma.salesAgent.findUnique.mockResolvedValue(agentRow({ id: 'member-1', payoutAccount: null, payoutGateway: null }));
    await expect(service.setPayoutDetails(ADMIN, 'member-1', { payoutGateway: 'TUMA' })).rejects.toThrow(/phone number/);
  });
});
