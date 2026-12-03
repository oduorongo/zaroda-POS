import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PosPaymentSettings, Prisma } from '@prisma/client';
import { decryptSecret, encryptSecret, parseEncryptionKey } from '../common/crypto/secret-box';
import { TenantScopedPrismaService } from '../common/prisma/tenant-scoped-prisma.service';
import { getTenantStore } from '../common/tenant/tenant-context';
import type { DarajaCredentials } from '../online-store/daraja.client';
import { DarajaClient } from '../online-store/daraja.client';
import { ConnectMpesaDto, ConnectTumaDto } from '../online-store/dto/update-online-store.dto';
import { darajaConnected, darajaCredentials, gatewayOf, paymentsReady, tumaConnected } from '../online-store/payment-gateway';
import type { TumaCredentials } from '../online-store/tuma.client';
import { TumaClient } from '../online-store/tuma.client';

export type TillGateway =
  | { kind: 'PLATFORM' }
  | { kind: 'DARAJA'; creds: DarajaCredentials }
  | { kind: 'TUMA'; creds: TumaCredentials };

const NO_DARAJA = {
  mpesaAccountType: null,
  mpesaShortcode: null,
  mpesaTillNumber: null,
  mpesaConsumerKeyEncrypted: null,
  mpesaConsumerSecretEncrypted: null,
  mpesaPasskeyEncrypted: null,
};

/**
 * The business's own M-Pesa for till STK pushes, so a sale's money lands in its Equity account (Tuma) or its own
 * Paybill/Till (Daraja), never Zaroda's. Same shape and rules as the online shop's and the landlord's settings.
 */
@Injectable()
export class PosPaymentSettingsService {
  constructor(
    private readonly tenantPrisma: TenantScopedPrismaService,
    private readonly tuma: TumaClient,
    private readonly daraja: DarajaClient,
    private readonly config: ConfigService,
  ) {}

  key(): Buffer {
    return parseEncryptionKey(this.config.get<string>('SECRETS_ENCRYPTION_KEY'));
  }

  /**
   * Which M-Pesa a till push goes through: the till's own settings, else the online shop's (the same business's money),
   * else Zaroda's env Daraja app as before.
   */
  async resolve(tx: Prisma.TransactionClient, organizationId: string): Promise<TillGateway> {
    const own = await tx.posPaymentSettings.findUnique({ where: { organizationId } });
    const source = own && paymentsReady(own) ? own : await tx.onlineStore.findUnique({ where: { organizationId } });
    if (!source || !paymentsReady(source)) return { kind: 'PLATFORM' };
    if (gatewayOf(source) === 'DARAJA') return { kind: 'DARAJA', creds: darajaCredentials(source, this.key())! };
    return { kind: 'TUMA', creds: { email: source.tumaEmail!, apiKey: decryptSecret(source.tumaApiKeyEncrypted!, this.key()) } };
  }

  private async view(s: PosPaymentSettings | null) {
    const { organizationId } = getTenantStore();
    const store = await this.tenantPrisma.run((tx) => tx.onlineStore.findUnique({ where: { organizationId } }));
    return {
      paymentGateway: s ? gatewayOf(s) : 'TUMA',
      tumaConnected: s ? tumaConnected(s) : false,
      tumaEmail: s?.tumaEmail ?? null,
      mpesaConnected: s ? darajaConnected(s) : false,
      mpesaAccountType: s?.mpesaAccountType ?? null,
      mpesaShortcode: s?.mpesaShortcode ?? null,
      mpesaTillNumber: s?.mpesaTillNumber ?? null,
      mpesaEnvironment: s?.mpesaEnvironment ?? 'production',
      ready: s ? paymentsReady(s) : false,
      onlineShopReady: store ? paymentsReady(store) : false,
    };
  }

  private save(data: Partial<Omit<PosPaymentSettings, 'id' | 'organizationId' | 'createdAt' | 'updatedAt'>>) {
    const { organizationId } = getTenantStore();
    return this.tenantPrisma.run((tx) =>
      tx.posPaymentSettings.upsert({ where: { organizationId }, create: { organizationId, ...data }, update: data }),
    );
  }

  private current() {
    const { organizationId } = getTenantStore();
    return this.tenantPrisma.run((tx) => tx.posPaymentSettings.findUnique({ where: { organizationId } }));
  }

  async get() {
    return this.view(await this.current());
  }

  async connectTuma(dto: ConnectTumaDto) {
    const email = dto.email.trim().toLowerCase();
    const apiKey = dto.apiKey.trim();
    await this.tuma.verifyCredentials(email, apiKey);
    return this.view(await this.save({ tumaEmail: email, tumaApiKeyEncrypted: encryptSecret(apiKey, this.key()), paymentGateway: 'TUMA' }));
  }

  async disconnectTuma() {
    const current = await this.current();
    if (!current) return this.view(null);
    return this.view(
      await this.save({ tumaEmail: null, tumaApiKeyEncrypted: null, ...(darajaConnected(current) ? { paymentGateway: 'DARAJA' } : {}) }),
    );
  }

  async connectMpesa(dto: ConnectMpesaDto) {
    if (dto.accountType === 'TILL' && !dto.tillNumber) {
      throw new BadRequestException('Enter your Till number as well as the store number');
    }
    const creds = { environment: dto.environment, consumerKey: dto.consumerKey.trim(), consumerSecret: dto.consumerSecret.trim() };
    await this.daraja.verifyCredentials(creds);
    const key = this.key();
    return this.view(
      await this.save({
        paymentGateway: 'DARAJA',
        mpesaAccountType: dto.accountType,
        mpesaShortcode: dto.shortcode,
        mpesaTillNumber: dto.accountType === 'TILL' ? dto.tillNumber ?? null : null,
        mpesaConsumerKeyEncrypted: encryptSecret(creds.consumerKey, key),
        mpesaConsumerSecretEncrypted: encryptSecret(creds.consumerSecret, key),
        mpesaPasskeyEncrypted: encryptSecret(dto.passkey.trim(), key),
        mpesaEnvironment: dto.environment,
      }),
    );
  }

  async disconnectMpesa() {
    if (!(await this.current())) return this.view(null);
    return this.view(await this.save({ paymentGateway: 'TUMA', ...NO_DARAJA }));
  }

  async setGateway(gateway: 'TUMA' | 'DARAJA') {
    const current = await this.current();
    const ready = current && (gateway === 'DARAJA' ? darajaConnected(current) : tumaConnected(current));
    if (!ready) throw new BadRequestException(gateway === 'DARAJA' ? 'Connect your M-Pesa Paybill or Till first' : 'Connect your Tuma account first');
    return this.view(await this.save({ paymentGateway: gateway }));
  }
}
