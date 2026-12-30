import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { generateOrderNumber, generateSafeId, isSafeImageSrc } from '../lib/format';
import { STARTER_PRODUCTS } from '../lib/seedData';
import {
  DEFAULT_SETTINGS,
  LIMITS,
  type AdminNotification,
  type CheckoutInput,
  type Order,
  type OrderItem,
  type OrderReceipt,
  type OrderStatus,
  type PaymentStatus,
  type Product,
  type ProductFormInput,
  type ProductPrivate,
  type StoreSettings,
} from '../types';

function toDate(value: unknown): Date | null {
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;
  return null;
}

function clamp(str: string, maxLen: number): string {
  return str.trim().slice(0, maxLen);
}

function sanitizeImageUrls(urls: string[]): string[] {
  return urls
    .map((u) => u.trim())
    .filter((u) => isSafeImageSrc(u) && u.length <= LIMITS.IMAGE_DATA_MAX)
    .slice(0, LIMITS.MAX_IMAGES);
}

function mapProduct(id: string, data: Record<string, unknown>): Product {
  const images = Array.isArray(data.images)
    ? data.images.filter((x): x is string => typeof x === 'string')
    : [];
  return {
    id,
    name: typeof data.name === 'string' ? data.name : '',
    category: typeof data.category === 'string' ? data.category : 'General',
    sku: typeof data.sku === 'string' ? data.sku : '',
    description: typeof data.description === 'string' ? data.description : '',
    price: typeof data.price === 'number' ? data.price : 0,
    compareAtPrice:
      typeof data.compareAtPrice === 'number' ? data.compareAtPrice : undefined,
    stock: typeof data.stock === 'number' ? Math.max(0, Math.floor(data.stock)) : 0,
    images,
    accentTone:
      data.accentTone === 'amber' ||
      data.accentTone === 'sky' ||
      data.accentTone === 'slate' ||
      data.accentTone === 'emerald' ||
      data.accentTone === 'indigo'
        ? data.accentTone
        : 'amber',
    featured: Boolean(data.featured),
    specs: typeof data.specs === 'string' ? data.specs : undefined,
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapOrder(id: string, data: Record<string, unknown>): Order {
  const items = Array.isArray(data.items) ? (data.items as OrderItem[]) : [];
  return {
    id,
    orderNumber: typeof data.orderNumber === 'string' ? data.orderNumber : id,
    customerName: typeof data.customerName === 'string' ? data.customerName : '',
    customerPhone: typeof data.customerPhone === 'string' ? data.customerPhone : '',
    customerEmail: typeof data.customerEmail === 'string' ? data.customerEmail : '',
    shippingAddress: typeof data.shippingAddress === 'string' ? data.shippingAddress : '',
    city: typeof data.city === 'string' ? data.city : '',
    postalCode: typeof data.postalCode === 'string' ? data.postalCode : '',
    notes: typeof data.notes === 'string' ? data.notes : '',
    items,
    subtotal: typeof data.subtotal === 'number' ? data.subtotal : 0,
    deliveryFee: typeof data.deliveryFee === 'number' ? data.deliveryFee : 0,
    total: typeof data.total === 'number' ? data.total : 0,
    paymentMethod: data.paymentMethod === 'BANK_TRANSFER' ? 'BANK_TRANSFER' : 'COD',
    paymentStatus: (data.paymentStatus as PaymentStatus) || 'Pending (COD)',
    orderStatus: (data.orderStatus as OrderStatus) || 'Pending',
    transferReference:
      typeof data.transferReference === 'string' ? data.transferReference : '',
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapNotification(id: string, data: Record<string, unknown>): AdminNotification {
  const items = Array.isArray(data.items) ? (data.items as OrderItem[]) : [];
  return {
    id,
    orderId: typeof data.orderId === 'string' ? data.orderId : '',
    orderNumber: typeof data.orderNumber === 'string' ? data.orderNumber : '',
    customerName: typeof data.customerName === 'string' ? data.customerName : '',
    customerPhone: typeof data.customerPhone === 'string' ? data.customerPhone : '',
    customerEmail: typeof data.customerEmail === 'string' ? data.customerEmail : '',
    shippingAddress: typeof data.shippingAddress === 'string' ? data.shippingAddress : '',
    city: typeof data.city === 'string' ? data.city : '',
    items,
    subtotal: typeof data.subtotal === 'number' ? data.subtotal : 0,
    deliveryFee: typeof data.deliveryFee === 'number' ? data.deliveryFee : 0,
    total: typeof data.total === 'number' ? data.total : 0,
    paymentMethod: data.paymentMethod === 'BANK_TRANSFER' ? 'BANK_TRANSFER' : 'COD',
    paymentStatus: (data.paymentStatus as PaymentStatus) || 'Pending (COD)',
    isRead: Boolean(data.isRead),
    createdAt: toDate(data.createdAt),
  };
}

export function subscribeProducts(
  onData: (products: Product[]) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  const q = query(collection(db, 'products'), orderBy('createdAt', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => mapProduct(d.id, d.data()));
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, 'products');
      } catch {
        // Error already logged with context
      }
    },
  );
}

export async function fetchStoreSettings(): Promise<StoreSettings> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'store'));
    if (!snap.exists()) return DEFAULT_SETTINGS;
    const data = snap.data();
    return {
      deliveryFee:
        typeof data.deliveryFee === 'number'
          ? data.deliveryFee
          : DEFAULT_SETTINGS.deliveryFee,
      freeDeliveryThreshold:
        typeof data.freeDeliveryThreshold === 'number'
          ? data.freeDeliveryThreshold
          : DEFAULT_SETTINGS.freeDeliveryThreshold,
      transferPhone:
        typeof data.transferPhone === 'string'
          ? data.transferPhone
          : DEFAULT_SETTINGS.transferPhone,
      bankInstructions:
        typeof data.bankInstructions === 'string'
          ? data.bankInstructions
          : DEFAULT_SETTINGS.bankInstructions,
      updatedAt: toDate(data.updatedAt),
    };
  } catch (error) {
    console.warn('Using default store settings:', error);
    return DEFAULT_SETTINGS;
  }
}

