import { useState } from 'react';
import { X } from 'lucide-react';
import { HOUSE_CONTACT, STORE_POLICIES } from '../config/product.ts';
import type { PublicStoreConfig } from '../types/store.ts';
import type { AppView } from './Header.tsx';

interface FooterProps {
  config: PublicStoreConfig | null;
  onNavigate: (view: AppView, sectionId?: string) => void;
}

type PolicyKey = keyof typeof STORE_POLICIES;

export function Footer({ config, onNavigate }: FooterProps) {
  const [activePolicy, setActivePolicy] = useState<PolicyKey | null>(null);
  const storeName = config?.storeName || HOUSE_CONTACT.storeName;
  const supportEmail = config?.supportEmail || HOUSE_CONTACT.supportEmail;
  const supportPhone = config?.supportPhone || HOUSE_CONTACT.supportPhone;
  const atelierAddress = config?.atelierAddress || HOUSE_CONTACT.atelierAddress;
  const instagramUrl = config?.instagramUrl || HOUSE_CONTACT.instagramUrl;

  return (
    <footer className="border-t border-[#262523] bg-[#080808] text-[#A39D92]">
      <div className="mx-auto max-w-7xl px-6 py-16 md:px-10 md:py-20">
        <div className="grid grid-cols-1 gap-12 md:grid-cols-12">
          {/* Store identity */}
          <div className="md:col-span-5">
            <p className="font-serif text-2xl font-medium tracking-[0.12em] text-[#E8E3D9]">
              {storeName}
            </p>
            <p className="mt-4 max-w-sm text-sm leading-relaxed">
              Independent menswear house dedicated exclusively to The Victorian Gothic Tailcoat.
            </p>
            <div className="mt-5 space-y-1.5 text-sm">
              <p className="text-[#CFC9BE]">{atelierAddress}</p>
              <p>
                Email:{' '}
                {supportEmail.startsWith('[') ? (
                  <span className="text-[#CFC9BE]">{supportEmail}</span>
                ) : (
                  <a
                    href={`mailto:${supportEmail}`}
                    className="text-[#E8E3D9] underline-offset-4 hover:underline"
                  >
                    {supportEmail}
                  </a>
                )}
              </p>
              <p>
                Phone:{' '}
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
              <p className="pt-1 text-xs text-[#7D786F]">{HOUSE_CONTACT.hours}</p>
            </div>
          </div>

          {/* Policies */}
          <div className="md:col-span-4">
            <p className="text-[12px] tracking-[0.14em] text-[#E8E3D9] uppercase">
              Policies
            </p>
            <ul className="mt-4 space-y-2.5 text-sm">
              {(Object.keys(STORE_POLICIES) as PolicyKey[]).map((key) => (
                <li key={key}>
                  <button
                    type="button"
                    onClick={() => setActivePolicy(key)}
                    className="cursor-pointer transition-colors hover:text-[#E8E3D9]"
                  >
                    {STORE_POLICIES[key].title}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Navigation */}
          <div className="md:col-span-3">
            <p className="text-[12px] tracking-[0.14em] text-[#E8E3D9] uppercase">
              House
            </p>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('order')}
                  className="cursor-pointer transition-colors hover:text-[#E8E3D9]"
                >
                  Track Order
                </button>
              </li>
              <li>
                <a
                  href={instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="transition-colors hover:text-[#E8E3D9]"
                >
                  Instagram
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('admin')}
                  className="cursor-pointer transition-colors hover:text-[#E8E3D9]"
                >
                  Admin Console
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-14 flex flex-col items-start justify-between gap-4 border-t border-[#262523] pt-8 text-[12px] sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} {storeName}. All rights reserved.</p>
          <p>The Victorian Gothic Tailcoat · ₹9,500 INR · Razorpay, Bank Transfer & COD</p>
        </div>
      </div>

      {/* Accessible policy dialog */}
      {activePolicy && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-6"
          role="dialog"
          aria-modal="true"
          aria-label={STORE_POLICIES[activePolicy].title}
        >
          <button
            type="button"
            aria-label="Close policy dialog"
            onClick={() => setActivePolicy(null)}
            className="fixed inset-0 cursor-pointer bg-black/75 backdrop-blur-[2px]"
          />
          <div className="relative z-10 w-full max-w-lg border border-[#262523] bg-[#111111] p-8">
            <div className="flex items-start justify-between gap-4 border-b border-[#262523] pb-4">
              <h3 className="font-serif text-2xl font-medium text-[#E8E3D9]">
                {STORE_POLICIES[activePolicy].title}
              </h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setActivePolicy(null)}
                className="cursor-pointer p-1 text-[#A39D92] hover:text-[#E8E3D9]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-5 space-y-4 text-sm leading-[1.7] text-[#CFC9BE]">
              {STORE_POLICIES[activePolicy].body.map((paragraph, idx) => (
                <p key={idx}>{paragraph}</p>
              ))}
            </div>
            <div className="mt-7 flex justify-end">
              <button
                type="button"
                onClick={() => setActivePolicy(null)}
                className="cursor-pointer border border-[#E8E3D9]/35 px-5 py-2 text-[12px] tracking-[0.12em] text-[#E8E3D9] uppercase hover:border-[#E8E3D9]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </footer>
  );
}
