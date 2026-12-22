import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import {
  claimFirstAdminAccount,
  createOrderRecord,
  ensurePrimaryProduct,
  ensureRazorpayOrderForCustomer,
  finalizeVerifiedRazorpayPayment,
  getAdminAccessState,
  getOrderByNumberAndEmail,
  getOrderByToken,
  getStorePublicEnv,
  listOrdersForAdmin,
  markRazorpayWebhookPaid,
  submitBankTransferReference,
  switchOrderToOfflineMethod,
  updateOrderByAdmin,
} from './src/db/store.ts';
import {
  isValidTransferReference,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from './src/lib/payments/razorpay.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Razorpay webhook MUST inspect the raw body before express.json() parses it
app.post(
  '/api/payments/razorpay/webhook',
  express.raw({ type: 'application/json', limit: '256kb' }),
  async (req, res) => {
    const signature = req.headers['x-razorpay-signature'];
    const signatureHeader = typeof signature === 'string' ? signature : '';
    const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';

    if (!verifyRazorpayWebhookSignature(rawBody, signatureHeader)) {
      res.status(401).json({ error: 'Invalid webhook signature.' });
      return;
    }

    try {
      const event = JSON.parse(rawBody) as {
        event?: string;
        payload?: {
          payment?: { entity?: { id?: string; order_id?: string } };
          order?: { entity?: { id?: string } };
        };
      };

      if (event.event === 'payment.captured' || event.event === 'order.paid') {
        const paymentEntity = event.payload?.payment?.entity;
        const orderId = paymentEntity?.order_id || event.payload?.order?.entity?.id || '';
        const paymentId = paymentEntity?.id || '';
        if (orderId && paymentId) {
          await markRazorpayWebhookPaid({
            razorpayOrderId: orderId,
            razorpayPaymentId: paymentId,
          });
        }
      }

      res.json({ received: true });
    } catch (error) {
      console.error('Razorpay webhook error:', error);
      res.status(400).json({ error: 'Malformed webhook payload.' });
    }
  },
);

app.use(express.json({ limit: '64kb' }));

// Sliding-window rate limiter keyed by IP + bucket
const rateBuckets = new Map<string, number[]>();
function createRateLimiter(bucket: string, maxRequests: number, windowMs: number) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const ip = (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64);
    const key = `${bucket}:${ip}`;
    const now = Date.now();
    const recent = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxRequests) {
      res.status(429).json({
        error: 'Too many requests. Please wait a moment before trying again.',
      });
      return;
    }
    recent.push(now);
    rateBuckets.set(key, recent);
    next();
  };
}

const orderCreateLimiter = createRateLimiter('order-create', 10, 10 * 60 * 1000);
const paymentActionLimiter = createRateLimiter('payment-action', 20, 10 * 60 * 1000);
const orderLookupLimiter = createRateLimiter('order-lookup', 25, 10 * 60 * 1000);

const createOrderSchema = z.object({
  customerName: z.string().trim().min(2, 'Full name is required.').max(120),
  email: z.string().trim().email('Please enter a valid email address.').max(160),
  phone: z
    .string()
    .trim()
    .regex(/^[+]?[0-9\s-]{10,16}$/, 'Please enter a valid 10-digit mobile number.'),
  shippingAddress: z.string().trim().min(8, 'Complete shipping address is required.').max(400),
  city: z.string().trim().min(2, 'City is required.').max(80),
  state: z.string().trim().min(2, 'State is required.').max(80),
  pincode: z.string().trim().regex(/^[1-9][0-9]{5}$/, 'Please enter a valid 6-digit Indian PIN code.'),
  size: z.enum(['S', 'M', 'L', 'XL', 'XXL']),
  quantity: z.number().int().min(1).max(5),
  paymentMethod: z.enum([
    'RAZORPAY_CARD',
    'RAZORPAY_NETBANKING',
    'RAZORPAY_WALLET_EMI',
    'BANK_TRANSFER',
    'COD',
  ]),
});

const razorpayCreateSchema = z.object({
  email: z.string().trim().email().optional(),
});

const razorpayVerifySchema = z.object({
  razorpay_order_id: z.string().trim().min(5).max(80),
  razorpay_payment_id: z.string().trim().min(5).max(80),
  razorpay_signature: z.string().trim().min(20).max(200),
  email: z.string().trim().email().optional(),
});

const transferReferenceSchema = z.object({
  transferReference: z
    .string()
    .trim()
    .min(6, 'Please enter a valid NEFT / IMPS / RTGS reference number.')
    .max(45)
    .refine(
      isValidTransferReference,
      'Reference must contain only letters, numbers, hyphens, underscores, or slashes.',
    ),
  email: z.string().trim().email().optional(),
});

const switchMethodSchema = z.object({
  paymentMethod: z.enum(['COD', 'BANK_TRANSFER']),
  email: z.string().trim().email().optional(),
});

