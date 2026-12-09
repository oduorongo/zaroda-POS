import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OnlineStore, Prisma } from '@prisma/client';
import { TenantScopedPrismaService, TenantTx } from '../common/prisma/tenant-scoped-prisma.service';
import { getTenantStore } from '../common/tenant/tenant-context';
import { encryptSecret, parseEncryptionKey } from '../common/crypto/secret-box';
import { DEFAULT_COMMISSION_RATE, normalizeSlug } from './online-store.constants';
import { ConnectMpesaDto, ConnectTumaDto, UpdateOnlineStoreDto } from './dto/update-online-store.dto';
import { DarajaClient } from './daraja.client';
import { darajaConnected, gatewayOf, paymentsReady, tumaConnected } from './payment-gateway';
import { TumaClient } from './tuma.client';
import { inKenya, normalizeCounties } from '../online-orders/delivery-area';
import { AuditLogService } from '../common/audit/audit-log.service';

/** Typed counties made proper, or a plain 400 naming the one that is not a county. */
function countiesOrThrow(texts: string[]): string[] {
  try {
    return normalizeCounties(texts);
  } catch (e) {
    throw new BadRequestException(e instanceof Error ? e.message : 'Choose counties from the list');
  }
}

/** What a tenant sees - never the encrypted API key itself, just whether one is connected. */
export function toTenantView(store: OnlineStore | null) {
  return {
    addonActive: store?.addonActive ?? false,
    commissionRate: store?.commissionRate != null ? Number(store.commissionRate) : DEFAULT_COMMISSION_RATE,
    isPublished: store?.isPublished ?? false,
    slug: store?.slug ?? null,
    displayName: store?.displayName ?? null,
    description: store?.description ?? null,
    contactPhone: store?.contactPhone ?? null,
    fulfilmentBranchId: store?.fulfilmentBranchId ?? null,
    pickupEnabled: store?.pickupEnabled ?? true,
    deliveryEnabled: store?.deliveryEnabled ?? false,
    onlineStockBuffer: store?.onlineStockBuffer ?? 0,
    deliveryCounties: store?.deliveryCounties ?? [],
    locationArea: store?.locationArea ?? null,
    latitude: store?.latitude ?? null,
    longitude: store?.longitude ?? null,
    deliveryReach: store?.deliveryReach ?? 'COUNTIES',
    deliveryRadiusKm: store?.deliveryRadiusKm ?? null,
    tumaEmail: store?.tumaEmail ?? null,
    tumaConnected: Boolean(store?.tumaApiKeyEncrypted),
    // How buyers pay this business: Tuma, or its own M-Pesa (Safaricom Daraja) into its own Paybill/Till.
    paymentGateway: store ? gatewayOf(store) : 'TUMA',
    mpesaConnected: store ? darajaConnected(store) : false,
    mpesaAccountType: store?.mpesaAccountType ?? null,
    mpesaShortcode: store?.mpesaShortcode ?? null,
    mpesaTillNumber: store?.mpesaTillNumber ?? null,
    mpesaEnvironment: store?.mpesaEnvironment ?? 'production',
  };
}

/** Every reason the shop can't go live yet, in the order a business would fix them. Empty = ready. */
export function publishBlockers(
  store: Pick<OnlineStore, 'slug' | 'displayName' | 'fulfilmentBranchId' | 'pickupEnabled' | 'deliveryEnabled' | 'tumaApiKeyEncrypted'> &
    Partial<Omit<OnlineStore, 'slug' | 'displayName' | 'fulfilmentBranchId' | 'pickupEnabled' | 'deliveryEnabled' | 'tumaApiKeyEncrypted'>>,
  practice = false,
): string[] {
  const blockers: string[] = [];
  if (!store.slug) blockers.push('Choose a shop link');
  if (!store.displayName) blockers.push('Enter a shop name');
  if (!store.fulfilmentBranchId) blockers.push('Choose which branch fulfils online orders');
  if (!store.pickupEnabled && !store.deliveryEnabled) blockers.push('Turn on pickup or delivery');
  // A training shop needs no payments: its checkout pretends to pay.
  if (practice) return blockers;
  if (gatewayOf(store) === 'DARAJA') {
    if (!darajaConnected(store)) blockers.push('Finish connecting your M-Pesa Paybill or Till so buyers can pay you');
  } else if (!store.tumaApiKeyEncrypted) {
    blockers.push('Connect your TUMA account so buyers can pay you');
  }
  return blockers;
}

