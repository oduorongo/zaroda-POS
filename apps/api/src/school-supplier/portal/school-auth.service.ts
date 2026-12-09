import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Role, SchoolStatus } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { tenantContext } from '../../common/tenant/tenant-context';
import { normalizeKenyanPhone } from '../../online-orders/online-orders.util';
import { normalizeSlug } from '../../online-store/online-store.constants';
import {
  hashPin,
  MAX_PIN_FAILURES,
  PIN_LOCK_MS,
  verifyPin,
} from '../../riders/rider-pin.util';
import {
  FindSchoolSuppliersDto,
  SchoolHandOverDto,
  SchoolJoinDto,
  SchoolLoginDto,
} from '../dto/school-supplier.dto';
import { SchoolNotifierService } from '../school-notifier.service';
import { schoolNameKey } from '../school-name.util';
import { SchoolOrdersService } from '../school-orders.service';
import { SchoolJwtPayload } from './school-auth';

const TX_OPTIONS = { timeout: 30_000, maxWait: 10_000 };

/**
 * School sign-in: the portal's link name, the contact's phone number and the PIN the supplier gave them. Like the rider PIN
 * it is only safe because guesses are rationed: 5 wrong PINs lock that school's sign-in for 15 minutes. Unknown link, unknown
 * number and wrong PIN all get the same answer, so the screen cannot be used to find out who is a customer of whom.
 */