const lookupSchema = z.object({
  orderNumber: z.string().trim().min(5).max(32),
  email: z.string().trim().email('Please enter the email address used during checkout.'),
});

const adminUpdateSchema = z.object({
  action: z.enum(['APPROVE', 'REJECT', 'MARK_PAID', 'UPDATE_FULFILLMENT']),
  orderStatus: z
    .enum([
      'PENDING_PAYMENT',
      'AWAITING_APPROVAL',
      'APPROVED',
      'PROCESSING',
      'SHIPPED',
      'DELIVERED',
      'REJECTED',
      'CANCELLED',
    ])
    .optional(),
  adminNote: z.string().trim().max(300).optional(),
  courierName: z.string().trim().max(100).optional(),
  trackingNumber: z.string().trim().max(100).optional(),
});

// Public store configuration (never exposes secrets)
app.get('/api/config', async (_req, res) => {
  try {
    const product = await ensurePrimaryProduct();
    const env = getStorePublicEnv();
    res.json({
      ...env,
      product: {
        id: product.id,
        slug: product.slug,
        name: product.name,
        price: product.price,
        currency: product.currency,
        description: product.description,
        active: product.active,
      },
    });
  } catch (error) {
    console.error('Failed to load storefront config:', error);
    res.status(500).json({ error: 'Unable to load storefront configuration.' });
  }
});

// Create order (server calculates authoritative total)
app.post('/api/orders', orderCreateLimiter, async (req, res) => {
  const parsed = createOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid checkout details.',
      issues: parsed.error.issues,
    });
    return;
  }

  try {
    const result = await createOrderRecord(parsed.data);
    res.status(201).json(result);
  } catch (error) {
    console.error('Order creation error:', error);
    const message = error instanceof Error ? error.message : 'Unable to create order.';
    res.status(500).json({ error: message });
  }
});

// Customer order lookup via Order Number + Email
app.post('/api/orders/lookup', orderLookupLimiter, async (req, res) => {
  const parsed = lookupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid lookup request.' });
    return;
  }

  try {
    const order = await getOrderByNumberAndEmail(parsed.data.orderNumber, parsed.data.email);
    if (!order) {
      res.status(404).json({ error: 'No matching order was found for that reference and email.' });
      return;
    }
    res.json({ order });
  } catch (error) {
    console.error('Order lookup error:', error);
    res.status(500).json({ error: 'Unable to look up order right now.' });
  }
});

// Secure single-order fetch via access token
app.get('/api/orders/:orderNumber', orderLookupLimiter, async (req, res) => {
  const orderNumber = String(req.params.orderNumber || '');
  const tokenHeader = req.headers['x-order-token'];
  const accessToken = typeof tokenHeader === 'string' ? tokenHeader.trim() : '';

  if (!accessToken) {
    res.status(403).json({
      error: 'Order access token is required. Use the Track Order form with your checkout email.',
    });
    return;
  }

  try {
    const order = await getOrderByToken(orderNumber, accessToken);
    if (!order) {
      res.status(404).json({ error: 'Order not found or access link is invalid.' });
      return;
    }
    res.json({ order });
  } catch (error) {
    console.error('Order retrieval error:', error);
    res.status(500).json({ error: 'Unable to retrieve order.' });
  }
});

// Create/retrieve Razorpay order session for an unpaid order
app.post('/api/orders/:orderNumber/razorpay/create-order', paymentActionLimiter, async (req, res) => {
  const parsed = razorpayCreateSchema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid request payload.' });
    return;
  }

  const orderNumber = String(req.params.orderNumber || '');
  const tokenHeader = req.headers['x-order-token'];
  const accessToken = typeof tokenHeader === 'string' ? tokenHeader.trim() : undefined;

  try {
    const result = await ensureRazorpayOrderForCustomer({
      orderNumber,
      accessToken,
      email: parsed.data.email,
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json(result);
  } catch (error) {
    console.error('Razorpay order init error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to start payment.' });
  }
});

// Verify Razorpay payment signature (HMAC-SHA256 strictly on server)
app.post('/api/orders/:orderNumber/razorpay/verify', paymentActionLimiter, async (req, res) => {
  const parsed = razorpayVerifySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid Razorpay verification payload.' });
    return;
  }

  const valid = verifyRazorpayPaymentSignature({
    razorpayOrderId: parsed.data.razorpay_order_id,
    razorpayPaymentId: parsed.data.razorpay_payment_id,
    razorpaySignature: parsed.data.razorpay_signature,
  });

  if (!valid) {
    res.status(400).json({
      error: 'Payment signature verification failed. No order status was changed.',
    });
    return;
  }

  const orderNumber = String(req.params.orderNumber || '');
  const tokenHeader = req.headers['x-order-token'];
  const accessToken = typeof tokenHeader === 'string' ? tokenHeader.trim() : undefined;

  try {
    const result = await finalizeVerifiedRazorpayPayment({
      orderNumber,
      razorpayOrderId: parsed.data.razorpay_order_id,
      razorpayPaymentId: parsed.data.razorpay_payment_id,
      razorpaySignature: parsed.data.razorpay_signature,
      accessToken,
      email: parsed.data.email,
    });

    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    res.json({
      order: result.order,
      message: 'Payment verified via Razorpay. Your order has entered the atelier approval queue.',
    });
  } catch (error) {
    console.error('Razorpay verification save error:', error);
    res.status(500).json({ error: 'Could not finalize verified payment.' });
  }
});

