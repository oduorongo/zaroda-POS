import { Injectable, InternalServerErrorException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  PaymentInitiationResult,
  PaymentProcessor,
} from './payment-processor.interface';
import { withSpan } from '../common/observability/trace-span.util';

/**
 * Safaricom Daraja STK Push (Lipa Na M-Pesa Online). Implemented against the
 * published API spec but NOT YET LIVE-TESTED - this environment has no
 * sandbox credentials. The full plumbing is wired (PaymentsController's
 * initiate/callback/status endpoints, MpesaStkRequest tracking the async
 * settlement, SalesService accepting a MPESA payment once a request reaches
 * SUCCESS), so the only missing piece is real Daraja credentials in env -
 * every `requireConfig` call below throws a clear "not configured" error
 * until then, rather than silently misbehaving.
 *
 * Required env: MPESA_CONSUMER_KEY, MPESA_CONSUMER_SECRET, MPESA_SHORTCODE,
 * MPESA_PASSKEY, MPESA_CALLBACK_URL (base path - PaymentsController appends
 * `/:organizationId`, see initiateTraced below). MPESA_ENV=production
 * switches off the sandbox host; defaults to sandbox.
 */
export interface StkQueryResult {
  state: 'PENDING' | 'SUCCESS' | 'FAILED';
  resultDesc?: string;
}

@Injectable()
export class MpesaPaymentProcessor implements PaymentProcessor {
  constructor(private readonly config: ConfigService) {}

  private get baseUrl(): string {
    return this.config.get<string>('MPESA_ENV') === 'production'
      ? 'https://api.safaricom.co.ke'
      : 'https://sandbox.safaricom.co.ke';
  }

  private requireConfig(key: string): string {
    const value = this.config.get<string>(key);
    if (!value) {
      throw new ServiceUnavailableException(
        `M-Pesa is not set up for this business yet (${key} missing). The owner connects their Paybill, Till or Equity account (Tuma) in the back office: Money > M-Pesa payments.`,
      );
    }
    return value;
  }

  private async getAccessToken(): Promise<string> {
    const consumerKey = this.requireConfig('MPESA_CONSUMER_KEY');
    const consumerSecret = this.requireConfig('MPESA_CONSUMER_SECRET');
    const credentials = Buffer.from(
      `${consumerKey}:${consumerSecret}`,
    ).toString('base64');

    const response = await fetch(
      `${this.baseUrl}/oauth/v1/generate?grant_type=client_credentials`,
      {
        headers: { Authorization: `Basic ${credentials}` },
      },
    );
    if (!response.ok) {
      throw new InternalServerErrorException(
        `M-Pesa OAuth failed: ${response.status} ${await response.text()}`,
      );
    }
    const body = (await response.json()) as { access_token: string };
    return body.access_token;
  }

  /** YYYYMMDDHHmmss, as Daraja requires for both the password hash and the request timestamp. */
  private timestamp(): string {
    const now = new Date();
    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  }

  private password(shortcode: string, passkey: string, timestamp: string): string {
    return Buffer.from(`${shortcode}${passkey}${timestamp}`).toString('base64');
  }

