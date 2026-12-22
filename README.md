# Maison Vane — The Victorian Gothic Tailcoat

Single-product luxury e-commerce storefront for **The Victorian Gothic Tailcoat** (`₹9,500 INR`).

## Architecture

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, GSAP ScrollTrigger (scroll-synchronized cinematic hero video with native CSS `sticky`)
- **Backend**: Express + TypeScript (`server.ts`), Zod input validation, per-route rate limiting
- **Database**: Cloud SQL for PostgreSQL with Drizzle ORM (`src/db/schema.ts`, `src/db/store.ts`)
- **Authentication**: Firebase Google Sign-In (`firebase` client SDK + `firebase-admin` server-side ID token verification)
- **Payments**:
  - **Razorpay Gateway** (Credit/Debit Cards, Netbanking, Wallets, EMI & Pay Later — full ₹9,500+ support with no static QR limit)
  - Server-side Razorpay Order creation + HMAC-SHA256 signature verification + raw-body webhook handler (`/api/payments/razorpay/webhook`)
  - **Direct Bank Transfer (NEFT / IMPS / RTGS)** with transfer reference submission
  - **Cash on Delivery (COD)** with admin approval queue

## Server Environment Variables

Keep secrets in your environment / Secrets panel (never committed to client code):

- `RAZORPAY_KEY_ID` — Razorpay Key ID (live or test)
- `RAZORPAY_KEY_SECRET` — Razorpay Key Secret (server-only)
- `RAZORPAY_WEBHOOK_SECRET` — Webhook secret for `POST /api/payments/razorpay/webhook`
- `BANK_ACCOUNT_NAME`, `BANK_NAME`, `BANK_ACCOUNT_NUMBER`, `BANK_IFSC_CODE`, `BANK_BRANCH` — Optional overrides for NEFT/IMPS/RTGS instructions
- `ADMIN_EMAILS` — Optional comma-separated Google emails allowed into the Order Approval Console
- `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`, `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD` — Cloud SQL PostgreSQL connection parameters

## Local Development

```bash
npm install
npx drizzle-kit push --config=src/db/drizzle.config.ts --force
npm run dev
```

## Production Build & Deployment

```bash
npm run build
npm run start
```
