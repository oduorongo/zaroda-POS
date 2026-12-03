import { createHmac, randomUUID, timingSafeEqual } from 'crypto';
import { Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MpesaStkRequest, Prisma, StkRequestStatus } from '@prisma/client';
import { PrismaService } from '../common/prisma/prisma.service';
import { TenantScopedPrismaService } from '../common/prisma/tenant-scoped-prisma.service';
import { getTenantStore } from '../common/tenant/tenant-context';
import { MpesaPaymentProcessor, StkQueryResult } from './mpesa-payment.processor';
import { InitiateMpesaDto } from './dto/initiate-mpesa.dto';
import { PosPaymentSettingsService, TillGateway } from './pos-payment-settings.service';
import { DarajaClient } from '../online-store/daraja.client';
import { TumaClient } from '../online-store/tuma.client';
import { evaluateCallback } from '../online-store/tuma.util';

// See getMpesaStatus - how stale a PENDING row must be before a status poll
// asks Daraja directly instead of waiting on the callback.
const STATUS_REQUERY_MS = 10_000;
// Tuma's status check costs KES 1, so a till push is checked at most twice, and only after the callback had time to come.
const TUMA_CHECK_AFTER_MS = 40_000;
const TUMA_MAX_CHECKS = 2;

type Settle = { status: StkRequestStatus; resultDesc?: string; receipt?: string | null } | null;

interface DarajaCallbackItem {
  Name: string;
  Value?: string | number;
}

