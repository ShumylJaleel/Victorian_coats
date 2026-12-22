import { useState } from 'react';
import { Minus, Plus, Ruler, X } from 'lucide-react';
import { formatINR } from '../../config/product.ts';
import type { GarmentSize, ProductConfig } from '../../types/store.ts';

interface ProductShowcaseProps {
  product: ProductConfig;
  unitPrice: number;
  onAddToBag: (size: GarmentSize, quantity: number) => void;
  onBuyNow: (size: GarmentSize, quantity: number) => void;
}

export function ProductShowcase({
  product,
  unitPrice,
  onAddToBag,
  onBuyNow,
}: ProductShowcaseProps) {
  const [activeImageId, setActiveImageId] = useState<string>(product.gallery[0].id);
  const [selectedSize, setSelectedSize] = useState<GarmentSize | null>(null);
  const [quantity, setQuantity] = useState<number>(1);
  const [sizeError, setSizeError] = useState<string>('');
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);

  const activeImage =
    product.gallery.find((img) => img.id === activeImageId) || product.gallery[0];

  const craftsmanshipPlates = product.gallery.filter((img) =>
    ['embroidery', 'waistcoat', 'cuffs'].includes(img.id),
  );

  const handleSizeSelect = (size: GarmentSize, available: boolean) => {
    if (!available) return;
    setSelectedSize(size);
    setSizeError('');
  };

  const handleAction = (mode: 'bag' | 'buy') => {
    if (!selectedSize) {
      setSizeError('Please select a size (S–XXL) before continuing.');
      return;
    }
    setSizeError('');
    if (mode === 'bag') {
      onAddToBag(selectedSize, quantity);
    } else {
      onBuyNow(selectedSize, quantity);
    }
  };

  return (
    <section
      id="collection"
      className="border-t border-[#262523] bg-[#080808] py-24 md:py-32"
      aria-label="Product showcase and ordering"
    >
      <div className="mx-auto max-w-7xl px-6 md:px-10">
        {/* Main asymmetric 2-column gallery + sticky purchase module */}
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-16 lg:items-start">
          {/* Left: Editorial photography stage + thumbnail strip */}
          <div className="lg:col-span-7">
            <div className="relative overflow-hidden border border-[#262523] bg-[#111111] aspect-[4/5] max-h-[760px] w-full">
              <img
                key={activeImage.id}
                src={activeImage.src}
                alt={activeImage.alt}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover object-top transition-opacity duration-300"
              />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#080808]/90 via-[#080808]/30 to-transparent px-6 py-5">
                <p className="text-[11px] tracking-[0.16em] text-[#C8CCD2] uppercase">
                  {activeImage.label}
                </p>
                <p className="mt-1 max-w-lg text-[13px] leading-relaxed text-[#CFC9BE]">
                  {activeImage.caption}
                </p>
              </div>
            </div>

            {/* Thumbnail gallery selector */}
            <div
              className="mt-4 grid grid-cols-4 gap-3 sm:grid-cols-7"
              role="tablist"
              aria-label="Garment photography views"
            >
              {product.gallery.map((img) => {
                const isActive = img.id === activeImage.id;
                return (
                  <button
                    key={img.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveImageId(img.id)}
                    className={`group cursor-pointer overflow-hidden border transition-colors bg-[#111111] ${
                      isActive
                        ? 'border-[#E8E3D9]'
                        : 'border-[#262523] hover:border-[#A39D92]'
                    }`}
                  >
                    <div className="aspect-[3/4] w-full overflow-hidden">
                      <img
                        src={img.src}
                        alt={img.label}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className={`h-full w-full object-cover object-top transition-opacity ${
                          isActive ? 'opacity-100' : 'opacity-65 group-hover:opacity-95'
                        }`}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Contiguous sticky purchase module */}
          <div className="lg:col-span-5 lg:sticky lg:top-24 border border-[#262523] bg-[#111111] p-7 md:p-10">
            <p className="text-[12px] tracking-[0.14em] text-[#A39D92] uppercase">
              {product.category}
            </p>

            <h2 className="mt-3 font-serif text-[clamp(2rem,3vw,2.75rem)] font-medium leading-[1.08] text-[#E8E3D9]">
              {product.name}
            </h2>

            <div className="mt-5 flex items-baseline gap-3 border-b border-[#262523] pb-6">
              <span className="font-mono text-2xl font-medium tabular-nums text-[#E8E3D9]">
                {formatINR(unitPrice)}
              </span>
              <span className="text-[12px] tracking-[0.12em] text-[#A39D92] uppercase">
                INR
              </span>
            </div>

            <p className="mt-6 text-[15px] leading-[1.7] text-[#CFC9BE]">
              {product.fullDescription}
            </p>

            {/* Size selection */}
            <div className="mt-8">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-medium tracking-[0.14em] text-[#E8E3D9] uppercase">
                  Select Size
                </span>
                <button
                  type="button"
                  onClick={() => setSizeGuideOpen((prev) => !prev)}
                  className="cursor-pointer inline-flex items-center gap-1.5 text-[12px] text-[#A39D92] underline-offset-4 hover:text-[#E8E3D9] hover:underline"
                >
                  <Ruler className="h-3.5 w-3.5" />
                  Size Guide
                </button>
              </div>

              <div className="mt-3 grid grid-cols-5 gap-2.5" role="radiogroup" aria-label="Garment size">
                {product.sizes.map((option) => {
                  const isSelected = selectedSize === option.size;
                  return (
                    <button
                      key={option.size}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      disabled={!option.available}
                      onClick={() => handleSizeSelect(option.size, option.available)}
                      className={`h-12 cursor-pointer border text-[13px] font-mono font-medium transition-colors ${
                        !option.available
                          ? 'cursor-not-allowed border-[#262523] bg-[#0B0B0B] text-[#55524C] line-through'
                          : isSelected
                          ? 'border-[#E8E3D9] bg-[#E8E3D9] text-[#080808]'
                          : 'border-[#33312E] bg-[#080808] text-[#E8E3D9] hover:border-[#C8CCD2]'
                      }`}
                    >
                      {option.size}
                    </button>
                  );
                })}
              </div>

              {sizeError && (
                <p role="alert" className="mt-2.5 text-[13px] text-[#E2B5B5]">
                  {sizeError}
                </p>
              )}

              {sizeGuideOpen && (
                <div className="mt-4 border border-[#262523] bg-[#080808] p-4">
                  <div className="flex items-center justify-between border-b border-[#262523] pb-2">
                    <span className="text-[12px] tracking-[0.1em] text-[#E8E3D9] uppercase">
                      Garment Measurements (Inches)
                    </span>
                    <button
                      type="button"
                      onClick={() => setSizeGuideOpen(false)}
                      aria-label="Close size guide"
                      className="cursor-pointer text-[#A39D92] hover:text-[#E8E3D9]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-left text-[12px]">
                      <thead>
                        <tr className="border-b border-[#262523] text-[#A39D92]">
                          <th className="py-1.5 pr-3 font-medium">Size</th>
                          <th className="py-1.5 px-2 font-medium">Chest</th>
                          <th className="py-1.5 px-2 font-medium">Shoulder</th>
                          <th className="py-1.5 pl-2 font-medium">Length</th>
                        </tr>
                      </thead>
                      <tbody className="font-mono text-[#CFC9BE]">
                        {product.sizes.map((s) => (
                          <tr key={s.size} className="border-b border-[#1D1C1A] last:border-b-0">
                            <td className="py-1.5 pr-3 text-[#E8E3D9]">{s.size}</td>
                            <td className="py-1.5 px-2">{s.chestInches}</td>
                            <td className="py-1.5 px-2">{s.shoulderInches}</td>
                            <td className="py-1.5 pl-2">{s.lengthInches}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="mt-3 text-[11px] text-[#A39D92]">
                    Measured flat across the garment. For a relaxed layered fit over heavy shirts, size up.
                  </p>
                </div>
              )}
            </div>

            {/* Quantity selector */}
            <div className="mt-7">
              <span className="text-[12px] font-medium tracking-[0.14em] text-[#E8E3D9] uppercase">
                Quantity
              </span>
              <div className="mt-3 flex items-center justify-between border border-[#33312E] bg-[#080808]">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  disabled={quantity <= 1}
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="flex h-12 w-12 cursor-pointer items-center justify-center text-[#E8E3D9] transition-colors hover:bg-[#191919] disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="font-mono text-sm tabular-nums text-[#E8E3D9]">
                  {quantity}
                </span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  disabled={quantity >= product.maxQuantityPerOrder}
                  onClick={() =>
                    setQuantity((q) => Math.min(product.maxQuantityPerOrder, q + 1))
                  }
                  className="flex h-12 w-12 cursor-pointer items-center justify-center text-[#E8E3D9] transition-colors hover:bg-[#191919] disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Total calculation */}
            <div className="mt-7 flex items-center justify-between border-t border-[#262523] pt-5 text-sm">
              <span className="text-[#A39D92]">Subtotal</span>
              <span className="font-mono text-base tabular-nums text-[#E8E3D9]">
                {formatINR(unitPrice * quantity)} INR
              </span>
            </div>

            {/* Primary CTAs */}
            <div className="mt-6 flex flex-col gap-3">
              <button
                type="button"
                onClick={() => handleAction('bag')}
                className="w-full cursor-pointer border border-[#E8E3D9] bg-[#E8E3D9] py-3.5 text-[12px] font-medium tracking-[0.16em] text-[#080808] uppercase transition-colors hover:bg-[#C8CCD2]"
              >
                Add to Bag
              </button>
              <button
                type="button"
                onClick={() => handleAction('buy')}
                className="w-full cursor-pointer border border-[#C8CCD2]/45 bg-[#1D2D48]/35 py-3.5 text-[12px] font-medium tracking-[0.16em] text-[#E8E3D9] uppercase transition-colors hover:border-[#E8E3D9] hover:bg-[#1D2D48]/60"
              >
                Buy Now
              </button>
            </div>

            <p className="mt-5 text-[12px] leading-relaxed text-[#A39D92]">
              Pay securely via Credit/Debit Card, Netbanking, Wallets/EMI (Razorpay), Direct Bank Transfer, or Cash on Delivery. Complimentary insured delivery across India.
            </p>
          </div>
        </div>

        {/* Editorial 3-column craftsmanship macro studies */}
        <div id="craftsmanship" className="mt-28 border-t border-[#262523] pt-20">
          <div className="mb-12 flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="text-[12px] tracking-[0.16em] text-[#A39D92] uppercase">
                Close Studies
              </p>
              <h3 className="mt-2 font-serif text-3xl font-medium text-[#E8E3D9] md:text-4xl">
                Details of the Garment
              </h3>
            </div>
            <p className="max-w-md text-[14px] leading-relaxed text-[#A39D92]">
              Every view matches the exact garment reference: silver scrollwork, midnight-blue patterned waistcoat and cuffs, antique silver buttons, and extended split tails.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
            {craftsmanshipPlates.map((plate) => (
              <figure key={plate.id} className="group flex flex-col">
                <button
                  type="button"
                  onClick={() => {
                    setActiveImageId(plate.id);
                    document.getElementById('collection')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="cursor-pointer overflow-hidden border border-[#262523] bg-[#111111] aspect-[4/3] w-full text-left"
                >
                  <img
                    src={plate.src}
                    alt={plate.alt}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                </button>
                <figcaption className="mt-4">
                  <p className="font-serif text-xl font-medium text-[#E8E3D9]">
                    {plate.label}
                  </p>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-[#A39D92]">
                    {plate.caption}
                  </p>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
