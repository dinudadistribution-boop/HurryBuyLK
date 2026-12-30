import { useEffect, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  Banknote,
  Check,
  CheckCircle2,
  Copy,
  Landmark,
  Loader2,
  LogIn,
  MessageCircle,
  Minus,
  Phone,
  Plus,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { parseReadableError } from '../lib/firebase';
import { formatLKR, normalizePhoneForWhatsApp } from '../lib/format';
import { placeOrderAtomic } from '../services/storeService';
import type {
  CartItem,
  OrderReceipt,
  PaymentMethod,
  StoreSettings,
} from '../types';
import { ProductVisual } from './ProductVisual';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  settings: StoreSettings;
  user: User | null;
  onRequestSignIn: () => void;
  onClose: () => void;
  onUpdateQty: (productId: string, quantity: number) => void;
  onRemoveItem: (productId: string) => void;
  onOrderSuccess: (receipt: OrderReceipt) => void;
}

type DrawerStep = 'cart' | 'checkout' | 'receipt';

function onlyTenDigits(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 10);
}

export function CartDrawer({
  open,
  items,
  settings,
  user,
  onRequestSignIn,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onOrderSuccess,
}: CartDrawerProps) {
  const [step, setStep] = useState<DrawerStep>('cart');
  const [receipt, setReceipt] = useState<OrderReceipt | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [confirmPhone, setConfirmPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [city, setCity] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [notes, setNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('COD');
  const [transferReference, setTransferReference] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [copiedPhone, setCopiedPhone] = useState(false);

  // Auto-populate name/email from signed-in account
  useEffect(() => {
    if (!user) return;
    if (!customerName && user.displayName) {
      setCustomerName(user.displayName);
    }
    if (!customerEmail && user.email) {
      setCustomerEmail(user.email);
    }
  }, [user, customerName, customerEmail]);

  if (!open) return null;

  const subtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const deliveryFee =
    subtotal === 0
      ? 0
      : subtotal >= settings.freeDeliveryThreshold
        ? 0
        : settings.deliveryFee;
  const total = subtotal + deliveryFee;
  const remainingForFree = Math.max(0, settings.freeDeliveryThreshold - subtotal);
  const waPhone = normalizePhoneForWhatsApp(settings.transferPhone);

  const handleClose = () => {
    if (step === 'receipt') {
      setStep('cart');
      setReceipt(null);
    }
    setError('');
    onClose();
  };

  const handleCopyPhone = async () => {
    try {
      await navigator.clipboard.writeText(settings.transferPhone);
      setCopiedPhone(true);
      setTimeout(() => setCopiedPhone(false), 1800);
    } catch {
      setCopiedPhone(false);
    }
  };

  const handlePlaceOrder = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (!user) {
      setError('Please sign in with your account before placing an order.');
      onRequestSignIn();
      return;
    }
    if (customerName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!/^\d{10}$/.test(customerPhone)) {
      setError('Phone number must be exactly 10 digits (e.g. 0771234567).');
      return;
    }
    if (confirmPhone !== customerPhone) {
      setError('Confirmation phone number does not match.');
      return;
    }
    if (shippingAddress.trim().length < 5) {
      setError('Please enter your complete delivery address.');
      return;
    }
    if (city.trim().length < 2) {
      setError('Please enter your delivery city.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await placeOrderAtomic(
        {
          customerName,
          customerPhone,
          customerEmail,
          shippingAddress,
          city,
          postalCode,
          notes,
          paymentMethod,
          transferReference,
          items,
          deliveryFee: settings.deliveryFee,
          freeDeliveryThreshold: settings.freeDeliveryThreshold,
        },
        settings.transferPhone,
      );
      setReceipt(created);
      setStep('receipt');
      setCustomerPhone('');
      setConfirmPhone('');
      setShippingAddress('');
      setCity('');
      setPostalCode('');
      setNotes('');
      setTransferReference('');
      onOrderSuccess(created);
    } catch (err) {
      setError(parseReadableError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-label="Shopping cart and checkout"
    >
      <aside
        className="w-full max-w-lg h-full bg-[#0D1424] border-l border-[#1F2D4A] flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-[#1F2D4A] shrink-0">
          <div className="flex items-center gap-3">
            {step === 'checkout' && (
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setStep('cart');
                }}
                aria-label="Back to cart"
                className="w-8 h-8 rounded-lg border border-[#1F2D4A] text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <h2 className="text-lg font-semibold text-white">
              {step === 'cart' && `Your Cart (${items.reduce((s, i) => s + i.quantity, 0)})`}
              {step === 'checkout' && 'Checkout'}
              {step === 'receipt' && 'Order Confirmed'}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close drawer"
            className="w-9 h-9 rounded-lg text-slate-400 hover:text-white hover:bg-[#131D33] flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {step === 'cart' && (
            <>
              {items.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-16 gap-3">
                  <div className="w-12 h-12 rounded-xl bg-[#131D33] border border-[#1F2D4A] flex items-center justify-center text-slate-400">
                    <ShoppingBag className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-medium text-white">Your cart is empty</h3>
                  <p className="text-sm text-slate-400 max-w-xs">
                    Browse our catalog to add builds, accessories, and everyday gear.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {remainingForFree > 0 ? (
                    <p className="text-xs text-slate-400 pb-3 border-b border-[#1F2D4A]/70">
                      Add{' '}
                      <span className="font-mono text-amber-400 tabular-nums">
                        {formatLKR(remainingForFree)}
                      </span>{' '}
                      more for free island-wide delivery.
                    </p>
                  ) : (
                    <p className="text-xs text-emerald-400 pb-3 border-b border-[#1F2D4A]/70">
                      Your order qualifies for free island-wide delivery.
                    </p>
                  )}

                  {items.map((item) => (
                    <div
                      key={item.productId}
                      className="flex gap-3.5 pb-4 border-b border-[#1F2D4A]/70 last:border-b-0"
                    >
                      <ProductVisual
                        src={item.image}
                        alt={item.name}
                        category={item.category}
                        accentTone={item.accentTone}
                        compact
                        className="w-16 h-16 rounded-lg border border-[#1F2D4A] shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-medium text-white truncate">
                            {item.name}
                          </h3>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(item.productId)}
                            aria-label={`Remove ${item.name}`}
                            className="text-slate-500 hover:text-rose-400 p-1 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        <p className="text-xs text-slate-400 font-mono tabular-nums mt-0.5">
                          {formatLKR(item.price)} each
                        </p>
                        <div className="mt-2.5 flex items-center justify-between gap-2">
                          <div className="inline-flex items-center rounded-md border border-[#1F2D4A] bg-[#070B14]">
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateQty(item.productId, Math.max(1, item.quantity - 1))
                              }
                              aria-label="Decrease quantity"
                              className="w-7 h-7 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-7 text-center font-mono text-xs tabular-nums text-white">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              disabled={item.quantity >= item.maxStock}
                              onClick={() =>
                                onUpdateQty(
                                  item.productId,
                                  Math.min(item.maxStock, item.quantity + 1),
                                )
                              }
                              aria-label="Increase quantity"
                              className="w-7 h-7 flex items-center justify-center text-slate-300 hover:text-white disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <span className="text-sm font-mono font-medium text-amber-400 tabular-nums">
                            {formatLKR(item.price * item.quantity)}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {step === 'checkout' && (
            <form id="checkout-form" onSubmit={handlePlaceOrder} className="space-y-5">
              {!user && (
                <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/35 space-y-3">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-amber-300">
                      Sign in required to place an order
                    </p>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Please sign in with your Google account to verify your identity and
                      confirm your order.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onRequestSignIn}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs hover:bg-amber-400 transition-colors cursor-pointer"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    Sign In with Account
                  </button>
                </div>
              )}

              {user && (
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#1F2D4A]/70 text-xs">
                  <span className="text-slate-400 truncate">
                    Ordering as{' '}
                    <span className="text-slate-200 font-medium">{user.email}</span>
                  </span>
                  <span className="text-emerald-400 shrink-0">Verified</span>
                </div>
              )}

              {error && (
                <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
                  {error}
                </div>
              )}

              <div className="space-y-3.5">
                <h3 className="text-sm font-medium text-white">Shipping Details</h3>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Kasun Perera"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#070B14] border border-[#1F2D4A] text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Phone Number (10 digits) *
                    </label>
                    <input
                      type="tel"
                      inputMode="numeric"
                      pattern="[0-9]{10}"
                      required
                      maxLength={10}
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(onlyTenDigits(e.target.value))}
                      placeholder="0771234567"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#070B14] border border-[#1F2D4A] text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-amber-400 font-mono tabular-nums"
                    />
                    <p
                      className={`text-[11px] font-mono tabular-nums mt-1 ${
                        customerPhone.length === 10 ? 'text-emerald-400' : 'text-slate-500'
                      }`}
                    >
                      {customerPhone.length}/10 digits
                    </p>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Confirm Phone Number *
                    </label>
                    <input
                      type="tel"
                      inputMode="numeric"
                      pattern="[0-9]{10}"
                      required
                      maxLength={10}
                      value={confirmPhone}
                      onChange={(e) => setConfirmPhone(onlyTenDigits(e.target.value))}
                      placeholder="0771234567"
                      className={`w-full px-3.5 py-2.5 rounded-lg bg-[#070B14] border text-sm text-white placeholder:text-slate-600 focus:outline-none font-mono tabular-nums ${
                        confirmPhone.length > 0 && confirmPhone !== customerPhone
                          ? 'border-rose-500 focus:border-rose-400'
                          : confirmPhone.length === 10 && confirmPhone === customerPhone
                            ? 'border-emerald-500/60 focus:border-emerald-400'
                            : 'border-[#1F2D4A] focus:border-amber-400'
                      }`}
                    />
                    <p
                      className={`text-[11px] font-mono tabular-nums mt-1 ${
                        confirmPhone.length > 0 && confirmPhone !== customerPhone
                          ? 'text-rose-400'
                          : confirmPhone.length === 10 && confirmPhone === customerPhone
                            ? 'text-emerald-400'
                            : 'text-slate-500'
                      }`}
                    >
                      {confirmPhone.length === 0
                        ? '0/10 digits'
                        : confirmPhone !== customerPhone
                          ? 'Numbers do not match'
                          : 'Number matched'}
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Email (optional)
                  </label>
                  <input
                    type="email"
                    maxLength={160}
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="you@email.com"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#070B14] border border-[#1F2D4A] text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Street Address *
                  </label>
                  <textarea
                    required
                    rows={2}
                    maxLength={400}
                    value={shippingAddress}
                    onChange={(e) => setShippingAddress(e.target.value)}
                    placeholder="No. 42, Galle Road, Colombo 03"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#070B14] border border-[#1F2D4A] text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-amber-400 resize-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">City *</label>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Colombo"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#070B14] border border-[#1F2D4A] text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Postal Code
                    </label>
                    <input
                      type="text"
                      maxLength={20}
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value)}
                      placeholder="00300"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#070B14] border border-[#1F2D4A] text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-amber-400 font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Payment Method */}
              <div className="space-y-3 pt-4 border-t border-[#1F2D4A]">
                <h3 className="text-sm font-medium text-white">Payment Method</h3>
                <div className="grid grid-cols-1 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('COD')}
                    className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer flex items-start gap-3 ${
                      paymentMethod === 'COD'
                        ? 'bg-amber-500/10 border-amber-400'
                        : 'bg-[#070B14] border-[#1F2D4A] hover:border-slate-600'
                    }`}
                  >
                    <Banknote
                      className={`w-5 h-5 mt-0.5 shrink-0 ${
                        paymentMethod === 'COD' ? 'text-amber-400' : 'text-slate-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white">
                        Cash on Delivery (COD)
                      </p>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Pay in cash when your package is delivered to your doorstep.
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('BANK_TRANSFER')}
                    className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer flex items-start gap-3 ${
                      paymentMethod === 'BANK_TRANSFER'
                        ? 'bg-sky-500/10 border-sky-400'
                        : 'bg-[#070B14] border-[#1F2D4A] hover:border-slate-600'
                    }`}
                  >
                    <Landmark
                      className={`w-5 h-5 mt-0.5 shrink-0 ${
                        paymentMethod === 'BANK_TRANSFER'
                          ? 'text-sky-400'
                          : 'text-slate-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white">
                        Bank Transfer
                      </p>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Need to transfer? Contact her at{' '}
                        <span className="font-mono text-sky-300">
                          {settings.transferPhone}
                        </span>
                      </p>
                    </div>
                  </button>
                </div>

                {paymentMethod === 'BANK_TRANSFER' && (
                  <div className="p-4 rounded-xl bg-[#091221] border border-sky-500/30 space-y-3">
                    <p className="text-xs text-slate-200 leading-relaxed">
                      Need to make a bank transfer? Contact her directly on{' '}
                      <span className="font-mono font-semibold text-sky-300">
                        {settings.transferPhone}
                      </span>{' '}
                      for account details and share your transfer receipt.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={`tel:${settings.transferPhone}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-sky-500 text-slate-950 hover:bg-sky-400 transition-colors whitespace-nowrap"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        Call {settings.transferPhone}
                      </a>
                      <a
                        href={`https://wa.me/${waPhone}?text=${encodeURIComponent(
                          `Hi, I'd like bank transfer details for my HurryBuy LK order (${formatLKR(total)}).`,
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25 transition-colors whitespace-nowrap"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        WhatsApp
                      </a>
                      <button
                        type="button"
                        onClick={handleCopyPhone}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#1F2D4A] text-slate-300 hover:text-white cursor-pointer whitespace-nowrap"
                      >
                        {copiedPhone ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            Copy Number
                          </>
                        )}
                      </button>
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">
                        Transfer Reference (optional)
                      </label>
                      <input
                        type="text"
                        maxLength={120}
                        value={transferReference}
                        onChange={(e) => setTransferReference(e.target.value)}
                        placeholder="Slip ID or sender name if already transferred"
                        className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-[#1F2D4A] text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-sky-400"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Order Notes (optional)
                  </label>
                  <input
                    type="text"
                    maxLength={500}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Landmark or preferred delivery time"
                    className="w-full px-3.5 py-2 rounded-lg bg-[#070B14] border border-[#1F2D4A] text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>
            </form>
          )}

          {step === 'receipt' && receipt && (
            <div className="space-y-5 py-2">
              <div className="flex items-start gap-3 pb-4 border-b border-[#1F2D4A]">
                <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-lg font-semibold text-white">
                    Thank you, {receipt.customerName}
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    Order{' '}
                    <span className="font-mono text-amber-400">
                      {receipt.orderNumber}
                    </span>{' '}
                    is confirmed and stock has been reserved for you.
                  </p>
                </div>
              </div>

              {receipt.paymentMethod === 'BANK_TRANSFER' && (
                <div className="p-4 rounded-xl bg-[#091221] border border-sky-500/30 space-y-2.5">
                  <p className="text-xs font-medium text-sky-300">
                    Next Step: Complete Bank Transfer
                  </p>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Please contact her at{' '}
                    <span className="font-mono text-white font-semibold">
                      {receipt.transferPhone}
                    </span>{' '}
                    to arrange your bank transfer of{' '}
                    <span className="font-mono text-amber-400">
                      {formatLKR(receipt.total)}
                    </span>
                    .
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <a
                      href={`tel:${receipt.transferPhone}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-sky-500 text-slate-950 hover:bg-sky-400 whitespace-nowrap"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      Call {receipt.transferPhone}
                    </a>
                    <a
                      href={`https://wa.me/${waPhone}?text=${encodeURIComponent(
                        `Hi, I placed order ${receipt.orderNumber} (${formatLKR(receipt.total)}) via Bank Transfer. Please share the transfer details.`,
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25 whitespace-nowrap"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      Send Order on WhatsApp
                    </a>
                  </div>
                </div>
              )}

              <div className="space-y-2.5 text-xs">
                <p className="font-medium text-slate-300">Items Ordered</p>
                {receipt.items.map((item) => (
                  <div
                    key={item.productId}
                    className="flex items-center justify-between gap-2 text-slate-300"
                  >
                    <span className="truncate">
                      {item.name} × {item.quantity}
                    </span>
                    <span className="font-mono tabular-nums shrink-0">
                      {formatLKR(item.lineTotal)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-[#1F2D4A] space-y-1.5 text-xs tabular-nums">
                <div className="flex justify-between text-slate-400">
                  <span>Subtotal</span>
                  <span className="font-mono">{formatLKR(receipt.subtotal)}</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Delivery</span>
                  <span className="font-mono">
                    {receipt.deliveryFee === 0 ? 'Free' : formatLKR(receipt.deliveryFee)}
                  </span>
                </div>
                <div className="flex justify-between text-sm font-semibold text-white pt-1.5">
                  <span>Total</span>
                  <span className="font-mono text-amber-400">
                    {formatLKR(receipt.total)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-400 pt-1">
                  <span>Payment Status</span>
                  <span className="text-slate-200">{receipt.paymentStatus}</span>
                </div>
              </div>

              <div className="pt-3 border-t border-[#1F2D4A] text-xs text-slate-400 space-y-1">
                <p className="text-slate-300 font-medium">Delivery Address</p>
                <p>
                  {receipt.shippingAddress}, {receipt.city}
                </p>
                <p className="font-mono">{receipt.customerPhone}</p>
              </div>
            </div>
          )}
        </div>

        {/* Footer CTA */}
        {step !== 'receipt' && items.length > 0 && (
          <div className="px-6 py-4 border-t border-[#1F2D4A] bg-[#090F1C] space-y-3 shrink-0">
            <div className="space-y-1 text-xs tabular-nums">
              <div className="flex justify-between text-slate-400">
                <span>Subtotal</span>
                <span className="font-mono">{formatLKR(subtotal)}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Delivery</span>
                <span className="font-mono">
                  {deliveryFee === 0 ? 'Free' : formatLKR(deliveryFee)}
                </span>
              </div>
              <div className="flex justify-between text-sm font-semibold text-white pt-1">
                <span>Total</span>
                <span className="font-mono text-amber-400">{formatLKR(total)}</span>
              </div>
            </div>

            {step === 'cart' ? (
              <button
                type="button"
                onClick={() => setStep('checkout')}
                className="w-full h-11 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors cursor-pointer"
              >
                Proceed to Checkout
              </button>
            ) : !user ? (
              <button
                type="button"
                onClick={onRequestSignIn}
                className="w-full h-11 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                Sign In to Place Order
              </button>
            ) : (
              <button
                type="submit"
                form="checkout-form"
                disabled={submitting}
                className="w-full h-11 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {submitting
                  ? 'Placing Order...'
                  : `Place Order · ${formatLKR(total)}`}
              </button>
            )}
          </div>
        )}

        {step === 'receipt' && (
          <div className="px-6 py-4 border-t border-[#1F2D4A] bg-[#090F1C] shrink-0">
            <button
              type="button"
              onClick={handleClose}
              className="w-full h-10 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors cursor-pointer"
            >
              Continue Shopping
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
