import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, SalesAgent, SalesAgentRole, SalesAgentStatus, SalesTeam } from '@prisma/client';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { generateTempPassword } from '../common/crypto/temp-password';
import { PrismaService } from '../common/prisma/prisma.service';
import { AfricasTalkingSmsProvider } from '../notifications/africas-talking-sms.provider';
import { ResendEmailProvider } from '../notifications/resend-email.provider';
import { normalizeKenyanPhone } from '../online-orders/online-orders.util';
import { CreateSalesAgentDto, CreateSalesTeamDto, UpdateSalesAgentDto, UpdateSalesTeamDto } from './dto/sales-team.dto';
import { UpdatePayoutDetailsDto } from './dto/sales-earnings.dto';
import { AssignShopDto, SetSelfSignupsDto } from './dto/sales-shop.dto';
import { selfSignupAgent } from './self-signups';

const SALT_ROUNDS = 10;

export const toAgentView = (agent: SalesAgent) => ({
  id: agent.id,
  teamId: agent.teamId,
  role: agent.role,
  fullName: agent.fullName,
  email: agent.email,
  phone: agent.phone,
  status: agent.status,
  mustChangePassword: agent.mustChangePassword,
  lastLoginAt: agent.lastLoginAt,
  payoutGateway: agent.payoutGateway,
  payoutAccount: agent.payoutAccount,
  createdAt: agent.createdAt,
});

export const toTeamView = (team: SalesTeam) => ({
  id: team.id,
  name: team.name,
  region: team.region,
  status: team.status,
  memberShareRate: Number(team.memberShareRate),
  subscriptionShareRate: Number(team.subscriptionShareRate),
  earningMonths: team.earningMonths,
  payoutCapRate: Number(team.payoutCapRate),
  leaderOverrideRate: Number(team.leaderOverrideRate),
  onboardingBonusKes: Number(team.onboardingBonusKes),
  createdAt: team.createdAt,
});

const escapeHtml = (v: string) => v.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** A member earns memberShareRate and the leader also takes leaderOverrideRate of the team's earnings; together they cannot be more than Zaroda's commission. */
function assertRatesFit(memberShareRate: number, leaderOverrideRate: number) {
  if (memberShareRate + leaderOverrideRate > 1) {
    throw new BadRequestException('The member share and the leader override together cannot be more than 100%');
  }
}

/**
 * What the platform owner does with marketing teams: create a team, give it a leader, add members, set the
 * earning terms, suspend people and issue new temporary passwords. These are platform-level records (no
 * tenant), so access is controlled here and by PlatformAdminAuthGuard on the routes - see the SalesTeam
 * comment in schema.prisma. A leader's own, narrower powers over their members live in SalesAgentService.
 */
