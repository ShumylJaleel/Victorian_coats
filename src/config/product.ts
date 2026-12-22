import type { ProductConfig } from '../types/store.ts';

const envVideoUrl =
  typeof import.meta !== 'undefined' && import.meta.env?.VITE_HERO_VIDEO_URL
    ? String(import.meta.env.VITE_HERO_VIDEO_URL)
    : undefined;

export const HOUSE_CONTACT = {
  storeName: 'Maison Vane',
  supportEmail: '[your-support-email@example.com]',
  supportPhone: '[+91 XXXXX XXXXX]',
  atelierAddress: '[Your Business / Atelier Address, City, State, PIN Code]',
  instagramUrl: 'https://instagram.com',
  hours: '[Your Support Hours, e.g. Mon – Sat, 10:00 AM – 7:00 PM IST]',
};

export const PAYMENT_METHOD_LABELS: Record<string, { label: string; short: string; description: string }> = {
  RAZORPAY_CARD: {
    label: 'Credit / Debit Card',
    short: 'Card (Razorpay)',
    description: 'Visa, Mastercard, RuPay, and American Express secured via Razorpay.',
  },
  RAZORPAY_NETBANKING: {
    label: 'Netbanking',
    short: 'Netbanking (Razorpay)',
    description: 'Pay directly through HDFC, ICICI, SBI, Axis, Kotak, and 50+ Indian banks.',
  },
  RAZORPAY_WALLET_EMI: {
    label: 'Wallets, EMI & Pay Later',
    short: 'Wallets / EMI (Razorpay)',
    description: 'Flexible EMI plans, leading wallets, and instant pay-later options via Razorpay.',
  },
  BANK_TRANSFER: {
    label: 'Direct Bank Transfer (NEFT / IMPS / RTGS)',
    short: 'Bank Transfer',
    description: 'Direct transfer ideal for ₹9,500+ high-value orders with no QR transaction cap.',
  },
  COD: {
    label: 'Cash on Delivery (COD)',
    short: 'Cash on Delivery',
    description: 'Pay ₹9,500 in cash or card at your doorstep upon delivery after admin approval.',
  },
};

