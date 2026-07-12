import { randomUUID } from 'crypto';
import { Injectable } from '@nestjs/common';
import { MpesaConfigService } from './mpesa-config.service';

// Provider seam for Safaricom Daraja. Tests and local development use the
// stub; a real DarajaGateway implementation slots in behind the same token
// without touching callers. Tests must NEVER hit real M-Pesa endpoints.

export const MPESA_GATEWAY = 'MPESA_GATEWAY';

export interface StkPushRequest {
  organizationId: string;
  phone: string; // normalized 254XXXXXXXXX
  amountKes: string;
  accountReference: string;
  description?: string;
}

export interface StkPushResponse {
  merchantRequestId: string;
  checkoutRequestId: string;
}

export interface MpesaGateway {
  stkPush(request: StkPushRequest): Promise<StkPushResponse>;
}

// In-process stub (MPESA_ENV=sandbox-stub): accepts every push and returns
// fake Daraja ids. Drive the callback endpoint manually to simulate outcomes.
export class StubMpesaGateway implements MpesaGateway {
  async stkPush(_request: StkPushRequest): Promise<StkPushResponse> {
    const suffix = randomUUID();
    return {
      merchantRequestId: `stub-mr-${suffix}`,
      checkoutRequestId: `ws_CO_stub_${suffix}`,
    };
  }
}

@Injectable()
export class TenantMpesaGateway implements MpesaGateway {
  constructor(private readonly configs: MpesaConfigService) {}

  async stkPush(request: StkPushRequest): Promise<StkPushResponse> {
    const config = await this.configs.credentials(request.organizationId);
    if (config.environment === 'sandbox-stub') return new StubMpesaGateway().stkPush(request);
    const base = config.environment === 'production' ? 'https://api.safaricom.co.ke' : 'https://sandbox.safaricom.co.ke';
    const auth = Buffer.from(`${config.consumerKey}:${config.consumerSecret}`).toString('base64');
    const tokenResponse = await fetch(`${base}/oauth/v1/generate?grant_type=client_credentials`, {
      headers: { Authorization: `Basic ${auth}` },
    });
    if (!tokenResponse.ok) throw new Error(`Daraja authentication failed (${tokenResponse.status})`);
    const token = (await tokenResponse.json() as any).access_token;
    const timestamp = this.timestamp();
    const password = Buffer.from(`${config.shortcode}${config.passkey}${timestamp}`).toString('base64');
    const response = await fetch(`${base}/mpesa/stkpush/v1/processrequest`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        BusinessShortCode: config.shortcode,
        Password: password,
        Timestamp: timestamp,
        TransactionType: 'CustomerPayBillOnline',
        Amount: Math.round(Number(request.amountKes)),
        PartyA: request.phone,
        PartyB: config.shortcode,
        PhoneNumber: request.phone,
        CallBackURL: config.callbackUrl,
        AccountReference: request.accountReference.slice(0, 12),
        TransactionDesc: request.description || 'Driving school payment',
      }),
    });
    const body = await response.json() as any;
    if (!response.ok || !body.CheckoutRequestID) throw new Error(body.errorMessage || body.ResponseDescription || 'Daraja STK push failed');
    return { merchantRequestId: body.MerchantRequestID, checkoutRequestId: body.CheckoutRequestID };
  }

  private timestamp() {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Nairobi', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).formatToParts(new Date());
    const get = (type: string) => parts.find((part) => part.type === type)?.value || '';
    return `${get('year')}${get('month')}${get('day')}${get('hour')}${get('minute')}${get('second')}`;
  }
}