/** Businesses whose own app has no online shop (they sell through their own screens). */
const NO_ONLINE_SHOP = ['RENTAL', 'CONSTRUCTION', 'FARM'];

/**
 * Why a business cannot switch its own online shop on, or null if it can. The shop is a free add-on, so a business turns
 * it on itself; a row that exists but is off was switched off by Zaroda (a business can never switch addonActive off),
 * and only Zaroda turns that back on.
 */
export function activationProblem(industryType: string, store: Pick<OnlineStore, 'addonActive'> | null): string | null {
  if (NO_ONLINE_SHOP.includes(industryType)) return 'The Online Shop is for businesses that sell goods or services from the POS';
  if (store && !store.addonActive) return 'Zaroda has switched off the Online Shop for this business - contact Zaroda';
  return null;
}

@Injectable()
export class OnlineStoreService {
  constructor(
    private readonly tenantPrisma: TenantScopedPrismaService,
    private readonly tuma: TumaClient,
    private readonly daraja: DarajaClient,
    private readonly config: ConfigService,
    private readonly auditLog: AuditLogService,
  ) {}

  /** The business switching on its own (free) Online Shop. Doing it again is harmless. */
  async activate() {
    const { organizationId } = getTenantStore();
    const store = await this.tenantPrisma.run(async (tx) => {
      const org = await tx.organization.findUniqueOrThrow({ where: { id: organizationId }, select: { industryType: true } });
      const current = await tx.onlineStore.findUnique({ where: { organizationId } });
      const problem = activationProblem(org.industryType, current);
      if (problem) throw new ForbiddenException(problem);
      if (current) return current;
      const created = await tx.onlineStore.create({ data: { organizationId, addonActive: true } });
      await this.auditLog.logInTx(tx, { action: 'onlineStore.activated', entityType: 'OnlineStore', entityId: created.id, after: { addonActive: true } });
      return created;
    });
    return this.view(store);
  }

  /** A sales team training business: its online shop works in practice mode (checkout pretends to pay, no M-Pesa needed). */
  private async isPractice(organizationId: string): Promise<boolean> {
    return (await this.orgInfo(organizationId)).practice;
  }

  private async orgInfo(organizationId: string) {
    const org = await this.tenantPrisma.run((tx) =>
      tx.organization.findUnique({ where: { id: organizationId }, select: { isDemo: true, businessCategory: true } }),
    );
    return { practice: org?.isDemo ?? false, businessCategory: org?.businessCategory ?? null };
  }

  private async view(store: OnlineStore) {
    const { practice, businessCategory } = await this.orgInfo(store.organizationId);
    return { ...toTenantView(store), businessCategory, practice, publishBlockers: publishBlockers(store, practice) };
  }

  async getMine() {
    const { organizationId } = getTenantStore();
    const store = await this.tenantPrisma.run((tx) =>
      tx.onlineStore.findUnique({ where: { organizationId } }),
    );
    const { practice, businessCategory } = await this.orgInfo(organizationId);
    return {
      ...toTenantView(store),
      businessCategory,
      switchedOffByZaroda: !!store && !store.addonActive,
      practice,
      publishBlockers: store ? publishBlockers(store, practice) : [],
    };
  }

  /** The row exists once the business (activate) or a platform admin has switched the add-on on. */
  private async requireActiveStore(tx: TenantTx, organizationId: string) {
    const store = await tx.onlineStore.findUnique({ where: { organizationId } });
    if (!store?.addonActive) {
      throw new ForbiddenException(
        'Switch on your Online Shop first (Settings > Online Shop) - it is free',
      );
    }
    return store;
  }