interface DarajaCallbackBody {
  Body: {
    stkCallback: {
      MerchantRequestID: string;
      CheckoutRequestID: string;
      ResultCode: number;
      ResultDesc: string;
      CallbackMetadata?: { Item: DarajaCallbackItem[] };
    };
  };
}

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);
  private readonly tumaChecks = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantScopedPrismaService,
    private readonly mpesa: MpesaPaymentProcessor,
    private readonly settings: PosPaymentSettingsService,
    private readonly daraja: DarajaClient,
    private readonly tuma: TumaClient,
    private readonly config: ConfigService,
  ) {}

  private inTenant<T>(organizationId: string, fn: (tx: Prisma.TransactionClient) => Promise<T>) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_tenant', ${organizationId}, true)`;
      return fn(tx);
    });
  }

  private apiBase(): string {
    const base = this.config.get<string>('PUBLIC_API_BASE_URL');
    if (!base) throw new ServiceUnavailableException('M-Pesa payments are not configured on this server yet');
    return base.replace(/\/+$/, '');
  }

  /** Tuma signs nothing, so its callback address carries an HMAC of the request id under a server-only key. */
  private tumaToken(id: string): string {
    return createHmac('sha256', this.settings.key()).update(`till-stk:${id}`).digest('base64url');
  }

  /**
   * Cashier-initiated - runs inside the authenticated request's tenant context. The push goes through the business's
   * own Tuma or Daraja when it has set one up (the money lands in its own account), else Zaroda's env Daraja app.
   */
  async initiateMpesa(dto: InitiateMpesaDto) {
    const { organizationId } = getTenantStore();
    const gateway = await this.tenantPrisma.run((tx) => this.settings.resolve(tx, organizationId));
    const row = { organizationId, reference: dto.reference, amount: dto.amountKes, phoneNumber: dto.phoneNumber, gateway: gateway.kind };

    if (gateway.kind === 'TUMA') {
      // The row exists before the push, so a fast callback always finds it.
      const id = randomUUID();
      await this.tenantPrisma.run((tx) => tx.mpesaStkRequest.create({ data: { id, checkoutRequestId: id, ...row } }));
      try {
        const { merchantRequestId } = await this.tuma.stkPush(gateway.creds, {
          amount: dto.amountKes,
          phone: dto.phoneNumber,
          description: `Sale ${dto.reference.slice(0, 8)}`,
          callbackUrl: `${this.apiBase()}/payments/mpesa/tuma-callback/${organizationId}/${id}/${this.tumaToken(id)}`,
        });
        await this.tenantPrisma.run((tx) => tx.mpesaStkRequest.update({ where: { id }, data: { checkoutRequestId: merchantRequestId } }));
        return { checkoutRequestId: merchantRequestId };
      } catch (e) {
        await this.tenantPrisma.run((tx) =>
          tx.mpesaStkRequest.update({ where: { id }, data: { status: StkRequestStatus.FAILED, resultDesc: e instanceof Error ? e.message : 'failed' } }),
        );
        throw e;
      }
    }

    const checkoutRequestId =
      gateway.kind === 'DARAJA'
        ? (
            await this.daraja.stkPush(gateway.creds, {
              amount: dto.amountKes,
              phone: dto.phoneNumber,
              accountReference: dto.reference,
              description: 'Sale',
              callbackUrl: `${this.apiBase()}/payments/mpesa/callback/${organizationId}`,
            })
          ).checkoutRequestId
        : (await this.mpesa.initiate({ amountKes: dto.amountKes, reference: dto.reference, phoneNumber: dto.phoneNumber, organizationId }))
            .providerReference!;

    // Not settled yet: the callback below and the frontend's poll both key on checkoutRequestId.
    await this.tenantPrisma.run((tx) => tx.mpesaStkRequest.create({ data: { checkoutRequestId, ...row } }));
    return { checkoutRequestId };
  }

  /**
   * Tuma's callback for a till push. The address proves it came from Tuma; only a complete, matching success (status,
   * full amount, an M-Pesa receipt) settles it. Anything less falls back to a (paid) status check.
   */
  async handleTumaCallback(organizationId: string, id: string, token: string, body: Record<string, unknown>) {
    const expected = Buffer.from(this.tumaToken(id));
    const actual = Buffer.from(token ?? '');
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) throw new NotFoundException();

    const request = await this.inTenant(organizationId, (tx) => tx.mpesaStkRequest.findUnique({ where: { id } }));
    if (!request || request.status !== StkRequestStatus.PENDING) return { ok: true };

    const verdict = evaluateCallback(body, { amount: Number(request.amount), latestRequestId: request.checkoutRequestId });
    const outcome: Settle =
      verdict.kind === 'paid'
        ? { status: StkRequestStatus.SUCCESS, receipt: verdict.receipt }
        : verdict.kind === 'failed'
          ? { status: StkRequestStatus.FAILED, resultDesc: 'The M-Pesa prompt was cancelled or failed' }
          : verdict.kind === 'review'
            ? { status: StkRequestStatus.FAILED, resultDesc: `Payment does not match the sale (${verdict.detail}) - check your Tuma account` }
            : null;
    if (outcome) await this.write(organizationId, request.checkoutRequestId, outcome);
    else if (verdict.kind === 'needs-check') await this.checkTuma(organizationId, request);
    return { ok: true };
  }

  private write(organizationId: string, checkoutRequestId: string, outcome: Settle) {
    return this.inTenant(organizationId, (tx) =>
      tx.mpesaStkRequest.updateMany({
        where: { checkoutRequestId, status: StkRequestStatus.PENDING },
        data: outcome
          ? outcome.status === StkRequestStatus.SUCCESS
            ? { status: outcome.status, mpesaReceiptNumber: outcome.receipt ?? null, resultDesc: outcome.resultDesc }
            : { status: outcome.status, resultDesc: outcome.resultDesc }
          : // Still pending - just bump updatedAt, which getMpesaStatus throttles its own queries on.
            { updatedAt: new Date() },
      }),
    );
  }

  /** Asks Tuma (KES 1 a call) whether a till push was paid - at most TUMA_MAX_CHECKS times per push. */
  private async checkTuma(organizationId: string, request: MpesaStkRequest) {
    const used = this.tumaChecks.get(request.id) ?? 0;
    if (used >= TUMA_MAX_CHECKS) return;
    this.tumaChecks.set(request.id, used + 1);
    const gateway = await this.inTenant(organizationId, (tx) => this.settings.resolve(tx, organizationId));
    if (gateway.kind !== 'TUMA') return;
    const result = await this.tuma.confirmPayment(gateway.creds, request.checkoutRequestId, Number(request.amount));
    await this.write(
      organizationId,
      request.checkoutRequestId,
      result.outcome === 'paid'
        ? { status: StkRequestStatus.SUCCESS, receipt: result.mpesaReceipt ?? null }
        : result.outcome === 'review'
          ? { status: StkRequestStatus.FAILED, resultDesc: `Payment does not match the sale (${result.detail}) - check your Tuma account` }
          : null,
    );
  }

  /**
   * Safaricom's webhook - no JWT, so tenant context has to come from the
   * URL (organizationId param) rather than getTenantStore(). Mirrors
   * PublicBookingService's own raw-transaction pattern for the same reason.
   *
   * The body is unauthenticated, so it's treated only as a prompt to
   * reconcile() - the outcome itself always comes from asking Daraja. The
   * one thing taken from the body is the M-Pesa receipt number (the STK
   * query response doesn't include it), and only once Daraja itself has
   * confirmed SUCCESS - so a forged callback can at worst mislabel the
   * receipt number on a payment that genuinely went through.
   */
  async handleMpesaCallback(organizationId: string, body: DarajaCallbackBody) {
    const callback = body?.Body?.stkCallback;
    if (!callback?.CheckoutRequestID) return { received: true };

    const items = callback.CallbackMetadata?.Item ?? [];
    const receipt = items.find((i) => i.Name === 'MpesaReceiptNumber')?.Value;

    await this.reconcile(
      organizationId,
      callback.CheckoutRequestID,
      receipt !== undefined ? String(receipt) : null,
    );
    return { received: true };
  }

  /**
   * Settles a PENDING request from Daraja's own STK query. Idempotent and
   * safe to race (callback vs. status poll): the write only applies while
   * the row is still PENDING, so whichever lands first wins and the other
   * is a no-op. A Daraja failure leaves the row PENDING to be retried by the
   * next poll, rather than guessing.
   */
  private async reconcile(
    organizationId: string,
    checkoutRequestId: string,
    receiptHint: string | null,
  ) {
    const request = await this.inTenant(organizationId, (tx) =>
      tx.mpesaStkRequest.findUnique({ where: { checkoutRequestId } }),
    );
    if (!request || request.status !== StkRequestStatus.PENDING) return;
    // A Tuma push is settled by its own callback (or checkTuma), never by asking Daraja.
    if (request.gateway === 'TUMA') return;

    let result: StkQueryResult;
    try {
      result = request.gateway === 'DARAJA' ? await this.queryOwnDaraja(organizationId, checkoutRequestId) : await this.mpesa.queryStkStatus(checkoutRequestId);
    } catch {
      result = { state: 'PENDING' };
    }

    await this.write(
      organizationId,
      checkoutRequestId,
      result.state === 'SUCCESS'
        ? { status: StkRequestStatus.SUCCESS, receipt: receiptHint, resultDesc: result.resultDesc }
        : result.state === 'FAILED'
          ? { status: StkRequestStatus.FAILED, resultDesc: result.resultDesc }
          : null,
    );
  }

  /** Safaricom's STK query (free) with the business's own Daraja app. */
  private async queryOwnDaraja(organizationId: string, checkoutRequestId: string): Promise<StkQueryResult> {
    const gateway: TillGateway = await this.inTenant(organizationId, (tx) => this.settings.resolve(tx, organizationId));
    if (gateway.kind !== 'DARAJA') return { state: 'PENDING' };
    const outcome = await this.daraja.queryStk(gateway.creds, checkoutRequestId);
    return outcome.outcome === 'paid'
      ? { state: 'SUCCESS' }
      : outcome.outcome === 'failed'
        ? { state: 'FAILED', resultDesc: outcome.resultDesc }
        : { state: 'PENDING' };
  }

  /**
   * Polled by the terminal while the customer approves the prompt on their
   * phone. Normally the callback settles the row, but if it was lost or its
   * Daraja check failed, the poll asks Daraja itself - throttled to once per
   * STATUS_REQUERY_MS per request so a 3s poll doesn't hammer the query API.
   */
  async getMpesaStatus(checkoutRequestId: string) {
    const find = () =>
      this.tenantPrisma.run((tx) =>
        tx.mpesaStkRequest.findUnique({ where: { checkoutRequestId } }),
      );
    let request = await find();
    if (!request) throw new NotFoundException('STK request not found');
    const { organizationId } = getTenantStore();
    if (request.status === StkRequestStatus.PENDING && request.gateway === 'TUMA') {
      if (Date.now() - request.createdAt.getTime() > TUMA_CHECK_AFTER_MS && Date.now() - request.updatedAt.getTime() > STATUS_REQUERY_MS) {
        await this.checkTuma(organizationId, request).catch((e) => this.logger.warn({ err: e, checkoutRequestId }, 'Tuma check failed'));
        await this.write(organizationId, checkoutRequestId, null);
        request = (await find())!;
      }
    } else if (
      request.status === StkRequestStatus.PENDING &&
      Date.now() - request.updatedAt.getTime() > STATUS_REQUERY_MS
    ) {
      await this.reconcile(organizationId, checkoutRequestId, null);
      request = (await find())!;
    }
    return {
      status: request.status,
      checkoutRequestId: request.checkoutRequestId,
      mpesaReceiptNumber: request.mpesaReceiptNumber,
      resultDesc: request.resultDesc,
    };
  }
}