export const PRODUCT_CONFIG: ProductConfig = {
  slug: 'the-victorian-gothic-tailcoat',
  name: 'The Victorian Gothic Tailcoat',
  category: 'Luxury Victorian / Gothic Menswear',
  price: 9500,
  currency: 'INR',
  shortDescription:
    'Black tailored tailcoat featuring silver ornamental embroidery, a midnight-blue patterned waistcoat front, matching embroidered cuffs, antique silver buttons, and extended split tails.',
  fullDescription:
    'An expression of timeless Victorian elegance. A meticulously detailed black tailcoat featuring intricate silver ornamental embroidery, midnight-blue patterned detailing, elegant extended tails, and a commanding silhouette. Designed for those who appreciate individuality, aristocratic aesthetics, and timeless craftsmanship.',
  heroVideoUrl: envVideoUrl || '/videos/hero-tailcoat.mp4',
  heroPosterUrl: '/images/hero-poster.jpg',
  maxQuantityPerOrder: 5,
  gallery: [
    {
      id: 'front',
      src: '/images/tailcoat-front.jpg',
      alt: 'The Victorian Gothic Tailcoat front view showing silver scroll embroidery and midnight-blue waistcoat',
      label: 'Front View',
      caption:
        'Full front silhouette with symmetrical silver ornamental scrollwork, piped edge trim, and midnight-blue patterned waistcoat front.',
      aspect: 'portrait',
    },
    {
      id: 'back',
      src: '/images/tailcoat-back.jpg',
      alt: 'Back view of The Victorian Gothic Tailcoat displaying silver crest embroidery and twin waist buttons',
      label: 'Back View',
      caption:
        'Structured back panel accented with a silver ornamental crest motif, twin waist buttons, and extended split tails.',
      aspect: 'portrait',
    },
    {
      id: 'embroidery',
      src: '/images/detail-embroidery.jpg',
      alt: 'Macro close-up of silver ornamental embroidery and piped collar edge',
      label: 'Embroidery',
      caption:
        'Raised silver ornamental scroll embroidery framed by crisp silver edge piping along the collar and placket.',
      aspect: 'landscape',
    },
    {
      id: 'waistcoat',
      src: '/images/detail-waistcoat.jpg',
      alt: 'Close-up of midnight-blue patterned waistcoat front and antique silver engraved buttons',
      label: 'Waistcoat',
      caption:
        'Contrast midnight-blue patterned waistcoat panel fastened with engraved antique-silver buttons.',
      aspect: 'landscape',
    },
    {
      id: 'cuffs',
      src: '/images/detail-cuffs.jpg',
      alt: 'Detail of midnight-blue patterned sleeve cuff with three antique silver buttons',
      label: 'Cuffs',
      caption:
        'Deep turned-back midnight-blue patterned cuffs trimmed in silver piping and finished with three decorative buttons.',
      aspect: 'portrait',
    },
    {
      id: 'editorial',
      src: '/images/editorial-threequarter.jpg',
      alt: 'Three-quarter editorial portrait wearing The Victorian Gothic Tailcoat',
      label: 'Worn Study',
      caption:
        'High-stance collared profile layered with the structured front waistcoat and tapered sleeve line.',
      aspect: 'portrait',
    },
    {
      id: 'movement',
      src: '/images/editorial-silhouette.jpg',
      alt: 'Full-length silhouette in motion demonstrating extended split tails',
      label: 'Silhouette',
      caption:
        'Extended cutaway split tails drafted for sweeping drape and composed presence in motion.',
      aspect: 'portrait',
    },
  ],
  sizes: [
    { size: 'S', available: true, chestInches: '38"', shoulderInches: '17.0"', lengthInches: '44"' },
    { size: 'M', available: true, chestInches: '40"', shoulderInches: '17.75"', lengthInches: '45"' },
    { size: 'L', available: true, chestInches: '42"', shoulderInches: '18.5"', lengthInches: '46"' },
    { size: 'XL', available: true, chestInches: '44"', shoulderInches: '19.25"', lengthInches: '47"' },
    { size: 'XXL', available: true, chestInches: '46"', shoulderInches: '20.0"', lengthInches: '48"' },
  ],
  details: [
    {
      id: 'craftsmanship',
      title: 'Design & Craftsmanship',
      paragraphs: [
        'Drafted around a structured black Victorian cutaway body with symmetrical silver ornamental scroll embroidery down both front panels and a matching silver crest motif across the upper back.',
        'Contrasting midnight-blue patterned brocade panels frame the built-in waistcoat front and deep turned-back sleeve cuffs, finished with continuous silver edge piping and engraved antique-silver shank buttons.',
      ],
    },
    {
      id: 'fabric',
      title: 'Fabric & Construction',
      paragraphs: [
        'Tailored from heavyweight 320 GSM matte-black wool-blend suiting twill for crisp structure and drape, paired with a smooth breathable satin interior lining across the body and sleeves.',
        'Reinforced shoulder pads, internal chest canvas stabilization, and dense metallic-thread embroidery ensure the collar, front placket, and split tails retain their architectural silhouette across repeated wear.',
      ],
    },
    {
      id: 'fit',
      title: 'Fit & Silhouette',
      paragraphs: [
        'Sculpted waisted torso with a sharp tailored shoulder, high-stance stand collar, and extended split tails cut to fall cleanly below the knee.',
        'True to standard Indian & UK chest tailoring in sizes S (38") through XXL (46"). For layering over a heavier dress shirt or cravat, select your usual jacket size.',
      ],
    },
    {
      id: 'care',
      title: 'Care Instructions',
      paragraphs: [
        'Specialist dry clean only. Inform your cleaner to protect the antique-silver buttons and avoid high-heat direct pressing across the silver embroidery and midnight-blue brocade panels.',
        'Use gentle vertical steam from the reverse side between wears and store on a wide contoured wooden hanger inside the included breathable cotton garment bag.',
      ],
    },
    {
      id: 'shipping',
      title: 'Shipping & Delivery',
      paragraphs: [
        'Every garment undergoes final pressing, embroidery inspection, and archival box packaging prior to dispatch. Complimentary insured courier delivery is included across India.',
        'Orders are reviewed and approved by our atelier team within 1 business day. Standard dispatch occurs within 48 hours of approval, with estimated delivery of 3–5 business days for major metros and 5–7 business days nationwide.',
      ],
    },
    {
      id: 'returns',
      title: 'Returns & Exchanges',
      paragraphs: [
        'We offer a 7-day size exchange window from the date of delivery for unworn garments with original tags, buttons, and garment packaging intact.',
        'Returns due to transit damage or manufacturing defects are replaced or refunded in full via your original payment method after inspection. Contact our support email with your order number to initiate an exchange.',
      ],
    },
  ],
};

export const STORE_POLICIES = {
  shipping: {
    title: 'Shipping Policy',
    body: [
      'Every order is dispatched in a rigid archival box with a breathable cotton garment cover via insured pan-India courier service at no extra charge.',
      'All orders—whether settled online via Razorpay (Cards, Netbanking, Wallets/EMI), Direct Bank Transfer, or Cash on Delivery—enter our atelier approval queue before dispatch. Approved orders ship within 48 business hours, arriving in 3–5 business days across metros and 5–7 business days across other serviceable PIN codes.',
    ],
  },
  returns: {
    title: 'Return & Exchange Policy',
    body: [
      'Unworn garments in original condition with tags and archival packaging attached qualify for a one-time size exchange within 7 calendar days of delivery.',
      'Damaged or incorrect items are eligible for complimentary replacement or a full refund issued back to the original Razorpay payment source or verified bank account within 5–7 business days of return inspection.',
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    body: [
      'Customer contact and delivery details (full name, phone number, email address, street address, city, state, and PIN code) are used exclusively to process orders, coordinate courier delivery, and provide client support.',
      'Online card, netbanking, and wallet transactions are processed directly on Razorpay’s PCI-DSS compliant servers; Maison Vane never stores card numbers, CVVs, or banking credentials. Order lookup links are protected with cryptographic access tokens.',
    ],
  },
  terms: {
    title: 'Terms & Conditions',
    body: [
      'All prices are displayed in Indian Rupees (INR) inclusive of applicable taxes. Order totals are always computed and validated server-side from the official garment price of ₹9,500 per coat.',
      'Every order requires final confirmation and approval by our atelier administration team prior to dispatch. Maison Vane reserves the right to decline or refund unverified, duplicate, or unserviceable orders.',
    ],
  },
};

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}
