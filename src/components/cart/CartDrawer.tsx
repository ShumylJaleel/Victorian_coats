import { Minus, Plus, Trash2, X } from 'lucide-react';
import { formatINR } from '../../config/product.ts';
import type { CartItem, GarmentSize } from '../../types/store.ts';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  onClose: () => void;
  onUpdateQuantity: (size: GarmentSize, quantity: number) => void;
  onRemoveItem: (size: GarmentSize) => void;
  onProceedToCheckout: () => void;
}

export function CartDrawer({
  open,
  items,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onProceedToCheckout,
}: CartDrawerProps) {
  if (!open) return null;

  const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping bag"
    >
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close shopping bag"
        onClick={onClose}
        className="fixed inset-0 cursor-pointer bg-black/70 backdrop-blur-[2px]"
      />

      {/* Slide-out panel */}
      <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-[#262523] bg-[#0F0F0F]">
        <div className="flex items-center justify-between border-b border-[#262523] px-6 py-5">
          <div>
            <h2 className="font-serif text-2xl font-medium text-[#E8E3D9]">Your Bag</h2>
            <p className="text-[12px] text-[#A39D92]">
              {items.reduce((acc, i) => acc + i.quantity, 0)} garment(s) selected
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bag"
            className="cursor-pointer p-2 text-[#A39D92] transition-colors hover:text-[#E8E3D9]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-6">
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <p className="font-serif text-2xl text-[#E8E3D9]">Your bag is empty</p>
              <p className="mt-2 max-w-xs text-sm text-[#A39D92]">
                Select a size (S–XXL) from the tailcoat showcase to begin your order.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-6 cursor-pointer border border-[#E8E3D9]/40 px-6 py-2.5 text-[12px] tracking-[0.14em] text-[#E8E3D9] uppercase transition-colors hover:border-[#E8E3D9]"
              >
                Return to Collection
              </button>
            </div>
          ) : (
            <ul className="space-y-6">
              {items.map((item) => (
                <li
                  key={item.size}
                  className="flex gap-4 border-b border-[#262523] pb-6 last:border-b-0"
                >
                  <div className="h-28 w-20 shrink-0 overflow-hidden border border-[#262523] bg-[#161616]">
                    <img
                      src={item.image}
                      alt={`${item.productName} size ${item.size}`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover object-top"
                    />
                  </div>
                  <div className="flex flex-1 flex-col justify-between">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-serif text-lg leading-snug text-[#E8E3D9]">
                          {item.productName}
                        </p>
                        <p className="mt-1 text-[12px] text-[#A39D92]">
                          Size <span className="font-mono text-[#E8E3D9]">{item.size}</span>
                          <span aria-hidden="true" className="mx-1.5">·</span>
                          <span className="font-mono tabular-nums">{formatINR(item.unitPrice)}</span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.size)}
                        aria-label={`Remove size ${item.size}`}
                        className="cursor-pointer p-1 text-[#A39D92] transition-colors hover:text-[#E2B5B5]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-4 flex items-center justify-between">
                      <div className="flex items-center border border-[#33312E] bg-[#080808]">
                        <button
                          type="button"
                          aria-label="Decrease quantity"
                          onClick={() =>
                            item.quantity <= 1
                              ? onRemoveItem(item.size)
                              : onUpdateQuantity(item.size, item.quantity - 1)
                          }
                          className="flex h-8 w-8 cursor-pointer items-center justify-center text-[#E8E3D9] hover:bg-[#191919]"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-8 text-center font-mono text-xs tabular-nums text-[#E8E3D9]">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          aria-label="Increase quantity"
                          disabled={item.quantity >= 5}
                          onClick={() => onUpdateQuantity(item.size, item.quantity + 1)}
                          className="flex h-8 w-8 cursor-pointer items-center justify-center text-[#E8E3D9] hover:bg-[#191919] disabled:opacity-35"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                      <span className="font-mono text-sm tabular-nums text-[#E8E3D9]">
                        {formatINR(item.unitPrice * item.quantity)}
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {items.length > 0 && (
          <div className="border-t border-[#262523] bg-[#111111] px-6 py-6 space-y-4">
            <div className="space-y-2 text-sm">
              <div className="flex justify-between text-[#A39D92]">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums text-[#E8E3D9]">
                  {formatINR(subtotal)}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#262523] pt-3 text-base text-[#E8E3D9]">
                <span>Final Payable Amount</span>
                <span className="font-mono tabular-nums font-medium">
                  {formatINR(subtotal)} INR
                </span>
              </div>
            </div>
            <p className="text-[11px] leading-relaxed text-[#A39D92]">
              Complimentary insured shipping across India. Pay by Card, Netbanking, Wallets/EMI, Bank Transfer, or Cash on Delivery.
            </p>
            <button
              type="button"
              onClick={onProceedToCheckout}
              className="w-full cursor-pointer bg-[#E8E3D9] py-3.5 text-[12px] font-medium tracking-[0.16em] text-[#080808] uppercase transition-colors hover:bg-[#C8CCD2]"
            >
              Proceed to Checkout
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
