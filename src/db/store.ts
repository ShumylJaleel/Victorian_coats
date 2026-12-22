import crypto from 'node:crypto';
import { desc, eq, ilike, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { orderItems, orders, payments, products, users } from './schema.ts';
import { HOUSE_CONTACT, PRODUCT_CONFIG } from '../config/product.ts';
import {
  createRazorpayGatewayOrder,
  getRazorpayEnv,
  sanitizeTransferReference,
} from '../lib/payments/razorpay.ts';
import type {
  AdminStatsDTO,
  BankTransferInfo,
  GarmentSize,
  OrderStatus,
  OrderSummaryDTO,
  PaymentMethod,
  PaymentStatus,
} from '../types/store.ts';

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function safeCompareHash(expectedHash: string, providedToken: string): boolean {
  const actual = hashToken(providedToken);
  const a = Buffer.from(expectedHash, 'hex');
  const b = Buffer.from(actual, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function generateOrderNumber(): string {
  const year = new Date().getUTCFullYear();
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `MV-${year}-${suffix}`;
}

export function isRazorpayMethod(method: PaymentMethod): boolean {
  return (
    method === 'RAZORPAY_CARD' ||
    method === 'RAZORPAY_NETBANKING' ||
    method === 'RAZORPAY_WALLET_EMI'
  );
}

function cleanEnvString(raw: string | undefined, fallback: string): string {
  const val = (raw || '').trim();
  if (!val || val === '1' || /^MY_[A-Z0-9_]+$/.test(val) || val.length < 2) {
    return fallback;
  }
  return val;
}

export function getStorePublicEnv() {
  const razorpayEnv = getRazorpayEnv();

  const storeName = cleanEnvString(
    process.env['NEXT_PUBLIC_STORE_NAME'] || process.env['VITE_STORE_NAME'],
    HOUSE_CONTACT.storeName,
  );
  const supportEmail = cleanEnvString(
    process.env['NEXT_PUBLIC_SUPPORT_EMAIL'] || process.env['VITE_SUPPORT_EMAIL'],
    HOUSE_CONTACT.supportEmail,
  );
  const supportPhone = cleanEnvString(
    process.env['NEXT_PUBLIC_SUPPORT_PHONE'] || process.env['VITE_SUPPORT_PHONE'],
    HOUSE_CONTACT.supportPhone,
  );
  const atelierAddress = cleanEnvString(
    process.env['NEXT_PUBLIC_ATELIER_ADDRESS'],
    HOUSE_CONTACT.atelierAddress,
  );
  const heroVideoUrl = cleanEnvString(
    process.env['NEXT_PUBLIC_HERO_VIDEO_URL'] || process.env['VITE_HERO_VIDEO_URL'],
    PRODUCT_CONFIG.heroVideoUrl,
  );
  const siteUrl = cleanEnvString(
    process.env['NEXT_PUBLIC_SITE_URL'] || process.env['APP_URL'],
    '',
  );
  const instagramUrl = cleanEnvString(
    process.env['NEXT_PUBLIC_INSTAGRAM_URL'] || process.env['VITE_INSTAGRAM_URL'],
    HOUSE_CONTACT.instagramUrl,
  );

  const bankTransfer: BankTransferInfo = {
    accountName: cleanEnvString(
      process.env['BANK_ACCOUNT_NAME'],
      '[Your Account Holder / Business Name]',
    ),
    bankName: cleanEnvString(process.env['BANK_NAME'], '[Your Bank Name]'),
    accountNumber: cleanEnvString(
      process.env['BANK_ACCOUNT_NUMBER'],
      '[Your Bank Account Number]',
    ),
    ifscCode: cleanEnvString(process.env['BANK_IFSC_CODE'], '[Your IFSC Code]'),
    branch: cleanEnvString(process.env['BANK_BRANCH'], '[Your Branch & City]'),
  };

  return {
    storeName,
    supportEmail,
    supportPhone,
    atelierAddress,
    heroVideoUrl,
    siteUrl,
    instagramUrl,
    razorpayConfigured: razorpayEnv.configured,
    razorpayKeyId: razorpayEnv.configured ? razorpayEnv.keyId : '',
    bankTransfer,
  };
}

export async function ensurePrimaryProduct() {
  try {
    const existing = await db
      .select()
      .from(products)
      .where(eq(products.slug, PRODUCT_CONFIG.slug))
      .limit(1);

    if (existing.length > 0) {
      return existing[0];
    }

    const inserted = await db
      .insert(products)
      .values({
        slug: PRODUCT_CONFIG.slug,
        name: PRODUCT_CONFIG.name,
        price: PRODUCT_CONFIG.price,
        currency: PRODUCT_CONFIG.currency,
        description: PRODUCT_CONFIG.fullDescription,
        active: true,
      })
      .onConflictDoNothing({ target: products.slug })
      .returning();

    if (inserted.length > 0) {
      return inserted[0];
    }

    const retry = await db
      .select()
      .from(products)
      .where(eq(products.slug, PRODUCT_CONFIG.slug))
      .limit(1);
    return retry[0];
  } catch (error) {
    console.error('Database product lookup failed:', error);
    throw new Error('Unable to load product catalog right now.', { cause: error });
  }
}

export interface CreateOrderInput {
  customerName: string;
  email: string;
  phone: string;
  shippingAddress: string;
  city: string;
  state: string;
  pincode: string;
  size: GarmentSize;
  quantity: number;
  paymentMethod: PaymentMethod;
}

export async function createOrderRecord(input: CreateOrderInput): Promise<{
  order: OrderSummaryDTO;
  accessToken: string;
  razorpayOrderId?: string;
  gatewayPendingSetup?: boolean;
}> {
  try {
    const product = await ensurePrimaryProduct();
    if (!product || !product.active) {
      throw new Error('This garment is currently unavailable for order.');
    }

    const sizeConfig = PRODUCT_CONFIG.sizes.find((s) => s.size === input.size);
    if (!sizeConfig || !sizeConfig.available) {
      throw new Error('The selected size is currently unavailable.');
    }

    // Server-authoritative price calculation — never trust client totals.
    const unitPrice = product.price;
    const totalAmount = unitPrice * input.quantity;
    const amountPaise = Math.round(totalAmount * 100);
    const orderNumber = generateOrderNumber();
    const accessToken = crypto.randomBytes(24).toString('hex');
    const accessTokenHash = hashToken(accessToken);

    const isOnline = isRazorpayMethod(input.paymentMethod);
    const gatewayProvider =
      input.paymentMethod === 'COD'
        ? 'COD'
        : input.paymentMethod === 'BANK_TRANSFER'
        ? 'BANK_TRANSFER'
        : 'RAZORPAY';

    const initialPaymentStatus: PaymentStatus =
      input.paymentMethod === 'COD' ? 'COD_PENDING' : 'PENDING_PAYMENT';
    const initialOrderStatus: OrderStatus =
      input.paymentMethod === 'COD' ? 'AWAITING_APPROVAL' : 'PENDING_PAYMENT';

    let razorpayOrderId: string | undefined;
    let gatewayPendingSetup = false;

    if (isOnline) {
      const rzEnv = getRazorpayEnv();
      if (rzEnv.configured) {
        const rzOrder = await createRazorpayGatewayOrder({
          amountInr: totalAmount,
          receipt: orderNumber,
          notes: {
            orderNumber,
            size: input.size,
            quantity: String(input.quantity),
            method: input.paymentMethod,
          },
        });
        razorpayOrderId = rzOrder.id;
      } else {
        gatewayPendingSetup = true;
      }
    }

    const created = await db.transaction(async (tx) => {
      const [orderRow] = await tx
        .insert(orders)
        .values({
          orderNumber,
          accessTokenHash,
          customerName: input.customerName.trim(),
          email: input.email.trim().toLowerCase(),
          phone: input.phone.trim(),
          shippingAddress: input.shippingAddress.trim(),
          city: input.city.trim(),
          state: input.state.trim(),
          pincode: input.pincode.trim(),
          totalAmount,
          paymentMethod: input.paymentMethod,
          paymentStatus: initialPaymentStatus,
          orderStatus: initialOrderStatus,
        })
        .returning();

      const [itemRow] = await tx
        .insert(orderItems)
        .values({
          orderId: orderRow.id,
          productId: product.id,
          size: input.size,
          quantity: input.quantity,
          unitPrice,
        })
        .returning();

      const [paymentRow] = await tx
        .insert(payments)
        .values({
          orderId: orderRow.id,
          paymentMethod: input.paymentMethod,
          gatewayProvider,
          gatewayOrderId: razorpayOrderId ?? null,
          amountPaise,
          upiUri: '',
          paymentStatus: initialPaymentStatus,
        })
        .returning();

      return { orderRow, itemRow, paymentRow, productName: product.name };
    });

    return {
      accessToken,
      razorpayOrderId,
      gatewayPendingSetup,
      order: {
        id: created.orderRow.id,
        orderNumber: created.orderRow.orderNumber,
        customerName: created.orderRow.customerName,
        email: created.orderRow.email,
        phone: created.orderRow.phone,
        shippingAddress: created.orderRow.shippingAddress,
        city: created.orderRow.city,
        state: created.orderRow.state,
        pincode: created.orderRow.pincode,
        totalAmount: created.orderRow.totalAmount,
        paymentMethod: created.orderRow.paymentMethod as PaymentMethod,
        paymentStatus: created.orderRow.paymentStatus as PaymentStatus,
        orderStatus: created.orderRow.orderStatus as OrderStatus,
        approvedBy: created.orderRow.approvedBy,
        approvedAt: created.orderRow.approvedAt?.toISOString() ?? null,
        adminNote: created.orderRow.adminNote,
        courierName: created.orderRow.courierName,
        trackingNumber: created.orderRow.trackingNumber,
        createdAt: created.orderRow.createdAt.toISOString(),
        updatedAt: created.orderRow.updatedAt.toISOString(),
        items: [
          {
            id: created.itemRow.id,
            size: created.itemRow.size as GarmentSize,
            quantity: created.itemRow.quantity,
            unitPrice: created.itemRow.unitPrice,
            productName: created.productName,
          },
        ],
        payment: {
          id: created.paymentRow.id,
          paymentMethod: created.paymentRow.paymentMethod as PaymentMethod,
          gatewayProvider: created.paymentRow.gatewayProvider,
          gatewayOrderId: created.paymentRow.gatewayOrderId,
          gatewayPaymentId: created.paymentRow.gatewayPaymentId,
          transferReference: created.paymentRow.transferReference,
          paymentStatus: created.paymentRow.paymentStatus as PaymentStatus,
          submittedAt: created.paymentRow.submittedAt?.toISOString() ?? null,
          verifiedAt: created.paymentRow.verifiedAt?.toISOString() ?? null,
          verifiedBy: created.paymentRow.verifiedBy,
        },
      },
    };
  } catch (error) {
    console.error('Failed to create order record:', error);
    if (error instanceof Error && error.message.includes('currently unavailable')) {
      throw error;
    }
    throw new Error('Could not create order. Please try again shortly.', { cause: error });
  }
}

async function hydrateOrderSummary(orderRow: typeof orders.$inferSelect): Promise<OrderSummaryDTO> {
  const items = await db
    .select({
      id: orderItems.id,
      size: orderItems.size,
      quantity: orderItems.quantity,
      unitPrice: orderItems.unitPrice,
      productName: products.name,
    })
    .from(orderItems)
    .innerJoin(products, eq(orderItems.productId, products.id))
    .where(eq(orderItems.orderId, orderRow.id));

  const [paymentRow] = await db
    .select()
    .from(payments)
    .where(eq(payments.orderId, orderRow.id))
    .orderBy(desc(payments.createdAt))
    .limit(1);

  return {
    id: orderRow.id,
    orderNumber: orderRow.orderNumber,
    customerName: orderRow.customerName,
    email: orderRow.email,
    phone: orderRow.phone,
    shippingAddress: orderRow.shippingAddress,
    city: orderRow.city,
    state: orderRow.state,
    pincode: orderRow.pincode,
    totalAmount: orderRow.totalAmount,
    paymentMethod: orderRow.paymentMethod as PaymentMethod,
    paymentStatus: orderRow.paymentStatus as PaymentStatus,
    orderStatus: orderRow.orderStatus as OrderStatus,
    approvedBy: orderRow.approvedBy,
    approvedAt: orderRow.approvedAt?.toISOString() ?? null,
    adminNote: orderRow.adminNote,
    courierName: orderRow.courierName,
    trackingNumber: orderRow.trackingNumber,
    createdAt: orderRow.createdAt.toISOString(),
    updatedAt: orderRow.updatedAt.toISOString(),
    items: items.map((item) => ({
      id: item.id,
      size: item.size as GarmentSize,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      productName: item.productName,
    })),
    payment: paymentRow
      ? {
          id: paymentRow.id,
          paymentMethod: paymentRow.paymentMethod as PaymentMethod,
          gatewayProvider: paymentRow.gatewayProvider,
          gatewayOrderId: paymentRow.gatewayOrderId,
          gatewayPaymentId: paymentRow.gatewayPaymentId,
          transferReference: paymentRow.transferReference || paymentRow.utrReference,
          paymentStatus: paymentRow.paymentStatus as PaymentStatus,
          submittedAt: paymentRow.submittedAt?.toISOString() ?? null,
          verifiedAt: paymentRow.verifiedAt?.toISOString() ?? null,
          verifiedBy: paymentRow.verifiedBy,
        }
      : null,
  };
}

export async function getOrderByToken(
  orderNumber: string,
  accessToken: string,
): Promise<OrderSummaryDTO | null> {
  try {
    const [orderRow] = await db
      .select()
      .from(orders)
      .where(eq(orders.orderNumber, orderNumber.trim().toUpperCase()))
      .limit(1);

    if (!orderRow) return null;
    if (!safeCompareHash(orderRow.accessTokenHash, accessToken)) return null;

    return await hydrateOrderSummary(orderRow);
  } catch (error) {
    console.error('Database order lookup by token failed:', error);
    throw new Error('Unable to retrieve order details.', { cause: error });
  }
}

export async function getOrderByNumberAndEmail(
  orderNumber: string,
  email: string,
): Promise<OrderSummaryDTO | null> {
  try {
    const [orderRow] = await db
      .select()
      .from(orders)
      .where(eq(orders.orderNumber, orderNumber.trim().toUpperCase()))
      .limit(1);

    if (!orderRow) return null;
    if (orderRow.email.toLowerCase() !== email.trim().toLowerCase()) return null;

    return await hydrateOrderSummary(orderRow);
  } catch (error) {
    console.error('Database order lookup failed:', error);
    throw new Error('Unable to retrieve order details.', { cause: error });
  }
}

async function authorizeCustomerOrder(
  orderNumber: string,
  accessToken?: string,
  email?: string,
): Promise<{ ok: true; row: typeof orders.$inferSelect } | { ok: false; status: number; error: string }> {
  const [orderRow] = await db
    .select()
    .from(orders)
    .where(eq(orders.orderNumber, orderNumber.trim().toUpperCase()))
    .limit(1);

  if (!orderRow) {
    return { ok: false, status: 404, error: 'Order not found.' };
  }

  const tokenMatches =
    Boolean(accessToken) && safeCompareHash(orderRow.accessTokenHash, accessToken!);
  const emailMatches =
    Boolean(email) && orderRow.email.toLowerCase() === email!.trim().toLowerCase();

  if (!tokenMatches && !emailMatches) {
    return {
      ok: false,
      status: 403,
      error: 'Order verification failed. Use your order access link or matching email.',
    };
  }

  return { ok: true, row: orderRow };
}

export async function ensureRazorpayOrderForCustomer(params: {
  orderNumber: string;
  accessToken?: string;
  email?: string;
}): Promise<
  | { ok: true; razorpayOrderId: string; amountPaise: number; keyId: string; order: OrderSummaryDTO }
  | { ok: false; status: number; error: string }
> {
  const authResult = await authorizeCustomerOrder(params.orderNumber, params.accessToken, params.email);
  if (!authResult.ok) return authResult;

  const orderRow = authResult.row;
  if (orderRow.paymentStatus === 'PAID') {
    return { ok: false, status: 409, error: 'This order is already paid.' };
  }
  if (orderRow.orderStatus === 'CANCELLED' || orderRow.orderStatus === 'REJECTED') {
    return { ok: false, status: 409, error: 'This order cannot accept payments.' };
  }

  const rzEnv = getRazorpayEnv();
  if (!rzEnv.configured) {
    return {
      ok: false,
      status: 503,
      error:
        'Razorpay credentials (RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET) are not configured on the server yet.',
    };
  }

  const [paymentRow] = await db
    .select()
    .from(payments)
    .where(eq(payments.orderId, orderRow.id))
    .orderBy(desc(payments.createdAt))
    .limit(1);

  if (paymentRow?.gatewayOrderId) {
    return {
      ok: true,
      razorpayOrderId: paymentRow.gatewayOrderId,
      amountPaise: orderRow.totalAmount * 100,
      keyId: rzEnv.keyId,
      order: await hydrateOrderSummary(orderRow),
    };
  }

  const rzOrder = await createRazorpayGatewayOrder({
    amountInr: orderRow.totalAmount,
    receipt: orderRow.orderNumber,
    notes: { orderNumber: orderRow.orderNumber },
  });

  await db
    .update(payments)
    .set({
      gatewayProvider: 'RAZORPAY',
      gatewayOrderId: rzOrder.id,
      amountPaise: orderRow.totalAmount * 100,
    })
    .where(eq(payments.orderId, orderRow.id));

  return {
    ok: true,
    razorpayOrderId: rzOrder.id,
    amountPaise: orderRow.totalAmount * 100,
    keyId: rzEnv.keyId,
    order: await hydrateOrderSummary(orderRow),
  };
}

export async function finalizeVerifiedRazorpayPayment(params: {
  orderNumber: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  accessToken?: string;
  email?: string;
  verifiedBy?: string;
}): Promise<{ ok: true; order: OrderSummaryDTO } | { ok: false; status: number; error: string }> {
  try {
    const authResult = await authorizeCustomerOrder(
      params.orderNumber,
      params.accessToken,
      params.email,
    );
    if (!authResult.ok) return authResult;

    const orderRow = authResult.row;
    const [paymentRow] = await db
      .select()
      .from(payments)
      .where(eq(payments.orderId, orderRow.id))
      .orderBy(desc(payments.createdAt))
      .limit(1);

    if (!paymentRow || paymentRow.gatewayOrderId !== params.razorpayOrderId) {
      return {
        ok: false,
        status: 400,
        error: 'Razorpay order ID does not match this order record.',
      };
    }

    const now = new Date();
    const updatedOrder = await db.transaction(async (tx) => {
      await tx
        .update(payments)
        .set({
          gatewayPaymentId: params.razorpayPaymentId,
          gatewaySignature: params.razorpaySignature,
          paymentStatus: 'PAID',
          verifiedBy: params.verifiedBy || 'razorpay_signature',
          verifiedAt: now,
          submittedAt: now,
        })
        .where(eq(payments.id, paymentRow.id));

      const nextOrderStatus: OrderStatus =
        orderRow.orderStatus === 'APPROVED' ||
        orderRow.orderStatus === 'PROCESSING' ||
        orderRow.orderStatus === 'SHIPPED' ||
        orderRow.orderStatus === 'DELIVERED'
          ? (orderRow.orderStatus as OrderStatus)
          : 'AWAITING_APPROVAL';

      const [next] = await tx
        .update(orders)
        .set({
          paymentStatus: 'PAID',
          orderStatus: nextOrderStatus,
          updatedAt: now,
        })
        .where(eq(orders.id, orderRow.id))
        .returning();

      return next;
    });

    return { ok: true, order: await hydrateOrderSummary(updatedOrder) };
  } catch (error) {
    console.error('Failed to finalize Razorpay payment:', error);
    throw new Error('Could not record verified payment.', { cause: error });
  }
}

export async function markRazorpayWebhookPaid(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
}): Promise<boolean> {
  try {
    const [paymentRow] = await db
      .select()
      .from(payments)
      .where(eq(payments.gatewayOrderId, params.razorpayOrderId))
      .limit(1);

    if (!paymentRow) return false;
    if (paymentRow.paymentStatus === 'PAID') return true;

    const now = new Date();
    await db.transaction(async (tx) => {
      await tx
        .update(payments)
        .set({
          gatewayPaymentId: params.razorpayPaymentId,
          paymentStatus: 'PAID',
          verifiedBy: 'razorpay_webhook',
          verifiedAt: now,
        })
        .where(eq(payments.id, paymentRow.id));

      const [orderRow] = await tx
        .select()
        .from(orders)
        .where(eq(orders.id, paymentRow.orderId))
        .limit(1);

      if (orderRow) {
        const nextStatus: OrderStatus =
          orderRow.orderStatus === 'PENDING_PAYMENT'
            ? 'AWAITING_APPROVAL'
            : (orderRow.orderStatus as OrderStatus);

        await tx
          .update(orders)
          .set({
            paymentStatus: 'PAID',
            orderStatus: nextStatus,
            updatedAt: now,
          })
          .where(eq(orders.id, orderRow.id));
      }
    });

    return true;
  } catch (error) {
    console.error('Webhook order update failed:', error);
    return false;
  }
}

export async function submitBankTransferReference(params: {
  orderNumber: string;
  transferReference: string;
  accessToken?: string;
  email?: string;
}): Promise<{ ok: true; order: OrderSummaryDTO } | { ok: false; status: number; error: string }> {
  try {
    const authResult = await authorizeCustomerOrder(
      params.orderNumber,
      params.accessToken,
      params.email,
    );
    if (!authResult.ok) return authResult;

    const orderRow = authResult.row;
    if (orderRow.paymentStatus === 'PAID') {
      return { ok: false, status: 409, error: 'Payment for this order is already confirmed.' };
    }
    if (orderRow.orderStatus === 'CANCELLED' || orderRow.orderStatus === 'REJECTED') {
      return { ok: false, status: 409, error: 'This order cannot accept transfer references.' };
    }

    const cleanedRef = sanitizeTransferReference(params.transferReference);
    const now = new Date();

    const updatedOrder = await db.transaction(async (tx) => {
      await tx
        .update(payments)
        .set({
          paymentMethod: 'BANK_TRANSFER',
          gatewayProvider: 'BANK_TRANSFER',
          transferReference: cleanedRef,
          paymentStatus: 'TRANSFER_SUBMITTED',
          submittedAt: now,
        })
        .where(eq(payments.orderId, orderRow.id));

      const [next] = await tx
        .update(orders)
        .set({
          paymentMethod: 'BANK_TRANSFER',
          paymentStatus: 'TRANSFER_SUBMITTED',
          orderStatus: 'AWAITING_APPROVAL',
          updatedAt: now,
        })
        .where(eq(orders.id, orderRow.id))
        .returning();

      return next;
    });

    return { ok: true, order: await hydrateOrderSummary(updatedOrder) };
  } catch (error) {
    console.error('Failed to submit transfer reference:', error);
    throw new Error('Could not record your bank transfer reference.', { cause: error });
  }
}

export async function switchOrderToOfflineMethod(params: {
  orderNumber: string;
  method: 'COD' | 'BANK_TRANSFER';
  accessToken?: string;
  email?: string;
}): Promise<{ ok: true; order: OrderSummaryDTO } | { ok: false; status: number; error: string }> {
  const authResult = await authorizeCustomerOrder(
    params.orderNumber,
    params.accessToken,
    params.email,
  );
  if (!authResult.ok) return authResult;

  const orderRow = authResult.row;
  if (orderRow.paymentStatus === 'PAID') {
    return { ok: false, status: 409, error: 'Paid orders cannot change payment method.' };
  }

  const nextPaymentStatus: PaymentStatus =
    params.method === 'COD' ? 'COD_PENDING' : 'PENDING_PAYMENT';
  const nextOrderStatus: OrderStatus =
    params.method === 'COD' ? 'AWAITING_APPROVAL' : 'PENDING_PAYMENT';
  const now = new Date();

  const updated = await db.transaction(async (tx) => {
    await tx
      .update(payments)
      .set({
        paymentMethod: params.method,
        gatewayProvider: params.method,
        paymentStatus: nextPaymentStatus,
      })
      .where(eq(payments.orderId, orderRow.id));

    const [next] = await tx
      .update(orders)
      .set({
        paymentMethod: params.method,
        paymentStatus: nextPaymentStatus,
        orderStatus: nextOrderStatus,
        updatedAt: now,
      })
      .where(eq(orders.id, orderRow.id))
      .returning();

    return next;
  });

  return { ok: true, order: await hydrateOrderSummary(updated) };
}

export async function getOrCreateAuthUser(uid: string, email: string) {
  try {
    const normalizedEmail = email.trim().toLowerCase();
    const [row] = await db
      .insert(users)
      .values({ uid, email: normalizedEmail, isAdmin: false })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email: normalizedEmail },
      })
      .returning();
    return row;
  } catch (error) {
    console.error('Database user sync failed:', error);
    throw new Error('Unable to verify account status.', { cause: error });
  }
}

