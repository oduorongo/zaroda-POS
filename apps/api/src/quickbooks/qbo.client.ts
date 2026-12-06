import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'crypto';
import { faultMessage, QboAccount } from './qbo.util';

const AUTH_URL = 'https://appcenter.intuit.com/connect/oauth2';
const TOKEN_URL = 'https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer';
const REVOKE_URL = 'https://developer.api.intuit.com/v2/oauth2/tokens/revoke';
const SCOPE = 'com.intuit.quickbooks.accounting';
const MINOR_VERSION = '75';
const TIMEOUT_MS = 30_000;

export interface Tokens {
  accessToken: string;
  refreshToken: string;
  accessExpiresAt: Date;
  refreshExpiresAt: Date;
}

/** QuickBooks answered with an error (a fault): the message is QuickBooks' own. */
export class QboFault extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly json: unknown,
  ) {
    super(message);
  }
}

/**
 * Intuit's OAuth 2.0 and the QuickBooks Online Accounting API, for Zaroda's one Intuit app (QBO_CLIENT_ID / QBO_CLIENT_SECRET).
 * QBO_REDIRECT_URI is the back office's QuickBooks screen, exactly as set in the Intuit app; QBO_ENVIRONMENT=sandbox uses
 * Intuit's test companies. QBO_STUB_URL (tests only) sends every call to a stand-in server instead of Intuit.
 */
@Injectable()
export class QboClient {
  constructor(private readonly config: ConfigService) {}

  get configured() {
    return !!(
      this.config.get('QBO_CLIENT_ID') &&
      this.config.get('QBO_CLIENT_SECRET') &&
      this.config.get('QBO_REDIRECT_URI')
    );
  }

  get sandbox() {
    return this.config.get('QBO_ENVIRONMENT') === 'sandbox';
  }

  private get stub() {
    return this.config.get<string>('QBO_STUB_URL')?.replace(/\/+$/, '');
  }

  private get apiBase() {
    if (this.stub) return this.stub;
    return this.sandbox
      ? 'https://sandbox-quickbooks.api.intuit.com'
      : 'https://quickbooks.api.intuit.com';
  }

  authUrl(state: string) {
    const q = new URLSearchParams({
      client_id: this.config.getOrThrow('QBO_CLIENT_ID'),
      response_type: 'code',
      scope: SCOPE,
      redirect_uri: this.config.getOrThrow('QBO_REDIRECT_URI'),
      state,
    });
    return `${AUTH_URL}?${q}`;
  }