export async function saveStoreSettings(settings: Omit<StoreSettings, 'updatedAt'>) {
  const path = 'settings/store';
  try {
    await setDoc(doc(db, 'settings', 'store'), {
      deliveryFee: Math.max(0, Math.min(100000, Math.round(settings.deliveryFee))),
      freeDeliveryThreshold: Math.max(
        0,
        Math.min(10000000, Math.round(settings.freeDeliveryThreshold)),
      ),
      transferPhone: settings.transferPhone.replace(/\D/g, '').slice(0, 10),
      bankInstructions: clamp(settings.bankInstructions, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchProductPrivateMap(): Promise<Record<string, ProductPrivate>> {
  const path = 'productPrivate';
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    const map: Record<string, ProductPrivate> = {};
    for (const d of snap.docs) {
      const data = d.data();
      map[d.id] = {
        productId: d.id,
        supplierLink: typeof data.supplierLink === 'string' ? data.supplierLink : '',
        supplierName: typeof data.supplierName === 'string' ? data.supplierName : '',
        supplierCost: typeof data.supplierCost === 'number' ? data.supplierCost : 0,
        privateNote: typeof data.privateNote === 'string' ? data.privateNote : '',
        updatedAt: toDate(data.updatedAt),
      };
    }
    return map;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveProductWithPrivate(input: ProductFormInput): Promise<string> {
  const isEdit = Boolean(input.id);
  const productId = input.id ? input.id : generateSafeId('hb');
  const productRef = doc(db, 'products', productId);
  const privateRef = doc(db, 'productPrivate', productId);

  const sanitizedPrice = Math.max(0, Math.min(100000000, Math.round(input.price)));
  const sanitizedStock = Math.max(0, Math.min(1000000, Math.floor(input.stock)));
  const sanitizedImages = sanitizeImageUrls(input.images);

  const publicPayload: Record<string, unknown> = {
    name: clamp(input.name, LIMITS.NAME_MAX),
    category: clamp(input.category || 'General', LIMITS.CATEGORY_MAX),
    sku: clamp(input.sku || productId.toUpperCase(), LIMITS.SKU_MAX),
    description: clamp(input.description, LIMITS.DESCRIPTION_MAX),
    price: sanitizedPrice,
    stock: sanitizedStock,
    images: sanitizedImages,
    accentTone: input.accentTone,
    featured: Boolean(input.featured),
    updatedAt: serverTimestamp(),
  };

  if (
    typeof input.compareAtPrice === 'number' &&
    Number.isFinite(input.compareAtPrice) &&
    input.compareAtPrice > sanitizedPrice
  ) {
    publicPayload.compareAtPrice = Math.round(input.compareAtPrice);
  }

  if (input.specs && input.specs.trim()) {
    publicPayload.specs = clamp(input.specs, LIMITS.SPECS_MAX);
  }

  const privatePayload = {
    productId,
    supplierLink: clamp(input.supplierLink, LIMITS.URL_MAX),
    supplierName: clamp(input.supplierName, LIMITS.SUPPLIER_NAME_MAX),
    supplierCost: Math.max(0, Math.min(100000000, Math.round(input.supplierCost || 0))),
    privateNote: clamp(input.privateNote, LIMITS.PRIVATE_NOTE_MAX),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    if (isEdit) {
      batch.update(productRef, publicPayload);
    } else {
      batch.set(productRef, {
        ...publicPayload,
        createdAt: serverTimestamp(),
      });
    }
    batch.set(privateRef, privatePayload);
    await batch.commit();
    return productId;
  } catch (error) {
    handleFirestoreError(
      error,
      isEdit ? OperationType.UPDATE : OperationType.CREATE,
      `products/${productId}`,
    );
  }
}

export async function updateProductQuickFields(
  productId: string,
  updates: { price: number; stock: number },
) {
  try {
    await updateDoc(doc(db, 'products', productId), {
      price: Math.max(0, Math.min(100000000, Math.round(updates.price))),
      stock: Math.max(0, Math.min(1000000, Math.floor(updates.stock))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `products/${productId}`);
  }
}

export async function deleteProductWithPrivate(productId: string) {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'products', productId));
    batch.delete(doc(db, 'productPrivate', productId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `products/${productId}`);
  }
}

export async function seedStarterCatalog() {
  try {
    const batch = writeBatch(db);
    for (const item of STARTER_PRODUCTS) {
      const id = item.id || generateSafeId('hb');
      const productPayload: Record<string, unknown> = {
        name: clamp(item.name, LIMITS.NAME_MAX),
        category: clamp(item.category, LIMITS.CATEGORY_MAX),
        sku: clamp(item.sku, LIMITS.SKU_MAX),
        description: clamp(item.description, LIMITS.DESCRIPTION_MAX),
        price: Math.round(item.price),
        stock: Math.floor(item.stock),
        images: sanitizeImageUrls(item.images),
        accentTone: item.accentTone,
        featured: item.featured,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (item.compareAtPrice) {
        productPayload.compareAtPrice = Math.round(item.compareAtPrice);
      }
      if (item.specs) {
        productPayload.specs = clamp(item.specs, LIMITS.SPECS_MAX);
      }

      batch.set(doc(db, 'products', id), productPayload);
      batch.set(doc(db, 'productPrivate', id), {
        productId: id,
        supplierLink: clamp(item.supplierLink, LIMITS.URL_MAX),
        supplierName: clamp(item.supplierName, LIMITS.SUPPLIER_NAME_MAX),
        supplierCost: Math.round(item.supplierCost),
        privateNote: clamp(item.privateNote, LIMITS.PRIVATE_NOTE_MAX),
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'settings', 'store'), {
      deliveryFee: DEFAULT_SETTINGS.deliveryFee,
      freeDeliveryThreshold: DEFAULT_SETTINGS.freeDeliveryThreshold,
      transferPhone: DEFAULT_SETTINGS.transferPhone,
      bankInstructions: DEFAULT_SETTINGS.bankInstructions,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'products');
  }
}

export async function placeOrderAtomic(
  input: CheckoutInput,
  transferPhone: string,
): Promise<OrderReceipt> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Please sign in with your account to place an order.');
  }
  const cleanPhone = input.customerPhone.replace(/\D/g, '').slice(0, 10);
  if (!/^\d{10}$/.test(cleanPhone)) {
    throw new Error('Please enter a valid 10-digit phone number.');
  }
  if (input.items.length === 0) {
    throw new Error('Your cart is empty.');
  }
  if (input.items.length > LIMITS.MAX_ORDER_ITEMS) {
    throw new Error('Too many distinct items in one order.');
  }

  const orderId = generateSafeId('ord');
  const notificationId = generateSafeId('ntf');
  const orderNumber = generateOrderNumber();

  try {
    const receipt = await runTransaction(db, async (tx) => {
      const orderItems: OrderItem[] = [];
      let subtotal = 0;

      // Read all referenced product docs first (Firestore transaction requirement)
      const productSnaps = await Promise.all(
        input.items.map(async (cartItem) => {
          const ref = doc(db, 'products', cartItem.productId);
          const snap = await tx.get(ref);
          return { cartItem, ref, snap };
        }),
      );

      for (const { cartItem, ref, snap } of productSnaps) {
        if (!snap.exists()) {
          throw new Error(`"${cartItem.name}" is no longer available.`);
        }
        const data = snap.data();
        const currentStock =
          typeof data.stock === 'number' ? Math.floor(data.stock) : 0;
        const unitPrice = typeof data.price === 'number' ? Math.round(data.price) : 0;
        const qty = Math.max(1, Math.min(999, Math.floor(cartItem.quantity)));

        if (currentStock < qty) {
          throw new Error(
            currentStock === 0
              ? `"${String(data.name || cartItem.name)}" is currently out of stock.`
              : `Only ${currentStock} left in stock for "${String(data.name || cartItem.name)}".`,
          );
        }

        const lineTotal = unitPrice * qty;
        subtotal += lineTotal;

        const rawFirstImage =
          Array.isArray(data.images) && typeof data.images[0] === 'string'
            ? data.images[0].trim()
            : '';
        const firstImage =
          rawFirstImage && !rawFirstImage.startsWith('data:')
            ? clamp(rawFirstImage, LIMITS.URL_MAX)
            : '';

        orderItems.push({
          productId: snap.id,
          name: clamp(String(data.name || cartItem.name), LIMITS.NAME_MAX),
          sku: clamp(String(data.sku || cartItem.sku), LIMITS.SKU_MAX),
          image: firstImage,
          quantity: qty,
          unitPrice,
          lineTotal,
        });

        // Automatically decrement inventory atomically
        tx.update(ref, {
          stock: currentStock - qty,
          updatedAt: serverTimestamp(),
        });
      }

      const appliedDeliveryFee =
        subtotal >= input.freeDeliveryThreshold ? 0 : Math.round(input.deliveryFee);
      const total = subtotal + appliedDeliveryFee;
      const paymentStatus: PaymentStatus =
        input.paymentMethod === 'COD' ? 'Pending (COD)' : 'Awaiting Transfer';

      const orderDoc = {
        userId: currentUser.uid,
        orderNumber,
        customerName: clamp(input.customerName, LIMITS.CUSTOMER_NAME_MAX),
        customerPhone: cleanPhone,
        customerEmail: clamp(input.customerEmail || currentUser.email || '', LIMITS.EMAIL_MAX),
        shippingAddress: clamp(input.shippingAddress, LIMITS.ADDRESS_MAX),
        city: clamp(input.city, LIMITS.CITY_MAX),
        postalCode: clamp(input.postalCode, LIMITS.POSTAL_MAX),
        notes: clamp(input.notes, LIMITS.NOTES_MAX),
        items: orderItems,
        subtotal,
        deliveryFee: appliedDeliveryFee,
        total,
        paymentMethod: input.paymentMethod,
        paymentStatus,
        orderStatus: 'Pending' as OrderStatus,
        transferReference: clamp(input.transferReference, LIMITS.TRANSFER_REF_MAX),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const notifDoc = {
        orderId,
        orderNumber,
        customerName: orderDoc.customerName,
        customerPhone: orderDoc.customerPhone,
        customerEmail: orderDoc.customerEmail,
        shippingAddress: orderDoc.shippingAddress,
        city: orderDoc.city,
        items: orderItems,
        subtotal,
        deliveryFee: appliedDeliveryFee,
        total,
        paymentMethod: input.paymentMethod,
        paymentStatus,
        isRead: false,
        createdAt: serverTimestamp(),
      };

      tx.set(doc(db, 'orders', orderId), orderDoc);
      tx.set(doc(db, 'adminNotifications', notificationId), notifDoc);

      const builtReceipt: OrderReceipt = {
        orderId,
        orderNumber,
        customerName: orderDoc.customerName,
        customerPhone: orderDoc.customerPhone,
        shippingAddress: orderDoc.shippingAddress,
        city: orderDoc.city,
        items: orderItems,
        subtotal,
        deliveryFee: appliedDeliveryFee,
        total,
        paymentMethod: input.paymentMethod,
        paymentStatus,
        transferPhone,
        createdAtIso: new Date().toISOString(),
      };

      return builtReceipt;
    });

    return receipt;
  } catch (error) {
    if (error instanceof Error && (error.message.includes('stock') || error.message.includes('available'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `orders/${orderId}`);
  }
}

export function subscribeOrders(
  onData: (orders: Order[]) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  const q = query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => mapOrder(d.id, d.data())));
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, 'orders');
      } catch {
        // Logged with context
      }
    },
  );
}

export function subscribeAdminNotifications(
  onData: (notifications: AdminNotification[]) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'adminNotifications'),
    orderBy('createdAt', 'desc'),
    limit(100),
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => mapNotification(d.id, d.data())));
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, 'adminNotifications');
      } catch {
        // Logged with context
      }
    },
  );
}