function getEnvAdminEmails(): string[] {
  const raw = process.env['ADMIN_EMAILS'] || '';
  return raw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export async function getAdminAccessState(uid: string, email: string): Promise<{
  isAdmin: boolean;
  canClaimFirstAdmin: boolean;
  envRestricted: boolean;
}> {
  try {
    const userRow = await getOrCreateAuthUser(uid, email);
    const envAdmins = getEnvAdminEmails();

    if (envAdmins.length > 0) {
      return {
        isAdmin: envAdmins.includes(email.trim().toLowerCase()),
        canClaimFirstAdmin: false,
        envRestricted: true,
      };
    }

    if (userRow.isAdmin) {
      return { isAdmin: true, canClaimFirstAdmin: false, envRestricted: false };
    }

    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(users)
      .where(eq(users.isAdmin, true));

    return {
      isAdmin: false,
      canClaimFirstAdmin: Number(count) === 0,
      envRestricted: false,
    };
  } catch (error) {
    console.error('Database admin access check failed:', error);
    throw new Error('Unable to verify admin authorization.', { cause: error });
  }
}

export async function claimFirstAdminAccount(uid: string, email: string): Promise<boolean> {
  const envAdmins = getEnvAdminEmails();
  if (envAdmins.length > 0) {
    return false;
  }

  try {
    await getOrCreateAuthUser(uid, email);
    return await db.transaction(async (tx) => {
      await tx.execute(sql`LOCK TABLE users IN EXCLUSIVE MODE`);
      const [{ count }] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(users)
        .where(eq(users.isAdmin, true));

      if (Number(count) > 0) {
        return false;
      }

      const [updated] = await tx
        .update(users)
        .set({ isAdmin: true })
        .where(eq(users.uid, uid))
        .returning();

      return Boolean(updated?.isAdmin);
    });
  } catch (error) {
    console.error('Failed to claim initial admin account:', error);
    throw new Error('Unable to complete admin setup.', { cause: error });
  }
}

export async function listOrdersForAdmin(searchQuery: string): Promise<{
  orders: OrderSummaryDTO[];
  stats: AdminStatsDTO;
}> {
  try {
    const trimmed = searchQuery.trim();
    const orderRows = trimmed
      ? await db
          .select()
          .from(orders)
          .where(
            or(
              ilike(orders.orderNumber, `%${trimmed}%`),
              ilike(orders.customerName, `%${trimmed}%`),
              ilike(orders.email, `%${trimmed}%`),
            ),
          )
          .orderBy(desc(orders.createdAt))
      : await db.select().from(orders).orderBy(desc(orders.createdAt));

    const allRows = trimmed
      ? await db
          .select({
            orderStatus: orders.orderStatus,
            paymentStatus: orders.paymentStatus,
            paymentMethod: orders.paymentMethod,
            totalAmount: orders.totalAmount,
          })
          .from(orders)
      : orderRows;

    let awaitingApprovalCount = 0;
    let approvedOrdersCount = 0;
    let codOrdersCount = 0;
    let paidSalesInr = 0;
    let approvedPipelineInr = 0;

    for (const row of allRows) {
      if (row.orderStatus === 'AWAITING_APPROVAL') {
        awaitingApprovalCount += 1;
      }
      if (
        row.orderStatus === 'APPROVED' ||
        row.orderStatus === 'PROCESSING' ||
        row.orderStatus === 'SHIPPED' ||
        row.orderStatus === 'DELIVERED'
      ) {
        approvedOrdersCount += 1;
        approvedPipelineInr += row.totalAmount;
      }
      if (row.paymentMethod === 'COD') {
        codOrdersCount += 1;
      }
      if (row.paymentStatus === 'PAID') {
        paidSalesInr += row.totalAmount;
      }
    }

    const hydrated = await Promise.all(orderRows.map((row) => hydrateOrderSummary(row)));

    return {
      orders: hydrated,
      stats: {
        totalOrders: allRows.length,
        awaitingApprovalCount,
        approvedOrdersCount,
        codOrdersCount,
        paidSalesInr,
        approvedPipelineInr,
      },
    };
  } catch (error) {
    console.error('Database admin order listing failed:', error);
    throw new Error('Unable to load orders.', { cause: error });
  }
}

export async function updateOrderByAdmin(params: {
  orderNumber: string;
  adminEmail: string;
  action: 'APPROVE' | 'REJECT' | 'MARK_PAID' | 'UPDATE_FULFILLMENT';
  orderStatus?: OrderStatus;
  adminNote?: string;
  courierName?: string;
  trackingNumber?: string;
}): Promise<OrderSummaryDTO | null> {
  try {
    const normalized = params.orderNumber.trim().toUpperCase();
    const [existing] = await db
      .select()
      .from(orders)
      .where(eq(orders.orderNumber, normalized))
      .limit(1);

    if (!existing) return null;

    const now = new Date();
    const updatedRow = await db.transaction(async (tx) => {
      if (params.action === 'APPROVE') {
        const [next] = await tx
          .update(orders)
          .set({
            orderStatus: 'APPROVED',
            approvedBy: params.adminEmail,
            approvedAt: now,
            adminNote: params.adminNote?.trim() || existing.adminNote,
            updatedAt: now,
          })
          .where(eq(orders.id, existing.id))
          .returning();
        return next;
      }

      if (params.action === 'REJECT') {
        const [next] = await tx
          .update(orders)
          .set({
            orderStatus: 'REJECTED',
            approvedBy: params.adminEmail,
            approvedAt: now,
            adminNote: params.adminNote?.trim() || 'Declined during order review.',
            updatedAt: now,
          })
          .where(eq(orders.id, existing.id))
          .returning();
        return next;
      }

      if (params.action === 'MARK_PAID') {
        await tx
          .update(payments)
          .set({
            paymentStatus: 'PAID',
            verifiedBy: params.adminEmail,
            verifiedAt: now,
          })
          .where(eq(payments.orderId, existing.id));

        const nextStatus: OrderStatus =
          existing.orderStatus === 'PENDING_PAYMENT'
            ? 'AWAITING_APPROVAL'
            : (existing.orderStatus as OrderStatus);

        const [next] = await tx
          .update(orders)
          .set({
            paymentStatus: 'PAID',
            orderStatus: nextStatus,
            updatedAt: now,
          })
          .where(eq(orders.id, existing.id))
          .returning();
        return next;
      }

      // UPDATE_FULFILLMENT
      const nextStatus = params.orderStatus ?? (existing.orderStatus as OrderStatus);
      const [next] = await tx
        .update(orders)
        .set({
          orderStatus: nextStatus,
          courierName:
            params.courierName !== undefined ? params.courierName.trim() || null : existing.courierName,
          trackingNumber:
            params.trackingNumber !== undefined
              ? params.trackingNumber.trim() || null
              : existing.trackingNumber,
          adminNote:
            params.adminNote !== undefined ? params.adminNote.trim() || null : existing.adminNote,
          updatedAt: now,
        })
        .where(eq(orders.id, existing.id))
        .returning();
      return next;
    });

    return await hydrateOrderSummary(updatedRow);
  } catch (error) {
    console.error('Database admin order update failed:', error);
    throw new Error('Unable to update order status.', { cause: error });
  }
}