  /**
   * Asks Daraja directly (STK Push Query) what happened to a push. This is
   * the source of truth for settlement - the callback webhook is
   * unauthenticated (Safaricom signs nothing), so its body is only ever a
   * hint to come and ask here, never trusted on its own. Anyone who learned
   * a checkoutRequestId could otherwise POST a fake ResultCode 0 and turn an
   * unpaid push into a "paid" one (or a fake failure into a paid customer's
   * sale being refused).
   *
   * PENDING covers both "customer hasn't answered yet" (Daraja returns an
   * error body with no ResultCode while the push is in flight) and any
   * transient failure reaching Daraja - either way the right move is to
   * ask again later, not to decide.
   */
  async queryStkStatus(checkoutRequestId: string): Promise<StkQueryResult> {
    return withSpan('mpesa.stk_query', { checkoutRequestId }, async () => {
      const shortcode = this.requireConfig('MPESA_SHORTCODE');
      const passkey = this.requireConfig('MPESA_PASSKEY');
      const accessToken = await this.getAccessToken();
      const timestamp = this.timestamp();

      const response = await fetch(
        `${this.baseUrl}/mpesa/stkpushquery/v1/query`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            BusinessShortCode: shortcode,
            Password: this.password(shortcode, passkey, timestamp),
            Timestamp: timestamp,
            CheckoutRequestID: checkoutRequestId,
          }),
        },
      );
      const body = (await response.json().catch(() => ({}))) as {
        ResultCode?: string | number;
        ResultDesc?: string;
      };
      if (body.ResultCode === undefined || body.ResultCode === null) {
        return { state: 'PENDING' };
      }
      return Number(body.ResultCode) === 0
        ? { state: 'SUCCESS', resultDesc: body.ResultDesc }
        : { state: 'FAILED', resultDesc: body.ResultDesc };
    });
  }

  async initiate(input: {
    amountKes: number;
    reference: string;
    phoneNumber?: string;
    organizationId: string;
  }): Promise<PaymentInitiationResult> {
    return withSpan(
      'mpesa.stk_push',
      { reference: input.reference, amountKes: input.amountKes },
      () => this.initiateTraced(input),
    );
  }

  // Two awaited network round trips (OAuth, then the STK push itself) is
  // exactly the shape a multi-step bug likes to hide in - a trace here
  // shows which of the two actually took the time or failed, not just
  // "M-Pesa was slow/broken" from the outside.
  private async initiateTraced(input: {
    amountKes: number;
    reference: string;
    phoneNumber?: string;
    organizationId: string;
  }): Promise<PaymentInitiationResult> {
    if (!input.phoneNumber) {
      throw new InternalServerErrorException(
        'phoneNumber is required to initiate an M-Pesa STK push',
      );
    }

    const shortcode = this.requireConfig('MPESA_SHORTCODE');
    const passkey = this.requireConfig('MPESA_PASSKEY');
    // MPESA_CALLBACK_URL is the base webhook path (e.g.
    // https://api.example.com/payments/mpesa/callback); the organizationId
    // is appended so PaymentsController.mpesaCallback can establish tenant
    // context (set_config('app.current_tenant', ...)) before touching the
    // database, without the callback carrying any auth token of its own -
    // Safaricom's webhook has none to give it. See PublicBookingService for
    // the same URL-carries-tenant-identity pattern used elsewhere.
    const callbackUrl = `${this.requireConfig('MPESA_CALLBACK_URL').replace(/\/+$/, '')}/${input.organizationId}`;
    const accessToken = await withSpan('mpesa.oauth', {}, () =>
      this.getAccessToken(),
    );
    const timestamp = this.timestamp();
    const password = this.password(shortcode, passkey, timestamp);

    const response = await fetch(
      `${this.baseUrl}/mpesa/stkpush/v1/processrequest`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          BusinessShortCode: shortcode,
          Password: password,
          Timestamp: timestamp,
          TransactionType: 'CustomerPayBillOnline',
          Amount: Math.round(input.amountKes),
          PartyA: input.phoneNumber,
          PartyB: shortcode,
          PhoneNumber: input.phoneNumber,
          CallBackURL: callbackUrl,
          AccountReference: input.reference,
          TransactionDesc: `ZARODA POS sale ${input.reference}`,
        }),
      },
    );
    if (!response.ok) {
      throw new InternalServerErrorException(
        `M-Pesa STK push failed: ${response.status} ${await response.text()}`,
      );
    }
    const body = (await response.json()) as { CheckoutRequestID: string };

    // Not settled yet - the customer still has to approve the prompt on
    // their phone. PaymentsService confirms the outcome through
    // queryStkStatus() once the callback (or a slow status poll) arrives.
    return {
      settledImmediately: false,
      providerReference: body.CheckoutRequestID,
    };
  }
}
