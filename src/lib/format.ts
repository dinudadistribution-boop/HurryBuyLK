import type { AdminNotification, ProductPrivate } from '../types';

export function formatLKR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `Rs. ${safe.toLocaleString('en-LK')}`;
}

export function formatDateTime(date?: Date | string | null): string {
  if (!date) return 'Just now';
  const d = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return 'Just now';
  return d.toLocaleString('en-LK', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function isSafeUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/assets/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function normalizeImageUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('data:image/')
  ) {
    return trimmed;
  }
  if (/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/|$)/.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

export function isSafeImageSrc(src: string): boolean {
  const trimmed = src.trim();
  if (!trimmed) return false;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(trimmed)) {
    return true;
  }
  return isSafeUrl(trimmed);
}

export function normalizePhoneForWhatsApp(phone: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  if (digits.startsWith('0') && digits.length === 10) {
    return `94${digits.slice(1)}`;
  }
  if (digits.startsWith('94')) {
    return digits;
  }
  return digits;
}

export function generateSafeId(prefix: string): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${ts}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function generateOrderNumber(): string {
  const num = Math.floor(100000 + Math.random() * 900000);
  return `HB-${num}`;
}

export function buildNotificationSummaryText(
  notif: AdminNotification,
  privateMap: Record<string, ProductPrivate>,
): string {
  const itemLines = notif.items.map((item) => {
    const priv = privateMap[item.productId];
    const linkPart = priv?.supplierLink ? `\n   Supplier Link: ${priv.supplierLink}` : '';
    return `- ${item.name} x${item.quantity} (${formatLKR(item.lineTotal)})${linkPart}`;
  });

  return [
    `HurryBuy LK Order ${notif.orderNumber}`,
    `Customer: ${notif.customerName}`,
    `Phone: ${notif.customerPhone}`,
    notif.customerEmail ? `Email: ${notif.customerEmail}` : '',
    `Address: ${notif.shippingAddress}, ${notif.city}`,
    '',
    'Items:',
    ...itemLines,
    '',
    `Subtotal: ${formatLKR(notif.subtotal)}`,
    `Delivery: ${notif.deliveryFee === 0 ? 'Free' : formatLKR(notif.deliveryFee)}`,
    `Total: ${formatLKR(notif.total)}`,
    `Payment Method: ${notif.paymentMethod === 'COD' ? 'Cash on Delivery (COD)' : 'Bank Transfer'}`,
    `Payment Status: ${notif.paymentStatus}`,
  ]
    .filter((line) => line !== undefined)
    .join('\n');
}