@Injectable()
export class SalesTeamsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly email: ResendEmailProvider,
    private readonly sms: AfricasTalkingSmsProvider,
  ) {}

  /** The team app's sign-in page: TEAM_APP_URL when the app has its own address, else the back office's /team/login. */
  teamLoginUrl(): string | null {
    const own = this.config.get<string>('TEAM_APP_URL');
    if (own) return `${own.replace(/\/+$/, '')}/login`;
    const base = this.config.get<string>('BACKOFFICE_BASE_URL');
    return base ? `${base.replace(/\/+$/, '')}/team/login` : null;
  }

  /** Emails, and texts when there is a phone, the sign-in link and temporary password. Best effort: never fails the action. */
  private async sendCredentials(agent: SalesAgent, temporaryPassword: string, isNew: boolean) {
    const link = this.teamLoginUrl();
    const first = agent.fullName.split(' ')[0];
    const intro = isNew ? 'your ZARODA Team account is ready' : 'your ZARODA Team password has been reset';
    const html = `<p>Hi ${escapeHtml(first)},</p><p>${intro}.</p>
<p>Email: <b>${escapeHtml(agent.email)}</b><br/>Temporary password: <b style="font-family:monospace;font-size:16px">${temporaryPassword}</b></p>
${link ? `<p><a href="${link}" style="display:inline-block;background:#0f1f45;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none">Sign in to ZARODA Team</a></p><p style="color:#555">Or open ${link}</p>` : ''}
<p>You will be asked to choose your own password when you first sign in. Do not share this message.</p>`;
    const phone = agent.phone ? normalizeKenyanPhone(agent.phone) : null;
    const [mail, text] = await Promise.all([
      this.email.sendEmail({ to: agent.email, subject: isNew ? 'Your ZARODA Team account' : 'Your new ZARODA Team password', html }),
      phone
        ? this.sms.sendSms({ to: `+${phone}`, message: `ZARODA Team: ${intro}. Email ${agent.email}, temporary password ${temporaryPassword}${link ? `. Sign in: ${link}` : ''}` })
        : Promise.resolve({ sent: false }),
    ]);
    return { email: mail.sent, sms: text.sent };
  }

  /** Logged under the platform admin who did it. A leader's own actions on their members have no platform admin, so are not written here. */
  private async audit(platformAdminId: string | null, action: string, entityType: string, entityId: string) {
    if (!platformAdminId) return;
    await this.prisma.platformAuditLog.create({ data: { platformAdminId, action, entityType, entityId } });
  }

  async listTeams() {
    const teams = await this.prisma.salesTeam.findMany({
      orderBy: { name: 'asc' },
      include: {
        _count: { select: { organizations: true, riders: true } },
        agents: { select: { id: true, role: true, status: true, fullName: true, email: true } },
      },
    });
    return teams.map((team) => {
      const active = team.agents.filter((a) => a.status === SalesAgentStatus.ACTIVE);
      const leader = active.find((a) => a.role === SalesAgentRole.LEADER) ?? null;
      return {
        ...toTeamView(team),
        leader: leader ? { id: leader.id, fullName: leader.fullName, email: leader.email } : null,
        memberCount: active.filter((a) => a.role === SalesAgentRole.MEMBER).length,
        tenantCount: team._count.organizations,
        riderCount: team._count.riders,
      };
    });
  }

  async getTeam(id: string) {
    const team = await this.prisma.salesTeam.findUnique({
      where: { id },
      include: {
        agents: { orderBy: [{ role: 'asc' }, { fullName: 'asc' }] },
        _count: { select: { organizations: true, riders: true } },
      },
    });
    if (!team) throw new NotFoundException('Team not found');
    const [businesses, schools] = await Promise.all([
      this.prisma.organization.findMany({
        where: { salesTeamId: id },
        orderBy: { createdAt: 'desc' },
        select: { id: true, name: true, industryType: true, createdAt: true, salesAgentId: true },
      }),
      this.prisma.salesSchool.findMany({
        where: { teamId: id },
        orderBy: { signedUpAt: 'desc' },
        select: { id: true, name: true, signedUpAt: true, active: true, agentId: true },
      }),
    ]);
    return {
      ...toTeamView(team),
      agents: team.agents.map(toAgentView),
      tenantCount: team._count.organizations,
      riderCount: team._count.riders,
      businesses: businesses.map((b) => ({ id: b.id, name: b.name, industryType: b.industryType, signedUpAt: b.createdAt, agentId: b.salesAgentId })),
      schools,
    };
  }

  async createTeam(platformAdminId: string, dto: CreateSalesTeamDto) {
    assertRatesFit(dto.memberShareRate ?? 0.25, dto.leaderOverrideRate ?? 0.05);
    try {
      const team = await this.prisma.salesTeam.create({
        data: {
          name: dto.name.trim(),
          region: dto.region?.trim() || null,
          // Anything left out takes the schema default (the commission spec's terms).
          memberShareRate: dto.memberShareRate,
          subscriptionShareRate: dto.subscriptionShareRate,
          earningMonths: dto.earningMonths,
          leaderOverrideRate: dto.leaderOverrideRate,
          onboardingBonusKes: dto.onboardingBonusKes,
          payoutCapRate: dto.payoutCapRate,
        },
      });
      await this.audit(platformAdminId, 'sales_team.create', 'SalesTeam', team.id);
      return toTeamView(team);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException('A team with that name already exists');
      }
      throw e;
    }
  }

  async updateTeam(platformAdminId: string, id: string, dto: UpdateSalesTeamDto) {
    const current = await this.prisma.salesTeam.findUnique({ where: { id } });
    if (!current) throw new NotFoundException('Team not found');
    assertRatesFit(dto.memberShareRate ?? Number(current.memberShareRate), dto.leaderOverrideRate ?? Number(current.leaderOverrideRate));
    try {
      const team = await this.prisma.salesTeam.update({
        where: { id },
        data: {
          name: dto.name?.trim(),
          region: dto.region === undefined ? undefined : dto.region.trim() || null,
          status: dto.status,
          memberShareRate: dto.memberShareRate,
          subscriptionShareRate: dto.subscriptionShareRate,
          earningMonths: dto.earningMonths,
          leaderOverrideRate: dto.leaderOverrideRate,
          onboardingBonusKes: dto.onboardingBonusKes,
          payoutCapRate: dto.payoutCapRate,
        },
      });
      await this.audit(platformAdminId, 'sales_team.update', 'SalesTeam', id);
      return toTeamView(team);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException('A team with that name already exists');
      }
      throw e;
    }
  }

  /**
   * Adds a leader or a member. The temporary password is returned once and never stored in readable form;
   * the person must replace it at first sign-in. A team has one active leader: adding another is refused
   * unless the owner says to replace the current one (who is suspended, not deleted, so their history stays).
   */
  async addAgent(platformAdminId: string | null, teamId: string, role: SalesAgentRole, dto: CreateSalesAgentDto) {
    const team = await this.prisma.salesTeam.findUnique({ where: { id: teamId } });
    if (!team) throw new NotFoundException('Team not found');
    const email = dto.email.trim().toLowerCase();
    if (await this.prisma.salesAgent.findUnique({ where: { email } })) {
      throw new ConflictException('Someone already has an account with that email');
    }

    const temporaryPassword = generateTempPassword();
    const passwordHash = await bcrypt.hash(temporaryPassword, SALT_ROUNDS);

    const agent = await this.prisma.$transaction(async (tx) => {
      if (role === SalesAgentRole.LEADER) {
        const existing = await tx.salesAgent.findFirst({ where: { teamId, role: SalesAgentRole.LEADER, status: SalesAgentStatus.ACTIVE } });
        if (existing) {
          if (!dto.replaceExistingLeader) {
            throw new ConflictException(`${existing.fullName} is already this team's leader. Choose to replace them, or suspend them first.`);
          }
          await tx.salesAgent.update({ where: { id: existing.id }, data: { status: SalesAgentStatus.SUSPENDED } });
        }
      }
      return tx.salesAgent.create({
        data: { teamId, role, fullName: dto.fullName.trim(), email, phone: dto.phone?.trim() || null, passwordHash },
      });
    });
    await this.audit(platformAdminId, role === SalesAgentRole.LEADER ? 'sales_agent.create_leader' : 'sales_agent.create_member', 'SalesAgent', agent.id);
    const sent = await this.sendCredentials(agent, temporaryPassword, true);
    return { agent: toAgentView(agent), temporaryPassword, sent, loginUrl: this.teamLoginUrl() };
  }

  async setAgentStatus(platformAdminId: string | null, agentId: string, status: SalesAgentStatus) {
    const agent = await this.prisma.salesAgent.findUnique({ where: { id: agentId } });
    if (!agent) throw new NotFoundException('Person not found');
    if (status === SalesAgentStatus.ACTIVE && agent.role === SalesAgentRole.LEADER) {
      const other = await this.prisma.salesAgent.findFirst({
        where: { teamId: agent.teamId, role: SalesAgentRole.LEADER, status: SalesAgentStatus.ACTIVE, id: { not: agentId } },
      });
      if (other) throw new ConflictException(`${other.fullName} is already this team's active leader`);
    }
    const updated = await this.prisma.salesAgent.update({ where: { id: agentId }, data: { status } });
    await this.audit(platformAdminId, status === SalesAgentStatus.ACTIVE ? 'sales_agent.reactivate' : 'sales_agent.suspend', 'SalesAgent', agentId);
    return toAgentView(updated);
  }

  /**
   * Fixes a person's name, email or phone (e.g. added with a wrong email). The email is their sign-in, so it must be free.
   * Someone who has not yet set their own password never got a usable welcome message: they are sent a new temporary
   * password at the corrected address. Someone who has, keeps their password and signs in with the new email.
   */
  async updateAgent(platformAdminId: string | null, agentId: string, dto: UpdateSalesAgentDto) {
    const agent = await this.prisma.salesAgent.findUnique({ where: { id: agentId } });
    if (!agent) throw new NotFoundException('Person not found');
    const email = dto.email === undefined ? agent.email : dto.email.trim().toLowerCase();
    const emailChanged = email !== agent.email;
    if (emailChanged) {
      const taken = await this.prisma.salesAgent.findUnique({ where: { email } });
      if (taken) throw new ConflictException(`${taken.fullName} already signs in with that email`);
    }
    const resend = emailChanged && agent.mustChangePassword;
    const temporaryPassword = resend ? generateTempPassword() : null;
    const updated = await this.prisma.salesAgent.update({
      where: { id: agentId },
      data: {
        fullName: dto.fullName === undefined ? undefined : dto.fullName.trim(),
        email,
        phone: dto.phone === undefined ? undefined : dto.phone.trim() || null,
        ...(temporaryPassword ? { passwordHash: await bcrypt.hash(temporaryPassword, SALT_ROUNDS) } : {}),
      },
    });
    await this.audit(platformAdminId, 'sales_agent.update_details', 'SalesAgent', agentId);
    const sent = temporaryPassword ? await this.sendCredentials(updated, temporaryPassword, true) : undefined;
    return { agent: toAgentView(updated), emailChanged, temporaryPassword, sent, loginUrl: this.teamLoginUrl() };
  }

  /** A forgotten password: issue a new temporary one (shown once), which the person must replace at next sign-in. */
  async resetAgentPassword(platformAdminId: string | null, agentId: string) {
    const agent = await this.prisma.salesAgent.findUnique({ where: { id: agentId } });
    if (!agent) throw new NotFoundException('Person not found');
    const temporaryPassword = generateTempPassword();
    const updated = await this.prisma.salesAgent.update({
      where: { id: agentId },
      data: { passwordHash: await bcrypt.hash(temporaryPassword, SALT_ROUNDS), mustChangePassword: true },
    });
    await this.audit(platformAdminId, 'sales_agent.reset_password', 'SalesAgent', agentId);
    const sent = await this.sendCredentials(updated, temporaryPassword, false);
    return { agent: toAgentView(updated), temporaryPassword, sent, loginUrl: this.teamLoginUrl() };
  }

  /**
   * Where a person is paid. A phone number for M-Pesa B2C or TUMA; clearing the gateway leaves them to be paid by hand.
   * The platform owner does it for anyone; people do their own through SalesAgentService.
   */
  async setPayoutDetails(platformAdminId: string | null, agentId: string, dto: UpdatePayoutDetailsDto) {
    const agent = await this.prisma.salesAgent.findUnique({ where: { id: agentId } });
    if (!agent) throw new NotFoundException('Person not found');
    const gateway = dto.payoutGateway === undefined ? agent.payoutGateway : dto.payoutGateway;
    const account = dto.payoutAccount === undefined ? agent.payoutAccount : dto.payoutAccount.trim();
    if (gateway && !account) throw new BadRequestException('Enter the phone number to pay');
    const updated = await this.prisma.salesAgent.update({ where: { id: agentId }, data: { payoutGateway: gateway, payoutAccount: account } });
    await this.audit(platformAdminId, 'sales_agent.set_payout_details', 'SalesAgent', agentId);
    return toAgentView(updated);
  }

  /** Who signed a shop, plus the teams and people it could be given to - for the platform admin's business page. */
  async shopAssignment(organizationId: string) {
    const [org, teams] = await Promise.all([
      this.prisma.organization.findUnique({ where: { id: organizationId }, select: { id: true, createdAt: true, salesTeamId: true, salesAgentId: true, salesAssignedAt: true } }),
      this.prisma.salesTeam.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, agents: { orderBy: [{ role: 'asc' }, { fullName: 'asc' }], select: { id: true, fullName: true, role: true, status: true } } } }),
    ]);
    if (!org) throw new NotFoundException('Business not found');
    return { signedUpAt: org.createdAt, teamId: org.salesTeamId, agentId: org.salesAgentId, assignedAt: org.salesAssignedAt, teams };
  }

  /**
   * Gives a shop to a team and member. Only the platform owner can (a team never changes who signed a shop). The
   * new member earns only from money Zaroda receives from now on, so this never moves earnings already made.
   */
  async assignShop(platformAdminId: string, organizationId: string, dto: AssignShopDto) {
    const [org, agent] = await Promise.all([
      this.prisma.organization.findUnique({ where: { id: organizationId }, select: { id: true } }),
      this.prisma.salesAgent.findUnique({ where: { id: dto.agentId } }),
    ]);
    if (!org) throw new NotFoundException('Business not found');
    if (!agent || agent.teamId !== dto.teamId) throw new BadRequestException('That person is not in that team');
    // The business row is tenant-protected (row-level security): write it as that business.
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_tenant', ${organizationId}, true)`;
      await tx.organization.update({ where: { id: organizationId }, data: { salesTeamId: dto.teamId, salesAgentId: dto.agentId, salesAssignedAt: new Date() } });
    });
    await this.audit(platformAdminId, 'sales_team.assign_shop', 'Organization', organizationId);
    return { organizationId, teamId: dto.teamId, agentId: dto.agentId };
  }

  /** Every team and its people, for choosing who a business or school goes to. */
  async people() {
    return this.prisma.salesTeam.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, agents: { orderBy: [{ role: 'asc' }, { fullName: 'asc' }], select: { id: true, fullName: true, role: true, status: true } } } });
  }

  /** Who self sign-ups go to, and how many real businesses still have no team member. */
  async selfSignups() {
    const [settings, unassigned] = await Promise.all([
      this.prisma.salesPayoutSettings.findUnique({ where: { id: 'default' }, select: { selfSignupAgentId: true } }),
      this.prisma.organization.count({ where: { salesAgentId: null, isDemo: false } }),
    ]);
    const agent = settings?.selfSignupAgentId
      ? await this.prisma.salesAgent.findUnique({ where: { id: settings.selfSignupAgentId }, select: { id: true, fullName: true, status: true, team: { select: { id: true, name: true } } } })
      : null;
    return { agent, unassignedBusinesses: unassigned };
  }

  async setSelfSignups(platformAdminId: string, dto: SetSelfSignupsDto) {
    const agentId = dto.agentId ?? null;
    if (agentId) {
      const agent = await this.prisma.salesAgent.findUnique({ where: { id: agentId }, select: { status: true } });
      if (!agent) throw new NotFoundException('Person not found');
      if (agent.status !== SalesAgentStatus.ACTIVE) throw new BadRequestException('That person is not active');
    }
    await this.prisma.salesPayoutSettings.upsert({ where: { id: 'default' }, update: { selfSignupAgentId: agentId }, create: { id: 'default', selfSignupAgentId: agentId } });
    await this.audit(platformAdminId, `sales_team.self_signups:${agentId ?? 'nobody'}`, 'SalesPayoutSettings', 'default');
    return this.selfSignups();
  }

  /**
   * Gives every real business that still has no team member to the self sign-up member, credited from its sign-up date
   * (like a business they signed up themselves). Practice businesses are left out.
   */
  async giveUnassignedToSelfSignups(platformAdminId: string) {
    const agent = await selfSignupAgent(this.prisma);
    if (!agent) throw new BadRequestException('Choose an active person for self sign-ups first');
    const orgs = await this.prisma.organization.findMany({ where: { salesAgentId: null, isDemo: false }, select: { id: true, createdAt: true } });
    for (const o of orgs) {
      await this.prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT set_config('app.current_tenant', ${o.id}, true)`;
        await tx.organization.updateMany({ where: { id: o.id, salesAgentId: null }, data: { salesTeamId: agent.teamId, salesAgentId: agent.id, salesAssignedAt: o.createdAt } });
      });
    }
    await this.audit(platformAdminId, `sales_team.gave_unassigned:${orgs.length}`, 'SalesAgent', agent.id);
    return { given: orgs.length, ...(await this.selfSignups()) };
  }

  /** Moves a school to another team member. The new member earns only on payments from now on; what was earned stays. */
  async transferSchool(platformAdminId: string, schoolId: string, dto: AssignShopDto) {
    const [school, agent] = await Promise.all([
      this.prisma.salesSchool.findUnique({ where: { id: schoolId }, select: { id: true, agentId: true } }),
      this.prisma.salesAgent.findUnique({ where: { id: dto.agentId } }),
    ]);
    if (!school) throw new NotFoundException('School not found');
    if (!agent || agent.teamId !== dto.teamId) throw new BadRequestException('That person is not in that team');
    if (school.agentId === agent.id) return { schoolId, teamId: dto.teamId, agentId: dto.agentId };
    await this.prisma.salesSchool.update({ where: { id: schoolId }, data: { teamId: dto.teamId, agentId: dto.agentId, transferredAt: new Date() } });
    await this.audit(platformAdminId, `sales_team.transfer_school:${school.agentId}->${dto.agentId}`, 'SalesSchool', schoolId);
    return { schoolId, teamId: dto.teamId, agentId: dto.agentId };
  }
}
