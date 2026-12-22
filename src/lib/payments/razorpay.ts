import crypto from 'node:crypto';

export interface RazorpayEnvConfig {
  keyId: string;
  keySecret: string;
  webhookSecret: string;
  configured: boolean;
}

export function getRazorpayEnv(): RazorpayEnvConfig {
  const keyId = (process.env['RAZORPAY_KEY_ID'] || '').trim();
  const keySecret = (process.env['RAZORPAY_KEY_SECRET'] || '').trim();
  const webhookSecret = (process.env['RAZORPAY_WEBHOOK_SECRET'] || '').trim();

  const validKeyId = keyId.length >= 6 && !/^MY_/.test(keyId) ? keyId : '';
  const validSecret = keySecret.length >= 6 && !/^MY_/.test(keySecret) ? keySecret : '';
  const validWebhook = webhookSecret.length >= 6 && !/^MY_/.test(webhookSecret) ? webhookSecret : '';

  return {
    keyId: validKeyId,
    keySecret: validSecret,
    webhookSecret: validWebhook,
    configured: Boolean(validKeyId && validSecret),
  };
}

export interface CreateRazorpayOrderParams {
  amountInr: number;
  receipt: string;
  notes?: Record<string, string>;
}

export interface RazorpayOrderResponse {
  id: string;
  amount: number;
  currency: string;
  receipt: string;
  status: string;
}

/**
 * Creates a server-authoritative Razorpay Order via REST API (Basic Auth).
 * Amount is converted strictly from server-computed INR to paise (× 100).
 */
export async function createRazorpayGatewayOrder(
  params: CreateRazorpayOrderParams,
): Promise<RazorpayOrderResponse> {
  const env = getRazorpayEnv();
  if (!env.configured) {
    throw new Error(
      'Razorpay API credentials are not configured on the server yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to enable live online payments, or choose Bank Transfer / Cash on Delivery.',
    );
  }

  const amountPaise = Math.round(params.amountInr * 100);
  const authToken = Buffer.from(`${env.keyId}:${env.keySecret}`).toString('base64');

  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${authToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: 'INR',
      receipt: params.receipt.slice(0, 40),
      payment_capture: 1,
      notes: params.notes || {},
    }),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => '');
    console.error('Razorpay create order failed:', response.status, errorText);
    throw new Error('Unable to initialize Razorpay payment session. Please try again.');
  }

  return (await response.json()) as RazorpayOrderResponse;
}

/**
 * Cryptographically verifies Razorpay checkout signature using HMAC-SHA256
 * with constant-time buffer comparison to prevent timing attacks.
 */
export function verifyRazorpayPaymentSignature(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}): boolean {
  const env = getRazorpayEnv();
  if (!env.keySecret) return false;

  const payload = `${params.razorpayOrderId}|${params.razorpayPaymentId}`;
  const expectedHex = crypto
    .createHmac('sha256', env.keySecret)
    .update(payload)
    .digest('hex');

  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const providedBuf = Buffer.from(params.razorpaySignature.trim(), 'hex');
  if (expectedBuf.length === 0 || expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

/**
 * Cryptographically verifies incoming Razorpay webhook signature.
 */
export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signatureHeader: string,
): boolean {
  const env = getRazorpayEnv();
  if (!env.webhookSecret || !signatureHeader) return false;

  const expectedHex = crypto
    .createHmac('sha256', env.webhookSecret)
    .update(rawBody)
    .digest('hex');

  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const providedBuf = Buffer.from(signatureHeader.trim(), 'hex');
  if (expectedBuf.length === 0 || expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export function isValidTransferReference(raw: string): boolean {
  const cleaned = raw.trim();
  return /^[A-Za-z0-9][A-Za-z0-9\-_/]{5,39}$/.test(cleaned);
}

export function sanitizeTransferReference(raw: string): string {
  return raw.trim().replace(/\s+/g, '').toUpperCase();
}