@Injectable()
export class SchoolAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly orders: SchoolOrdersService,
    private readonly notifier: SchoolNotifierService,
  ) {}

  /** The business behind a portal link, for the sign-in page's heading. Public. */
  async portalInfo(rawSlug: string) {
    const slug = normalizeSlug(rawSlug);
    if (!slug) return null;
    const portal = await this.findPortal(slug);
    return portal
      ? { displayName: portal.displayName, joinEnabled: portal.joinEnabled }
      : null;
  }

  /** Whether this supplier already has a school by this name, however it is spelled, and whether it is still waiting for approval. */
  async nameCheck(rawSlug: string, name: string) {
    const slug = normalizeSlug(rawSlug);
    const portal = slug ? await this.findPortal(slug) : null;
    const key = schoolNameKey(name.slice(0, 120));
    if (!portal || !portal.joinEnabled || key.length < 3)
      return { taken: false };
    const twin = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_tenant', ${portal.organizationId}, true)`;
      return (
        await tx.supplierSchool.findMany({
          select: { name: true, status: true },
        })
      ).find((s) => schoolNameKey(s.name) === key);
    });
    return twin
      ? {
          taken: true,
          name: twin.name,
          waiting: twin.status === SchoolStatus.PENDING,
        }
      : { taken: false };
  }

  /**
   * A school asks to join this supplier from the joining link. It waits as PENDING (no sign-in, no orders) until the
   * supplier approves it and sets its credit terms. Each supplier keeps its own record, so the same school, email and
   * phone can join any number of suppliers.
   */
  async join(dto: SchoolJoinDto) {
    const slug = normalizeSlug(dto.slug);
    const portal = slug ? await this.findPortal(slug) : null;
    if (!portal || !portal.joinEnabled)
      throw new NotFoundException(
        'This joining link is not working. Ask your supplier for a new one.',
      );
    const phone = normalizeKenyanPhone(dto.phone);
    if (!phone)
      throw new BadRequestException(
        'Enter a valid Kenyan mobile number, e.g. 0712 345 678',
      );
    const pepper = this.config.getOrThrow<string>('BUYER_JWT_SECRET');
    const name = dto.name.trim();
    const email = dto.email.trim().toLowerCase();

    const created = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_tenant', ${portal.organizationId}, true)`;
      const existing = await tx.supplierSchool.findUnique({
        where: {
          organizationId_phone: {
            organizationId: portal.organizationId,
            phone,
          },
        },
        select: { status: true },
      });
      if (existing) return { kind: 'phone' as const, status: existing.status };
      // one join at a time per supplier, so two forms for the same school cannot both get in
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`school-join:${portal.organizationId}`}))`;
      const key = schoolNameKey(name);
      const twin = (
        await tx.supplierSchool.findMany({
          select: { name: true, status: true },
        })
      ).find((s) => schoolNameKey(s.name) === key);
      if (twin)
        return { kind: 'name' as const, status: twin.status, name: twin.name };
      await tx.supplierSchool.create({
        data: {
          organizationId: portal.organizationId,
          name,
          contactName: dto.contactName.trim(),
          phone,
          email,
          address: dto.address?.trim() || null,
          county: dto.county?.trim() || null,
          notes: dto.notes?.trim()
            ? `From the joining form: ${dto.notes.trim()}`
            : null,
          status: SchoolStatus.PENDING,
          pinHash: hashPin(dto.pin, pepper),
        },
      });
      return null;
    }, TX_OPTIONS);

    if (created?.kind === 'phone')
      throw new ConflictException(
        created.status === SchoolStatus.PENDING
          ? `This phone number has already asked to join ${portal.displayName}. They will approve it soon.`
          : `This phone number is already registered with ${portal.displayName}. Sign in with it, or ask them for a new PIN.`,
      );
    if (created?.kind === 'name')
      throw new ConflictException(
        created.status === SchoolStatus.PENDING
          ? `"${created.name}" has already asked to join ${portal.displayName} and is waiting for approval. There is no need to fill in the form again.`
          : `"${created.name}" is already registered with ${portal.displayName}. Sign in with the phone number your school used, or ask ${portal.displayName} to change the contact or give you a new PIN.`,
      );

    void tenantContext.run(
      {
        organizationId: portal.organizationId,
        orgUserId: 'school-join',
        role: Role.CASHIER,
      },
      () =>
        this.orders
          .tellStaff(
            `New school asking to join: ${name}`,
            `${name} (${dto.contactName.trim()}, ${dto.phone.trim()}, ${email}) filled in your school joining form. Open Schools to approve it and set its credit terms.`,
            undefined,
            { path: 'schools', label: 'Open Schools' },
          )
          .catch(() => undefined),
    );
    return { supplierName: portal.displayName, status: 'PENDING' as const };
  }

  /**
   * Every supplier on ZARODA that has registered this phone number as a school, for the Supplies page of the ZARODA SCHOOL
   * app. The PIN of any one of them proves the phone is the school's; a wrong PIN counts against each of those accounts, as a
   * wrong sign-in does, so the lookup cannot be used to guess PINs or to learn another school's suppliers.
   */
  async findSuppliers(dto: FindSchoolSuppliersDto) {
    const invalid = new UnauthorizedException(
      'That phone number and PIN do not match any supplier. Use the PIN one of your suppliers gave you.',
    );
    const phone = normalizeKenyanPhone(dto.phone);
    if (!phone) throw invalid;
    const pepper = this.config.getOrThrow<string>('BUYER_JWT_SECRET');
    const outcome = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.public_school_portal', 'on', true)`;
      const portals = await tx.schoolPortal.findMany({
        orderBy: { displayName: 'asc' },
      });
      const found = [];
      for (const portal of portals) {
        await tx.$executeRaw`SELECT set_config('app.current_tenant', ${portal.organizationId}, true)`;
        const school = await tx.supplierSchool.findUnique({
          where: {
            organizationId_phone: {
              organizationId: portal.organizationId,
              phone,
            },
          },
        });
        if (school && school.status !== SchoolStatus.SUSPENDED)
          found.push({ portal, school });
      }
      const now = new Date();
      const open = found.filter(
        (f) => !f.school.pinLockedUntil || f.school.pinLockedUntil <= now,
      );
      if (found.length === 0) return { kind: 'invalid' as const };
      if (open.length === 0) return { kind: 'locked' as const };
      if (!open.some((f) => verifyPin(dto.pin, f.school.pinHash, pepper))) {
        let locked = false;
        for (const { portal, school } of open) {
          await tx.$executeRaw`SELECT set_config('app.current_tenant', ${portal.organizationId}, true)`;
          const failures = school.pinFailCount + 1;
          const lock = failures >= MAX_PIN_FAILURES;
          locked ||= lock;
          await tx.supplierSchool.update({
            where: { id: school.id },
            data: {
              pinFailCount: lock ? 0 : failures,
              pinLockedUntil: lock ? new Date(Date.now() + PIN_LOCK_MS) : null,
            },
          });
        }
        return { kind: locked ? ('locked' as const) : ('invalid' as const) };
      }
      return {
        kind: 'ok' as const,
        suppliers: found.map(({ portal, school }) => ({
          slug: portal.slug,
          name: portal.displayName,
          school: school.name,
          pending: school.status === SchoolStatus.PENDING,
        })),
      };
    }, TX_OPTIONS);
    if (outcome.kind === 'locked')
      throw new HttpException(
        'Too many wrong PINs. Wait 15 minutes and try again, or ask your supplier for a new PIN.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    if (outcome.kind === 'invalid') throw invalid;
    return { suppliers: outcome.suppliers };
  }

  /**
   * The school hands its sign-in to a new contact person (a teacher transferred or left). Each account moves only with that
   * supplier's own PIN, the same proof as signing in, and a wrong PIN counts against that account as a wrong sign-in does,
   * so one supplier cannot use the PIN it issued to take the school's accounts at others. Every moved account gets the new
   * phone, name and PIN; the old phone is told (so a handover nobody asked for is noticed) and the supplier's people too.
   */
  async handOver(dto: SchoolHandOverDto) {
    const phone = normalizeKenyanPhone(dto.phone);
    const newPhone = normalizeKenyanPhone(dto.newPhone);
    if (!phone || !newPhone)
      throw new BadRequestException(
        'Enter valid Kenyan mobile numbers, e.g. 0712 345 678',
      );
    if (phone === newPhone)
      throw new BadRequestException(
        'The new phone number is the same as the old one.',
      );
    const contactName = dto.contactName.trim();
    if (!contactName)
      throw new BadRequestException("Enter the new contact person's name");
    const pepper = this.config.getOrThrow<string>('BUYER_JWT_SECRET');
    const slugs = [
      ...new Set(
        dto.accounts
          .map((a) => normalizeSlug(a.slug))
          .filter((s): s is string => !!s),
      ),
    ];
    const pinFor = new Map(
      dto.accounts.map((a) => [normalizeSlug(a.slug), a.pin]),
    );

    const outcome = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.public_school_portal', 'on', true)`;
      const portals = await tx.schoolPortal.findMany({
        where: { slug: { in: slugs } },
      });
      const results: {
        slug: string;
        name: string;
        result: 'moved' | 'wrong-pin' | 'locked' | 'taken';
      }[] = [];
      const moved: {
        organizationId: string;
        supplier: string;
        school: string;
        email: string | null;
        oldName: string | null;
      }[] = [];
      for (const slug of slugs) {
        const portal = portals.find((p) => p.slug === slug);
        if (!portal) continue;
        const name = portal.displayName;
        await tx.$executeRaw`SELECT set_config('app.current_tenant', ${portal.organizationId}, true)`;
        const school = await tx.supplierSchool.findUnique({
          where: {
            organizationId_phone: {
              organizationId: portal.organizationId,
              phone,
            },
          },
        });
        if (!school || school.status === SchoolStatus.SUSPENDED) {
          results.push({ slug, name, result: 'wrong-pin' });
          continue;
        }
        if (school.pinLockedUntil && school.pinLockedUntil > new Date()) {
          results.push({ slug, name, result: 'locked' });
          continue;
        }
        if (!verifyPin(pinFor.get(slug)!, school.pinHash, pepper)) {
          const failures = school.pinFailCount + 1;
          const lock = failures >= MAX_PIN_FAILURES;
          await tx.supplierSchool.update({
            where: { id: school.id },
            data: {
              pinFailCount: lock ? 0 : failures,
              pinLockedUntil: lock ? new Date(Date.now() + PIN_LOCK_MS) : null,
            },
          });
          results.push({ slug, name, result: lock ? 'locked' : 'wrong-pin' });
          continue;
        }
        const clash = await tx.supplierSchool.findUnique({
          where: {
            organizationId_phone: {
              organizationId: portal.organizationId,
              phone: newPhone,
            },
          },
          select: { id: true },
        });
        if (clash) {
          results.push({ slug, name, result: 'taken' });
          continue;
        }
        await tx.supplierSchool.update({
          where: { id: school.id },
          data: {
            phone: newPhone,
            contactName,
            pinHash: hashPin(dto.newPin, pepper),
            pinFailCount: 0,
            pinLockedUntil: null,
          },
        });
        results.push({ slug, name, result: 'moved' });
        moved.push({
          organizationId: portal.organizationId,
          supplier: name,
          school: school.name,
          email: school.email,
          oldName: school.contactName,
        });
      }
      return { results, moved };
    }, TX_OPTIONS);

    const local = (p: string) => `0${p.slice(3)}`;
    for (const m of outcome.moved) {
      void this.notifier.notify(
        { name: m.oldName ?? m.school, phone, email: m.email },
        m.supplier,
        `${m.school}: sign-in handed to ${contactName}`,
        `${m.school}'s sign-in has been handed to ${contactName} (${local(newPhone)}). This phone no longer signs in. If nobody at the school asked for this, call ${m.supplier} now.`,
      );
      void tenantContext.run(
        {
          organizationId: m.organizationId,
          orgUserId: 'school-handover',
          role: Role.CASHIER,
        },
        () =>
          this.orders
            .tellStaff(
              `${m.school} has a new contact person`,
              `${m.school} handed its sign-in from ${m.oldName ?? 'its old contact'} (${local(phone)}) to ${contactName} (${local(newPhone)}). The old phone no longer signs in. If this looks wrong, call the school and suspend it on Schools.`,
              undefined,
              { path: 'schools', label: 'Open Schools' },
            )
            .catch(() => undefined),
      );
    }
    if (!outcome.results.some((r) => r.result === 'moved')) {
      if (
        outcome.results.length &&
        outcome.results.every((r) => r.result === 'locked')
      )
        throw new HttpException(
          'Too many wrong PINs. Wait 15 minutes and try again, or ask your supplier for a new PIN.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      if (
        outcome.results.length &&
        outcome.results.every((r) => r.result === 'taken')
      )
        throw new ConflictException(
          'Your suppliers already have the new phone number on another school. Use a different number.',
        );
      throw new UnauthorizedException(
        'Nothing was handed over: the phone number or PINs are not right. Use the PIN each supplier gave you.',
      );
    }
    return { results: outcome.results };
  }

  private findPortal(slug: string) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.public_school_portal', 'on', true)`;
      return tx.schoolPortal.findUnique({ where: { slug } });
    }, TX_OPTIONS);
  }

  async login(dto: SchoolLoginDto) {
    const invalid = new UnauthorizedException(
      'The link, phone number or PIN is not right. Check them, or ask your supplier.',
    );
    const slug = normalizeSlug(dto.slug);
    const phone = normalizeKenyanPhone(dto.phone);
    if (!slug || !phone) throw invalid;
    const portal = await this.findPortal(slug);
    if (!portal) throw invalid;
    const pepper = this.config.getOrThrow<string>('BUYER_JWT_SECRET');

    const outcome = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_tenant', ${portal.organizationId}, true)`;
      const school = await tx.supplierSchool.findUnique({
        where: {
          organizationId_phone: {
            organizationId: portal.organizationId,
            phone,
          },
        },
      });
      if (!school || school.status === SchoolStatus.SUSPENDED)
        return { kind: 'invalid' as const };
      if (school.pinLockedUntil && school.pinLockedUntil > new Date())
        return { kind: 'locked' as const };

      if (!verifyPin(dto.pin, school.pinHash, pepper)) {
        const failures = school.pinFailCount + 1;
        const lock = failures >= MAX_PIN_FAILURES;
        await tx.supplierSchool.update({
          where: { id: school.id },
          data: {
            pinFailCount: lock ? 0 : failures,
            pinLockedUntil: lock ? new Date(Date.now() + PIN_LOCK_MS) : null,
          },
        });
        return { kind: lock ? ('locked' as const) : ('invalid' as const) };
      }
      // only someone who knows the PIN learns the request is still waiting
      if (school.status === SchoolStatus.PENDING)
        return { kind: 'pending' as const };
      await tx.supplierSchool.update({
        where: { id: school.id },
        data: {
          pinFailCount: 0,
          pinLockedUntil: null,
          lastLoginAt: new Date(),
        },
      });
      return { kind: 'ok' as const, school };
    }, TX_OPTIONS);

    if (outcome.kind === 'locked') {
      throw new HttpException(
        'Too many wrong PINs. Wait 15 minutes and try again, or ask your supplier for a new PIN.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (outcome.kind === 'invalid') throw invalid;
    if (outcome.kind === 'pending')
      throw new ForbiddenException(
        `${portal.displayName} has not approved your school yet. You can sign in as soon as they do.`,
      );

    const payload: SchoolJwtPayload = {
      sub: outcome.school.id,
      org: portal.organizationId,
      scope: 'school',
    };
    return {
      accessToken: await this.jwt.signAsync(payload),
      school: {
        id: outcome.school.id,
        name: outcome.school.name,
        contactName: outcome.school.contactName,
      },
      supplierName: portal.displayName,
    };
  }
}