  async updateMine(dto: UpdateOnlineStoreDto) {
    const { organizationId } = getTenantStore();

    let slug: string | undefined;
    if (dto.slug !== undefined) {
      const normalized = normalizeSlug(dto.slug);
      if (!normalized) {
        throw new BadRequestException(
          'Shop link must be 3-40 characters: lowercase letters, numbers and single hyphens (e.g. mama-mboga)',
        );
      }
      slug = normalized;
    }

    try {
      const store = await this.tenantPrisma.run(async (tx) => {
        const current = await this.requireActiveStore(tx, organizationId);

        if (dto.fulfilmentBranchId) {
          // RLS-scoped lookup - another tenant's branch id simply isn't found.
          const branch = await tx.branch.findUnique({ where: { id: dto.fulfilmentBranchId } });
          if (!branch) throw new BadRequestException('Branch not found');
        }

        const data = {
          slug,
          displayName: cleanText(dto.displayName),
          description: cleanText(dto.description),
          contactPhone: cleanText(dto.contactPhone),
          fulfilmentBranchId: dto.fulfilmentBranchId,
          pickupEnabled: dto.pickupEnabled,
          deliveryEnabled: dto.deliveryEnabled,
          onlineStockBuffer: dto.onlineStockBuffer,
          deliveryCounties: dto.deliveryCounties === undefined ? undefined : countiesOrThrow(dto.deliveryCounties),
          locationArea: cleanText(dto.locationArea),
          latitude: dto.latitude,
          longitude: dto.longitude,
          deliveryReach: dto.deliveryReach,
          deliveryRadiusKm: dto.deliveryRadiusKm,
          isPublished: dto.isPublished,
        };

        // A pin must be a real place in Kenya, given as a pair; delivering by distance needs both a pin and a distance.
        const place = { ...current, ...stripUndefined(data) };
        if ((place.latitude == null) !== (place.longitude == null)) throw new BadRequestException('Set the shop pin with both latitude and longitude');
        if (place.latitude != null && place.longitude != null && !inKenya(place.latitude, place.longitude)) {
          throw new BadRequestException('That pin is not in Kenya - stand in the shop and tap "Use my location" again');
        }
        if (place.deliveryReach === 'RADIUS' && (!place.deliveryRadiusKm || place.latitude == null)) {
          throw new BadRequestException('To deliver within a distance, set the shop pin and how many km you deliver');
        }

        // Checked against the merged result, so a request that both fills in
        // the last missing field and publishes succeeds in one save.
        const wantsPublished = dto.isPublished ?? current.isPublished;
        if (wantsPublished) {
          const merged = { ...current, ...stripUndefined(data) };
          const blockers = publishBlockers(merged, await this.isPractice(organizationId));
          if (blockers.length > 0) {
            throw new BadRequestException(`Can't publish yet: ${blockers.join('; ')}`);
          }
        }

        if (dto.businessCategory !== undefined) {
          await tx.organization.update({ where: { id: organizationId }, data: { businessCategory: dto.businessCategory } });
        }
        return tx.onlineStore.update({ where: { organizationId }, data });
      });
      return this.view(store);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException('That shop link is already taken - try another');
      }
      throw e;
    }
  }

  async connectTuma(dto: ConnectTumaDto) {
    const { organizationId } = getTenantStore();
    const key = parseEncryptionKey(this.config.get<string>('SECRETS_ENCRYPTION_KEY'));
    const email = dto.email.trim().toLowerCase();
    const apiKey = dto.apiKey.trim();

    // Fail fast before calling TUMA if the add-on isn't on.
    await this.tenantPrisma.run((tx) => this.requireActiveStore(tx, organizationId));
    // Outside the transaction - an external HTTP call shouldn't hold a DB
    // connection open for up to its 15s timeout.
    await this.tuma.verifyCredentials(email, apiKey);

    const store = await this.tenantPrisma.run(async (tx) => {
      await this.requireActiveStore(tx, organizationId);
      return tx.onlineStore.update({
        where: { organizationId },
        data: { tumaEmail: email, tumaApiKeyEncrypted: encryptSecret(apiKey, key) },
      });
    });
    return this.view(store);
  }

  /** Disconnecting Tuma unpublishes the shop unless its own M-Pesa is connected - a live shop with no way to take payment would just fail every checkout. */
  async disconnectTuma() {
    const { organizationId } = getTenantStore();
    const store = await this.tenantPrisma.run(async (tx) => {
      const current = await this.requireActiveStore(tx, organizationId);
      return tx.onlineStore.update({
        where: { organizationId },
        data: {
          tumaEmail: null,
          tumaApiKeyEncrypted: null,
          ...(darajaConnected(current) ? { paymentGateway: 'DARAJA' } : { isPublished: false }),
        },
      });
    });
    return this.view(store);
  }

  /**
   * Connects the business's OWN M-Pesa (a Safaricom Daraja app on its Paybill or Till). The key and secret are
   * checked with Safaricom first, so a typo is caught here and not by the first shopper. Saving makes it the
   * active gateway; Tuma details, if any, stay saved so the business can switch back.
   */
  async connectMpesa(dto: ConnectMpesaDto) {
    const { organizationId } = getTenantStore();
    const key = parseEncryptionKey(this.config.get<string>('SECRETS_ENCRYPTION_KEY'));
    if (dto.accountType === 'TILL' && !dto.tillNumber) {
      throw new BadRequestException('Enter your Till number as well as the store number');
    }
    await this.tenantPrisma.run((tx) => this.requireActiveStore(tx, organizationId));
    await this.daraja.verifyCredentials({
      environment: dto.environment,
      consumerKey: dto.consumerKey.trim(),
      consumerSecret: dto.consumerSecret.trim(),
    });

    const store = await this.tenantPrisma.run(async (tx) => {
      await this.requireActiveStore(tx, organizationId);
      return tx.onlineStore.update({
        where: { organizationId },
        data: {
          paymentGateway: 'DARAJA',
          mpesaAccountType: dto.accountType,
          mpesaShortcode: dto.shortcode,
          mpesaTillNumber: dto.accountType === 'TILL' ? dto.tillNumber ?? null : null,
          mpesaConsumerKeyEncrypted: encryptSecret(dto.consumerKey.trim(), key),
          mpesaConsumerSecretEncrypted: encryptSecret(dto.consumerSecret.trim(), key),
          mpesaPasskeyEncrypted: encryptSecret(dto.passkey.trim(), key),
          mpesaEnvironment: dto.environment,
        },
      });
    });
    return this.view(store);
  }

  /** Removing the M-Pesa details falls back to Tuma; with no Tuma either, the shop unpublishes (it could not take payment). */
  async disconnectMpesa() {
    const { organizationId } = getTenantStore();
    const store = await this.tenantPrisma.run(async (tx) => {
      const current = await this.requireActiveStore(tx, organizationId);
      const stillPayable = tumaConnected(current);
      return tx.onlineStore.update({
        where: { organizationId },
        data: {
          paymentGateway: 'TUMA',
          mpesaAccountType: null,
          mpesaShortcode: null,
          mpesaTillNumber: null,
          mpesaConsumerKeyEncrypted: null,
          mpesaConsumerSecretEncrypted: null,
          mpesaPasskeyEncrypted: null,
          ...(stillPayable ? {} : { isPublished: false }),
        },
      });
    });
    return this.view(store);
  }

  /** Switch which connected gateway buyers pay through. Only a fully connected one can be chosen. */
  async setGateway(gateway: 'TUMA' | 'DARAJA') {
    const { organizationId } = getTenantStore();
    const store = await this.tenantPrisma.run(async (tx) => {
      const current = await this.requireActiveStore(tx, organizationId);
      const ready = gateway === 'DARAJA' ? darajaConnected(current) : tumaConnected(current);
      if (!ready) {
        throw new BadRequestException(gateway === 'DARAJA' ? 'Connect your M-Pesa Paybill or Till first' : 'Connect your TUMA account first');
      }
      return tx.onlineStore.update({ where: { organizationId }, data: { paymentGateway: gateway } });
    });
    return this.view(store);
  }
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Partial<T> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as Partial<T>;
}

/** undefined = leave unchanged; a blank string clears the field. */
function cleanText(value: string | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  return value.trim() || null;
}