export async function updateOrderAdmin(
  orderId: string,
  updates: {
    orderStatus: OrderStatus;
    paymentStatus: PaymentStatus;
    transferReference?: string;
    notes?: string;
  },
  matchingNotificationId?: string,
) {
  try {
    const batch = writeBatch(db);
    const payload: Record<string, unknown> = {
      orderStatus: updates.orderStatus,
      paymentStatus: updates.paymentStatus,
      updatedAt: serverTimestamp(),
    };
    if (updates.transferReference !== undefined) {
      payload.transferReference = clamp(updates.transferReference, LIMITS.TRANSFER_REF_MAX);
    }
    if (updates.notes !== undefined) {
      payload.notes = clamp(updates.notes, LIMITS.NOTES_MAX);
    }
    batch.update(doc(db, 'orders', orderId), payload);

    if (matchingNotificationId) {
      batch.update(doc(db, 'adminNotifications', matchingNotificationId), {
        paymentStatus: updates.paymentStatus,
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export async function markNotificationRead(notificationId: string, isRead = true) {
  try {
    await updateDoc(doc(db, 'adminNotifications', notificationId), { isRead });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `adminNotifications/${notificationId}`,
    );
  }
}

export async function markAllNotificationsRead(notifications: AdminNotification[]) {
  const unread = notifications.filter((n) => !n.isRead).slice(0, 50);
  if (unread.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const n of unread) {
      batch.update(doc(db, 'adminNotifications', n.id), { isRead: true });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'adminNotifications');
  }
}

export async function deleteNotification(notificationId: string) {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'adminNotifications', notificationId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `adminNotifications/${notificationId}`,
    );
  }
}
