export const ADMIN_EMAIL = 'dinudadistribution@gmail.com';
export const DEFAULT_TRANSFER_PHONE = '0772624124';
export const BANNER_PATH = '/assets/aistudio/843736ac-688a-42af-8830-8c296645c013_8961f60d.webp';
export const LOGO_PATH = '/assets/aistudio/Gemini_Generated_Image_64546d99efc92c7e_35f02913.jpeg';

export const LIMITS = {
  NAME_MAX: 140,
  CATEGORY_MAX: 60,
  SKU_MAX: 40,
  DESCRIPTION_MAX: 2000,
  SPECS_MAX: 800,
  URL_MAX: 1024,
  IMAGE_DATA_MAX: 200000,
  MAX_IMAGES: 8,
  MAX_ORDER_ITEMS: 25,
  SUPPLIER_NAME_MAX: 120,
  PRIVATE_NOTE_MAX: 1000,
  CUSTOMER_NAME_MAX: 120,
  PHONE_MAX: 10,
  EMAIL_MAX: 160,
  ADDRESS_MAX: 400,
  CITY_MAX: 80,
  POSTAL_MAX: 20,
  NOTES_MAX: 500,
  TRANSFER_REF_MAX: 120,
} as const;

export type AccentTone = 'amber' | 'sky' | 'slate' | 'emerald' | 'indigo';
export type PaymentMethod = 'COD' | 'BANK_TRANSFER';
export type PaymentStatus = 'Pending (COD)' | 'Awaiting Transfer' | 'Paid' | 'Refunded';
export type OrderStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Packing'
  | 'Shipped'
  | 'Delivered'
  | 'Cancelled';

export interface Product {
  id: string;
  name: string;
  category: string;
  sku: string;
  description: string;
  price: number;
  compareAtPrice?: number;
  stock: number;
  images: string[];
  accentTone: AccentTone;
  featured: boolean;
  specs?: string;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export interface ProductPrivate {
  productId: string;
  supplierLink: string;
  supplierName: string;
  supplierCost: number;
  privateNote: string;
  updatedAt?: Date | null;
}

export interface ProductFormInput {
  id?: string;
  name: string;
  category: string;
  sku: string;
  description: string;
  price: number;
  compareAtPrice?: number;
  stock: number;
  images: string[];
  accentTone: AccentTone;
  featured: boolean;
  specs?: string;
  supplierLink: string;
  supplierName: string;
  supplierCost: number;
  privateNote: string;
}

export interface CartItem {
  productId: string;
  name: string;
  sku: string;
  price: number;
  image: string;
  accentTone: AccentTone;
  category: string;
  quantity: number;
  maxStock: number;
}

export interface OrderItem {
  productId: string;
  name: string;
  sku: string;
  image: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface Order {
  id: string;
  userId?: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  shippingAddress: string;
  city: string;
  postalCode: string;
  notes: string;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  transferReference: string;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export interface AdminNotification {
  id: string;
  orderId: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  shippingAddress: string;
  city: string;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  isRead: boolean;
  createdAt?: Date | null;
}

export interface StoreSettings {
  deliveryFee: number;
  freeDeliveryThreshold: number;
  transferPhone: string;
  bankInstructions: string;
  updatedAt?: Date | null;
}

export interface CheckoutInput {
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  shippingAddress: string;
  city: string;
  postalCode: string;
  notes: string;
  paymentMethod: PaymentMethod;
  transferReference: string;
  items: CartItem[];
  deliveryFee: number;
  freeDeliveryThreshold: number;
}

export interface OrderReceipt {
  orderId: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  shippingAddress: string;
  city: string;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  transferPhone: string;
  createdAtIso: string;
}

export const DEFAULT_SETTINGS: StoreSettings = {
  deliveryFee: 450,
  freeDeliveryThreshold: 15000,
  transferPhone: DEFAULT_TRANSFER_PHONE,
  bankInstructions:
    'For Bank Transfer orders, call or WhatsApp 0772624124 to receive bank account details and send your transfer slip for fast confirmation.',
};
