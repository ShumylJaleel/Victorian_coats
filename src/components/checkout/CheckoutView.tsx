import { useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Building2,
  CreditCard,
  Landmark,
  Loader2,
  Truck,
  Wallet,
} from 'lucide-react';
import { formatINR, PAYMENT_METHOD_LABELS, PRODUCT_CONFIG } from '../../config/product.ts';
import type {
  GarmentSize,
  OrderSummaryDTO,
  PaymentMethod,
  PublicStoreConfig,
} from '../../types/store.ts';

interface CheckoutViewProps {
  unitPrice: number;
  initialSize: GarmentSize | null;
  initialQuantity: number;
  config: PublicStoreConfig | null;
  onBack: () => void;
  onOrderCreated: (payload: {
    order: OrderSummaryDTO;
    accessToken: string;
    razorpayOrderId?: string;
    gatewayPendingSetup?: boolean;
  }) => void;
}

const METHOD_OPTIONS: Array<{
  id: PaymentMethod;
  icon: typeof CreditCard;
}> = [
  { id: 'RAZORPAY_CARD', icon: CreditCard },
  { id: 'RAZORPAY_NETBANKING', icon: Landmark },
  { id: 'RAZORPAY_WALLET_EMI', icon: Wallet },
  { id: 'BANK_TRANSFER', icon: Building2 },
  { id: 'COD', icon: Truck },
];

