export type GarmentSize = 'S' | 'M' | 'L' | 'XL' | 'XXL';

export type PaymentMethod =
  | 'RAZORPAY_CARD'
  | 'RAZORPAY_NETBANKING'
  | 'RAZORPAY_WALLET_EMI'
  | 'BANK_TRANSFER'
  | 'COD';

export type PaymentStatus =
  | 'PENDING_PAYMENT'
  | 'PAID'
  | 'COD_PENDING'
  | 'TRANSFER_SUBMITTED'
  | 'FAILED'
  | 'REFUNDED'
  | 'CANCELLED';

export type OrderStatus =
  | 'PENDING_PAYMENT'
  | 'AWAITING_APPROVAL'
  | 'APPROVED'
  | 'PROCESSING'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'REJECTED'
  | 'CANCELLED';

export interface SizeOption {
  size: GarmentSize;
  available: boolean;
  chestInches: string;
  shoulderInches: string;
  lengthInches: string;
}

export interface ProductDetailAccordionItem {
  id: string;
  title: string;
  paragraphs: string[];
}

export interface GalleryImage {
  id: string;
  src: string;
  alt: string;
  label: string;
  caption: string;
  aspect: 'portrait' | 'landscape';
}

export interface ProductConfig {
  slug: string;
  name: string;
  category: string;
  price: number;
  currency: 'INR';
  shortDescription: string;
  fullDescription: string;
  heroVideoUrl: string;
  heroPosterUrl: string;
  gallery: GalleryImage[];
  sizes: SizeOption[];
  maxQuantityPerOrder: number;
  details: ProductDetailAccordionItem[];
}

export interface BankTransferInfo {
  accountName: string;
  bankName: string;
  accountNumber: string;
  ifscCode: string;
  branch: string;
}

export interface PublicStoreConfig {
  storeName: string;
  supportEmail: string;
  supportPhone: string;
  atelierAddress: string;
  heroVideoUrl: string;
  siteUrl: string;
  instagramUrl: string;
  razorpayConfigured: boolean;
  razorpayKeyId: string;
  bankTransfer: BankTransferInfo;
  product: {
    id: number;
    slug: string;
    name: string;
    price: number;
    currency: string;
    description: string;
    active: boolean;
  };
}

export interface CartItem {
  productSlug: string;
  productName: string;
  size: GarmentSize;
  quantity: number;
  unitPrice: number;
  image: string;
}

export interface OrderSummaryDTO {
  id: number;
  orderNumber: string;
  customerName: string;
  email: string;
  phone: string;
  shippingAddress: string;
  city: string;
  state: string;
  pincode: string;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  approvedBy: string | null;
  approvedAt: string | null;
  adminNote: string | null;
  courierName: string | null;
  trackingNumber: string | null;
  createdAt: string;
  updatedAt: string;
  items: Array<{
    id: number;
    size: GarmentSize;
    quantity: number;
    unitPrice: number;
    productName: string;
  }>;
  payment: {
    id: number;
    paymentMethod: PaymentMethod;
    gatewayProvider: string;
    gatewayOrderId: string | null;
    gatewayPaymentId: string | null;
    transferReference: string | null;
    paymentStatus: PaymentStatus;
    submittedAt: string | null;
    verifiedAt: string | null;
    verifiedBy: string | null;
  } | null;
}

export interface AdminStatsDTO {
  totalOrders: number;
  awaitingApprovalCount: number;
  approvedOrdersCount: number;
  codOrdersCount: number;
  paidSalesInr: number;
  approvedPipelineInr: number;
}