// Submit direct bank transfer (NEFT/IMPS/RTGS) reference
app.post('/api/orders/:orderNumber/transfer', paymentActionLimiter, async (req, res) => {
  const parsed = transferReferenceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid transfer reference.',
    });
    return;
  }

  const orderNumber = String(req.params.orderNumber || '');
  const tokenHeader = req.headers['x-order-token'];
  const accessToken = typeof tokenHeader === 'string' ? tokenHeader.trim() : undefined;

  try {
    const result = await submitBankTransferReference({
      orderNumber,
      transferReference: parsed.data.transferReference,
      accessToken,
      email: parsed.data.email,
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({
      order: result.order,
      message:
        'Bank transfer reference saved. Your order is now awaiting admin verification and approval.',
    });
  } catch (error) {
    console.error('Transfer reference submission error:', error);
    res.status(500).json({ error: 'Unable to submit transfer reference.' });
  }
});

// Switch an unpaid order to Cash on Delivery or Bank Transfer
app.post('/api/orders/:orderNumber/switch-method', paymentActionLimiter, async (req, res) => {
  const parsed = switchMethodSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid payment method selection.' });
    return;
  }

  const orderNumber = String(req.params.orderNumber || '');
  const tokenHeader = req.headers['x-order-token'];
  const accessToken = typeof tokenHeader === 'string' ? tokenHeader.trim() : undefined;

  try {
    const result = await switchOrderToOfflineMethod({
      orderNumber,
      method: parsed.data.paymentMethod,
      accessToken,
      email: parsed.data.email,
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ order: result.order });
  } catch (error) {
    console.error('Switch payment method error:', error);
    res.status(500).json({ error: 'Unable to update payment method.' });
  }
});

// Admin auth status check
app.get('/api/admin/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email || '';
    const state = await getAdminAccessState(uid, email);
    res.json({ email, uid, ...state });
  } catch (error) {
    console.error('Admin status check error:', error);
    res.status(500).json({ error: 'Unable to check admin status.' });
  }
});

// One-time initial admin claim
app.post('/api/admin/claim', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email || '';
    const claimed = await claimFirstAdminAccount(uid, email);
    if (!claimed) {
      res.status(403).json({
        error: 'Admin access has already been configured. Sign in with an authorized admin account.',
      });
      return;
    }
    res.json({ ok: true, email, isAdmin: true });
  } catch (error) {
    console.error('Admin claim error:', error);
    res.status(500).json({ error: 'Unable to complete initial admin setup.' });
  }
});

async function requireAdmin(req: AuthRequest, res: express.Response, next: express.NextFunction) {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email || '';
    const state = await getAdminAccessState(uid, email);
    if (!state.isAdmin) {
      res.status(403).json({ error: 'Administrator privileges are required.' });
      return;
    }
    next();
  } catch (error) {
    console.error('Admin guard error:', error);
    res.status(500).json({ error: 'Unable to verify administrator access.' });
  }
}

app.get('/api/admin/orders', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const q = typeof req.query['q'] === 'string' ? req.query['q'] : '';
    const data = await listOrdersForAdmin(q);
    res.json(data);
  } catch (error) {
    console.error('Admin orders fetch error:', error);
    res.status(500).json({ error: 'Unable to load orders.' });
  }
});

app.patch(
  '/api/admin/orders/:orderNumber',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res) => {
    const parsed = adminUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid status update.' });
      return;
    }

    try {
      const updated = await updateOrderByAdmin({
        orderNumber: String(req.params.orderNumber || ''),
        adminEmail: req.user!.email || req.user!.uid,
        action: parsed.data.action,
        orderStatus: parsed.data.orderStatus,
        adminNote: parsed.data.adminNote,
        courierName: parsed.data.courierName,
        trackingNumber: parsed.data.trackingNumber,
      });

      if (!updated) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }

      res.json({ order: updated });
    } catch (error) {
      console.error('Admin order update error:', error);
      res.status(500).json({ error: 'Unable to update order.' });
    }
  },
);

async function startServer() {
  const isProduction = process.env['NODE_ENV'] === 'production';

  if (isProduction) {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env['PORT'] || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Maison Vane server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
