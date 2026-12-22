import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Building2,
  Check,
  Copy,
  CreditCard,
  Loader2,
  Search,
  Truck,
} from 'lucide-react';
import { formatINR, HOUSE_CONTACT, PAYMENT_METHOD_LABELS } from '../../config/product.ts';
import type { OrderSummaryDTO, PublicStoreConfig } from '../../types/store.ts';

interface RazorpayCheckoutResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayInstance {
  open: () => void;
  on: (event: string, handler: (resp: { error?: { description?: string } }) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

function loadRazorpaySdk(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.querySelector('script[data-razorpay-sdk="true"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)));
      existing.addEventListener('error', () => resolve(false));
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.dataset.razorpaySdk = 'true';
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

interface OrderConfirmationViewProps {
  order: OrderSummaryDTO | null;
  accessToken: string | null;
  razorpayOrderId: string | null;
  config: PublicStoreConfig | null;
  onOrderUpdated: (order: OrderSummaryDTO) => void;
  onLookupFound: (order: OrderSummaryDTO) => void;
  onBackHome: () => void;
}

const ORDER_STATUS_LABELS: Record<string, string> = {
  PENDING_PAYMENT: 'Awaiting Payment',
  AWAITING_APPROVAL: 'Received — Awaiting Atelier Approval',
  APPROVED: 'Approved for Tailoring & Dispatch',
  PROCESSING: 'In Packing & Quality Inspection',
  SHIPPED: 'Dispatched via Insured Courier',
  DELIVERED: 'Delivered',
  REJECTED: 'Declined During Review',
  CANCELLED: 'Cancelled',
};

export function OrderConfirmationView({
  order,
  accessToken,
  razorpayOrderId,
  config,
  onOrderUpdated,
  onLookupFound,
  onBackHome,
}: OrderConfirmationViewProps) {
  const [copiedField, setCopiedField] = useState<'ref' | 'acct' | 'ifsc' | null>(null);
  const [rzLoading, setRzLoading] = useState(false);
  const [paymentError, setPaymentError] = useState('');
  const [paymentSuccess, setPaymentSuccess] = useState('');

  // Bank transfer reference state
  const [transferRef, setTransferRef] = useState(order?.payment?.transferReference || '');
  const [transferSubmitting, setTransferSubmitting] = useState(false);

  // Switch method state
  const [switchingMethod, setSwitchingMethod] = useState(false);

  // Lookup state for returning customers
  const [lookupOrderNo, setLookupOrderNo] = useState('');
  const [lookupEmail, setLookupEmail] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState('');

  const supportEmail = config?.supportEmail || HOUSE_CONTACT.supportEmail;
  const supportPhone = config?.supportPhone || HOUSE_CONTACT.supportPhone;
  const storeName = config?.storeName || HOUSE_CONTACT.storeName;
  const bankInfo = config?.bankTransfer;

  useEffect(() => {
    setTransferRef(order?.payment?.transferReference || '');
  }, [order?.orderNumber, order?.payment?.transferReference]);

  const handleCopy = async (text: string, field: 'ref' | 'acct' | 'ifsc') => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // Clipboard may be restricted inside some frames
    }
  };

  const authHeaders = (): Record<string, string> => {
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (accessToken) h['x-order-token'] = accessToken;
    return h;
  };

  const handleLaunchRazorpay = async () => {
    if (!order) return;
    setPaymentError('');
    setPaymentSuccess('');
    setRzLoading(true);

    try {
      const sdkLoaded = await loadRazorpaySdk();
      if (!sdkLoaded || !window.Razorpay) {
        setPaymentError('Unable to load Razorpay Checkout. Please check your connection or switch to Bank Transfer / COD.');
        return;
      }

      const initResp = await fetch(
        `/api/orders/${encodeURIComponent(order.orderNumber)}/razorpay/create-order`,
        {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify({ email: order.email }),
        },
      );
      const initData = await initResp.json();
      if (!initResp.ok) {
        setPaymentError(initData?.error || 'Could not start Razorpay payment session.');
        return;
      }

      const activeOrderId = initData.razorpayOrderId || razorpayOrderId;
      const keyId = initData.keyId || config?.razorpayKeyId;
      if (!activeOrderId || !keyId) {
        setPaymentError('Razorpay gateway keys are not active yet. Use Bank Transfer or Cash on Delivery to place your order now.');
        return;
      }

      const rz = new window.Razorpay({
        key: keyId,
        amount: initData.amountPaise || order.totalAmount * 100,
        currency: 'INR',
        name: storeName,
        description: `The Victorian Gothic Tailcoat (${order.orderNumber})`,
        order_id: activeOrderId,
        prefill: {
          name: order.customerName,
          email: order.email,
          contact: order.phone,
        },
        theme: { color: '#1D2D48' },
        handler: async (resp: RazorpayCheckoutResponse) => {
          setRzLoading(true);
          try {
            const verifyResp = await fetch(
              `/api/orders/${encodeURIComponent(order.orderNumber)}/razorpay/verify`,
              {
                method: 'POST',
                headers: authHeaders(),
                body: JSON.stringify({
                  ...resp,
                  email: order.email,
                }),
              },
            );
            const verifyData = await verifyResp.json();
            if (!verifyResp.ok) {
              setPaymentError(verifyData?.error || 'Payment signature verification failed.');
              return;
            }
            onOrderUpdated(verifyData.order);
            setPaymentSuccess(
              verifyData.message ||
                'Payment verified! Your order is now awaiting admin approval.',
            );
          } catch {
            setPaymentError('Network error while verifying payment signature.');
          } finally {
            setRzLoading(false);
          }
        },
        modal: {
          ondismiss: () => setRzLoading(false),
        },
      });

      rz.on('payment.failed', (failure) => {
        setPaymentError(failure?.error?.description || 'Payment failed or was cancelled. You can retry or switch payment methods.');
        setRzLoading(false);
      });

      rz.open();
    } catch {
      setPaymentError('Unable to initialize payment gateway.');
      setRzLoading(false);
    }
  };

  const handleSubmitBankTransfer = async (e: FormEvent) => {
    e.preventDefault();
    if (!order) return;
    setPaymentError('');
    setPaymentSuccess('');
    setTransferSubmitting(true);

    try {
      const resp = await fetch(
        `/api/orders/${encodeURIComponent(order.orderNumber)}/transfer`,
        {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify({
            transferReference: transferRef.trim(),
            email: order.email,
          }),
        },
      );
      const data = await resp.json();
      if (!resp.ok) {
        setPaymentError(data?.error || 'Could not record bank transfer reference.');
        return;
      }
      onOrderUpdated(data.order);
      setPaymentSuccess(data.message || 'Transfer reference saved for admin review.');
    } catch {
      setPaymentError('Network error while saving your transfer reference.');
    } finally {
      setTransferSubmitting(false);
    }
  };

  const handleSwitchMethod = async (nextMethod: 'COD' | 'BANK_TRANSFER') => {
    if (!order) return;
    setPaymentError('');
    setPaymentSuccess('');
    setSwitchingMethod(true);
    try {
      const resp = await fetch(
        `/api/orders/${encodeURIComponent(order.orderNumber)}/switch-method`,
        {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify({
            paymentMethod: nextMethod,
            email: order.email,
          }),
        },
      );
      const data = await resp.json();
      if (!resp.ok) {
        setPaymentError(data?.error || 'Unable to switch payment method.');
        return;
      }
      onOrderUpdated(data.order);
      setPaymentSuccess(
        nextMethod === 'COD'
          ? 'Switched to Cash on Delivery. Your order is now awaiting admin approval.'
          : 'Switched to Direct Bank Transfer. Complete the transfer and submit your reference below.',
      );
    } catch {
      setPaymentError('Network error while switching payment method.');
    } finally {
      setSwitchingMethod(false);
    }
  };

  const handleLookup = async (e: FormEvent) => {
    e.preventDefault();
    setLookupError('');
    setLookupLoading(true);
    try {
      const response = await fetch('/api/orders/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderNumber: lookupOrderNo.trim().toUpperCase(),
          email: lookupEmail.trim(),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setLookupError(data?.error || 'Order not found.');
        return;
      }
      onLookupFound(data.order);
    } catch {
      setLookupError('Unable to reach the server. Please try again.');
    } finally {
      setLookupLoading(false);
    }
  };

  const inputClasses =
    'mt-2 w-full border border-[#33312E] bg-[#080808] px-4 py-3 text-sm text-[#E8E3D9] placeholder:text-[#666159] focus:border-[#C8CCD2] focus:outline-none';

  const isRazorpay = order?.paymentMethod?.startsWith('RAZORPAY_');

  return (
    <section className="min-h-screen bg-[#080808] pt-28 pb-24">
      <div className="mx-auto max-w-5xl px-6 md:px-10">
        <button
          type="button"
          onClick={onBackHome}
          className="cursor-pointer inline-flex items-center gap-2 text-[12px] tracking-[0.14em] text-[#A39D92] uppercase transition-colors hover:text-[#E8E3D9]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Storefront
        </button>

        {!order ? (
          <div className="mt-10 border border-[#262523] bg-[#111111] p-8 md:p-12">
            <p className="text-[12px] tracking-[0.16em] text-[#A39D92] uppercase">
              Client Order Portal
            </p>
            <h1 className="mt-2 font-serif text-4xl font-medium text-[#E8E3D9]">
              Track Your Order
            </h1>
            <p className="mt-3 max-w-lg text-sm leading-relaxed text-[#CFC9BE]">
              Enter your order reference and checkout email address to check approval status, complete payment, or view courier tracking details.
            </p>

            <form
              onSubmit={handleLookup}
              className="mt-8 grid max-w-2xl grid-cols-1 gap-5 sm:grid-cols-2"
            >
              <label className="block">
                <span className="text-[12px] tracking-[0.12em] text-[#CFC9BE] uppercase">
                  Order Reference
                </span>
                <input
                  type="text"
                  required
                  value={lookupOrderNo}
                  onChange={(e) => setLookupOrderNo(e.target.value)}
                  placeholder="MV-2026-4A8F12"
                  className={`${inputClasses} font-mono uppercase`}
                />
              </label>

              <label className="block">
                <span className="text-[12px] tracking-[0.12em] text-[#CFC9BE] uppercase">
                  Checkout Email
                </span>
                <input
                  type="email"
                  required
                  value={lookupEmail}
                  onChange={(e) => setLookupEmail(e.target.value)}
                  placeholder="aarav.mehta@example.com"
                  className={inputClasses}
                />
              </label>

              <div className="sm:col-span-2">
                {lookupError && (
                  <p role="alert" className="mb-4 text-sm text-[#F1CACA]">
                    {lookupError}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={lookupLoading}
                  className="inline-flex cursor-pointer items-center gap-2 bg-[#E8E3D9] px-7 py-3 text-[12px] font-medium tracking-[0.15em] text-[#080808] uppercase transition-colors hover:bg-[#C8CCD2] disabled:opacity-60"
                >
                  {lookupLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Search className="h-4 w-4" />
                  )}
                  Retrieve Order
                </button>
              </div>
            </form>
          </div>
        ) : (
          <div className="mt-8 space-y-10">
            {/* Header & authoritative status */}
            <div className="border-b border-[#262523] pb-8">
              <p className="text-[12px] tracking-[0.16em] text-[#A39D92] uppercase">
                Order Reference
              </p>
              <div className="mt-2 flex flex-wrap items-baseline justify-between gap-4">
                <div className="flex items-center gap-3">
                  <h1 className="font-mono text-3xl font-medium tracking-tight text-[#E8E3D9] md:text-4xl">
                    {order.orderNumber}
                  </h1>
                  <button
                    type="button"
                    onClick={() => handleCopy(order.orderNumber, 'ref')}
                    aria-label="Copy order reference"
                    className="cursor-pointer border border-[#33312E] p-2 text-[#C8CCD2] transition-colors hover:border-[#E8E3D9]"
                  >
                    {copiedField === 'ref' ? (
                      <Check className="h-4 w-4" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </button>
                </div>

                <span className="border border-[#C8CCD2]/35 px-3.5 py-1.5 font-mono text-xs tracking-[0.1em] text-[#E8E3D9]">
                  {order.orderStatus}
                </span>
              </div>
              <p className="mt-3 text-sm text-[#CFC9BE]">
                {ORDER_STATUS_LABELS[order.orderStatus] || order.orderStatus}
              </p>
              {order.adminNote && (
                <p className="mt-2 text-xs text-[#A39D92]">
                  Atelier Note: <span className="text-[#E8E3D9]">{order.adminNote}</span>
                </p>
              )}
              {order.trackingNumber && (
                <p className="mt-2 font-mono text-xs text-[#C7E6D5]">
                  Courier: {order.courierName || 'Insured Partner'} · Tracking: {order.trackingNumber}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
              {/* Left: Active payment panel */}
              <div className="lg:col-span-7 space-y-6 border border-[#262523] bg-[#111111] p-7 md:p-9">
                <div className="flex items-baseline justify-between gap-4 border-b border-[#262523] pb-4">
                  <h2 className="font-serif text-2xl font-medium text-[#E8E3D9]">
                    {PAYMENT_METHOD_LABELS[order.paymentMethod]?.label || 'Payment'}
                  </h2>
                  <span className="font-mono text-xs text-[#A39D92]">
                    {order.paymentStatus}
                  </span>
                </div>

                {paymentError && (
                  <div
                    role="alert"
                    className="border border-[#7E4A4A] bg-[#241313] px-4 py-3 text-sm text-[#F1CACA]"
                  >
                    {paymentError}
                  </div>
                )}
                {paymentSuccess && (
                  <div
                    role="status"
                    className="border border-[#365445] bg-[#101C16] px-4 py-3 text-sm text-[#C7E6D5]"
                  >
                    {paymentSuccess}
                  </div>
                )}

                {order.paymentStatus === 'PAID' ? (
                  <div className="space-y-2 border border-[#365445] bg-[#101C16] p-5 text-sm text-[#C7E6D5]">
                    <p className="font-medium">
                      Payment verified for {formatINR(order.totalAmount)} INR.
                    </p>
                    {order.payment?.gatewayPaymentId && (
                      <p className="font-mono text-xs">
                        Razorpay Payment ID: {order.payment.gatewayPaymentId}
                      </p>
                    )}
                    {order.payment?.transferReference && (
                      <p className="font-mono text-xs">
                        Transfer Reference: {order.payment.transferReference}
                      </p>
                    )}
                    <p className="pt-1 text-xs text-[#A9CEB8]">
                      Your order status is currently{' '}
                      <span className="font-mono text-[#E8E3D9]">{order.orderStatus}</span>.
                    </p>
                  </div>
                ) : order.paymentMethod === 'COD' ? (
                  <div className="space-y-4">
                    <div className="flex items-start gap-3 border border-[#2D3D52] bg-[#101620] p-5 text-sm text-[#D7E1EE]">
                      <Truck className="mt-0.5 h-5 w-5 shrink-0 text-[#C8CCD2]" />
                      <div>
                        <p className="font-medium text-[#E8E3D9]">
                          Cash on Delivery Selected
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-[#B6C2D1]">
                          Please keep {formatINR(order.totalAmount)} INR ready at delivery. Our atelier team will review and approve this order prior to dispatch.
                        </p>
                      </div>
                    </div>
                  </div>
                ) : order.paymentMethod === 'BANK_TRANSFER' ? (
                  <div className="space-y-6">
                    <div className="flex items-start gap-3 text-sm text-[#CFC9BE]">
                      <Building2 className="mt-0.5 h-5 w-5 shrink-0 text-[#C8CCD2]" />
                      <p className="leading-relaxed">
                        Transfer{' '}
                        <span className="font-mono text-[#E8E3D9]">
                          {formatINR(order.totalAmount)} INR
                        </span>{' '}
                        via NEFT, IMPS, or RTGS with order reference{' '}
                        <span className="font-mono text-[#E8E3D9]">{order.orderNumber}</span>{' '}
                        in the remark field.
                      </p>
                    </div>

                    {bankInfo && (
                      <div className="space-y-3 border-y border-[#262523] py-5 text-sm">
                        <div className="flex justify-between gap-4">
                          <span className="text-[#A39D92]">Beneficiary</span>
                          <span className="text-right text-[#E8E3D9]">{bankInfo.accountName}</span>
                        </div>
                        <div className="flex justify-between gap-4">
                          <span className="text-[#A39D92]">Bank / Branch</span>
                          <span className="text-right text-[#E8E3D9]">
                            {bankInfo.bankName} · {bankInfo.branch}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-4">
                          <span className="text-[#A39D92]">Account Number</span>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[#E8E3D9]">{bankInfo.accountNumber}</span>
                            {!bankInfo.accountNumber.startsWith('[') && (
                              <button
                                type="button"
                                onClick={() => handleCopy(bankInfo.accountNumber, 'acct')}
                                className="cursor-pointer p-1 text-[#C8CCD2] hover:text-[#E8E3D9]"
                                aria-label="Copy account number"
                              >
                                {copiedField === 'acct' ? (
                                  <Check className="h-3.5 w-3.5" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-4">
                          <span className="text-[#A39D92]">IFSC Code</span>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[#E8E3D9]">{bankInfo.ifscCode}</span>
                            {!bankInfo.ifscCode.startsWith('[') && (
                              <button
                                type="button"
                                onClick={() => handleCopy(bankInfo.ifscCode, 'ifsc')}
                                className="cursor-pointer p-1 text-[#C8CCD2] hover:text-[#E8E3D9]"
                                aria-label="Copy IFSC code"
                              >
                                {copiedField === 'ifsc' ? (
                                  <Check className="h-3.5 w-3.5" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    <form onSubmit={handleSubmitBankTransfer} className="space-y-4">
                      <label className="block">
                        <span className="text-[11px] tracking-[0.12em] text-[#CFC9BE] uppercase">
                          NEFT / IMPS / RTGS Reference Number *
                        </span>
                        <input
                          type="text"
                          required
                          value={transferRef}
                          onChange={(e) => setTransferRef(e.target.value)}
                          placeholder="e.g. HDFC26122290814"
                          className={`${inputClasses} font-mono uppercase`}
                        />
                      </label>
                      <button
                        type="submit"
                        disabled={transferSubmitting}
                        className="inline-flex cursor-pointer items-center gap-2 bg-[#E8E3D9] px-6 py-3 text-[12px] font-medium tracking-[0.14em] text-[#080808] uppercase transition-colors hover:bg-[#C8CCD2] disabled:opacity-60"
                      >
                        {transferSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                        {order.payment?.transferReference
                          ? 'Update Transfer Reference'
                          : 'Submit Transfer Reference'}
                      </button>
                    </form>
                  </div>
                ) : isRazorpay ? (
                  <div className="space-y-5">
                    {config?.razorpayConfigured ? (
                      <>
                        <p className="text-sm leading-relaxed text-[#CFC9BE]">
                          Complete your payment of{' '}
                          <span className="font-mono text-[#E8E3D9]">
                            {formatINR(order.totalAmount)} INR
                          </span>{' '}
                          via Razorpay’s encrypted checkout supporting Credit/Debit Cards, Netbanking, Wallets, and EMI.
                        </p>
                        <button
                          type="button"
                          disabled={rzLoading}
                          onClick={() => void handleLaunchRazorpay()}
                          className="inline-flex w-full cursor-pointer items-center justify-center gap-2 bg-[#E8E3D9] px-6 py-3.5 text-[12px] font-medium tracking-[0.15em] text-[#080808] uppercase transition-colors hover:bg-[#C8CCD2] disabled:opacity-60"
                        >
                          {rzLoading ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <CreditCard className="h-4 w-4" />
                          )}
                          Pay {formatINR(order.totalAmount)} with Razorpay
                        </button>
                      </>
                    ) : (
                      <div className="border border-[#473E2B] bg-[#191610] p-5 text-sm text-[#E5D7B7]">
                        Live Razorpay Checkout activates once your merchant keys are connected on the server. Meanwhile, you can switch this order immediately to Cash on Delivery or Direct Bank Transfer below.
                      </div>
                    )}

                    <div className="border-t border-[#262523] pt-5">
                      <p className="mb-3 text-[11px] tracking-[0.12em] text-[#A39D92] uppercase">
                        Or Switch Payment Method
                      </p>
                      <div className="flex flex-wrap gap-3">
                        <button
                          type="button"
                          disabled={switchingMethod}
                          onClick={() => void handleSwitchMethod('BANK_TRANSFER')}
                          className="cursor-pointer border border-[#33312E] px-4 py-2.5 text-xs tracking-[0.08em] text-[#E8E3D9] uppercase hover:border-[#C8CCD2] disabled:opacity-50"
                        >
                          Direct Bank Transfer
                        </button>
                        <button
                          type="button"
                          disabled={switchingMethod}
                          onClick={() => void handleSwitchMethod('COD')}
                          className="cursor-pointer border border-[#33312E] px-4 py-2.5 text-xs tracking-[0.08em] text-[#E8E3D9] uppercase hover:border-[#C8CCD2] disabled:opacity-50"
                        >
                          Cash on Delivery
                        </button>
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Right: Summary & contact */}
              <aside className="lg:col-span-5 space-y-6">
                <div className="border border-[#262523] bg-[#111111] p-7">
                  <h2 className="font-serif text-2xl font-medium text-[#E8E3D9]">
                    Order Summary
                  </h2>
                  <div className="mt-5 space-y-3 text-sm">
                    {order.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex justify-between gap-4 border-b border-[#262523] pb-3"
                      >
                        <div>
                          <p className="text-[#E8E3D9]">{item.productName}</p>
                          <p className="text-xs text-[#A39D92]">
                            Size {item.size} · Qty {item.quantity}
                          </p>
                        </div>
                        <span className="font-mono tabular-nums text-[#E8E3D9]">
                          {formatINR(item.unitPrice * item.quantity)}
                        </span>
                      </div>
                    ))}
                    <div className="flex justify-between pt-2 text-base text-[#E8E3D9]">
                      <span>Total</span>
                      <span className="font-mono tabular-nums font-medium">
                        {formatINR(order.totalAmount)} INR
                      </span>
                    </div>
                  </div>
                </div>

                <div className="border border-[#262523] bg-[#111111] p-7 text-sm">
                  <h3 className="font-serif text-xl font-medium text-[#E8E3D9]">
                    Shipping Details
                  </h3>
                  <div className="mt-4 space-y-1 text-[#CFC9BE]">
                    <p className="text-[#E8E3D9]">{order.customerName}</p>
                    <p>{order.shippingAddress}</p>
                    <p>
                      {order.city}, {order.state} —{' '}
                      <span className="font-mono">{order.pincode}</span>
                    </p>
                    <p className="pt-2 text-xs text-[#A39D92]">{order.phone}</p>
                    <p className="text-xs text-[#A39D92]">{order.email}</p>
                  </div>
                </div>

                <div className="border border-[#262523] bg-[#111111] p-7 text-sm">
                  <h3 className="font-serif text-xl font-medium text-[#E8E3D9]">
                    Concierge Support
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#A39D92]">
                    Quote order reference{' '}
                    <span className="font-mono text-[#E8E3D9]">{order.orderNumber}</span>{' '}
                    for priority assistance.
                  </p>
                  <div className="mt-4 space-y-1.5 text-sm">
                    <p>
                      {supportEmail.startsWith('[') ? (
                        <span className="text-[#CFC9BE]">{supportEmail}</span>
                      ) : (
                        <a
                          href={`mailto:${supportEmail}?subject=${encodeURIComponent(
                            `Order ${order.orderNumber}`,
                          )}`}
                          className="text-[#E8E3D9] underline-offset-4 hover:underline"
                        >
                          {supportEmail}
                        </a>
                      )}
                    </p>
                    <p>
                      {supportPhone.startsWith('[') ? (
                        <span className="text-[#CFC9BE]">{supportPhone}</span>
                      ) : (
                        <a
                          href={`tel:${supportPhone.replace(/\s+/g, '')}`}
                          className="text-[#E8E3D9] underline-offset-4 hover:underline"
                        >
                          {supportPhone}
                        </a>
                      )}
                    </p>
                  </div>
                </div>
              </aside>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
