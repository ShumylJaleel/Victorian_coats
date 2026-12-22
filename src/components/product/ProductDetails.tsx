import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { ProductDetailAccordionItem } from '../../types/store.ts';

interface ProductDetailsProps {
  items: ProductDetailAccordionItem[];
}

export function ProductDetails({ items }: ProductDetailsProps) {
  const [openId, setOpenId] = useState<string>(items[0]?.id || '');

  return (
    <section
      id="details"
      className="border-t border-[#262523] bg-[#0D0D0D] py-24 md:py-28"
      aria-label="Product specifications and care"
    >
      <div className="mx-auto max-w-4xl px-6 md:px-10">
        <div className="mb-12">
          <p className="text-[12px] tracking-[0.16em] text-[#A39D92] uppercase">
            Specifications
          </p>
          <h2 className="mt-2 font-serif text-3xl font-medium text-[#E8E3D9] md:text-4xl">
            Garment Information
          </h2>
        </div>

        <div className="border-t border-[#262523]">
          {items.map((item, idx) => {
            const isOpen = openId === item.id;
            return (
              <div key={item.id} className="border-b border-[#262523]">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={`detail-panel-${item.id}`}
                  onClick={() => setOpenId(isOpen ? '' : item.id)}
                  className="flex w-full cursor-pointer items-center justify-between gap-6 py-6 text-left transition-colors hover:text-[#FFFFFF]"
                >
                  <span className="flex items-baseline gap-4">
                    <span className="font-mono text-xs tabular-nums text-[#A39D92]">
                      0{idx + 1}.
                    </span>
                    <span className="font-serif text-2xl font-medium text-[#E8E3D9]">
                      {item.title}
                    </span>
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#C8CCD2] transition-transform duration-200 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {isOpen && (
                  <div
                    id={`detail-panel-${item.id}`}
                    className="pb-7 pl-0 md:pl-10 pr-4 space-y-3 text-[15px] leading-[1.7] text-[#CFC9BE]"
                  >
                    {item.paragraphs.map((paragraph, pIdx) => (
                      <p key={pIdx}>{paragraph}</p>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