export function CheckoutView({
  unitPrice,
  initialSize,
  initialQuantity,
  config,
  onBack,
  onOrderCreated,
}: CheckoutViewProps) {
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [pincode, setPincode] = useState('');
  const [size, setSize] = useState<GarmentSize | ''>(initialSize ?? '');
  const [quantity, setQuantity] = useState<number>(Math.max(1, Math.min(5, initialQuantity || 1)));
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('RAZORPAY_CARD');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const computedTotal = unitPrice * quantity;
  const razorpayConfigured = Boolean(config?.razorpayConfigured);

  const validate = (): string | null => {
    if (!size) return 'Please select a size (S–XXL) before placing your order.';
    if (customerName.trim().length < 2) return 'Please enter your full name.';
    if (!/^[+]?[0-9\s-]{10,16}$/.test(phone.trim())) {
      return 'Please enter a valid 10-digit mobile number.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return 'Please enter a valid email address.';
    }
    if (shippingAddress.trim().length < 8) {
      return 'Please provide your complete shipping address.';
    }
    if (city.trim().length < 2) return 'Please enter your city.';
    if (stateName.trim().length < 2) return 'Please enter your state.';
    if (!/^[1-9][0-9]{5}$/.test(pincode.trim())) {
      return 'Please enter a valid 6-digit Indian PIN code.';
    }
    return null;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }

    setError('');
    setSubmitting(true);

    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: customerName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          shippingAddress: shippingAddress.trim(),
          city: city.trim(),
          state: stateName.trim(),
          pincode: pincode.trim(),
          size,
          quantity,
          paymentMethod,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setError(data?.error || 'Could not place order. Please review your details.');
        return;
      }

      onOrderCreated({
        order: data.order,
        accessToken: data.accessToken,
        razorpayOrderId: data.razorpayOrderId,
        gatewayPendingSetup: data.gatewayPendingSetup,
      });
    } catch {
      setError('Network error while creating your order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const fieldClasses =
    'mt-2 w-full border border-[#33312E] bg-[#080808] px-4 py-3 text-sm text-[#E8E3D9] placeholder:text-[#666159] transition-colors focus:border-[#C8CCD2] focus:outline-none';

  const submitLabel =
    paymentMethod === 'COD'
      ? `Place COD Order (${formatINR(computedTotal)})`
      : paymentMethod === 'BANK_TRANSFER'
      ? `Confirm Order & View Bank Details`
      : `Continue to Razorpay (${formatINR(computedTotal)})`;

  return (
    <section className="min-h-screen bg-[#080808] pt-28 pb-24">
      <div className="mx-auto max-w-6xl px-6 md:px-10">
        <button
          type="button"
          onClick={onBack}
          className="cursor-pointer inline-flex items-center gap-2 text-[12px] tracking-[0.14em] text-[#A39D92] uppercase transition-colors hover:text-[#E8E3D9]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Tailcoat
        </button>

        <div className="mt-8 border-b border-[#262523] pb-6">
          <p className="text-[12px] tracking-[0.16em] text-[#A39D92] uppercase">
            Order Placement
          </p>
          <h1 className="mt-2 font-serif text-4xl font-medium text-[#E8E3D9] md:text-5xl">
            Checkout
          </h1>
          <p className="mt-2 text-sm text-[#A39D92]">
            All payment methods support full ₹9,500+ order values with no QR transfer limits. Every order is reviewed and approved by our atelier before dispatch.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="mt-10 grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-start"
        >
          {/* Left: Recipient, address, garment, and payment method */}
          <div className="lg:col-span-7 space-y-8 border border-[#262523] bg-[#111111] p-7 md:p-10">
            <div>
              <h2 className="font-serif text-2xl font-medium text-[#E8E3D9]">
                Recipient Details
              </h2>
              <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
                <label className="block sm:col-span-2">
                  <span className="text-[12px] tracking-[0.12em] text-[#CFC9BE] uppercase">
                    Full Name *
                  </span>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Aarav Mehta"
                    className={fieldClasses}
                  />
                </label>

                <label className="block">
                  <span className="text-[12px] tracking-[0.12em] text-[#CFC9BE] uppercase">
                    Mobile Number *
                  </span>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98201 44510"
                    className={fieldClasses}
                  />
                </label>

                <label className="block">
                  <span className="text-[12px] tracking-[0.12em] text-[#CFC9BE] uppercase">
                    Email Address *
                  </span>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="aarav.mehta@example.com"
                    className={fieldClasses}
                  />
                </label>
              </div>
            </div>

            <div className="border-t border-[#262523] pt-8">
              <h2 className="font-serif text-2xl font-medium text-[#E8E3D9]">
                Shipping Address
              </h2>
              <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
                <label className="block sm:col-span-2">
                  <span className="text-[12px] tracking-[0.12em] text-[#CFC9BE] uppercase">
                    Complete Shipping Address *
                  </span>
                  <textarea
                    required
                    rows={3}
                    value={shippingAddress}
                    onChange={(e) => setShippingAddress(e.target.value)}
                    placeholder="402, Heritage Residency, Pali Hill, Bandra West"
                    className={fieldClasses}
                  />
                </label>

                <label className="block">
                  <span className="text-[12px] tracking-[0.12em] text-[#CFC9BE] uppercase">
                    City *
                  </span>
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Mumbai"
                    className={fieldClasses}
                  />
                </label>

                <label className="block">
                  <span className="text-[12px] tracking-[0.12em] text-[#CFC9BE] uppercase">
                    State *
                  </span>
                  <input
                    type="text"
                    required
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    placeholder="Maharashtra"
                    className={fieldClasses}
                  />
                </label>

                <label className="block">
                  <span className="text-[12px] tracking-[0.12em] text-[#CFC9BE] uppercase">
                    PIN Code *
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="400050"
                    className={`${fieldClasses} font-mono tabular-nums`}
                  />
                </label>
              </div>
            </div>

            <div className="border-t border-[#262523] pt-8">
              <h2 className="font-serif text-2xl font-medium text-[#E8E3D9]">
                Garment Selection
              </h2>
              <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <span className="text-[12px] tracking-[0.12em] text-[#CFC9BE] uppercase">
                    Size *
                  </span>
                  <div className="mt-2 grid grid-cols-5 gap-2">
                    {PRODUCT_CONFIG.sizes.map((option) => (
                      <button
                        key={option.size}
                        type="button"
                        disabled={!option.available}
                        onClick={() => setSize(option.size)}
                        className={`h-11 cursor-pointer border font-mono text-xs transition-colors ${
                          !option.available
                            ? 'cursor-not-allowed border-[#262523] text-[#55524C] line-through'
                            : size === option.size
                            ? 'border-[#E8E3D9] bg-[#E8E3D9] text-[#080808]'
                            : 'border-[#33312E] bg-[#080808] text-[#E8E3D9] hover:border-[#C8CCD2]'
                        }`}
                      >
                        {option.size}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="block">
                  <span className="text-[12px] tracking-[0.12em] text-[#CFC9BE] uppercase">
                    Quantity *
                  </span>
                  <select
                    value={quantity}
                    onChange={(e) => setQuantity(Number(e.target.value))}
                    className={`${fieldClasses} font-mono`}
                  >
                    {[1, 2, 3, 4, 5].map((q) => (
                      <option key={q} value={q}>
                        {q}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            {/* Payment Method Selection */}
            <div className="border-t border-[#262523] pt-8">
              <h2 className="font-serif text-2xl font-medium text-[#E8E3D9]">
                Payment Method
              </h2>
              <p className="mt-1 text-xs text-[#A39D92]">
                Choose your preferred high-value payment option for {formatINR(computedTotal)} INR.
              </p>

              <div className="mt-5 space-y-3" role="radiogroup" aria-label="Payment method">
                {METHOD_OPTIONS.map(({ id, icon: Icon }) => {
                  const meta = PAYMENT_METHOD_LABELS[id];
                  const selected = paymentMethod === id;
                  const isRz = id.startsWith('RAZORPAY_');
                  return (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setPaymentMethod(id)}
                      className={`flex w-full cursor-pointer items-start gap-4 border p-4 text-left transition-colors ${
                        selected
                          ? 'border-[#E8E3D9] bg-[#181B22]'
                          : 'border-[#2D2B28] bg-[#080808] hover:border-[#5D5A54]'
                      }`}
                    >
                      <Icon
                        className={`mt-0.5 h-5 w-5 shrink-0 ${
                          selected ? 'text-[#E8E3D9]' : 'text-[#A39D92]'
                        }`}
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-medium text-[#E8E3D9]">
                            {meta.label}
                          </span>
                          {isRz && (
                            <span className="font-mono text-[11px] text-[#A39D92]">
                              {razorpayConfigured ? 'Instant · Razorpay' : 'Razorpay Gateway'}
                            </span>
                          )}
                          {id === 'COD' && (
                            <span className="font-mono text-[11px] text-[#A39D92]">
                              Pay on Delivery
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[#A39D92]">
                          {meta.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="border border-[#7E4A4A] bg-[#241313] px-4 py-3 text-sm text-[#F1CACA]"
              >
                {error}
              </div>
            )}
          </div>

          {/* Right: Order summary */}
          <aside className="lg:col-span-5 lg:sticky lg:top-24 border border-[#262523] bg-[#111111] p-7 md:p-9">
            <h2 className="font-serif text-2xl font-medium text-[#E8E3D9]">
              Order Summary
            </h2>

            <div className="mt-6 flex gap-4 border-b border-[#262523] pb-6">
              <div className="h-28 w-20 shrink-0 overflow-hidden border border-[#262523] bg-[#181818]">
                <img
                  src={PRODUCT_CONFIG.gallery[0].src}
                  alt={PRODUCT_CONFIG.name}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover object-top"
                />
              </div>
              <div>
                <p className="font-serif text-xl text-[#E8E3D9]">
                  {PRODUCT_CONFIG.name}
                </p>
                <p className="mt-1.5 text-xs text-[#A39D92]">
                  Size:{' '}
                  <span className="font-mono text-[#E8E3D9]">
                    {size || 'Not selected'}
                  </span>
                </p>
                <p className="mt-1 text-xs text-[#A39D92]">
                  Unit Price:{' '}
                  <span className="font-mono tabular-nums text-[#E8E3D9]">
                    {formatINR(unitPrice)}
                  </span>
                </p>
                <p className="mt-1 text-xs text-[#A39D92]">
                  Quantity:{' '}
                  <span className="font-mono tabular-nums text-[#E8E3D9]">
                    {quantity}
                  </span>
                </p>
              </div>
            </div>

            <div className="mt-6 space-y-3 text-sm">
              <div className="flex justify-between text-[#A39D92]">
                <span>Shipping (Insured India)</span>
                <span className="text-[#E8E3D9]">Complimentary</span>
              </div>
              <div className="flex justify-between text-[#A39D92]">
                <span>Payment Method</span>
                <span className="text-[#E8E3D9]">
                  {PAYMENT_METHOD_LABELS[paymentMethod]?.short}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#262523] pt-4 text-base text-[#E8E3D9]">
                <span>Total Payable</span>
                <span className="font-mono text-xl font-medium tabular-nums">
                  {formatINR(computedTotal)} INR
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-7 flex w-full cursor-pointer items-center justify-center gap-2 bg-[#E8E3D9] py-3.5 text-[12px] font-medium tracking-[0.16em] text-[#080808] uppercase transition-colors hover:bg-[#C8CCD2] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Preparing Order...
                </>
              ) : (
                submitLabel
              )}
            </button>

            <p className="mt-5 text-[12px] leading-relaxed text-[#A39D92]">
              Totals are verified server-side. Online transactions are encrypted by Razorpay, and every order receives final review and approval from our atelier team before shipping.
            </p>
          </aside>
        </form>
      </div>
    </section>
  );
}