  private async call(
    url: string,
    init: RequestInit,
  ): Promise<{ status: number; json: unknown }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await fetch(url, { ...init, signal: controller.signal });
      const json: unknown = await response.json().catch(() => ({}));
      return { status: response.status, json };
    } catch (e) {
      throw new ServiceUnavailableException(
        e instanceof Error && e.name === 'AbortError'
          ? 'QuickBooks took too long to answer'
          : 'Could not reach QuickBooks',
      );
    } finally {
      clearTimeout(timer);
    }
  }

  private basic() {
    return `Basic ${Buffer.from(`${this.config.getOrThrow('QBO_CLIENT_ID')}:${this.config.getOrThrow('QBO_CLIENT_SECRET')}`).toString('base64')}`;
  }

  private async token(form: Record<string, string>): Promise<Tokens> {
    const { status, json } = await this.call(
      this.stub ? `${this.stub}/token` : TOKEN_URL,
      {
        method: 'POST',
        headers: {
          Authorization: this.basic(),
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams(form).toString(),
      },
    );
    const t = json as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      x_refresh_token_expires_in?: number;
      error?: string;
    };
    if (status !== 200 || !t.access_token || !t.refresh_token)
      throw new BadRequestException(
        t.error === 'invalid_grant'
          ? 'QuickBooks no longer accepts this connection. Connect to QuickBooks again.'
          : 'QuickBooks did not accept the connection. Try again.',
      );
    const now = Date.now();
    return {
      accessToken: t.access_token,
      refreshToken: t.refresh_token,
      accessExpiresAt: new Date(now + (t.expires_in ?? 3600) * 1000),
      refreshExpiresAt: new Date(
        now + (t.x_refresh_token_expires_in ?? 8_640_000) * 1000,
      ),
    };
  }

  exchangeCode(code: string) {
    return this.token({
      grant_type: 'authorization_code',
      code,
      redirect_uri: this.config.getOrThrow('QBO_REDIRECT_URI'),
    });
  }

  refresh(refreshToken: string) {
    return this.token({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    });
  }

  async revoke(token: string) {
    await this.call(this.stub ? `${this.stub}/revoke` : REVOKE_URL, {
      method: 'POST',
      headers: {
        Authorization: this.basic(),
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ token }),
    }).catch(() => undefined);
  }

  private async api(
    realmId: string,
    accessToken: string,
    path: string,
    init: RequestInit = {},
  ) {
    const sep = path.includes('?') ? '&' : '?';
    const { status, json } = await this.call(
      `${this.apiBase}/v3/company/${realmId}/${path}${sep}minorversion=${MINOR_VERSION}`,
      {
        ...init,
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...(init.headers ?? {}),
        },
      },
    );
    if (status >= 400)
      throw new QboFault(
        faultMessage(json) ?? `QuickBooks answered ${status}`,
        status,
        json,
      );
    return json as Record<string, unknown>;
  }

  async query<T>(
    realmId: string,
    accessToken: string,
    sql: string,
    entity: string,
  ): Promise<T[]> {
    const json = await this.api(
      realmId,
      accessToken,
      `query?query=${encodeURIComponent(sql)}`,
    );
    return (
      ((json.QueryResponse as Record<string, unknown> | undefined)?.[entity] as
        T[] | undefined) ?? []
    );
  }

  async company(realmId: string, accessToken: string) {
    const json = await this.api(realmId, accessToken, `companyinfo/${realmId}`);
    const prefs = await this.query<{
      CurrencyPrefs?: { HomeCurrency?: { value?: string } };
    }>(realmId, accessToken, 'select * from Preferences', 'Preferences');
    return {
      name:
        (json.CompanyInfo as { CompanyName?: string } | undefined)
          ?.CompanyName ?? null,
      homeCurrency: prefs[0]?.CurrencyPrefs?.HomeCurrency?.value ?? null,
    };
  }

  async accounts(realmId: string, accessToken: string): Promise<QboAccount[]> {
    const rows = await this.query<{
      Id: string;
      FullyQualifiedName?: string;
      Name: string;
      AccountType: string;
      AccountSubType?: string;
    }>(
      realmId,
      accessToken,
      'select * from Account where Active = true maxresults 1000',
      'Account',
    );
    return rows
      .map((a) => ({
        id: a.Id,
        name: a.FullyQualifiedName ?? a.Name,
        type: a.AccountType,
        subType: a.AccountSubType ?? null,
      }))
      .sort(
        (a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name),
      );
  }

  /** The QuickBooks customer or vendor with this name, made if it is not there yet. */
  async party(
    realmId: string,
    accessToken: string,
    kind: 'Customer' | 'Vendor',
    name: string,
  ): Promise<string> {
    const found = await this.query<{ Id: string }>(
      realmId,
      accessToken,
      `select Id from ${kind} where DisplayName = '${name.replace(/'/g, "\\'")}'`,
      kind,
    );
    if (found[0]) return found[0].Id;
    const json = await this.api(realmId, accessToken, kind.toLowerCase(), {
      method: 'POST',
      body: JSON.stringify({ DisplayName: name }),
    });
    return (json[kind] as { Id: string }).Id;
  }

  async saveJournal(
    realmId: string,
    accessToken: string,
    body: Record<string, unknown>,
    requestId: string,
  ) {
    const json = await this.api(
      realmId,
      accessToken,
      `journalentry?requestid=${createHash('sha256').update(requestId).digest('hex').slice(0, 40)}`,
      { method: 'POST', body: JSON.stringify(body) },
    );
    const je = json.JournalEntry as { Id: string; SyncToken: string };
    return { id: je.Id, syncToken: je.SyncToken };
  }

  async readJournal(
    realmId: string,
    accessToken: string,
    id: string,
  ): Promise<{ id: string; syncToken: string } | null> {
    try {
      const json = await this.api(realmId, accessToken, `journalentry/${id}`);
      const je = json.JournalEntry as { Id: string; SyncToken: string };
      return { id: je.Id, syncToken: je.SyncToken };
    } catch (e) {
      if (
        e instanceof QboFault &&
        (e.status === 400 || e.status === 404) &&
        /not found|object not found|deleted/i.test(e.message)
      )
        return null;
      throw e;
    }
  }

  async deleteJournal(
    realmId: string,
    accessToken: string,
    id: string,
    syncToken: string,
  ) {
    await this.api(realmId, accessToken, 'journalentry?operation=delete', {
      method: 'POST',
      body: JSON.stringify({ Id: id, SyncToken: syncToken }),
    });
  }
}
